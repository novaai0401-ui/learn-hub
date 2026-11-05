---
title: Whiteboard rounds, attention and KV-cache sizing
description: The classic live-coding prompt "implement causal multi-head attention", the follow-ups interviewers ask, and the KV-cache and memory-bound back-of-envelope calculations done out loud.
minutes: 25
objectives:
  - Implement causal multi-head self-attention from memory, correctly, in under 15 minutes
  - Extend it with a KV cache and GQA when asked
  - Do KV-cache, latency-floor and throughput calculations on the spot
---

## Explain it like I'm 10

In many interviews you are asked to write multi-head causal attention from memory, live, and then answer follow-ups like "add a KV cache" or "how much memory does serving this model need?" This lesson is a rehearsal for exactly that.

It is like a cooking show challenge: you must make a classic dish from memory while explaining each step out loud, then the judges ask you to adapt it for more guests.

The key is a checklist you say as you go: one combined projection, split into queries, keys and values; reshape into heads in the right order; scores divided by the square root of head size; hide the future before softmax; subtract the biggest score for safety; combine, reshape back and project.

For the sizing questions, do the maths aloud in small steps: memory for weights, memory for the cache per token, times tokens, times users.

Tiny example: if each token's cache takes 320 KB and 64 users each have 8,192 tokens, that is about 524,000 tokens, or roughly 160 GB of cache, more than the 140 GB of weights.

Words to know:
- **Whiteboard round**: an interview where you write code or maths live.
- **Causal multi-head self-attention**: attention with several heads where tokens only see the past.
- **KV cache**: stored keys and values from earlier tokens.
- **GQA**: grouped-query attention, where groups of heads share keys and values.
- **Latency floor**: the fastest possible time per token, set by how fast memory can be read.

## How the round goes

"Implement multi-head causal self-attention in numpy (or PyTorch). Input x of shape (B, T, d)." Say the shapes out
loud before writing code; interviewers grade the reshape/transpose, the mask, the scaling and numerically stable
softmax. Then expect: *What is the complexity? Add a KV cache. Make it GQA. What breaks at T = 100k?*

Checklist to say while coding:

1. One fused projection to 3d, split into q, k, v.
2. `(B, T, d) -> (B, T, H, hd) -> transpose(0, 2, 1, 3)`, never a direct reshape to (B, H, T, hd).
3. Scores `q @ k^T / sqrt(hd)`, shape (B, H, T, T).
4. Causal mask applied **before** softmax with a large negative value.
5. Subtract the row max before exp.
6. `(att @ v)` then transpose back and reshape to (B, T, d), then Wo.

## Exercise: implement it

Fill in `causal_mha`. The check compares your output with a reference implementation on random inputs and prints
whether they match and the output shape.

```python exercise id=whiteboard
import numpy as np
def causal_mha(x, Wqkv, Wo, H):
    B, T, d = x.shape
    # TODO: implement causal multi-head self-attention
    return np.zeros((B, T, d))

def reference(x, Wqkv, Wo, H):
    B, T, d = x.shape; hd = d // H; Wq, Wk, Wv = np.split(Wqkv, 3, axis=1); outs = []
    for h in range(H):
        sl = slice(h * hd, (h + 1) * hd)
        q, k, v = x @ Wq[:, sl], x @ Wk[:, sl], x @ Wv[:, sl]
        s = q @ k.transpose(0, 2, 1) / np.sqrt(hd) + np.triu(np.full((T, T), -1e9), 1)
        a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True); outs.append(a @ v)
    return np.concatenate(outs, -1) @ Wo
rng = np.random.default_rng(0)
x = rng.normal(size=(2, 6, 12)); Wqkv = rng.normal(size=(12, 36)) * 0.3; Wo = rng.normal(size=(12, 12)) * 0.3
out = causal_mha(x, Wqkv, Wo, H=3)
print(np.allclose(out, reference(x, Wqkv, Wo, 3)), out.shape)
```

```text expect id=whiteboard
True (2, 6, 12)
```

```python solution id=whiteboard
import numpy as np
def causal_mha(x, Wqkv, Wo, H):
    B, T, d = x.shape; hd = d // H
    q, k, v = np.split(x @ Wqkv, 3, axis=-1)
    q, k, v = [z.reshape(B, T, H, hd).transpose(0, 2, 1, 3) for z in (q, k, v)]
    s = q @ k.transpose(0, 1, 3, 2) / np.sqrt(hd)
    s = np.where(np.tril(np.ones((T, T), bool)), s, -1e9)
    a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True)
    return (a @ v).transpose(0, 2, 1, 3).reshape(B, T, d) @ Wo

def reference(x, Wqkv, Wo, H):
    B, T, d = x.shape; hd = d // H; Wq, Wk, Wv = np.split(Wqkv, 3, axis=1); outs = []
    for h in range(H):
        sl = slice(h * hd, (h + 1) * hd)
        q, k, v = x @ Wq[:, sl], x @ Wk[:, sl], x @ Wv[:, sl]
        s = q @ k.transpose(0, 2, 1) / np.sqrt(hd) + np.triu(np.full((T, T), -1e9), 1)
        a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True); outs.append(a @ v)
    return np.concatenate(outs, -1) @ Wo
rng = np.random.default_rng(0)
x = rng.normal(size=(2, 6, 12)); Wqkv = rng.normal(size=(12, 36)) * 0.3; Wo = rng.normal(size=(12, 12)) * 0.3
out = causal_mha(x, Wqkv, Wo, H=3)
print(np.allclose(out, reference(x, Wqkv, Wo, 3)), out.shape)
```

The PyTorch version you should be able to write just as fast:

```python
class CausalSelfAttention(nn.Module):
    def __init__(self, d, H):
        super().__init__(); self.H = H
        self.qkv = nn.Linear(d, 3 * d, bias=False); self.proj = nn.Linear(d, d, bias=False)
    def forward(self, x):
        B, T, d = x.shape
        q, k, v = self.qkv(x).split(d, dim=2)
        q, k, v = (t.view(B, T, self.H, d // self.H).transpose(1, 2) for t in (q, k, v))
        y = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        return self.proj(y.transpose(1, 2).contiguous().view(B, T, d))
```

## Follow-up: decode one token with a cache

The interviewer now says: "Generation is slow. Add a KV cache." Your function receives the new token's x (1 row),
the cached K and V (H, t, hd), returns the output row and the updated cache. No mask is needed.

```python run
import numpy as np
def decode_step(x_new, Wqkv, Wo, H, cache_k, cache_v):
    d = x_new.shape[-1]; hd = d // H
    q, k, v = [z.reshape(H, 1, hd) for z in np.split(x_new @ Wqkv, 3, axis=-1)]
    cache_k = np.concatenate([cache_k, k], 1); cache_v = np.concatenate([cache_v, v], 1)
    s = q @ cache_k.transpose(0, 2, 1) / np.sqrt(hd)                 # (H, 1, t+1), all in the past
    a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True)
    return (a @ cache_v).transpose(1, 0, 2).reshape(1, d) @ Wo, cache_k, cache_v
rng = np.random.default_rng(0)
d, H, T = 12, 3, 6
x = rng.normal(size=(T, d)); Wqkv = rng.normal(size=(d, 3 * d)) * 0.3; Wo = rng.normal(size=(d, d)) * 0.3
ck = np.zeros((H, 0, d // H)); cv = np.zeros((H, 0, d // H)); rows = []
for t in range(T):
    y, ck, cv = decode_step(x[t:t + 1], Wqkv, Wo, H, ck, cv); rows.append(y)
# compare with full causal attention over all T tokens
hd = d // H; q, k, v = [z.reshape(T, H, hd).transpose(1, 0, 2) for z in np.split(x @ Wqkv, 3, -1)]
s = q @ k.transpose(0, 2, 1) / np.sqrt(hd) + np.triu(np.full((T, T), -1e9), 1)
a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True)
full = (a @ v).transpose(1, 0, 2).reshape(T, d) @ Wo
print("incremental == full:", np.allclose(np.concatenate(rows), full), "| cache shape:", ck.shape)
```

## The calculations, out loud

**"How much memory does serving Llama 3 70B to 64 users at 8k context need?"**
Weights: 70e9 x 2 bytes = 140 GB in bf16. KV per token: 2 x 80 layers x 8 KV heads x 128 x 2 bytes = 320 KiB.
Tokens: 64 x 8192 = 524k, so 160 GiB of cache. Total about 312 GB: four 80 GB GPUs at minimum with tensor
parallelism, more for headroom; or FP8 weights (70 GB) and FP8 KV (80 GiB) fit on two to three GPUs.

**"Why is inference memory-bound?"** At batch 1 each weight byte read produces about 1 FLOP; the H100 needs about
300 FLOPs per byte to keep its tensor cores busy, so it is more than 99% idle on compute. Latency floor =
bytes / bandwidth.

## Exercise: the sizing question

For the 70B scenario above (80 layers, 8 KV heads, head_dim 128, bf16), print the KV KiB per token, the cache in
GiB for 64 users at 8,192 tokens, the weights in GB (1e9), and the minimum number of 80 GB GPUs for weights plus
cache (convert GiB to bytes; ignore activations).

```python exercise id=sizing70
import math
# TODO
print(0, 0.0, 0.0, 0)
```

```text expect id=sizing70
320 160.0 140.0 4
```

```python solution id=sizing70
import math
per_tok = 2 * 80 * 8 * 128 * 2
cache = per_tok * 64 * 8192
weights = 70e9 * 2
gpus = math.ceil((cache + weights) / 80e9)
print(per_tok // 1024, round(cache / 1024 ** 3, 1), round(weights / 1e9, 1), gpus)
```

## Interview check

**Q: Your attention output has the right shape but the model trains badly. What do you check?**
> The reshape order (must be (B,T,H,hd) then transpose, not a direct reshape to (B,H,T,hd)), mask applied before softmax and in the right direction (triu above the diagonal is the future), scaling by sqrt(head_dim) not sqrt(d), softmax over the last axis, and the transpose back before merging heads.

**Q: How does the decode step differ from the full forward?**
> One query row per head attends over all cached keys; no mask because the cache holds only past positions; new K and V are appended; cost O(t d) for attention plus O(d^2) projections instead of a full T-length forward.

**Q: Turn your MHA into GQA.**
> Project K and V to n_kv heads (d x n_kv*hd) instead of H heads, then repeat each KV head H / n_kv times (or index query head h to KV head h // group) before the score computation; the cache stores only n_kv heads.

**Q: What breaks at T = 100k?**
> The (B, H, T, T) score tensor: 100k^2 x 2 bytes x H is tens of GB per layer. Use a fused FlashAttention kernel, plus position scaling for RoPE, GQA or KV quantization for the cache, and possibly context parallelism.

**Q: What is the latency floor for a 7B model at batch 1 on one H100?**
> About 14 GB / 3.35 TB/s = 4.2 ms per token (about 240 tokens/s) for bf16 weights, before counting KV reads and kernel overhead; int4 weights cut it to about 1 ms.
