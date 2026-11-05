---
title: int8 and int4 quantization, implemented
description: Quantize a weight matrix with absmax and zero-point schemes, per-tensor vs per-channel vs group-wise scales, measure reconstruction and output error, and see why outliers matter.
minutes: 18
objectives:
  - Implement symmetric absmax and asymmetric zero-point quantization
  - Compare per-tensor, per-channel and group-wise scales on error
  - Explain the outlier problem and weight-only vs weight-and-activation quantization
---

## Explain it like I'm 10

Quantization stores a model's numbers with fewer bits, say whole numbers 0 to 15 instead of detailed decimals. The model gets two to four times smaller, and since generating text is slowed by memory reads, it runs faster too.

Analogy: describing heights in a class. Instead of "143.27 cm", put each child in one of 16 height groups and write the group number, plus one note of how tall each step is. A little detail lost, lots of space saved.

How it works: pick a scale (the step size), divide every number by it, and round. To read back, multiply again.

Tiny example: numbers from minus 0.3 to 0.9 span 1.2. With 16 levels the step is 1.2 divided by 15: 0.08. So 0.9 becomes level 15.

The big problem is outliers. One giant value makes steps so wide that small values round to zero. So instead of one scale for the whole grid, use one per row or per small group, keeping damage local. Some models also have giant activation values, needing extra tricks.

Words to know:
- **Quantization**: storing numbers with fewer bits.
- **int8 / int4**: whole numbers using 8 or 4 bits.
- **Scale**: the size of one rounding step.
- **Zero point**: an offset so levels can cover uneven ranges.
- **Per-tensor / per-channel / group-wise**: one scale for everything, per row, or per small group.
- **Outlier**: a value far bigger than the rest.
- **Activation**: a number computed while the model runs, not a stored weight.

## Why quantize

Decoding is memory-bound (module 08): time per token is roughly model bytes / bandwidth. Storing weights in int8
halves the bytes of bf16; int4 quarters them, so a 70B model drops from 140 GB to about 35 GB and decodes up to
~3-4x faster on the same GPU. Quantization also lets models fit on smaller hardware (a 7B in 4-bit runs on a
laptop).

## The schemes

```text
symmetric (absmax):   scale = max|w| / (2^(b-1) - 1)        q = round(w / scale)          w_hat = q * scale
asymmetric (zero-pt): scale = (max - min) / (2^b - 1)        z = round(-min / scale)
                      q = clip(round(w / scale) + z, 0, 2^b - 1)                          w_hat = (q - z) * scale
```

Granularity: one scale per **tensor** (cheap, hurt by any outlier), per **output channel** (row), or per **group**
of 32 to 128 consecutive weights (the standard for 4-bit: GPTQ, AWQ, GGUF Q4_K all use groups). Each group stores
its scale (and zero point), adding about 0.25 to 0.5 bits per weight.

```python run
import numpy as np
rng = np.random.default_rng(0)
W = rng.normal(0, 0.02, (64, 256)); W[3, 17] = 0.5                # one outlier weight
X = rng.normal(size=(16, 256))
def quant_sym(w, bits, axis=None):
    qmax = 2 ** (bits - 1) - 1
    s = np.abs(w).max(axis=axis, keepdims=axis is not None) / qmax
    return np.clip(np.round(w / s), -qmax - 1, qmax) * s
def quant_group(w, bits, g):
    rows, cols = w.shape
    return quant_sym(w.reshape(rows, cols // g, g), bits, axis=-1).reshape(rows, cols)
def report(name, What):
    rel = np.linalg.norm(W - What) / np.linalg.norm(W)
    out = np.linalg.norm(X @ W.T - X @ What.T) / np.linalg.norm(X @ W.T)
    print(f"{name:26} weight rel err {rel:.4f} | output rel err {out:.4f}")
report("int8 per-tensor", quant_sym(W, 8))
report("int8 per-channel", quant_sym(W, 8, axis=1))
report("int4 per-tensor", quant_sym(W, 4))
report("int4 per-channel", quant_sym(W, 4, axis=1))
report("int4 group-64", quant_group(W, 4, 64))
```

One outlier at 0.5 (25 standard deviations) sets the per-tensor scale so large that almost every other weight
rounds to 0 in int4. Per-channel confines the damage to row 3; groups confine it to 64 weights.

## The activation outlier problem

LLM.int8() (Dettmers et al. 2022) found that above about 6.7B parameters a few **activation** feature dimensions
carry values 100x larger than the rest, in every layer. Quantizing activations to int8 per tensor destroys them.
Solutions: keep outlier columns in fp16 (LLM.int8() mixed decomposition), or **SmoothQuant**, which migrates the
difficulty from activations to weights by scaling channels: `Y = (X diag(s)^-1)(diag(s) W)`.

* **Weight-only** (W4A16, W8A16): weights stored low-bit, dequantized on the fly to bf16 for the matmul. Speeds up
  memory-bound decode; most popular for local and single-user serving.
* **Weight and activation** (W8A8 int8 or FP8): the matmul itself runs in low precision on tensor cores; speeds up
  compute-bound prefill and high-batch serving. FP8 (E4M3) on H100/B200 is now standard for serving.
* **KV-cache quantization** (fp8, int8, int4) shrinks the other big memory consumer.

## Exercise: asymmetric int4

Implement asymmetric (zero-point) 4-bit quantization for the vector below (16 levels, 0..15). Print the scale (5 dp),
zero point, the quantized integers, and the max absolute reconstruction error (5 dp), which must be at most half a
step.

```python exercise id=asym
import numpy as np
w = np.array([-0.30, -0.12, 0.0, 0.05, 0.21, 0.44, 0.9, -0.05])
# TODO
scale, z, q, w_hat = 0.0, 0, np.zeros(8, int), w
print(round(float(scale), 5), int(z), q.tolist(), round(float(np.abs(w - w_hat).max()), 5))
```

```text expect id=asym
0.08 4 [0, 2, 4, 5, 7, 10, 15, 3] 0.04
```

```python solution id=asym
import numpy as np
w = np.array([-0.30, -0.12, 0.0, 0.05, 0.21, 0.44, 0.9, -0.05])
scale = (w.max() - w.min()) / 15
z = int(np.round(-w.min() / scale))
q = np.clip(np.round(w / scale) + z, 0, 15).astype(int)
w_hat = (q - z) * scale
print(round(float(scale), 5), int(z), q.tolist(), round(float(np.abs(w - w_hat).max()), 5))
```

By hand: range 1.2 / 15 = 0.08; zero point round(0.30 / 0.08) = round(3.75) = 4; 0.9 maps to round(11.25) + 4 = 15.

## Exercise: bits and bytes

A 70B model stored with 4-bit group quantization, group size 128, one fp16 scale and one fp16 zero per group. Print
the effective bits per weight (3 dp) and the size in GB (1e9 bytes, 1 dp), compared with bf16 (GB, 1 dp).

```python exercise id=bits
N, g = 70e9, 128
# TODO
bpw = 0.0
print(round(bpw, 3), round(N * bpw / 8 / 1e9, 1), round(N * 2 / 1e9, 1))
```

```text expect id=bits
4.25 37.2 140.0
```

```python solution id=bits
N, g = 70e9, 128
bpw = 4 + (16 + 16) / g
print(round(bpw, 3), round(N * bpw / 8 / 1e9, 1), round(N * 2 / 1e9, 1))
```

## Interview check

**Q: Explain absmax and zero-point quantization.**
> Absmax (symmetric): scale = max|w| / 127 for int8, q = round(w / scale), dequantize q x scale. Zero-point (asymmetric): map [min, max] onto [0, 2^b - 1] with a scale and an integer offset, using the full range for skewed distributions.

**Q: Why use per-group scales for 4-bit weights?**
> With only 16 levels, one scale per tensor is dominated by outliers and rounds most weights to a few values. Small groups (64 to 128 weights) adapt the scale locally at the cost of storing about 0.25 to 0.5 extra bits per weight.

**Q: Why does quantization speed up LLM inference?**
> Decode is memory-bandwidth bound, so reading 4-bit instead of 16-bit weights cuts bytes per token about 4x; dequantization happens in registers. For W8A8/FP8, low-precision tensor cores also raise compute throughput for prefill and large batches.

**Q: What are activation outliers and how are they handled?**
> A few hidden dimensions in large LLMs have activations orders of magnitude larger than the rest, ruining per-tensor activation quantization. LLM.int8() keeps those columns in fp16; SmoothQuant rescales channels to move magnitude into the weights; per-token/per-channel scales and FP8 also help.

**Q: Weight-only vs weight-activation quantization?**
> Weight-only (W4A16) stores weights low-bit and computes in bf16: great for memory-bound decode and fitting models in memory. Weight-activation (W8A8, FP8) also quantizes inputs so the matmul runs in int8/fp8: better for compute-bound, high-throughput serving.
