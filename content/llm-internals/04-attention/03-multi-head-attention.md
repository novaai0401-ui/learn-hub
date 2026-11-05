---
title: Multi-head attention
description: Split the model width into heads, reshape and transpose correctly, project back, count FLOPs and parameters, and compare with PyTorch's scaled_dot_product_attention.
minutes: 15
objectives:
  - Implement batched multi-head causal self-attention in numpy
  - Get the reshape and transpose order right and verify against a per-head loop
  - Count attention parameters and FLOPs
---

## Explain it like I'm 10

One attention can only gather one kind of information at a time. Multi-head attention runs several small ones side by side, each looking for something different, then combines them.

Imagine a team of detectives reading the same sentence. One only watches the word just before. One looks for who the sentence is about. One matches opening and closing brackets. Their reports are stapled together and summarised. Splitting the work this way costs about the same as one big detective.

Tiny example: a model width of 8 split into 2 heads gives each head 4 numbers to work with. Both heads run at once, their outputs are joined back into 8 numbers, and a final mixing step blends them.

A common mistake is reshaping the numbers in the wrong order: the shapes still fit, but positions get scrambled and the model quietly learns worse.

Words to know:
- **Head**: one of the parallel attentions, working on a slice of the numbers.
- **Head size**: the model width divided by the number of heads.
- **Reshape / transpose**: rearranging a grid of numbers into a new layout without changing the values.
- **Output projection (Wo)**: the final mix that combines all heads' results.
- **FLOPs**: a count of arithmetic operations, used to measure compute cost.
- **Fused kernel**: one fast GPU routine that does several steps at once without storing the big middle results.
- **Induction head**: a pair of heads that spots a repeated pattern and copies what came next last time.

## Why several heads?

One softmax per position produces one weighted average: one "kind" of lookup. Multi-head attention runs H
attentions in parallel on lower-dimensional projections (head size `hd = d / H`), so one head can track the
previous token, another the subject of the sentence, another matching brackets. Outputs are concatenated and
mixed by an output projection `Wo`. Total cost is about the same as one full-width head.

```text
qkv = x @ Wqkv                     (B, T, 3d)          one fused matmul
q, k, v -> (B, T, H, hd) -> transpose -> (B, H, T, hd)
att = softmax(q @ k^T / sqrt(hd) + mask)  (B, H, T, T)
y = att @ v                         (B, H, T, hd) -> transpose -> (B, T, H, hd) -> reshape (B, T, d)
out = y @ Wo                        (B, T, d)
```

```python run
import numpy as np
def mha(x, Wqkv, Wo, H):
    B, T, d = x.shape; hd = d // H
    q, k, v = np.split(x @ Wqkv, 3, axis=-1)
    q, k, v = [z.reshape(B, T, H, hd).transpose(0, 2, 1, 3) for z in (q, k, v)]
    s = q @ k.transpose(0, 1, 3, 2) / np.sqrt(hd)
    s = np.where(np.tril(np.ones((T, T), bool)), s, -np.inf)
    a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True)
    y = (a @ v).transpose(0, 2, 1, 3).reshape(B, T, d)
    return y @ Wo, a

rng = np.random.default_rng(0)
B, T, d, H = 2, 5, 8, 2
x = rng.normal(size=(B, T, d)); Wqkv = rng.normal(size=(d, 3 * d)) * 0.3; Wo = rng.normal(size=(d, d)) * 0.3
out, att = mha(x, Wqkv, Wo, H)

# reference: explicit loop over heads, no reshapes
hd = d // H; Wq, Wk, Wv = np.split(Wqkv, 3, axis=1); heads = []
for h in range(H):
    sl = slice(h * hd, (h + 1) * hd)
    q, k, v = x @ Wq[:, sl], x @ Wk[:, sl], x @ Wv[:, sl]
    s = q @ k.transpose(0, 2, 1) / np.sqrt(hd)
    s = np.where(np.tril(np.ones((T, T), bool)), s, -np.inf)
    a = np.exp(s - s.max(-1, keepdims=True)); a /= a.sum(-1, keepdims=True)
    heads.append(a @ v)
ref = np.concatenate(heads, -1) @ Wo
print("matches per-head loop:", np.allclose(out, ref))
print("attention shape:", att.shape, "| head 0, batch 0, last row:", np.round(att[0, 0, -1], 3))
```

A classic bug is `reshape(B, H, T, hd)` directly instead of `reshape(B, T, H, hd).transpose(0, 2, 1, 3)`: the
shapes match, the numbers are scrambled across positions, and the model still trains, just badly.

## PyTorch (static)

```python
import torch, torch.nn.functional as F
q, k, v = qkv.split(d, dim=2)
q = q.view(B, T, H, hd).transpose(1, 2)               # (B, H, T, hd)
k = k.view(B, T, H, hd).transpose(1, 2)
v = v.view(B, T, H, hd).transpose(1, 2)
y = F.scaled_dot_product_attention(q, k, v, is_causal=True)   # fused; FlashAttention kernel when possible
y = y.transpose(1, 2).contiguous().view(B, T, d)
out = self.c_proj(y)
```

## Cost

* Parameters: `Wqkv` is d x 3d and `Wo` is d x d: **4 d^2** (plus biases if any). Independent of H.
* FLOPs per token (forward, 2 per multiply-add): projections 2 x 4d^2 = 8d^2, scores and weighted sum
  2 x 2 x T x d = 4Td. The T-dependent part is what makes long context expensive.

## Exercise: attention parameter and FLOP count

For d = 4096, H = 32, T = 8192, print: attention parameters per layer (4d^2), the projection FLOPs per token
(8d^2) and the score/mix FLOPs per token (4Td), as integers, then the ratio of the latter to the former (3 dp).

```python exercise id=attncost
d, H, T = 4096, 32, 8192
# TODO
print(0, 0, 0, 0.0)
```

```text expect id=attncost
67108864 134217728 134217728 1.0
```

```python solution id=attncost
d, H, T = 4096, 32, 8192
params = 4 * d * d
proj = 8 * d * d
mix = 4 * T * d
print(params, proj, mix, round(mix / proj, 3))
```

At T = 8192 = 2d, the quadratic part equals the projections (ratio T / 2d = 1.0). Past that, attention scores
dominate the attention block.

## Interview check

**Q: Why multiple heads instead of one big head?**
> Each head has its own softmax, so it can attend to a different position for a different reason; one head can only produce one weighted average per position. Splitting d into H heads keeps parameters and FLOPs about the same.

**Q: Does the number of heads change the parameter count?**
> No. Q, K, V and output projections are d x d each (4d^2 total) whatever H is; heads just partition the dimension. Head count changes the T x T score memory (H score matrices) and what the model can represent.

**Q: Write the shape sequence for multi-head attention.**
> (B,T,d) -> qkv (B,T,3d) -> split -> each (B,T,H,hd) -> transpose (B,H,T,hd) -> scores (B,H,T,T) -> softmax -> times V (B,H,T,hd) -> transpose (B,T,H,hd) -> reshape (B,T,d) -> Wo.

**Q: What does F.scaled_dot_product_attention give you over the manual version?**
> A fused kernel (FlashAttention or memory-efficient backend) that never materialises the T x T matrix in HBM, built-in causal masking with is_causal, dropout, and big speed and memory savings at long T.

**Q: What are induction heads?**
> A two-head circuit found by Anthropic's interpretability work: a previous-token head plus a head that finds earlier occurrences of the current token and copies what followed. It implements in-context pattern completion ("A B ... A -> B") and appears suddenly during training.
