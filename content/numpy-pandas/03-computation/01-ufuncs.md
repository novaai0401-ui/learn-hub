---
title: Universal functions
description: What a ufunc is, out= and where= arguments, the reduce, accumulate, outer and at methods, and writing your own with np.frompyfunc versus real vectorisation.
minutes: 13
objectives:
  - Explain what makes a function a ufunc
  - Use out=, where= and the ufunc methods
  - Know why np.vectorize is not a speed-up
---

## Explain it like I'm 10

A **ufunc** ("universal function") is a machine on a conveyor belt that does one simple thing to every item as it passes: add 1, take the square root, compare to 5. The belt is written in fast C code, so it zooms.

Tiny example: `np.sqrt([1, 4, 9])` gives `[1, 2, 3]` in one go, no loop written by you.

Some machines can also **reduce** (squash the whole belt into one answer, like adding everything up: `[1, 2, 3]` becomes 6) or **accumulate** (keep a running total: `[1, 3, 6]`).

Words used below: **element-wise** = item by item; **out=** = "put the answers into this tray I already have"; **where=** = "only work on items with a yes card".

## Element-wise kernels in C

A **ufunc** (universal function) is a compiled element-wise kernel with type-specific inner loops, plus
machinery for broadcasting, type promotion and output allocation. `np.add`, `np.multiply`, `np.exp`,
`np.maximum`, comparisons, `np.logical_and`, `np.isnan` are ufuncs; `a + b` simply calls `np.add(a, b)`.

Every ufunc accepts `out=` (write into an existing array, avoiding an allocation), `where=` (only compute
where a mask is True, leaving other output positions untouched), `dtype=` and `casting=`.

```python run
import numpy as np

a = np.array([1.0, 4.0, 9.0, 16.0])
out = np.zeros_like(a)
np.sqrt(a, out=out)
print(out)

res = np.full(4, -1.0)
np.divide(1.0, a - 4.0, out=res, where=(a != 4.0))   # skip the division by zero
print(res)
print(type(np.add).__name__, np.add.nin, np.add.nout, np.add.identity)
```

## The methods every binary ufunc has

| Method | Meaning | Example |
|---|---|---|
| `reduce` | fold along an axis | `np.add.reduce(x)` is `x.sum()` |
| `accumulate` | running fold | `np.multiply.accumulate(x)` is `cumprod` |
| `outer` | all pairs | `np.subtract.outer(a, b)` |
| `reduceat` | reduce over slices | segment sums |
| `at` | unbuffered in-place at indices | `np.add.at(x, idx, v)` |

```python run
import numpy as np

x = np.array([3, 1, 4, 1, 5], dtype=np.int64)
print(np.add.reduce(x), np.maximum.reduce(x))
print(np.maximum.accumulate(x))            # running max
print(np.multiply.outer(np.arange(1, 4), np.arange(1, 4)))
print(np.add.reduceat(x, [0, 2, 4]))       # sums of x[0:2], x[2:4], x[4:]
```

## np.vectorize is a loop

`np.vectorize(f)` and `np.frompyfunc(f, 1, 1)` give a function with broadcasting semantics, but still call
the Python `f` once per element. They are a convenience, not a performance tool. Real vectorisation means
re-expressing `f` with existing ufuncs (`np.where`, arithmetic, `np.select`), or compiling with Numba.

```python run
import numpy as np

def grade(s):
    return "A" if s >= 90 else "B" if s >= 75 else "C"

scores = np.array([95, 80, 60, 75], dtype=np.int64)
print(np.vectorize(grade)(scores))
print(np.select([scores >= 90, scores >= 75], ["A", "B"], default="C"))  # truly vectorised
```

## Exercise: running maximum drawdown

For prices `p`, the drawdown at each day is `p / running_max(p) - 1`. Print the drawdown array rounded to
3 decimals and the maximum drawdown (most negative value) rounded to 3.

```python exercise id=drawdown
import numpy as np

p = np.array([100.0, 110.0, 105.0, 120.0, 90.0, 95.0, 130.0])
# TODO
```

```text expect id=drawdown
[ 0.     0.    -0.045  0.    -0.25  -0.208  0.   ]
-0.25
```

```python solution id=drawdown
import numpy as np

p = np.array([100.0, 110.0, 105.0, 120.0, 90.0, 95.0, 130.0])
dd = p / np.maximum.accumulate(p) - 1
print(np.round(dd, 3))
print(round(float(dd.min()), 3))
```

By hand: running max is 100, 110, 110, 120, 120, 120, 130; the worst point is 90/120 - 1 = -0.25.

## Exercise: safe log

Compute `np.log(x)` only where `x > 0`, leaving `nan` elsewhere, with `out=` and `where=` and no warnings.
Print the result rounded to 4.

```python exercise id=safelog
import numpy as np

x = np.array([1.0, 0.0, np.e, -2.0, 10.0])
# TODO
```

```text expect id=safelog
[0.        nan 1.        nan 2.3026]
```

```python solution id=safelog
import numpy as np

x = np.array([1.0, 0.0, np.e, -2.0, 10.0])
out = np.full_like(x, np.nan)
np.log(x, out=out, where=x > 0)
print(np.round(out, 4))
```

## Interview check

**Q: What is a ufunc?**
> A vectorised element-wise function implemented in C with per-dtype loops, supporting broadcasting,
> `out=`, `where=`, casting, and methods `reduce`, `accumulate`, `outer`, `reduceat`, `at`.

**Q: Is `np.vectorize` fast?**
> No. It is a Python loop with broadcasting semantics. Vectorise with existing ufuncs, `np.where`/`np.select`,
> or compile with Numba.

**Q: What does `where=` without `out=` leave in masked positions?**
> Uninitialised memory. Always pass a pre-filled `out=` with `where=`.

**Q: Why use `out=`?**
> To avoid allocating a temporary in a hot loop, and to write results into a preallocated buffer or slice.

**Q: How is `x.sum()` related to ufuncs?**
> It is `np.add.reduce(x)`, using pairwise summation for floats along contiguous axes.
