---
title: FlashAttention, sliding windows and long context
description: Implement the tiled online-softmax algorithm behind FlashAttention and check it matches exact attention, build sliding-window masks, and survey the techniques used for 128k to 1M-token contexts.
minutes: 18
objectives:
  - Implement online softmax and tiled attention without materialising the T x T matrix
  - Explain why FlashAttention is faster although it does the same FLOPs
  - Implement sliding-window attention and compute its receptive field
---

## Explain it like I'm 10

Long texts make attention costly: every token compares itself with every other, making an enormous score grid. Normally it is written to the chip's main memory and read back several times, and that data movement is the slow part.

**FlashAttention** works in small tiles inside the chip's tiny, super-fast memory and never writes the big grid out. The trick is a running total: take a few keys at a time, keep the best score so far and a running sum, and correct them when a bigger score appears. Same exact answer, faster, far less memory.

Analogy: totalling a long receipt. Instead of copying every line to a whiteboard first, you keep a running total in your head.

Other tricks:
- **Sliding window**: each token sees only the last few thousand tokens; information still travels further through layers.
- **Ring attention**: when one text is too big for one chip, chips pass key and value chunks around in a circle.

Tiny example: scores 1, 3, then 2 give a running max of 1, 3, 3; when it jumps to 3, the earlier sum is shrunk to the new scale.

Words to know:
- **SRAM vs HBM**: small fast on-chip memory versus large slow main memory.
- **Tiling**: splitting work into small blocks.
- **Online softmax**: softmax computed piecewise with running values.
- **Receptive field**: how far back information reaches.
- **Context parallelism**: splitting one long sequence across chips.
- **Lost in the middle**: models recall the start and end of long inputs better than the middle.

## The problem at long context

Standard attention materialises the score matrix S (T x T per head) in GPU HBM, reads it back for softmax, writes
the probabilities, reads them again for `P V`. At T = 32k that is 1 billion entries per head per layer: memory
O(T^2) and, worse, the kernel is limited by **HBM traffic**, not FLOPs.

## FlashAttention: tiling plus online softmax

FlashAttention (Dao et al. 2022; v2 2023; v3 for Hopper 2024) computes exact attention block by block in fast
on-chip SRAM. The trick is **online softmax**: you can process keys in chunks while keeping, per query, a running
max `m`, running denominator `l` and running output `o`. When a new chunk raises the max, rescale the old
accumulators by `exp(m_old - m_new)`.

```text
for each key/value block j:
    s = q k_j^T / sqrt(d)
    m_new = max(m, rowmax(s))
    p = exp(s - m_new)
    l = l * exp(m - m_new) + rowsum(p)
    o = o * exp(m - m_new) + p v_j
    m = m_new
out = o / l
```

Same FLOPs (slightly more), but S never touches HBM: memory is O(T) and wall-clock is 2 to 4x faster. The backward
pass recomputes S blockwise instead of storing it.

```python run
import numpy as np
rng = np.random.default_rng(0)
T, d, blk = 16, 8, 4
q, k, v = (rng.normal(size=(T, d)) for _ in range(3))
def exact(q, k, v):
    s = q @ k.T / np.sqrt(d); s = np.where(np.tril(np.ones((T, T), bool)), s, -np.inf)
    w = np.exp(s - s.max(1, keepdims=True)); return (w / w.sum(1, keepdims=True)) @ v
def flash(q, k, v):
    out = np.zeros_like(q)
    for i in range(0, T, blk):                                   # query block (stays in "SRAM")
        qi = q[i:i + blk]; m = np.full(len(qi), -np.inf); l = np.zeros(len(qi)); o = np.zeros_like(qi)
        for j in range(0, i + blk, blk):                         # causal: skip blocks entirely in the future
            s = qi @ k[j:j + blk].T / np.sqrt(d)
            rows = np.arange(i, i + blk)[:, None]; cols = np.arange(j, j + blk)[None, :]
            s = np.where(cols <= rows, s, -np.inf)
            m_new = np.maximum(m, s.max(1))
            p = np.exp(s - m_new[:, None])
            scale = np.exp(m - m_new)
            l = l * scale + p.sum(1)
            o = o * scale[:, None] + p @ v[j:j + blk]
            m = m_new
        out[i:i + blk] = o / l[:, None]
    return out
print("tiled online softmax matches exact:", np.allclose(exact(q, k, v), flash(q, k, v)))
print("largest score block held at once:", (blk, blk), "instead of", (T, T))
```

In PyTorch you get it via `F.scaled_dot_product_attention` (FlashAttention backend) or the `flash-attn` package;
in Hugging Face, `attn_implementation="flash_attention_2"` or `"sdpa"`.

## Sliding-window attention

Mistral 7B, Gemma 2/3 (alternating local and global layers) and others restrict each token to the previous W
tokens. Cost per token is O(W), and the KV cache can be a **rolling buffer** of size W. Information still travels
further through depth: after L layers the receptive field is about L x W (Mistral: 32 x 4096 = 131k tokens in
theory).

```python run
import numpy as np
T, W = 8, 3
i = np.arange(T)[:, None]; j = np.arange(T)[None, :]
mask = (j <= i) & (j > i - W)
print(mask.astype(int))
print("attended keys per query:", mask.sum(1).tolist())
```

## Ring attention: online softmax across devices

FlashAttention tiles attention inside one GPU. When one sequence's activations do not fit on a GPU at all (training
at 1M tokens), **ring attention** (Liu et al. 2023) applies the same online softmax *across* GPUs. Split the
sequence into N blocks, one per device. Each device keeps its query block and starts with its own K/V block. For
N steps it folds the K/V block it holds into its running `(m, l, o)` accumulators, then passes that block to the
next device in a ring and receives one from the previous device. After N steps every query block has seen every
key block; no device ever holds more than one block of K and V. Communication of the next block overlaps with
computation on the current one, so if a block's attention takes longer than its transfer, the ring costs no
extra time. Ring attention is one implementation of **context parallelism** (CP); Llama 3 405B used CP with an all-gather of
K/V instead of a ring (simpler, and cheap because GQA makes K/V small).

```python run
import numpy as np
rng = np.random.default_rng(0)
n_dev, blk, d = 4, 4, 8; T = n_dev * blk
q, k, v = (rng.normal(size=(T, d)) for _ in range(3))
def exact(q, k, v):
    s = q @ k.T / np.sqrt(d); s = np.where(np.triu(np.ones((T, T), bool), 1), -np.inf, s)
    w = np.exp(s - s.max(-1, keepdims=True)); return (w / w.sum(-1, keepdims=True)) @ v
Q = [q[i * blk:(i + 1) * blk] for i in range(n_dev)]                # device i keeps its query block
KV = [(k[i * blk:(i + 1) * blk], v[i * blk:(i + 1) * blk], i) for i in range(n_dev)]
m = [np.full((blk, 1), -np.inf) for _ in range(n_dev)]; l = [np.zeros((blk, 1)) for _ in range(n_dev)]
o = [np.zeros((blk, d)) for _ in range(n_dev)]; sends = 0
for step in range(n_dev):
    for i in range(n_dev):                                           # all devices work in parallel
        kb, vb, j = KV[i]
        if j > i: continue                                           # causal: a later block is fully masked
        s = Q[i] @ kb.T / np.sqrt(d)
        if j == i: s = np.where(np.triu(np.ones((blk, blk), bool), 1), -np.inf, s)
        m_new = np.maximum(m[i], s.max(-1, keepdims=True)); p = np.exp(s - m_new)
        l[i] = l[i] * np.exp(m[i] - m_new) + p.sum(-1, keepdims=True)
        o[i] = o[i] * np.exp(m[i] - m_new) + p @ vb; m[i] = m_new
    if step < n_dev - 1:
        KV = [KV[(i - 1) % n_dev] for i in range(n_dev)]             # pass K/V blocks one hop round the ring
        sends += n_dev
out = np.concatenate([o[i] / l[i] for i in range(n_dev)])
print("ring attention == exact causal attention:", bool(np.allclose(out, exact(q, k, v))))
print("per-device memory: Q, K, V blocks of", blk, "tokens, never all", T, "| K/V block transfers:", sends)
```

With a causal mask the plain ring is **unbalanced**: device 0's queries only need block 0, so it idles for most
steps while the last device works every step. Production implementations (striped attention, the "zigzag" layout in
Megatron CP, the 2 x CP chunking in Llama 3) give each device one early and one late chunk so all devices do the
same work.

## Exercise: causal load imbalance

For the plain ring with `n_dev = 4` and a causal mask, device i holds K/V block `(i - step) mod n_dev` at each
step and does work only if that block is not after its own. Print the number of busy steps for each device and
the fraction of all device-steps that do work.

```python exercise id=ringload
n_dev = 4
# TODO
busy = [0] * n_dev
print(busy, sum(busy) / n_dev ** 2)
```

```text expect id=ringload
[1, 2, 3, 4] 0.625
```

```python solution id=ringload
n_dev = 4
busy = [sum((i - step) % n_dev <= i for step in range(n_dev)) for i in range(n_dev)]
print(busy, sum(busy) / n_dev ** 2)
```

By hand: device i is useful at steps 0 to i (blocks i, i-1, ..., 0), so i + 1 steps; 1 + 2 + 3 + 4 = 10 of 16
device-steps, 62.5% utilisation. As N grows this tends to 50%, which is why balanced layouts matter.

## The long-context toolbox

| Problem | Technique |
|---|---|
| O(T^2) memory and HBM traffic | FlashAttention, memory-efficient attention |
| KV cache size | GQA/MQA/MLA (module 08), KV quantization, sliding windows, cache eviction (H2O, StreamingLLM attention sinks) |
| Positions beyond training length | RoPE scaling: PI, NTK-aware, YaRN (module 03); ALiBi |
| One sequence larger than a GPU | context/sequence parallelism, ring attention |
| Training data | progressive length extension: pretrain at 8k, continue on long documents at 32k to 128k |
| Using the context well | "lost in the middle": models recall start and end better than the middle; needle-in-a-haystack and RULER evals |

Long context and RAG are complementary: long context costs prefill on every request (mitigated by prompt
caching), retrieval costs an index and can miss.

## Exercise: online softmax

Implement a streaming softmax-weighted average: given scores `s` and values `x` arriving in chunks of 2, keep
running max, denominator and numerator, rescaling when the max changes. Print the streaming result and the direct
`sum(softmax(s) * x)` (4 dp each).

```python exercise id=online
import numpy as np
s = np.array([1.0, 3.0, 0.5, 5.0, 2.0, 4.0]); x = np.array([10.0, 20.0, 30.0, 40.0, 50.0, 60.0])
m, l, acc = -np.inf, 0.0, 0.0
for c in range(0, len(s), 2):
    sc, xc = s[c:c + 2], x[c:c + 2]
    # TODO: update m, l, acc
w = np.exp(s - s.max()); direct = (w / w.sum() * x).sum()
print(round(float(acc / l) if l else 0.0, 4), round(float(direct), 4))
```

```text expect id=online
42.8363 42.8363
```

```python solution id=online
import numpy as np
s = np.array([1.0, 3.0, 0.5, 5.0, 2.0, 4.0]); x = np.array([10.0, 20.0, 30.0, 40.0, 50.0, 60.0])
m, l, acc = -np.inf, 0.0, 0.0
for c in range(0, len(s), 2):
    sc, xc = s[c:c + 2], x[c:c + 2]
    m_new = max(m, sc.max())
    scale = np.exp(m - m_new)
    p = np.exp(sc - m_new)
    l = l * scale + p.sum()
    acc = acc * scale + (p * xc).sum()
    m = m_new
w = np.exp(s - s.max()); direct = (w / w.sum() * x).sum()
print(round(float(acc / l) if l else 0.0, 4), round(float(direct), 4))
```

## Exercise: attention memory

For one layer with 32 heads at T = 32,768 in bf16, print the GiB needed to materialise the score matrices (2 dp),
and the same for a FlashAttention-style 128 x 128 block per head (KiB, int).

```python exercise id=attnmem
H, T = 32, 32768
# TODO
full_gib = 0.0; block_kib = 0
print(full_gib, block_kib)
```

```text expect id=attnmem
64.0 1024
```

```python solution id=attnmem
H, T = 32, 32768
full_gib = round(H * T * T * 2 / 1024 ** 3, 2)
block_kib = H * 128 * 128 * 2 // 1024
print(full_gib, block_kib)
```

## Interview check

**Q: What is FlashAttention and why is it faster if it does the same FLOPs?**
> An exact attention kernel that tiles Q, K, V into SRAM-sized blocks and uses online softmax, so the T x T score matrix is never written to HBM. Attention is memory-bandwidth bound, so cutting HBM reads and writes gives 2 to 4x speedups and O(T) memory.

**Q: How does online softmax work?**
> Keep a running max, running sum of exponentials and running weighted output; when a new block has a larger max, rescale the previous sum and output by exp(old_max - new_max). The final output divided by the sum equals the exact softmax result.

**Q: What is sliding-window attention and what is its receptive field?**
> Each token attends only to the previous W tokens, so cost and KV cache are O(W) per token. Stacking L layers lets information propagate about L x W tokens; many models interleave windowed and global layers.

**Q: How would you extend a 8k model to 128k context?**
> Rescale RoPE (YaRN or NTK-aware), continue pretraining on long documents with progressively longer sequences, use FlashAttention and context parallelism for memory, GQA or KV quantization for serving, and evaluate with needle-in-a-haystack and RULER, not just perplexity.

**Q: What is "lost in the middle"?**
> Models retrieve information placed at the start or end of a long context much more reliably than information in the middle. Put critical content near the edges, or retrieve and rerank instead of stuffing everything in.
