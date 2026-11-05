---
title: KV-cache sizing, memory-bound decoding, MQA and GQA
description: Calculate KV-cache memory for real models, use the roofline to show why decoding is memory-bandwidth bound, and see how multi-query and grouped-query attention shrink the cache.
minutes: 18
objectives:
  - Size the KV cache for any model, context length and batch
  - Explain arithmetic intensity and why batch-1 decode is memory-bound
  - Implement grouped-query attention and compute its cache saving
---

## Explain it like I'm 10

The KV cache can get huge: for big models and long chats it can take more memory than the model itself. This lesson shows how to work out its size, why generating text is slowed by memory rather than by maths, and how newer designs shrink the cache.

Why memory is the bottleneck: for every single new token, the chip must read every weight from memory. Picture a super-fast chef who must walk to a far-away pantry for every ingredient of every dish. The chef's speed hardly matters; the walking does. Cooking for 32 people per trip is nearly as quick as for one, which is why serving many users together (batching) is so effective.

Shrinking the cache:
- **MQA**: all heads share one set of keys and values.
- **GQA**: small groups of heads share, a middle ground.
- **MLA**: store one small compressed summary per token and rebuild keys and values from it.

Tiny example: a model whose cache uses 128 KB per token, serving 16 chats of 8,192 tokens, needs about 16 GB just for the cache.

Words to know:
- **HBM / memory bandwidth**: the chip's main memory, and how fast it can be read.
- **Arithmetic intensity**: maths operations done per byte read.
- **Memory-bound / compute-bound**: limited by reading data versus by doing maths.
- **Roofline**: a picture showing which limit applies at a given intensity.
- **Latent**: a small compressed set of numbers standing for something bigger.
- **Weight absorption**: merging two weight grids so the full keys never need rebuilding.

## The sizing formula

```text
KV bytes = 2 x n_layers x n_kv_heads x head_dim x bytes_per_elem x seq_len x batch
```

The 2 is K and V. `n_kv_heads` equals the number of attention heads for classic multi-head attention, 1 for MQA,
and a small number (often 8) for GQA.

```python run
def kv_bytes(layers, kv_heads, head_dim, seq, batch=1, bytes_per=2):
    return 2 * layers * kv_heads * head_dim * bytes_per * seq * batch
GiB = 1024 ** 3
models = {  # layers, attention heads, kv heads, head_dim
    "Llama 2 7B (MHA)": (32, 32, 32, 128),
    "Llama 3 8B (GQA)": (32, 32, 8, 128),
    "Llama 3 70B (GQA)": (80, 64, 8, 128),
}
for name, (Lr, Hq, Hkv, hd) in models.items():
    per_tok = kv_bytes(Lr, Hkv, hd, 1)
    print(f"{name:18}: {per_tok / 1024:6.0f} KiB/token | 8k ctx: {kv_bytes(Lr, Hkv, hd, 8192) / GiB:5.2f} GiB"
          f" | 128k ctx: {kv_bytes(Lr, Hkv, hd, 131072) / GiB:6.2f} GiB")
```

A 70B model in bf16 is 140 GB of weights; one 128k-token conversation adds 40 GiB of cache, and a batch of 32
users at 8k context adds another 80 GiB. Cache, not weights, decides how many users fit on a GPU.

## Why decode is memory-bound

Each decode step must read **every weight** from HBM (and the whole KV cache) to produce one token per sequence.
For a matmul of a (B x d) activation by a (d x d) weight:

```text
FLOPs = 2 B d^2       bytes read ~ 2 d^2 (bf16 weights)       arithmetic intensity ~ B FLOPs/byte
```

An H100 SXM does about 989 dense bf16 TFLOP/s and reads HBM at about 3.35 TB/s, so it needs roughly
989e12 / 3.35e12 = 295 FLOPs per byte to be compute-bound (the roofline "ridge point"). At batch 1, intensity is
about 1: the GPU's math units are idle 99% of the time waiting for memory. Consequences:

* **Batch-1 latency floor** = bytes to read / bandwidth. A 7B bf16 model (14 GB) on 3.35 TB/s: at least 4.2 ms
  per token, at most about 240 tokens/s, no matter how many FLOPs you have.
* **Batching is nearly free** until the ridge point: 32 sequences read the same weights once per step.
* **Quantization speeds up decode** mainly by reading fewer bytes (int4 weights are a quarter of bf16).
* **Prefill is compute-bound**: a 2,000-token prompt gives intensity ~2,000 per weight read.
* Speculative decoding (module 11) uses idle compute to verify several tokens per weight read.

## MQA and GQA

**Multi-query attention** (Shazeer 2019): all query heads share **one** K and one V head. Cache shrinks by the
head count (32x), with some quality loss. **Grouped-query attention** (Ainslie et al. 2023): G groups of query heads
share a K/V head each, e.g. 64 query heads and 8 KV heads in Llama 3 70B (8x smaller cache) with quality close to
MHA. Existing MHA checkpoints can be "uptrained" into GQA by mean-pooling K/V heads. DeepSeek-V2/V3 go further
with **multi-head latent attention (MLA)**, caching a compressed latent instead of K and V (implemented below).

```python run
import numpy as np
rng = np.random.default_rng(0)
T, Hq, Hkv, hd = 5, 4, 2, 3
q = rng.normal(size=(Hq, T, hd)); k = rng.normal(size=(Hkv, T, hd)); v = rng.normal(size=(Hkv, T, hd))
group = Hq // Hkv
k_rep = np.repeat(k, group, axis=0); v_rep = np.repeat(v, group, axis=0)  # query head h uses kv head h // group
s = q @ k_rep.transpose(0, 2, 1) / np.sqrt(hd)
s = np.where(np.tril(np.ones((T, T), bool)), s, -np.inf)
w = np.exp(s - s.max(-1, keepdims=True)); w /= w.sum(-1, keepdims=True)
out = w @ v_rep
print("out", out.shape, "| cached K+V floats:", k.size + v.size, "vs MHA:", 2 * Hq * T * hd)
print("heads 0 and 1 share keys:", np.allclose(k_rep[0], k_rep[1]), "| heads 1 and 2 do not:", not np.allclose(k_rep[1], k_rep[2]))
```

```python
# PyTorch / HF Llama: repeat_kv expands KV heads before attention (or the kernel handles groups natively)
def repeat_kv(x, n_rep):                    # (B, Hkv, T, hd) -> (B, Hkv*n_rep, T, hd)
    B, Hkv, T, hd = x.shape
    return x[:, :, None].expand(B, Hkv, n_rep, T, hd).reshape(B, Hkv * n_rep, T, hd)
F.scaled_dot_product_attention(q, k, v, is_causal=True, enable_gqa=True)   # PyTorch 2.5+
```

## Multi-head latent attention (MLA), implemented

GQA saves memory by making heads *share* K and V. MLA (DeepSeek-V2, 2024; also DeepSeek-V3 and R1) keeps every
head distinct but caches a single low-rank **latent** per token and rebuilds K and V from it:

```text
c_t   = x_t W_dkv                 # (d_c,)  the only thing cached (plus a small RoPE key, below)
K_h   = c W_uk[h],  V_h = c W_uv[h]   # per-head up-projections
```

Materialising K and V at decode time would cost back the bandwidth you saved. The trick is **weight absorption**:
`q_h . (c W_uk[h]) = (q_h W_uk[h]^T) . c`, so fold `W_uk` into the query projection and score queries directly
against the cached latents; likewise `(w c) W_uv[h]` lets `W_uv` merge with the output projection. Attention then
reads only `d_c` numbers per cached token.

The snag is RoPE: a position-dependent rotation between `q` and `W_uk^T` stops the two matrices from merging. MLA
therefore uses **decoupled RoPE**: a separate small key slice (`qk_rope_head_dim` = 64 in DeepSeek-V3) carries
the rotary position and is cached alongside the latent, shared across heads, while the latent part carries no
position. The cell shows the absorption identity without RoPE.

```python run
import numpy as np
rng = np.random.default_rng(0)
T, d, H, hd, dc = 6, 32, 4, 8, 8                 # dc: latent width, much smaller than 2 * H * hd = 64
x = rng.normal(size=(T, d))
Wq = rng.normal(0, d ** -0.5, (H, d, hd))
Wdkv = rng.normal(0, d ** -0.5, (d, dc))         # down-projection: this output is what gets cached
Wuk = rng.normal(0, dc ** -0.5, (H, dc, hd))     # per-head up-projections for K and V
Wuv = rng.normal(0, dc ** -0.5, (H, dc, hd))
mask = np.triu(np.ones((T, T), bool), 1)
def softmax(s):
    s = np.where(mask, -np.inf, s); s = s - s.max(-1, keepdims=True); e = np.exp(s); return e / e.sum(-1, keepdims=True)
c = x @ Wdkv                                     # (T, dc)  <- the KV cache
# naive: rebuild full K and V for every head from the latent
naive = np.stack([softmax((x @ Wq[h]) @ (c @ Wuk[h]).T / np.sqrt(hd)) @ (c @ Wuv[h]) for h in range(H)])
# absorbed: fold W_uk into the query and W_uv into the output, never materialise K or V
absorbed = []
for h in range(H):
    q_lat = (x @ Wq[h]) @ Wuk[h].T               # (T, dc): query expressed in latent space
    w = softmax(q_lat @ c.T / np.sqrt(hd))
    absorbed.append((w @ c) @ Wuv[h])            # attend over latents, then up-project once
print("absorbed == naive:", bool(np.allclose(naive, np.stack(absorbed))))
print("cached floats per token  MHA:", 2 * H * hd, "| GQA (1 KV head):", 2 * hd, "| MLA latent:", dc)
```

DeepSeek-V3's `config.json` (checked on Hugging Face): 61 layers, 128 heads, `kv_lora_rank` (d_c) 512,
`qk_rope_head_dim` 64, `qk_nope_head_dim` 128, `v_head_dim` 128. Per token and layer it caches 512 + 64 = 576
numbers. Plain MHA with the same heads would cache 128 x (128 + 64) keys plus 128 x 128 values = 40,960 numbers.

## Exercise: DeepSeek-V3 KV per token

In bf16, print the MLA cache per token over all 61 layers in KiB (1 dp), the MHA-equivalent cache in KiB (int), and
the ratio (1 dp).

```python exercise id=mla
layers, heads, dc, rope, nope, vdim, b = 61, 128, 512, 64, 128, 128, 2
# TODO
mla = mha = 0
print(round(mla / 1024, 1), int(mha / 1024), round(mha / mla, 1))
```

```text expect id=mla
68.6 4880 71.1
```

```python solution id=mla
layers, heads, dc, rope, nope, vdim, b = 61, 128, 512, 64, 128, 128, 2
mla = (dc + rope) * layers * b
mha = heads * ((nope + rope) + vdim) * layers * b
print(round(mla / 1024, 1), int(mha / 1024), round(mha / mla, 1))
```

By hand: 576 x 61 x 2 = 70,272 bytes = 68.6 KiB per token, versus 40,960 x 61 x 2 = 4,997,120 bytes = 4,880 KiB,
about 71x smaller. For comparison, Llama 3 70B with GQA caches 320 KiB per token. That is how a 671B-parameter model
can serve long contexts at high batch.

## Exercise: size a deployment

Llama 3 8B (32 layers, 8 KV heads, head_dim 128) serves a batch of 16 sequences at 8,192 tokens in bf16. Print the
KV cache in GiB (2 dp), the same with full MHA (32 KV heads), and the cache with an fp8 KV cache (1 byte) and GQA.

```python exercise id=sizing
GiB = 1024 ** 3
# TODO
gqa = mha = fp8 = 0.0
print(f"{gqa:.2f} {mha:.2f} {fp8:.2f}")
```

```text expect id=sizing
16.00 64.00 8.00
```

```python solution id=sizing
GiB = 1024 ** 3
def kv(layers, kv_heads, hd, seq, batch, b):
    return 2 * layers * kv_heads * hd * b * seq * batch
gqa = kv(32, 8, 128, 8192, 16, 2) / GiB
mha = kv(32, 32, 128, 8192, 16, 2) / GiB
fp8 = kv(32, 8, 128, 8192, 16, 1) / GiB
print(f"{gqa:.2f} {mha:.2f} {fp8:.2f}")
```

By hand: 2 x 32 x 8 x 128 x 2 bytes = 128 KiB per token; x 131,072 tokens = 16 GiB.

## Exercise: decode latency floor

A 70B model is served in bf16 across GPUs with total bandwidth 8 x 3.35 TB/s (perfect tensor parallelism). Ignore
the KV cache. Print the minimum ms per token at batch 1 (2 dp), the max tokens/s (1 dp), and the same ms with int4
weights (0.5 bytes per parameter).

```python exercise id=floor
N = 70e9; bw = 8 * 3.35e12
# TODO
print(0.0, 0.0, 0.0)
```

```text expect id=floor
5.22 191.4 1.31
```

```python solution id=floor
N = 70e9; bw = 8 * 3.35e12
ms = N * 2 / bw * 1000
ms4 = N * 0.5 / bw * 1000
print(round(ms, 2), round(1000 / ms, 1), round(ms4, 2))
```

## Interview check

**Q: Calculate the KV cache for Llama 2 7B at 4,096 tokens.**
> 2 (K,V) x 32 layers x 32 heads x 128 dims x 2 bytes = 512 KiB per token; x 4,096 = 2 GiB per sequence. A batch of 16 needs 32 GiB, more than the 13.5 GB of weights.

**Q: Why is LLM inference memory-bound?**
> During decode each step produces one token per sequence but must stream all weights and the KV cache from HBM. Arithmetic intensity is about the batch size in FLOPs per byte, far below a GPU's ridge point (~300 for H100), so bandwidth, not FLOPs, sets latency.

**Q: How do you make decode faster?**
> Read fewer bytes (weight and KV quantization, GQA/MQA/MLA), reuse each read for more tokens (larger batches, continuous batching, speculative decoding), and use fused kernels; add tensor parallelism to aggregate bandwidth.

**Q: MHA vs MQA vs GQA?**
> MHA has separate K/V per query head. MQA shares one K/V across all heads (smallest cache, some quality loss). GQA shares K/V within groups (e.g. 8 KV heads for 64 query heads), getting most of MQA's saving with near-MHA quality; it is the default in modern models.

**Q: Why is prefill compute-bound but decode memory-bound?**
> Prefill multiplies the weights by thousands of prompt tokens at once, so each weight byte is used thousands of times. Decode uses each weight once per sequence per step. Hence TTFT scales with prompt length and FLOPs, while per-token latency scales with model bytes over bandwidth.
