---
title: Packing, padding and sequence length
description: Padding waste, packing many examples into one sequence with best-fit decreasing, resetting position ids, block-diagonal attention, and truncation choices.
minutes: 14
objectives:
  - Measure padding waste and remove it with packing
  - Implement best-fit-decreasing packing
  - Explain cross-contamination and how position ids and padding-free attention fix it
---

## Padding wastes compute

A batch is a rectangle: every sequence is padded to the longest one. With SFT data whose lengths range from
30 to 2,000 tokens, most of the rectangle can be padding that costs FLOPs and memory and teaches nothing
(padding is masked from the loss and from attention).

**Packing** concatenates several examples into one sequence of length `max_length`, so almost every position is
a real token. Two ways to do it:

* **Wrapped** (naive): concatenate everything into one stream and cut it every `max_length` tokens. Zero
  padding, but examples get cut in half and an example attends to the unrelated one before it.
* **Best-fit decreasing (BFD)**: sort examples by length descending, put each into the bin with the least
  remaining space that still fits it, open a new bin otherwise. Examples are kept whole. TRL's default
  `packing_strategy="bfd"`.

## Cross-contamination and position ids

If two examples share a sequence with an ordinary causal mask, tokens of example 2 attend to example 1. The fix
is **block-diagonal attention**: each example only sees itself. With FlashAttention this is implemented
**padding-free** by passing the sequence boundaries (`cu_seqlens`) or by resetting `position_ids` to 0 at every
example start, which the attention kernel uses to find the boundaries. TRL enables padding-free mode
automatically with `packing=True, packing_strategy="bfd"`.

```python run
import numpy as np

def bfd_pack(lengths, max_len):
    bins = []                                   # each bin: [remaining, [example indices]]
    for i in sorted(range(len(lengths)), key=lambda i: -lengths[i]):
        L = lengths[i]
        fits = [b for b in bins if b[0] >= L]
        if fits:
            b = min(fits, key=lambda b: b[0])  # best fit: least room left
            b[0] -= L; b[1].append(i)
        else:
            bins.append([max_len - L, [i]])
    return [b[1] for b in bins]

lengths = [700, 120, 350, 900, 60, 400, 230, 980, 150, 500]
max_len = 1024
padded_tokens = len(lengths) * max(lengths)
print("padding to the batch max:", f"{1 - sum(lengths) / padded_tokens:.1%} wasted")
bins = bfd_pack(lengths, max_len)
for b in bins:
    print(b, sum(lengths[i] for i in b))
print("packed:", f"{1 - sum(lengths) / (len(bins) * max_len):.1%} wasted in {len(bins)} sequences")

# position ids restart in each packed example; attention is block diagonal
def position_ids(segment_lengths):
    return np.concatenate([np.arange(n) for n in segment_lengths])
segs = [3, 2, 4]
print("position_ids", position_ids(segs).tolist())
seg_id = np.repeat(np.arange(len(segs)), segs)
mask = (seg_id[:, None] == seg_id[None, :]) & (np.arange(9)[:, None] >= np.arange(9)[None, :])
print(mask.astype(int))
```

## Truncation and max_length

`max_length` (default 1024 in `SFTConfig`) truncates longer sequences; TRL keeps the start (`truncation_mode="keep_start"`),
so the end of a long response, including its EOS, can be cut. Check the length distribution of your data
(p95, p99, max) before choosing it. Memory for activations grows linearly with sequence length (quadratically for
naive attention scores), so `max_length` is also a memory knob.

```python
from trl import SFTConfig
args = SFTConfig(
    max_length=4096,
    packing=True,                 # pack examples into 4096-token sequences
    packing_strategy="bfd",       # keep examples whole; enables padding-free attention
    # attention implementation must support it (FlashAttention 2/3):
    model_init_kwargs={"attn_implementation": "flash_attention_2"},
)
```

## Exercise: first-fit vs best-fit

Implement `first_fit(lengths, max_len)`: process examples in the **given** order and put each into the first
bin that has room. Print the number of bins it uses and the number BFD uses for the same lengths.

```python exercise id=ffit
def bfd_pack(lengths, max_len):
    bins = []
    for i in sorted(range(len(lengths)), key=lambda i: -lengths[i]):
        L = lengths[i]
        fits = [b for b in bins if b[0] >= L]
        if fits:
            b = min(fits, key=lambda b: b[0]); b[0] -= L; b[1].append(i)
        else:
            bins.append([max_len - L, [i]])
    return [b[1] for b in bins]

def first_fit(lengths, max_len):
    bins = []
    # TODO
    return bins

lengths = [400, 400, 600, 600, 300, 700]
print(len(first_fit(lengths, 1000)), len(bfd_pack(lengths, 1000)))
```

```text expect id=ffit
4 3
```

```python solution id=ffit
def bfd_pack(lengths, max_len):
    bins = []
    for i in sorted(range(len(lengths)), key=lambda i: -lengths[i]):
        L = lengths[i]
        fits = [b for b in bins if b[0] >= L]
        if fits:
            b = min(fits, key=lambda b: b[0]); b[0] -= L; b[1].append(i)
        else:
            bins.append([max_len - L, [i]])
    return [b[1] for b in bins]

def first_fit(lengths, max_len):
    bins = []
    for i, L in enumerate(lengths):
        for b in bins:
            if b[0] >= L:
                b[0] -= L; b[1].append(i)
                break
        else:
            bins.append([max_len - L, [i]])
    return [b[1] for b in bins]

lengths = [400, 400, 600, 600, 300, 700]
print(len(first_fit(lengths, 1000)), len(bfd_pack(lengths, 1000)))
```

## Interview check

**Q: What is packing and why use it?**
> Concatenating several training examples into one fixed-length sequence so almost no positions are padding. It can cut SFT compute by several times when example lengths vary widely.

**Q: What goes wrong with naive packing?**
> Examples are split mid-way and, with a plain causal mask, attend to unrelated previous examples (cross-contamination). Fix with whole-example bin packing and block-diagonal attention via reset position ids or `cu_seqlens` (padding-free FlashAttention).

**Q: Does packing change the loss weighting?**
> It can. Loss is averaged over tokens in the batch, so long examples weigh more than short ones in both cases, but the number of examples per step now varies. Short-example-heavy tasks may need more steps; watch the eval rather than the epoch count.

**Q: Left or right padding?**
> For training, right padding with the loss mask is standard. For batched generation, decoder-only models need left padding so every sequence's last real token is at the end. Preference trainers such as DPOTrainer build their own padded batches from chosen and rejected, so you do not hand-pad for them.

**Q: How do you choose max_length?**
> From the token-length distribution of the formatted data: cover p99 or so, and check that truncation does not remove the end of responses or the EOS. Balance against activation memory, which grows with sequence length.
