---
title: Quantization basics
description: Absmax and zero-point quantization, why outliers wreck per-tensor scaling, and how blockwise scales fix it, all implemented and measured in numpy.
minutes: 14
objectives:
  - Implement symmetric absmax quantization and dequantization
  - Explain the outlier problem and blockwise quantization
  - Measure quantization error as bits and block size change
---

## Storing weights in fewer bits

A bf16 weight takes 2 bytes. An 8B model is 16 GB in bf16, 8 GB in int8, about 4 GB in 4-bit. **Quantization** maps
each real value to one of `2^b` levels and stores the small integer plus a scale:

```
absmax (symmetric):   scale = max|x| / (2^(b-1) - 1)      q = round(x / scale)      x̂ = q · scale
zero-point (affine):  scale = (max - min) / (2^b - 1)      z = round(-min / scale)    q = round(x / scale) + z
```

For weight-only quantization used in QLoRA, weights are **stored** in low precision and **dequantized** to the
compute dtype (bf16) on the fly inside each matmul. The matmul itself still runs in bf16.

## The outlier problem and blocks

One large value forces a large scale, so all the small values collapse onto a few levels. LLM weights and
especially activations have such outliers. The fix is **blockwise** quantization: split the tensor into blocks
(64 values in QLoRA) and give each block its own scale, so an outlier only hurts its own block. The price is the
scales: one fp32 scale per 64 weights is 32 / 64 = 0.5 extra bits per weight.

```python run
import numpy as np
rng = np.random.default_rng(0)

def absmax_q(x, bits):
    qmax = 2 ** (bits - 1) - 1
    scale = np.abs(x).max() / qmax
    q = np.clip(np.round(x / scale), -qmax, qmax).astype(np.int8)
    return q, scale

def blockwise(x, bits, block):
    xb = x.reshape(-1, block)
    out = np.empty_like(xb)
    for i, row in enumerate(xb):
        q, s = absmax_q(row, bits)
        out[i] = q * s
    return out.reshape(x.shape)

w = rng.normal(0, 0.02, 4096)
w[123] = 0.5                                       # a single outlier, 25 sigma
for bits in [8, 4]:
    q, s = absmax_q(w, bits)
    per_tensor = np.sqrt(np.mean((q * s - w) ** 2))
    per_block = np.sqrt(np.mean((blockwise(w, bits, 64) - w) ** 2))
    levels = len(np.unique(q))
    print(f"int{bits}: per-tensor RMSE {per_tensor:.5f} (only {levels} levels used)   blockwise-64 RMSE {per_block:.5f}")
```

## What gets quantized where

| Setting | Weights | Activations | Example |
|---|---|---|---|
| Weight-only, training (QLoRA) | 4-bit NF4, dequantized per matmul | bf16 | bitsandbytes `load_in_4bit` |
| Weight-only, inference | 4-bit or 8-bit | fp16/bf16 | GPTQ, AWQ, GGUF (llama.cpp) |
| Weights and activations | int8 / fp8 | int8 / fp8 | LLM.int8() (with outlier columns in fp16), FP8 on H100-class GPUs |

LLM.int8() (Dettmers et al., 2022) handles activation outliers by doing the few outlier feature dimensions in fp16
and the rest in int8. GPTQ and AWQ are post-training quantizers for inference that use calibration data to
minimise layer output error; QLoRA's NF4 needs no calibration.

## Exercise: zero-point quantization

Implement asymmetric (zero-point) `b`-bit quantization of a vector with `levels = 2^b - 1`,
`scale = (max - min) / levels`, `z = round(-min / scale)`, `q = clip(round(x / scale) + z, 0, levels)`, `x̂ = (q - z) · scale`.
Print `q` as a list and the max absolute error rounded to 4 decimals, for 3 bits.

```python exercise id=zeropoint
import numpy as np
x = np.array([0.0, 0.13, 0.27, 0.41, 0.66, 0.98, 1.29, 1.4])
bits = 3
# TODO
print([], 0.0)
```

```text expect id=zeropoint
[0, 1, 1, 2, 3, 5, 6, 7] 0.09
```

```python solution id=zeropoint
import numpy as np
x = np.array([0.0, 0.13, 0.27, 0.41, 0.66, 0.98, 1.29, 1.4])
bits = 3
levels = 2 ** bits - 1
scale = (x.max() - x.min()) / levels
z = round(-x.min() / scale)
q = np.clip(np.round(x / scale) + z, 0, levels).astype(int)
xh = (q - z) * scale
print(q.tolist(), round(float(np.abs(xh - x).max()), 4))
```

## Interview check

**Q: What is the difference between absmax and zero-point quantization?**
> Absmax is symmetric around zero: scale = max|x| / (2^(b−1)−1), no offset; good for zero-centred weights. Zero-point is affine: it maps [min, max] onto [0, 2^b−1] with an integer offset, using all levels for skewed distributions such as post-ReLU activations.

**Q: Why quantize in blocks?**
> A single outlier sets the scale for everything sharing it. Per-block scales confine the damage to one block of, say, 64 values. The cost is storing a scale per block (0.5 bits per weight for fp32 scales at block size 64), which double quantization reduces.

**Q: In QLoRA, is the matmul done in 4-bit?**
> No. Weights are stored in 4-bit NF4 and dequantized to the compute dtype (bf16) block by block inside the kernel; the matmul and the LoRA path run in bf16. 4-bit is a storage format.

**Q: GPTQ versus AWQ versus bitsandbytes NF4?**
> GPTQ and AWQ are post-training quantization methods for inference that use calibration data (GPTQ minimises layer reconstruction error with second-order information; AWQ protects salient weight channels found from activation statistics). bitsandbytes NF4 is data-free, quantizes at load time and is the standard base format for QLoRA training.

**Q: Roughly how much memory does an 8B model need in 4-bit?**
> 8e9 × 0.5 bytes = 4 GB for the 4-bit values, plus about 0.127 bits per weight of scales with double quantization (about 0.13 GB), plus unquantized parts (embeddings, norms, sometimes lm_head). About 5 to 6 GB in practice.
