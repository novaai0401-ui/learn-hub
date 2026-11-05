---
title: NF4 and double quantization
description: Build the 4-bit NormalFloat codebook from quantiles of the normal distribution, compare it with uniform int4 on normally distributed weights, and compute the memory saved by double quantization.
minutes: 16
objectives:
  - Construct the NF4 code values and explain why they are information-theoretically motivated
  - Quantize with a codebook and measure the error versus int4
  - Compute bits per parameter with and without double quantization
---

## Explain it like I'm 10

Model weights are not spread evenly: most are close to zero and only a few are large, shaped like a bell curve. NF4 is a 4-bit rounding grid with marks packed close together near zero and spread out at the edges, so each mark is used about equally often. Double quantization then shrinks the little scale numbers too.

Think of a shoe shop. Most customers wear middle sizes, so a clever shop stocks lots of sizes in the middle and only a few very small or very large ones. A shop that stocked every size equally would have empty shelves of giant boots and run out of the popular sizes.

Tiny example: with 16 shelves (4 bits), NF4 places about 8 marks above zero, 7 below, and one at exactly zero. Each group of 64 weights also stores one scale number. Double quantization squeezes those scale numbers from 32 bits down to 8 bits each.

Words to know:
- **Normal distribution**: the bell-shaped spread where most values sit near the middle.
- **Quantile**: a cut point that splits the values into equal-sized shares.
- **NF4 (4-bit NormalFloat)**: a 16-value grid built from quantiles of the bell curve.
- **Codebook**: the list of allowed values a number can be rounded to.
- **Double quantization**: also quantizing the per-block scale numbers.
- **Bits per weight**: the total storage cost of one weight, scales included.
- **RMSE**: a single number summarising the average rounding error.

## Why a non-uniform grid

Pretrained weights are roughly **zero-mean normal**. A uniform grid wastes levels in the tails where few weights
live and is too coarse near zero where most of them are. An **optimal** quantizer for a known distribution puts
each level so that every bin holds an equal share of the probability mass: **quantile quantization**. QLoRA's
**NF4 (4-bit NormalFloat)** is quantile quantization for N(0, 1), normalised to [−1, 1], with two tweaks:

* It must represent **exactly 0** (zero weights and padding matter), so the codebook is asymmetric: 8 positive
  values, 7 negative values, and 0, for 16 = 2⁴ levels.
* The extreme quantiles of a normal are infinite, so the quantile range is cut at a probability `offset ≈ 0.9677`.

Each block of 64 weights is divided by its absmax (so it lies in [−1, 1]), then each value is mapped to the
nearest NF4 code. Storage per weight: a 4-bit index; per block: an absmax constant.

```python run
import numpy as np
from statistics import NormalDist

def nf4_codebook(offset=0.9677083):
    ppf = NormalDist().inv_cdf
    pos = [ppf(p) for p in np.linspace(offset, 0.5, 9)[:-1]]      # 8 positive quantiles
    neg = [-ppf(p) for p in np.linspace(offset, 0.5, 8)[:-1]]     # 7 negative quantiles
    v = np.array(sorted(pos + [0.0] + neg))
    return v / np.abs(v).max()

NF4 = nf4_codebook()
print(len(NF4), np.round(NF4, 4).tolist())

def quantize_codebook(x, code, block=64):
    xb = x.reshape(-1, block)
    absmax = np.abs(xb).max(axis=1, keepdims=True)
    idx = np.abs((xb / absmax)[..., None] - code).argmin(axis=-1)    # nearest code
    return (code[idx] * absmax).reshape(x.shape), idx

INT4 = np.arange(-7, 8) / 7.0                                         # symmetric uniform 4-bit (15 levels)
w = np.random.default_rng(0).normal(0, 0.02, 64 * 512)
for name, code in [("int4 uniform", INT4), ("NF4", NF4)]:
    wq, idx = quantize_codebook(w, code)
    usage = np.bincount(idx.ravel(), minlength=len(code)) / idx.size
    print(f"{name:12s} RMSE {np.sqrt(np.mean((wq - w) ** 2)):.6f}   least-used level {usage.min():.2%}  most-used {usage.max():.2%}")
```

The printed values match the NF4 table in bitsandbytes and the QLoRA paper (−1, −0.6962, …, 0, …, 0.7230, 1).
NF4 gives lower error on normal data and spreads usage across levels much more evenly: that is the
"each level carries equal information" property.

## Double quantization

With block size 64 and fp32 absmax constants: 32 / 64 = **0.5 bits per weight** of overhead, which is 12.5 % on top
of 4 bits. **Double quantization** quantizes those constants too: the absmax values are themselves quantized to 8-bit
floats in blocks of 256, with one fp32 constant per 256 of them.

```
overhead without DQ:  32 / 64                     = 0.5     bits per weight
overhead with DQ:     8 / 64 + 32 / (64 · 256)    = 0.127   bits per weight
saving:                                             0.373   bits per weight  (about 0.37 GB for a 8B model,
                                                                              about 3 GB for a 65B model)
```

The QLoRA paper quotes "about 0.37 bits per parameter, approximately 3 GB for a 65B model", consistent with this.

## Exercise: bits per weight

Write `bits_per_weight(code_bits, block, const_bits, dq_block=None, dq_const_bits=32)` returning the total storage
in bits per weight. With `dq_block=None` the block constants have `const_bits` bits each; with double quantization the
block constants have `const_bits` bits each and there is one `dq_const_bits` constant per `dq_block` block constants.
Print results for: NF4 block 64 fp32 constants; NF4 with DQ (8-bit constants, dq_block 256); and int8 block 4096 fp32.

```python exercise id=bpw
def bits_per_weight(code_bits, block, const_bits, dq_block=None, dq_const_bits=32):
    # TODO
    return 0.0

print(round(bits_per_weight(4, 64, 32), 4))
print(round(bits_per_weight(4, 64, 8, dq_block=256), 4))
print(round(bits_per_weight(8, 4096, 32), 4))
```

```text expect id=bpw
4.5
4.127
8.0078
```

```python solution id=bpw
def bits_per_weight(code_bits, block, const_bits, dq_block=None, dq_const_bits=32):
    total = code_bits + const_bits / block
    if dq_block is not None:
        total += dq_const_bits / (block * dq_block)
    return total

print(round(bits_per_weight(4, 64, 32), 4))
print(round(bits_per_weight(4, 64, 8, dq_block=256), 4))
print(round(bits_per_weight(8, 4096, 32), 4))
```

## Exercise: quantization error by block size

Using `quantize_codebook` with `NF4`, print the RMSE (6 decimals) of quantizing `w` for block sizes 16, 64 and 1024.

```python exercise id=blocksize
import numpy as np
from statistics import NormalDist

def nf4_codebook(offset=0.9677083):
    ppf = NormalDist().inv_cdf
    pos = [ppf(p) for p in np.linspace(offset, 0.5, 9)[:-1]]
    neg = [-ppf(p) for p in np.linspace(offset, 0.5, 8)[:-1]]
    v = np.array(sorted(pos + [0.0] + neg))
    return v / np.abs(v).max()

def quantize_codebook(x, code, block=64):
    xb = x.reshape(-1, block)
    absmax = np.abs(xb).max(axis=1, keepdims=True)
    idx = np.abs((xb / absmax)[..., None] - code).argmin(axis=-1)
    return (code[idx] * absmax).reshape(x.shape), idx

NF4 = nf4_codebook()
w = np.random.default_rng(1).normal(0, 0.02, 1024 * 32)
for block in [16, 64, 1024]:
    pass  # TODO
```

```text expect id=blocksize
16 0.001603
64 0.001831
1024 0.002074
```

```python solution id=blocksize
import numpy as np
from statistics import NormalDist

def nf4_codebook(offset=0.9677083):
    ppf = NormalDist().inv_cdf
    pos = [ppf(p) for p in np.linspace(offset, 0.5, 9)[:-1]]
    neg = [-ppf(p) for p in np.linspace(offset, 0.5, 8)[:-1]]
    v = np.array(sorted(pos + [0.0] + neg))
    return v / np.abs(v).max()

def quantize_codebook(x, code, block=64):
    xb = x.reshape(-1, block)
    absmax = np.abs(xb).max(axis=1, keepdims=True)
    idx = np.abs((xb / absmax)[..., None] - code).argmin(axis=-1)
    return (code[idx] * absmax).reshape(x.shape), idx

NF4 = nf4_codebook()
w = np.random.default_rng(1).normal(0, 0.02, 1024 * 32)
for block in [16, 64, 1024]:
    wq, _ = quantize_codebook(w, NF4, block)
    print(block, f"{np.sqrt(np.mean((wq - w) ** 2)):.6f}")
```

Smaller blocks mean lower error and more constants: block size is a memory/accuracy dial.

## Interview check

**Q: What is NF4 and why is it better than int4 for weights?**
> A 4-bit data type whose 16 levels are quantiles of a standard normal, normalised to [−1, 1] and including an exact zero. Since weights are approximately normal, each level is used about equally often, which minimises expected error (information-theoretically optimal for that distribution). Uniform int4 wastes levels in the sparsely populated tails.

**Q: Why does NF4 have 8 positive and 7 negative values?**
> To include an exact zero with 16 levels: one side gets 8 non-zero values, the other 7, plus 0.

**Q: Explain double quantization and its saving.**
> The per-block fp32 absmax constants (0.5 bits per weight at block 64) are themselves quantized to 8-bit with a second-level fp32 constant per 256 blocks, giving 8/64 + 32/16384 ≈ 0.127 bits per weight. Saving ≈ 0.373 bits per weight, about 3 GB on a 65B model.

**Q: Does NF4 require calibration data?**
> No. It is data-free: each block is scaled by its own absmax and mapped to the fixed codebook. That is why QLoRA can quantize any model at load time.

**Q: What is the trade-off of smaller quantization blocks?**
> Lower error (outliers affect fewer values, scales fit locally) but more scale constants to store and read. QLoRA uses 64 for weights; double quantization makes small blocks affordable.
