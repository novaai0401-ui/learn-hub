---
title: llama.cpp, GGUF and quantization
description: What llama.cpp is, the GGUF file format, quantization types like Q8_0 and Q4_K_M, GPU offload, and a block quantizer in numpy.
minutes: 15
objectives:
  - Run a GGUF model with llama-cli, llama-server and llama-cpp-python
  - Explain block-wise quantization and read a quant name
  - Estimate memory and quality trade-offs for a quant choice
---

## Explain it like I'm 10

**What it is for:** llama.cpp is a fast program, written in C++, that runs language models on ordinary computers,
even without a big GPU. It reads models stored in the **GGUF** file format.

**Analogy for quantization:** describing the height of every child in a school. Writing each height to the
millimetre takes lots of digits. Instead, for each class you note the tallest height, then describe each child as a
whole number from -7 to 7 of "steps" of that scale. You lose a little accuracy but need far fewer digits.
**Quantization** does this to model weights: it stores each number in 4 or 8 bits instead of 16, in small groups
(**blocks**) that each have their own scale.

**Tiny example:** a 7-billion-parameter model is about 14 GB in 16-bit form and about 4 GB in 4-bit form, which fits
on a laptop.

## Running it

```bash
# build or download a release, then:
llama-cli -m qwen2.5-7b-instruct-q4_k_m.gguf -p "Explain GGUF in one line" -n 128 -ngl 99
llama-server -m qwen2.5-7b-instruct-q4_k_m.gguf -c 8192 -ngl 99 --port 8080   # OpenAI-compatible /v1/chat/completions
llama-cli -hf Qwen/Qwen2.5-7B-Instruct-GGUF:Q4_K_M                           # fetch straight from the Hub
# Newer builds also ship a single llama front-end: `llama cli -hf ...` / `llama serve -hf ...` (same tools)

# convert and quantize your own fine-tune
python convert_hf_to_gguf.py ./merged-model --outfile model-f16.gguf --outtype f16
llama-quantize model-f16.gguf model-q4_k_m.gguf Q4_K_M
```

```python
from llama_cpp import Llama                    # pip install llama-cpp-python
llm = Llama(model_path="model-q4_k_m.gguf", n_ctx=8192, n_gpu_layers=-1)
out = llm.create_chat_completion(messages=[{"role": "user", "content": "hi"}], max_tokens=64)
print(out["choices"][0]["message"]["content"])
```

* `-ngl` / `n_gpu_layers` sets how many layers to offload to the GPU (CUDA, Metal, Vulkan, ROCm). The rest run on CPU.
  Partial offload lets a model larger than VRAM run, more slowly.
* **GGUF** is a single file: a header with metadata (architecture, context length, tokenizer, chat template) plus
  tensors. It is memory-mapped, so loading is fast.
* llama.cpp supports **grammars** (GBNF) and JSON schemas for constrained output.

## Reading quant names

| Name | Bits per weight (about) | Notes |
|---|---|---|
| F16 / BF16 | 16 | unquantized reference |
| Q8_0 | 8.5 | blocks of 32, one fp16 scale each; near lossless |
| Q6_K | 6.6 | k-quant; very close to F16 |
| Q5_K_M | 5.7 | good quality/size balance |
| Q4_K_M | 4.8 | the usual default for local use |
| Q3_K / IQ2 / IQ3 | 2 to 3.5 | big quality drop; IQ types use importance-matrix calibration |

"K" quants use super-blocks with scales of their own; `_M`/`_S`/`_L` mix precision across tensors (for example
keeping some attention tensors at higher precision). Quality loss is measured as perplexity increase or KL divergence
against the F16 model.

## Runnable: Q8_0 and a 4-bit block quantizer

```python run
import numpy as np

def quantize(w, bits, block=32):
    qmax = 2 ** (bits - 1) - 1                     # 127 for 8-bit, 7 for 4-bit (symmetric)
    w = w.reshape(-1, block)
    scale = np.abs(w).max(axis=1, keepdims=True) / qmax
    scale[scale == 0] = 1.0
    q = np.clip(np.round(w / scale), -qmax, qmax).astype(np.int8)
    return q, scale.astype(np.float16)

def dequantize(q, scale):
    return (q.astype(np.float32) * scale.astype(np.float32)).ravel()

rng = np.random.default_rng(0)
w = rng.normal(0, 0.02, 4096).astype(np.float32)
w[7] = 0.5                                         # one outlier weight
for bits in (8, 4):
    q, s = quantize(w, bits)
    err = np.abs(dequantize(q, s) - w)
    bpw = bits + 16 / 32                           # each block also stores a 16-bit scale
    print(f"{bits}-bit: bits/weight {bpw}, mean abs err {err.mean():.6f}, err in outlier block {err[:32].mean():.6f}")
```

The outlier's block has a much larger scale, so the other 31 weights in it lose precision. That is why newer methods
use smaller blocks, importance weighting, or keep outlier channels at higher precision (as AWQ and SmoothQuant do on
GPUs).

## Exercise: will it fit?

Memory needed is roughly `params * bits_per_weight / 8` bytes for weights plus the **KV cache**:
`2 * layers * kv_heads * head_dim * context * 2 bytes` (keys and values in fp16). Write `fits(...)` that returns
`(weights_gb, kv_gb, fits)` with GB = 1e9 bytes rounded to 2 places, and print it for an 8B model at Q4_K_M
(4.8 bits), 32 layers, 8 KV heads, head_dim 128, 8192 context, on 8 GB of VRAM with 0.5 GB reserved.

```python exercise id=fit
def fits(params, bpw, layers, kv_heads, head_dim, ctx, vram_gb, reserve_gb=0.5):
    # TODO
    return None

print(fits(8e9, 4.8, 32, 8, 128, 8192, 8.0))
print(fits(8e9, 4.8, 32, 8, 128, 32768, 8.0))
```

```text expect id=fit
(4.8, 1.07, True)
(4.8, 4.29, False)
```

```python solution id=fit
def fits(params, bpw, layers, kv_heads, head_dim, ctx, vram_gb, reserve_gb=0.5):
    weights = params * bpw / 8 / 1e9
    kv = 2 * layers * kv_heads * head_dim * ctx * 2 / 1e9
    return (round(weights, 2), round(kv, 2), weights + kv + reserve_gb <= vram_gb)

print(fits(8e9, 4.8, 32, 8, 128, 8192, 8.0))
print(fits(8e9, 4.8, 32, 8, 128, 32768, 8.0))
```

By hand: 8e9 * 4.8 / 8 = 4.8 GB. KV: 2 * 32 * 8 * 128 * 8192 * 2 = 1,073,741,824 bytes, about 1.07 GB. At 32k
context the KV cache is four times larger, 4.29 GB, and no longer fits. Long context costs memory even with a small
model; llama.cpp can quantize the KV cache (`--cache-type-k q8_0`) to help.

## Exercise: quantize one Q8_0-style block

Write `q8_block(w)` that returns `(q, scale)` for one block: `scale = max(|w|) / 127`, `q = round(w / scale)` as int8
(numpy rounds halves to even). Print `q`, the scale rounded to 6 places, and the dequantized block rounded to 4.

```python exercise id=q8
import numpy as np

def q8_block(w):
    # TODO
    return np.zeros(len(w), dtype=np.int8), 1.0

q, s = q8_block([0.5, -0.25, 0.1, 0.0])
print(q.tolist(), round(s, 6))
print(np.round(q.astype(np.float64) * s, 4).tolist())
```

```text expect id=q8
[127, -64, 25, 0] 0.003937
[0.5, -0.252, 0.0984, 0.0]
```

```python solution id=q8
import numpy as np

def q8_block(w):
    w = np.asarray(w, dtype=np.float32)
    scale = float(np.abs(w).max()) / 127
    q = np.round(w / scale).astype(np.int8)
    return q, scale

q, s = q8_block([0.5, -0.25, 0.1, 0.0])
print(q.tolist(), round(s, 6))
print(np.round(q.astype(np.float64) * s, 4).tolist())
```

By hand: scale = 0.5 / 127 = 0.003937. -0.25 / scale = -63.5, which rounds to the even integer -64, so it
dequantizes to -0.252: a small error. 0.1 / scale = 25.4, so 25, giving 0.0984. The largest value is exact by
construction.

## Interview check

**Q: What is GGUF and why did it replace GGML files?**
> GGUF is llama.cpp's single-file format: a versioned header with key-value metadata (architecture, tokenizer, chat template, quantization) followed by tensors. Unlike the older GGML files, it is extensible without breaking readers, and one file carries everything needed to run.

**Q: Explain block quantization.**
> Weights are split into blocks (for example 32). Each block stores one scale (and sometimes a minimum) in higher precision, and each weight as a small integer. Dequantized weight = integer * scale. Small blocks limit the damage from outliers at the cost of more scale storage.

**Q: Q4_K_M or Q8_0?**
> Q8_0 is nearly lossless at about twice the size. Q4_K_M is the usual local default, with a small quality loss. Choose by memory budget, then check with an eval on your task, since perplexity differences do not always predict task quality.

**Q: Why is a quantized model sometimes slower on GPU than fp16?**
> Dequantization adds work. If kernels for that format are not optimized for your hardware, the extra arithmetic outweighs the memory bandwidth savings. Token generation is usually memory-bound, so quantization helps there, but prompt processing is compute-bound.

**Q: How would you serve a fine-tuned model locally?**
> Merge the LoRA adapter into the base weights, convert with `convert_hf_to_gguf.py`, quantize with `llama-quantize`, check quality against the fp16 version on an eval set, then serve with `llama-server` or package it for Ollama with a Modelfile `FROM ./model.gguf`.
