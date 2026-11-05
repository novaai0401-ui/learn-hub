---
title: Rapid-fire drill
description: Forty short NumPy and pandas questions with one-line answers, plus predict-the-output snippets that run.
minutes: 18
objectives:
  - Answer common questions in one or two sentences
  - Predict shapes, dtypes and outputs without running code
---

## Explain it like I'm 10

This is like times-table practice: a teacher says "7 times 8?" and you shout "56!" without working it out on paper.
Here the teacher says "is `a[::2]` a copy?" and you say "no, a view". Cover the answer column, say yours out loud,
then check.

Tiny example: question "`np.std` default ddof?" Answer "0". If you had to think for more than a few seconds, go back
to that lesson.

Words used below: **predict the output** = write down what code will print *before* running it; **dtype** = the
kind of number stored; **shape** = the size along each direction.

## NumPy

| # | Question | Answer |
|---|---|---|
| 1 | `np.array([1, 2.5]).dtype`? | float64 |
| 2 | `np.arange(6).reshape(2, -1).shape`? | (2, 3) |
| 3 | Is `a[::2]` a copy? | No, a view |
| 4 | Is `a[[0, 2]]` a copy? | Yes |
| 5 | `(3,1) + (4,)` shape? | (3, 4) |
| 6 | `(3,) + (4,)`? | ValueError |
| 7 | `np.zeros(3, dtype=np.int8) + 200` in NumPy 2? | OverflowError (200 does not fit int8) |
| 8 | `np.float32(1) + 1.0` dtype? | float32 (NEP 50) |
| 9 | ravel vs flatten? | view when possible vs always copy |
| 10 | `np.std` default ddof? | 0 |
| 11 | Top-k in O(n)? | `np.argpartition` |
| 12 | Unbuffered repeated-index add? | `np.add.at` |
| 13 | `np.vectorize` fast? | No, Python loop |
| 14 | Solve Ax=b? | `np.linalg.solve`, not `inv` |
| 15 | Regression? | `np.linalg.lstsq` |
| 16 | Modern RNG? | `np.random.default_rng(seed)` |
| 17 | Parallel seeds? | `SeedSequence.spawn` / `rng.spawn` |
| 18 | Matrix product operator? | `@` |
| 19 | Compare floats? | `np.isclose` / `np.allclose` |
| 20 | Removed in NumPy 2? | `np.float_`, `np.NaN`, `np.product`... |

## pandas

| # | Question | Answer |
|---|---|---|
| 21 | `loc` slice end? | inclusive |
| 22 | `iloc` slice end? | exclusive |
| 23 | Int column with a NaN becomes? | float64 (unless `Int64`) |
| 24 | `size` vs `count`? | rows vs non-null values |
| 25 | NaN keys in groupby? | dropped unless `dropna=False` |
| 26 | Keys as columns after groupby? | `as_index=False` |
| 27 | Default merge how? | inner |
| 28 | Default join how? | left |
| 29 | Find unmatched rows? | `indicator=True` |
| 30 | Stop many-to-many explosions? | `validate=` |
| 31 | pivot with duplicates? | ValueError; use pivot_table |
| 32 | Wide to long? | `melt` |
| 33 | Month-end resample alias in pandas 3? | `ME` (`M` removed) |
| 34 | Rolling over 7 calendar days? | `rolling("7D")` |
| 35 | Default string dtype in pandas 3? | `str` |
| 36 | Default datetime unit for parsed strings in pandas 3? | microseconds |
| 37 | SettingWithCopyWarning in pandas 3? | removed (CoW) |
| 38 | `fillna(method="ffill")` in pandas 3? | removed; use `ffill()` |
| 39 | Memory incl. strings? | `memory_usage(deep=True)` |
| 40 | Polars window equivalent of transform? | `.over("g")` |

## Predict the output

Write your prediction down first, then run.

```python run
import numpy as np
import pandas as pd

a = np.arange(12, dtype=np.int64).reshape(3, 4)
print(a[1:, ::2].shape, a[:, 1].shape, a[:, 1:2].shape)
print(a.sum(axis=0)[-1], a.T.strides == a.strides[::-1])
x = np.array([1, 2, 3], dtype=np.int64); y = x[1:]; y[0] = 50
print(x.tolist())
s = pd.Series([1, 2, 3], index=["a", "b", "c"]) + pd.Series([10, 20], index=["b", "d"])
print(s.isna().sum(), float(s["b"]))
df = pd.DataFrame({"k": ["x", "y", "x"], "v": [1, 2, 3]})
print(df.groupby("k")["v"].transform("max").tolist(), len(df.merge(df, on="k")))
print(pd.Series([1, None]).dtype, pd.Series([True, False]).sum())
```

## Exercise: three one-liners

Print, each on its own line: the number of distinct values in `s`, the most frequent value, and the share of values
equal to `"a"` rounded to 2.

```python exercise id=oneliners
import pandas as pd

s = pd.Series(["a", "b", "a", "c", "a", "b"])
# TODO
```

```text expect id=oneliners
3
a
0.5
```

```python solution id=oneliners
import pandas as pd

s = pd.Series(["a", "b", "a", "c", "a", "b"])
print(s.nunique())
print(s.value_counts().idxmax())
print(round(float((s == "a").mean()), 2))
```

## Interview check

**Q: `a[:, 1]` vs `a[:, 1:2]` shapes for a (3, 4) array?**
> (3,) and (3, 1).

**Q: `pd.Series([1, None]).dtype`?**
> float64.

**Q: Default `merge` how?**
> inner.

**Q: `rolling(3).mean()` first two values?**
> NaN.

**Q: What does `value_counts(normalize=True)` return?**
> Proportions instead of counts, sorted descending.
