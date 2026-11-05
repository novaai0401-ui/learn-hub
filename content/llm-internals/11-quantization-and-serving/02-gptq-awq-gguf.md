---
title: GPTQ, AWQ, GGUF and the quantization ecosystem
description: What post-training quantization methods optimise, an activation-aware scaling experiment in numpy, and the formats and tools you will meet (bitsandbytes, GPTQ, AWQ, GGUF, FP8, QLoRA).
minutes: 15
objectives:
  - Explain GPTQ's error-compensating rounding and AWQ's activation-aware scaling
  - Show experimentally that protecting salient channels reduces output error
  - Choose a format for a deployment target
---

## Explain it like I'm 10

Rounding each weight alone is not the smartest way to quantize. What matters is whether the layer gives nearly the same output on real inputs, checked with a small sample of real text.

- **GPTQ** rounds one column at a time, then adjusts the not-yet-rounded columns to cancel the error just made. Like friends splitting a bill in whole pounds: if you round your share down, the next person rounds up.
- **AWQ** notices that a few weight channels matter most, the ones multiplied by big inputs. It scales those up before rounding so their error is relatively smaller, and scales inputs down to match.
- **GGUF** is a single-file format llama.cpp and Ollama use on laptops and Macs.

Tiny example: two weights of 0.4 both round to 0. GPTQ rounds the first to 0, nudges the second to 0.6, which rounds to 1, and the error on the layer's real inputs shrinks.

Where the picture stops working: GPTQ does not keep a total fixed; it steers errors to cancel on real inputs, so its weights can drift further from the originals while the output gets closer.

Words to know:
- **Post-training quantization (PTQ)**: quantizing a model after it is trained.
- **Calibration data**: a small set of example inputs used to measure output error.
- **Round-to-nearest (RTN)**: rounding each weight independently.
- **Hessian**: a grid of how weight errors interact on real inputs.
- **Salient channel**: an input channel that matters most for the output.
- **QLoRA**: fine-tuning small add-on weights on a frozen 4-bit model.

## Round-to-nearest is not optimal

The previous lesson rounded each weight independently (RTN). What matters is the **layer output** `X W^T` on real
inputs, not the weights themselves. Post-training quantization (PTQ) methods use a small calibration set (a few
hundred sequences) to minimise output error.

* **GPTQ** (Frantar et al. 2022): quantize a weight row's columns one at a time and update the not-yet-quantized
  columns to compensate for the error just introduced, using second-order information (the inverse Hessian
  `(X^T X)^-1` of the layer's least-squares objective). Based on Optimal Brain Quantization. 4-bit 175B models in
  a few GPU-hours.
* **AWQ** (Lin et al. 2023): about 1% of weight channels matter most, the ones multiplied by large activations.
  Instead of keeping them in fp16, scale those input channels **up** before quantizing (and scale the
  activations down by the same factor, folded into the previous op), so their relative rounding error shrinks.
  Searches the per-channel scale `s = mean|x|^alpha`. No backprop, robust across domains.
* **SmoothQuant**: similar channel-scaling idea for W8A8.
* **QAT** (quantization-aware training) simulates quantization in the forward pass during training; best quality,
  much more expensive. **QLoRA** fine-tunes LoRA adapters on top of a frozen 4-bit NF4 base model.

```python run
import numpy as np
rng = np.random.default_rng(0)
d_in, d_out = 128, 64
W = rng.normal(0, 0.02, (d_out, d_in))
act_scale = np.ones(d_in); act_scale[:4] = 20.0                     # 4 salient input channels with big activations
X = rng.normal(size=(512, d_in)) * act_scale
def q4_group(w, g=32):
    r, c = w.shape; w = w.reshape(r, c // g, g)
    s = np.abs(w).max(-1, keepdims=True) / 7
    return (np.clip(np.round(w / s), -8, 7) * s).reshape(r, c)
def out_err(W_hat, Xin):
    ref = X @ W.T
    return np.linalg.norm(Xin @ W_hat.T - ref) / np.linalg.norm(ref)
print("RTN int4 output error:", round(float(out_err(q4_group(W), X)), 4))
for alpha in (0.25, 0.5):
    s = np.abs(X).mean(0) ** alpha; s = s / s.mean()              # AWQ-style per-input-channel scale
    W_hat = q4_group(W * s) / s                                    # quantize scaled weights, fold 1/s back
    print(f"activation-aware (alpha={alpha}) error:", round(float(out_err(W_hat, X)), 4))
```

Scaling the salient channels lowers the error that actually reaches the output. Real AWQ grid-searches alpha per
layer on calibration data.

## GPTQ implemented: error feedback through the inverse Hessian

For one linear layer the objective is the output error `|| X W^T - X Q^T ||^2`, which for each output row w is
the quadratic form `(w - q) H (w - q)^T` with `H = X^T X` (the same H for every row). GPTQ walks the input columns
left to right. At column j it rounds the whole column to the grid, then spreads the rounding error onto the
columns it has not quantized yet, in the direction that cancels it best:

```text
err_j      = (w_j - q_j) / Hinv[j, j]
w_{j+1:}  -= err_j * Hinv[j, j+1:]                 # compensate on the remaining columns
Hinv      <- Hinv - Hinv[:, j] Hinv[j, :] / Hinv[j, j]   # remove column j (Schur complement)
```

This is Optimal Brain Quantization with one change that made it scale: every row uses the **same column order**,
so the inverse-Hessian updates are shared by all rows. The real implementation also adds dampening
(`H += 0.01 * mean(diag H) * I`), takes a Cholesky factor of `H^-1` once instead of updating the inverse, and
applies updates lazily in blocks of 128 columns for GPU efficiency. The cell below keeps the dampening and skips
the other two, which change speed and numerical robustness but not the result. `desc_act` / "act-order" in GPTQ tooling means processing columns in decreasing
`diag(H)` order, which quantizes the most important columns first.

```python run
import numpy as np
rng = np.random.default_rng(0)
d_in, d_out, n = 64, 32, 256
W = rng.normal(0, 0.02, (d_out, d_in))
mix = rng.normal(size=(d_in, d_in)) / np.sqrt(d_in)
X = rng.normal(size=(n, d_in)) @ (np.eye(d_in) + 0.9 * mix)          # correlated input features
scale = np.abs(W).max(1, keepdims=True) / 7                          # per-output-row int4 scale
def q(w): return np.clip(np.round(w / scale[:, 0] if w.ndim == 1 else w / scale), -8, 7) * (scale[:, 0] if w.ndim == 1 else scale)
def out_err(Wq): return np.linalg.norm(X @ Wq.T - X @ W.T) / np.linalg.norm(X @ W.T)
def gptq(W, X, damp=0.01):
    W = W.copy(); Q = np.zeros_like(W)
    H = X.T @ X; H += damp * np.mean(np.diag(H)) * np.eye(len(H))
    Hinv = np.linalg.inv(H)
    for j in range(W.shape[1]):
        Q[:, j] = q(W[:, j])
        err = (W[:, j] - Q[:, j]) / Hinv[j, j]
        W[:, j + 1:] -= np.outer(err, Hinv[j, j + 1:])                  # push the error onto later columns
        Hinv -= np.outer(Hinv[:, j], Hinv[j, :]) / Hinv[j, j]           # drop column j from the inverse Hessian
    return Q
Wr = q(W); Wg = gptq(W, X)
print("RTN  output error:", round(float(out_err(Wr)), 4), "| weight error:", round(float(np.linalg.norm(Wr - W) / np.linalg.norm(W)), 4))
print("GPTQ output error:", round(float(out_err(Wg)), 4), "| weight error:", round(float(np.linalg.norm(Wg - W) / np.linalg.norm(W)), 4))
print("GPTQ weights on the int4 grid:", bool(np.allclose(np.round(Wg / scale), Wg / scale)))
```

GPTQ's weights are *further* from the originals than round-to-nearest, yet its output error is lower: it does not
try to keep each weight close, it makes the rounding errors cancel on the inputs the layer actually sees. That is
the whole idea, and it is why GPTQ needs calibration data and RTN does not.

## Exercise: one GPTQ step by hand

Two input columns with `H = [[1, 0.5], [0.5, 1]]`, one output row `w = [0.4, 0.4]`, and a grid of whole numbers
(`np.round`). Print the GPTQ result, then the output loss `e H e^T` (2 dp) for round-to-nearest and for GPTQ,
where `e = w - q`.

```python exercise id=gptqstep
import numpy as np
H = np.array([[1.0, 0.5], [0.5, 1.0]]); w = np.array([0.4, 0.4])
# TODO: quantize column 0, push its error onto column 1 with Hinv, quantize column 1
q = np.round(w)
loss = lambda q: float((w - q) @ H @ (w - q))
print(q, round(loss(np.round(w)), 2), round(loss(q), 2))
```

```text expect id=gptqstep
[0. 1.] 0.48 0.28
```

```python solution id=gptqstep
import numpy as np
H = np.array([[1.0, 0.5], [0.5, 1.0]]); w = np.array([0.4, 0.4])
Hinv = np.linalg.inv(H); wc = w.copy(); q = np.zeros(2)
q[0] = np.round(wc[0])
err = (wc[0] - q[0]) / Hinv[0, 0]
wc[1] -= err * Hinv[0, 1]
q[1] = np.round(wc[1])
loss = lambda q: float((w - q) @ H @ (w - q))
print(q, round(loss(np.round(w)), 2), round(loss(q), 2))
```

By hand: `Hinv = [[4/3, -2/3], [-2/3, 4/3]]`. Column 0 rounds to 0 with error 0.4, so `err = 0.4 / (4/3) = 0.3`
and column 1 becomes `0.4 - 0.3 x (-2/3) = 0.6`, which rounds to 1. Round-to-nearest gives `e = (0.4, 0.4)`, loss
`0.16 + 0.16 + 2 x 0.5 x 0.16 = 0.48`; GPTQ gives `e = (0.4, -0.6)`, loss `0.16 + 0.36 - 2 x 0.5 x 0.24 = 0.28`.
The positively correlated inputs let an over-rounded column 1 cancel the under-rounded column 0.

## Formats and tools (static)

| Tool / format | What it is | Typical use |
|---|---|---|
| bitsandbytes | LLM.int8() and 4-bit NF4/FP4, quantize on load | QLoRA fine-tuning, quick experiments |
| GPTQ (GPTQModel, formerly AutoGPTQ) | 2/3/4/8-bit weight-only PTQ with calibration | GPU serving (vLLM, TGI, ExLlama kernels) |
| AWQ (AutoAWQ, llm-compressor) | 4-bit weight-only, activation-aware | GPU serving, fast Marlin kernels in vLLM |
| GGUF (llama.cpp) | single-file format with many quant types: Q8_0, Q4_K_M, Q5_K_M, IQ4_XS... ("K-quants" use super-blocks with nested scales) | CPU, Apple Silicon, Ollama, LM Studio |
| FP8 (E4M3) W8A8 | per-tensor or per-channel scales, native on Hopper/Blackwell | high-throughput datacenter serving |
| MLX | Apple's array framework with 4/8-bit quantization | Mac local inference |

```python
# bitsandbytes 4-bit load (Transformers)
from transformers import AutoModelForCausalLM, BitsAndBytesConfig
bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                         bnb_4bit_compute_dtype=torch.bfloat16, bnb_4bit_use_double_quant=True)
model = AutoModelForCausalLM.from_pretrained("meta-llama/Llama-3.1-8B", quantization_config=bnb)
# vLLM serving a pre-quantized AWQ checkpoint
#   vllm serve <org>/<model>-AWQ --quantization awq
# llama.cpp
#   llama-quantize model-f16.gguf model-Q4_K_M.gguf Q4_K_M
#   llama-cli -m model-Q4_K_M.gguf -p "Hello"
```

Quality rule of thumb: 8-bit is nearly lossless; good 4-bit methods lose a little (often under 1 point on
benchmarks for large models); 3-bit and below degrade noticeably, and small models suffer more than large ones.
Always evaluate on *your* task, not just perplexity.

## Exercise: which channels are salient?

Given the mean absolute activation per input channel, return the indices of the top 1% channels (at least one) and
the AWQ scale for alpha = 0.5 normalised to mean 1 for those channels (3 dp).

```python exercise id=salient
import numpy as np
mean_abs = np.array([0.5, 12.0, 0.4, 0.6, 0.5, 9.0] + [0.5] * 194)
# TODO
top = []
scales = np.zeros(0)
print(top, np.round(scales, 3))
```

```text expect id=salient
[1, 5] [4.73  4.097]
```

```python solution id=salient
import numpy as np
mean_abs = np.array([0.5, 12.0, 0.4, 0.6, 0.5, 9.0] + [0.5] * 194)
k = max(1, int(len(mean_abs) * 0.01))
top = sorted(np.argsort(-mean_abs)[:k].tolist())
s = mean_abs ** 0.5; s = s / s.mean()
scales = s[top]
print(top, np.round(scales, 3))
```

## Interview check

**Q: How does GPTQ differ from round-to-nearest?**
> GPTQ quantizes weights column by column and adjusts the remaining unquantized weights to compensate for each rounding error, using the inverse Hessian of the layer's output reconstruction loss on calibration data. It minimises output error rather than weight error.

**Q: What is AWQ's key insight?**
> Weight importance is determined by activation magnitude: channels multiplied by large activations dominate output error. Scaling those channels up before quantization (and inversely scaling activations) reduces their relative quantization error without mixed precision.

**Q: What is GGUF?**
> llama.cpp's single-file model format containing tensors and metadata (tokenizer, architecture), with many quantization types such as Q4_K_M and Q8_0, optimised for CPU and Apple Silicon inference and used by Ollama and LM Studio.

**Q: What is QLoRA?**
> Fine-tuning low-rank adapters in bf16 on top of a frozen base model stored in 4-bit NF4, with double quantization of the scales and paged optimizers, so a 65B model can be fine-tuned on a single 48 GB GPU.

**Q: You need to serve a 70B model on one 80 GB GPU. Options?**
> 4-bit weight-only (AWQ or GPTQ, about 35 to 40 GB) leaving room for KV cache, FP8 KV cache, GQA already in the model; or FP8 W8A8 (70 GB, too tight for cache) on two GPUs. Evaluate task quality after quantization and size the KV cache for your concurrency.
