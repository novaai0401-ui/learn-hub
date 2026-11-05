---
title: Numerical precision
description: How IEEE 754 floats are stored, machine epsilon, why 0.1 + 0.2 != 0.3, isclose and allclose tolerances, catastrophic cancellation, summation error, float32 versus float64, inf and nan rules, and stable log-sum-exp.
minutes: 15
objectives:
  - Explain float representation and epsilon
  - Compare floats correctly with isclose/allclose
  - Recognise cancellation and overflow and use stable formulas
---

## Explain it like I'm 10

A ruler only has marks every millimetre. If something is 2.35 mm long, you have to round it to the nearest
mark. Computers store decimals the same way: only certain values have "marks", and they are spaced in
**binary** (halves, quarters, eighths...), not tenths. `0.1` falls between two marks, so it is stored as
something very slightly off, and `0.1 + 0.2` lands on `0.30000000000000004`.

Tiny example: `0.5` and `0.25` are exact (they are halves and quarters). `0.1` is not.

Words used below: **float** = a decimal number stored this way; **float64** = a 64-bit float, about 16
correct digits; **float32** = 32-bit, about 7 digits; **epsilon** = the gap between 1.0 and the next mark;
**NaN** = "not a number", the result of something like 0/0; **inf** = infinity; **tolerance** = how close
counts as "equal".

## IEEE 754 in one table

A float64 is 1 sign bit, 11 exponent bits, 52 fraction bits: value = `(-1)^s * 1.f * 2^(e-1023)`.
The gap between neighbouring floats grows with magnitude: relative precision is constant.

| | float32 | float64 |
|---|---|---|
| eps (gap at 1.0) | 1.19e-07 | 2.22e-16 |
| decimal digits | ~7 | ~15-16 |
| max | 3.4e38 | 1.8e308 |
| largest integer exactly representable | 2^24 = 16,777,216 | 2^53 |

```python run
import numpy as np

print(0.1 + 0.2 == 0.3, abs(0.1 + 0.2 - 0.3) < 1e-12)
print(np.isclose(0.1 + 0.2, 0.3), np.allclose([1.0, 2.0], [1.0, 2.0 + 1e-10]))
print(float(np.float32(16_777_217)))           # rounds to 16777216
print(1e16 + 1.0 - 1e16)                         # the 1.0 is lost
print(np.spacing(1.0) == np.finfo(np.float64).eps)
with np.errstate(divide="ignore", invalid="ignore"):
    print(np.array([1.0, -1.0, 0.0]) / 0.0)
print(np.nan == np.nan, np.isnan(np.nan), np.inf - np.inf)
```

`np.isclose(a, b)` tests `|a - b| <= atol + rtol * |b|` with defaults `rtol=1e-5`, `atol=1e-8`. Note it is
**asymmetric** (uses `|b|`), and `atol` dominates near zero: comparing tiny values like 1e-10 with 2e-10 says
"close". Set `atol=0` when values are small. `math.isclose` is symmetric with `abs_tol=0` by default.

## Catastrophic cancellation

Subtracting two nearly-equal numbers wipes out the leading digits and leaves the rounding noise.
The textbook variance formula `E[x^2] - E[x]^2` fails for data with a large mean; the two-pass formula
`mean((x - mean)^2)` (what `np.var` does) is stable.

```python run
import numpy as np

x = np.array([1e8 + 1, 1e8 + 2, 1e8 + 3])          # float64; the true variance is 2/3
naive = float((x ** 2).mean() - x.mean() ** 2)
print("naive E[x^2] - E[x]^2:", naive)
print("two-pass np.var:", round(float(np.var(x)), 6))
print("float32 cannot even store the data:", np.array(x, dtype=np.float32).tolist())
```

The naive formula prints `0.0`: `x**2` is about 1e16, where neighbouring float64 values are 2 apart, so the
0.67 signal is rounded away. `np.var` subtracts the mean first and gets `0.666667`. In float32 it is worse
still: the spacing near 1e8 is 8, so all three values round to exactly `100000000.0` before any arithmetic.

## Summation error and stable formulas

`np.sum` uses **pairwise summation** (error grows like log n instead of n) on contiguous data; `math.fsum`
is exactly rounded. For softmax and log-probabilities, subtract the max first (**log-sum-exp trick**) so
`exp` never overflows.

```python run
import math
import numpy as np

vals = [0.1] * 10
print(sum(vals), math.fsum(vals))
z = np.array([1000.0, 1001.0, 1002.0])
with np.errstate(over="ignore", invalid="ignore"):
    print(np.exp(z) / np.exp(z).sum())          # overflow -> nan
m = z.max()
print(np.round(np.exp(z - m) / np.exp(z - m).sum(), 4))
```

## Exercise: stable log-sum-exp

Implement `logsumexp(z)` = `log(sum(exp(z)))` stably and print it for the arrays below, rounded to 4.

```python exercise id=lse
import numpy as np

def logsumexp(z):
    pass  # TODO

print(round(float(logsumexp(np.array([1.0, 2.0, 3.0]))), 4))
print(round(float(logsumexp(np.array([1000.0, 1000.0]))), 4))
```

```text expect id=lse
3.4076
1000.6931
```

```python solution id=lse
import numpy as np

def logsumexp(z):
    m = z.max()
    return m + np.log(np.exp(z - m).sum())

print(round(float(logsumexp(np.array([1.0, 2.0, 3.0]))), 4))
print(round(float(logsumexp(np.array([1000.0, 1000.0]))), 4))
```

By hand: the second is `1000 + log 2 = 1000.6931`.

## Exercise: compare with tolerance

Print, on one line: whether `np.isclose(1e-10, 2e-10)` is True with the defaults, whether it is True with
`atol=0`, and whether `math.isclose(1e-10, 2e-10)` is True.

```python exercise id=tol
import math
import numpy as np
# TODO
```

```text expect id=tol
True False False
```

```python solution id=tol
import math
import numpy as np
print(bool(np.isclose(1e-10, 2e-10)), bool(np.isclose(1e-10, 2e-10, atol=0)), math.isclose(1e-10, 2e-10))
```

## Interview check

**Q: Why is `0.1 + 0.2 != 0.3`?**
> 0.1 and 0.2 have no exact binary representation; their rounded sum lands on a different float than the
> rounded 0.3. Compare with a tolerance.

**Q: What are `rtol` and `atol` in `np.isclose`?**
> Relative and absolute tolerance: `|a-b| <= atol + rtol*|b|`. The default atol=1e-8 makes all tiny numbers
> "close"; set `atol=0` for small magnitudes.

**Q: What is catastrophic cancellation?**
> Losing significant digits when subtracting nearly equal numbers. Fix by reformulating (two-pass variance,
> `np.log1p`, `np.expm1`, log-sum-exp).

**Q: float32 or float64?**
> float32 halves memory and doubles SIMD throughput (standard for deep learning), but has ~7 digits:
> accumulate sums in float64 and beware integers above 2^24.

**Q: Why is NaN != NaN?**
> IEEE 754 defines every comparison with NaN as False (except `!=`), so use `np.isnan`. pandas treats NaN as missing.
