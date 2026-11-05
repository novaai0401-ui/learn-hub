---
title: Floating point, overflow and the log-sum-exp trick
description: IEEE 754 formats (fp32, fp16, bf16, fp8), machine epsilon, rounding, catastrophic cancellation, overflow and underflow, stable softmax, log-sum-exp, log-sigmoid, Kahan summation and loss scaling in mixed precision.
minutes: 17
objectives:
  - Explain the bit layout and range/precision trade-offs of fp32, fp16 and bf16
  - Implement stable softmax, log-softmax, log-sum-exp and BCE-with-logits
  - Recognise cancellation, swamping and underflow and fix them
---

## Explain it like I'm 10

A computer stores numbers like a calculator with a limited number of digits, written in scientific form: `1.234 × 10^5`.
It keeps only a few significant digits (the **precision**) and a limited power (the **range**).

* Too big a power and the number becomes "infinity" (**overflow**). `e^1000` does that.
* Too tiny and it becomes 0 (**underflow**).
* Subtracting two nearly equal numbers wipes out the good digits (**cancellation**): `1.0001 − 1.0000` leaves just one useful digit.
* Adding a tiny number to a huge one does nothing: `100000000 + 0.000001` stays `100000000` on a short calculator.

The **log-sum-exp trick** is a way to compute softmax without ever making those giant `e^1000` numbers: subtract the biggest value first.

## Formal statements

* IEEE 754 binary floating point: `(−1)^s × 1.m × 2^(e − bias)`.

| Format | Exponent bits | Mantissa bits | Machine eps | Max | ML use |
|---|---|---|---|---|---|
| fp32 | 8 | 23 | 1.19e-7 | 3.4e38 | master weights, accumulators |
| fp16 | 5 | 10 | 9.77e-4 | 65504 | inference, mixed precision with loss scaling |
| bf16 | 8 | 7 | 7.81e-3 | 3.4e38 | training (fp32 range, less precision) |
| fp8 E4M3 / E5M2 | 4 / 5 | 3 / 2 | 0.125 / 0.25 | 448 / 57344 | matmuls on recent GPUs with scaling |

* Relative rounding error `|fl(x) − x|/|x| ≤ eps/2`. Floating-point addition is **not associative**, so parallel reductions are not bit-reproducible.
* **Log-sum-exp**: `LSE(z) = log Σ e^{z_i} = m + log Σ e^{z_i − m}`, `m = max z`. Every exponent is `≤ 0`, so no overflow, and the largest term is exactly 1, so no total underflow.
* Stable **softmax** `e^{z−m}/Σe^{z−m}`; **log-softmax** `z − LSE(z)`; **log-sigmoid** `−softplus(−z)` = `−log(1 + e^{−z})` computed as `min(z, 0) − log1p(e^{−|z|})`.
* **BCE with logits** `max(z, 0) − z·y + log1p(e^{−|z|})`, never `log(sigmoid(z))`.
* **Kahan summation** carries a compensation term; pairwise/tree summation has error `O(log n · eps)` instead of `O(n · eps)`.
* **Loss scaling** in fp16: multiply the loss by `S` (e.g. 2^16) so small gradients do not underflow, unscale before the update, skip steps with inf/NaN.

## Worked example by hand

`z = (1000, 1001)`: naive `e^1000` overflows. With `m = 1001`: `LSE = 1001 + log(e^{−1} + 1) = 1001 + log 1.3679 ≈ 1001.3133`.
Softmax `= (e^{−1}, 1)/1.3679 = (0.2689, 0.7311)`, the same as for `z = (0, 1)` (shift invariance).

```python run
import numpy as np
z = np.array([1000.0, 1001.0])
with np.errstate(over="ignore", invalid="ignore"):
    print("naive softmax:", np.exp(z) / np.exp(z).sum())
m = z.max()
lse = m + np.log(np.sum(np.exp(z - m)))
print("LSE:", round(float(lse), 4), " stable softmax:", np.round(np.exp(z - lse), 4))
print("eps fp32, fp16:", float(np.finfo(np.float32).eps), float(np.finfo(np.float16).eps), " fp16 max:", float(np.finfo(np.float16).max))
print("fp16: 2048 + 1 =", float(np.float16(2048) + np.float16(1)), " (swamping)")
print("fp16 gradient 1e-8 underflows to:", float(np.float16(1e-8)), " scaled by 2^16 then back:", float(np.float16(1e-8 * 65536)) / 65536)
print("not associative:", (0.1 + 0.2) + 0.3 == 0.1 + (0.2 + 0.3))
x = np.float32(1.0) + np.float32(1e-4)
print("cancellation (1+1e-4)-1 in fp32:", float(x - np.float32(1.0)))
def bce_naive(z, y): return -(y * np.log(1 / (1 + np.exp(-z))) + (1 - y) * np.log(1 - 1 / (1 + np.exp(-z))))
def bce_logits(z, y): return np.maximum(z, 0) - z * y + np.log1p(np.exp(-np.abs(z)))
with np.errstate(all="ignore"):
    print("BCE z=40, y=0 naive:", bce_naive(40.0, 0.0), " stable:", round(float(bce_logits(40.0, 0.0)), 4))
vals = np.full(1_000_000, 0.1, dtype=np.float32)
naive = np.float32(0)
for v in vals[:200_000]:
    naive += v
print("sequential fp32 sum of 200k x 0.1:", round(float(naive), 2), " numpy pairwise:", round(float(vals[:200_000].sum()), 2), " exact: 20000.0")
```

## Where it is used in ML/AI

* Every softmax, cross-entropy and attention kernel uses the max-subtraction; FlashAttention keeps a running max and running sum (online softmax) across tiles ([scaling, masking, softmax numerics](/learn/llm-internals/04-attention/02-scaling-masking-softmax-numerics)).
* bf16 training avoids loss scaling thanks to fp32 range; fp16 needs it. Optimizer states and accumulations stay in fp32.
* Quantisation (int8/int4, fp8) trades precision for memory and speed ([int8/int4](/learn/llm-internals/11-quantization-and-serving/01-int8-int4-quantization)).
* NaN debugging: `log(0)`, `0/0`, overflowing `exp`, `sqrt` of a negative variance from cancellation in `E[x²] − E[x]²` (use Welford).

## Exercise: implement log-sum-exp and log-softmax

Implement stable `lse(z)` and print it, then the log-softmax vector rounded to 4 decimals, for `z = [-1000, -1001, -1002]`.

```python exercise id=lse
import numpy as np
z = np.array([-1000.0, -1001.0, -1002.0])
# TODO
print(0)
print(0)
```

```text expect id=lse
-999.5924
[-0.4076, -1.4076, -2.4076]
```

```python solution id=lse
import numpy as np
z = np.array([-1000.0, -1001.0, -1002.0])
m = z.max()
lse = m + np.log(np.exp(z - m).sum())
print(f"{lse:.4f}")
print(np.round(z - lse, 4).tolist())
```

By hand: `−1000 + log(1 + e^{−1} + e^{−2}) = −1000 + log 1.5032 ≈ −999.5924`. Naively, every `e^z` underflows to 0 and `log 0 = −inf`.

## Exercise: Welford's variance

Compute the variance of `x = 1e8 + [4, 7, 13, 16]` in float32 with the naive `E[x²] − E[x]²`, then with the two-pass (centred) formula. Print both (naive as a float rounded to 1 decimal, centred to 4 decimals).

```python exercise id=welford
import numpy as np
x = (np.float64(1e8) + np.array([4.0, 7, 13, 16])).astype(np.float32)
# TODO
print(0)
print(0)
```

```text expect id=welford
1073741824.0
144.0000
```

```python solution id=welford
import numpy as np
x = (np.float64(1e8) + np.array([4.0, 7, 13, 16])).astype(np.float32)
naive = np.mean(x * x) - np.mean(x) ** 2
c = x - np.mean(x)
print(round(float(naive), 1))
print(f"{float(np.mean(c * c)):.4f}")
```

The true variance is 22.5. fp32 cannot even store `1e8 + 7` exactly (spacing at 1e8 is 8), so the stored values are 1e8 + `0, 8, 16, 16` (exact variance of the stored numbers: 44). The fp32 mean then rounds too: the running sum `4e8 + 40` lands on a grid of spacing 32 and comes out as exactly `4e8`, so the mean is `1e8` and the centred squares are `0, 64, 256, 256`, giving 144. Centring in float64 (`x.astype(np.float64)`) would give 44. The naive formula is far worse still: `x²` near `1e16` has a grid spacing of `2^30 ≈ 1.07e9`, so the difference of two such numbers is pure rounding noise. Lesson: centre first, accumulate in higher precision (or use Welford's running update).

## Interview check

**Q: Explain the log-sum-exp trick.**
> `log Σe^{z_i} = m + log Σ e^{z_i − m}` with `m = max z`; all exponents become non-positive, so there is no overflow, and the max term contributes exactly 1, so the sum never underflows to 0.

**Q: bf16 vs fp16 for training?**
> Same 16 bits; bf16 has fp32's 8-bit exponent (huge range, coarse precision), fp16 has more mantissa but max 65504 and needs loss scaling. bf16 is the default for LLM training.

**Q: Why use `BCEWithLogitsLoss` instead of sigmoid then BCE?**
> Fusing lets the implementation use the stable `max(z,0) − zy + log1p(e^{−|z|})` form; separate ops compute `log(0)` for large logits.

**Q: Why are GPU training runs not bit-reproducible?**
> Floating-point addition is not associative and parallel reductions (atomics, different tile orders) sum in varying orders.

**Q: What is catastrophic cancellation? Give an ML example.**
> Subtracting nearly equal numbers leaves only rounding noise; computing variance as `E[x²] − E[x]²` on large-mean data can even go negative. Use Welford or centred two-pass formulas (LayerNorm kernels do).
