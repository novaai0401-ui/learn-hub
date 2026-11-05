---
title: RoPE and ALiBi
description: Rotary position embeddings implemented and proven relative, context extension by scaling RoPE, and ALiBi's linear attention biases.
minutes: 16
objectives:
  - Implement RoPE on queries and keys and verify scores depend only on relative position
  - Explain position interpolation, NTK-aware scaling and YaRN at a high level
  - Implement ALiBi biases and compare them with RoPE
---

## Explain it like I'm 10

Most modern models mark position with RoPE. Instead of adding a "seat number" note, it turns each token's arrows by an angle set by its position. When two tokens compare arrows, only the difference in their turning matters, so the model sees how far apart they are, not their absolute places.

Picture two kids on a merry-go-round. If one sits 3 seats behind, the angle between them stays the same however far the ride spins. RoPE uses that idea: "3 apart" looks the same at the start of a book or on page 100.

Tiny example: a word at position 2 comparing with a word at position 9 gets exactly the same score as the same words at 50 and 57.

To read longer texts than it trained on, slow the turning so big positions still use familiar angles.

ALiBi is a different trick: no turning at all, just a small penalty that grows with distance, so far-away tokens count a bit less.

Words to know:
- **RoPE (rotary position embedding)**: rotating queries and keys by an angle set by position.
- **Query and key**: the two lists of numbers attention compares to decide who looks at whom (next module).
- **Relative position**: how far apart two tokens are, rather than their exact seat numbers.
- **Position interpolation, NTK scaling, YaRN**: ways of rescaling the angles to stretch a model to longer texts.
- **ALiBi**: subtracting a distance-based penalty from attention scores, with a different slope per head.

## Rotary position embeddings (Su et al. 2021)

RoPE is used by Llama, Mistral, Qwen, Gemma, DeepSeek and most current open models. Instead of adding a vector,
it **rotates** each query and key by an angle proportional to its position. Split the head dimension into pairs
`(x0, x1), (x2, x3), ...`; pair i at position m rotates by angle `m * theta_i` with
`theta_i = base^(-2i/d)` (base 10000; Llama 3 uses 500000).

```text
[x'_2i  ]   [cos(m t_i)  -sin(m t_i)] [x_2i  ]
[x'_2i+1] = [sin(m t_i)   cos(m t_i)] [x_2i+1]
```

Key fact: for a rotation R, `(R_m q) . (R_n k) = q . R_(n-m) k`. The attention score depends only on the offset
`n - m`, not on absolute positions. Values are not rotated. Nothing is added to the residual stream.

```python run
import numpy as np
def rope(x, pos, base=10000.0):
    # x: (T, d) with d even; pairs are (0,1), (2,3), ... (the "interleaved" convention)
    d = x.shape[-1]
    theta = base ** (-np.arange(0, d, 2) / d)          # (d/2,)
    ang = pos[:, None] * theta[None, :]                  # (T, d/2)
    cos, sin = np.cos(ang), np.sin(ang)
    x0, x1 = x[:, 0::2], x[:, 1::2]
    out = np.empty_like(x)
    out[:, 0::2] = x0 * cos - x1 * sin
    out[:, 1::2] = x0 * sin + x1 * cos
    return out
rng = np.random.default_rng(0)
q = rng.normal(size=(1, 8)); k = rng.normal(size=(1, 8))
for m, n in [(0, 3), (10, 13), (100, 103), (5, 6)]:
    s = rope(q, np.array([m])) @ rope(k, np.array([n])).T
    print(f"q at {m:>3}, k at {n:>3}: score {float(s[0, 0]):.4f}")
print("norm preserved:", np.allclose(np.linalg.norm(rope(q, np.array([7]))), np.linalg.norm(q)))
```

Offsets of 3 give identical scores at positions 0, 10 and 100. Rotations preserve the norm.

> Implementation note: Hugging Face Llama uses the "rotate_half" convention, pairing dimension i with i + d/2
> instead of adjacent dimensions. It is the same math on a permuted layout, but weights trained in one layout
> are wrong in the other, a classic porting bug.

```python
# PyTorch rotate_half form (static)
def rotate_half(x):
    x1, x2 = x[..., : x.shape[-1] // 2], x[..., x.shape[-1] // 2 :]
    return torch.cat((-x2, x1), dim=-1)
q_embed = q * cos + rotate_half(q) * sin
k_embed = k * cos + rotate_half(k) * sin
```

## Extending context with RoPE

A model trained on 4k positions has never seen rotation angles beyond 4k x theta_i. Tricks:

* **Position interpolation** (Chen et al. 2023): divide positions by s (e.g. 32k / 4k = 8) so angles stay in the
  trained range, then fine-tune briefly. Squeezes high frequencies, losing local resolution.
* **NTK-aware scaling**: raise the base instead, stretching low frequencies more than high ones.
* **YaRN**: per-frequency interpolation plus an attention temperature; used for Llama/Qwen long-context variants.
  Llama 3.1 uses its own frequency-dependent RoPE scaling to reach 128k.

## ALiBi (Press et al. 2022)

ALiBi adds no embeddings at all. It adds a **linear penalty** to attention scores: `score(i, j) -= m_h * (i - j)`
with a fixed slope per head, a geometric sequence `m_h = 2^(-8h/H)`. Distant tokens are penalised more; heads
with small slopes look far, large slopes look locally. ALiBi extrapolated well beyond training length in the
paper and is used by BLOOM and MPT, though RoPE won in later models.

## Exercise: ALiBi bias matrix

Build ALiBi biases for H = 4 heads and T = 4 positions with causal masking: `bias[h, i, j] = -m_h * (i - j)` for
`j <= i`, else `-inf`. Slopes `m_h = 2 ** (-8 * (h + 1) / H)`. Print the slopes (4 dp) and head 0's matrix as
rounded values (print `-inf` entries as is).

```python exercise id=alibi
import numpy as np
H, T = 4, 4
# TODO: slopes and bias of shape (H, T, T)
slopes = np.zeros(H)
bias = np.zeros((H, T, T))
print(np.round(slopes, 4))
print(np.round(bias[0], 4))
```

```text expect id=alibi
[0.25   0.0625 0.0156 0.0039]
[[-0.    -inf  -inf  -inf]
 [-0.25 -0.    -inf  -inf]
 [-0.5  -0.25 -0.    -inf]
 [-0.75 -0.5  -0.25 -0.  ]]
```

```python solution id=alibi
import numpy as np
H, T = 4, 4
slopes = 2.0 ** (-8 * (np.arange(H) + 1) / H)
i = np.arange(T)[:, None]; j = np.arange(T)[None, :]
dist = (i - j).astype(float)
bias = -slopes[:, None, None] * dist[None]
bias = np.where(j <= i, bias, -np.inf)
print(np.round(slopes, 4))
print(np.round(bias[0], 4))
```

## Exercise: RoPE is relative

Using the `rope` function, show the score for (q at 2, k at 9) equals (q at 50, k at 57). Print both scores to 4
dp and whether they are close.

```python exercise id=roperel
import numpy as np
def rope(x, pos, base=10000.0):
    d = x.shape[-1]; theta = base ** (-np.arange(0, d, 2) / d)
    ang = pos[:, None] * theta[None, :]; cos, sin = np.cos(ang), np.sin(ang)
    out = np.empty_like(x); x0, x1 = x[:, 0::2], x[:, 1::2]
    out[:, 0::2] = x0 * cos - x1 * sin; out[:, 1::2] = x0 * sin + x1 * cos
    return out
q = np.array([[1.0, 0.5, -0.3, 0.2]]); k = np.array([[0.4, -1.0, 0.7, 0.1]])
# TODO
a = b = 0.0
print(f"{a:.4f} {b:.4f} {np.isclose(a, b)}")
```

```text expect id=roperel
0.5353 0.5353 True
```

```python solution id=roperel
import numpy as np
def rope(x, pos, base=10000.0):
    d = x.shape[-1]; theta = base ** (-np.arange(0, d, 2) / d)
    ang = pos[:, None] * theta[None, :]; cos, sin = np.cos(ang), np.sin(ang)
    out = np.empty_like(x); x0, x1 = x[:, 0::2], x[:, 1::2]
    out[:, 0::2] = x0 * cos - x1 * sin; out[:, 1::2] = x0 * sin + x1 * cos
    return out
q = np.array([[1.0, 0.5, -0.3, 0.2]]); k = np.array([[0.4, -1.0, 0.7, 0.1]])
a = float((rope(q, np.array([2])) @ rope(k, np.array([9])).T)[0, 0])
b = float((rope(q, np.array([50])) @ rope(k, np.array([57])).T)[0, 0])
print(f"{a:.4f} {b:.4f} {np.isclose(a, b)}")
```

## Interview check

**Q: Explain RoPE in two sentences.**
> Rotate each 2-D pair of query and key dimensions by an angle equal to position times a per-pair frequency. Because rotations compose, q_m . k_n depends only on n - m, giving relative position inside the dot product with no added parameters.

**Q: Why is RoPE applied to Q and K but not V?**
> Position only needs to affect who attends to whom, which is decided by the Q.K scores. Rotating V would mix positional phase into the content being averaged for no benefit.

**Q: How do you extend a RoPE model's context window?**
> Rescale the angles so long positions map into the trained range: linear position interpolation, NTK-aware base scaling, or YaRN (frequency-dependent interpolation plus temperature), usually followed by a short fine-tune on long documents.

**Q: How does ALiBi work and why does it extrapolate?**
> It adds a head-specific linear penalty proportional to query-key distance to attention scores and uses no position embeddings. Since the bias is a simple function of distance, it is defined for any length and degrades gracefully.

**Q: What is a common bug when porting RoPE weights?**
> Mixing the interleaved (adjacent pairs) and rotate_half (i with i + d/2) conventions. Both are valid but weights trained in one layout produce garbage in the other unless Q/K projections are permuted.
