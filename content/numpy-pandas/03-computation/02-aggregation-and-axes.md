---
title: Aggregation and axes
description: What axis=0 and axis=1 really mean, keepdims, tuple axes, argmax/argsort, NaN-aware reductions and ddof.
minutes: 12
objectives:
  - Explain axis as "the axis that disappears"
  - Use keepdims and tuple axes
  - Choose nan-aware reductions and the right ddof
---

## Explain it like I'm 10

**Aggregation** means squashing many numbers into one summary: total, average, biggest. A table has two directions: down (rows) and across (columns). The **axis** you name is the direction that gets squashed.

Tiny example with marks for 2 kids in 3 subjects, `[[1, 2, 3], [4, 5, 6]]`: `sum(axis=0)` squashes going down and gives one total per subject `[5, 7, 9]`; `sum(axis=1)` squashes going across and gives one total per kid `[6, 15]`.

Words used below: **keepdims** = keep the squashed direction as size 1 so the answer still lines up with the table; **NaN** ("not a number") = a hole where a value is missing; **ddof** = a small correction when computing spread (standard deviation) from a sample.

## The axis you name is the axis that collapses

`X.sum(axis=0)` on a `(rows, cols)` array removes axis 0 and returns one value **per column**.
`axis=1` returns one value **per row**. For a 3-D `(batch, h, w)` array, `axis=(1, 2)` gives one value per
batch item. `keepdims=True` keeps the collapsed axes as length 1 so the result broadcasts back.

```python run
import numpy as np

X = np.array([[1, 2, 3], [4, 5, 6]], dtype=np.int64)
print(X.sum(axis=0), X.sum(axis=1), X.sum())
print(X.sum(axis=1, keepdims=True).shape)
T = np.arange(24, dtype=np.int64).reshape(2, 3, 4)
print(T.sum(axis=(1, 2)), T.max(axis=-1).shape)
print(X.argmax(axis=1), X.argmax())         # flat index without an axis
print(tuple(int(i) for i in np.unravel_index(X.argmax(), X.shape)))   # int() so 32- and 64-bit builds print alike
```

In pandas, `df.sum(axis=0)` (the default) also collapses rows and gives one value per column, while
`df.drop("col", axis=1)` (same as `df.drop(columns="col")`; passing both `columns=` and `axis=` raises) acts along the columns label axis. "axis=1 means columns" is a slogan;
"axis=k is the one that is reduced or labelled" is the rule.

## Statistics and ddof

`np.std` and `np.var` default to `ddof=0` (population). pandas `.std()` defaults to `ddof=1` (sample).
Mixing them is a common source of small mismatches.

```python run
import numpy as np
import pandas as pd

v = np.array([2.0, 4.0, 4.0, 4.0, 5.0, 5.0, 7.0, 9.0])
print(float(v.std()), round(float(v.std(ddof=1)), 4), round(float(pd.Series(v).std()), 4))
print(float(np.median(v)), np.percentile(v, [25, 75]).tolist())
```

## NaN poisons reductions

```python run
import numpy as np

x = np.array([1.0, np.nan, 3.0])
print(x.sum(), np.nansum(x), np.nanmean(x), np.nanmax(x))
print(np.isnan(x).sum())
```

`np.nanmean` of an all-NaN slice warns and returns NaN. pandas skips NaN by default (`skipna=True`).

## Sorting and ranking

`np.sort` returns a sorted copy, `a.sort()` sorts in place, `np.argsort` returns the permutation.
`np.argpartition(a, k)` finds the k smallest in O(n) without fully sorting: the standard "top-k" trick.

```python run
import numpy as np

a = np.array([7, 2, 9, 4, 1, 8], dtype=np.int64)
print(np.argsort(a), np.sort(a)[::-1][:3])
k = 3
top = np.argpartition(a, -k)[-k:]           # indices of 3 largest, unordered
print(sorted(a[top].tolist(), reverse=True))
```

## Exercise: per-student best subject

`scores` has one row per student and one column per subject. Print, on separate lines: the mean per subject
rounded to 2, the index of the best subject per student, and the student index with the highest total.

```python exercise id=scores
import numpy as np

scores = np.array([[70, 85, 90], [88, 92, 60], [95, 70, 80], [60, 65, 99]], dtype=np.int64)
# TODO
```

```text expect id=scores
[78.25 78.   82.25]
[2 1 0 2]
0
```

```python solution id=scores
import numpy as np

scores = np.array([[70, 85, 90], [88, 92, 60], [95, 70, 80], [60, 65, 99]], dtype=np.int64)
print(np.round(scores.mean(axis=0), 2))
print(scores.argmax(axis=1))
print(int(scores.sum(axis=1).argmax()))
```

Totals: 245, 240, 245, 224. Two students tie at 245; `argmax` returns the **first** maximum, index 0.

## Exercise: center each image

`imgs` has shape `(2, 2, 3)` (2 images of 2x3). Subtract each image's own mean (over its pixels) and print
the result, using `keepdims`.

```python exercise id=center
import numpy as np

imgs = np.arange(12, dtype=np.float64).reshape(2, 2, 3)
# TODO
```

```text expect id=center
[[[-2.5 -1.5 -0.5]
  [ 0.5  1.5  2.5]]

 [[-2.5 -1.5 -0.5]
  [ 0.5  1.5  2.5]]]
```

```python solution id=center
import numpy as np

imgs = np.arange(12, dtype=np.float64).reshape(2, 2, 3)
print(imgs - imgs.mean(axis=(1, 2), keepdims=True))
```

## Interview check

**Q: What does axis=0 mean?**
> The axis that gets collapsed (or that labels refer to). For a 2-D array `sum(axis=0)` gives one result per
> column, by reducing down the rows.

**Q: What does keepdims do and why?**
> Keeps reduced axes with length 1 so the result broadcasts back against the input, e.g. per-row centering.

**Q: `np.std` vs pandas `.std()`?**
> NumPy defaults to ddof=0 (population), pandas to ddof=1 (sample).

**Q: How do you get the top k without a full sort?**
> `np.argpartition(a, -k)[-k:]`, O(n), then sort just those k if order matters.

**Q: How are ties handled by argmax?**
> The first occurrence wins.
