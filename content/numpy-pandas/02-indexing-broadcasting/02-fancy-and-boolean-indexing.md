---
title: Fancy and boolean indexing
description: Integer-array indexing, how index arrays broadcast together, np.ix_, boolean masks, np.where, np.nonzero and the add.at trap with repeated indices.
minutes: 14
objectives:
  - Gather and scatter with integer arrays
  - Filter with boolean masks and combine conditions correctly
  - Avoid the repeated-index assignment trap
---

## Explain it like I'm 10

**Fancy indexing** is handing someone a shopping list of positions: "give me item 4, then item 0, then item 0 again". You get a new basket with exactly those items, in that order.

**Boolean indexing** is a sieve: you make a yes/no card for every item (`True` = keep) and shake. Tiny example: `ages = [8, 15, 30]`, the card `ages > 10` is `[False, True, True]`, and `ages[ages > 10]` gives `[15, 30]`.

Words used below: **mask** = that yes/no card; **gather** = pick items by position; **scatter** = put values back into positions.

## Integer arrays gather

Passing an integer array as an index picks those positions, producing a **copy** whose shape is the
shape of the index array.

```python run
import numpy as np

x = np.array([10, 20, 30, 40, 50], dtype=np.int64)
print(x[[4, 0, 0, 2]])                         # repeats allowed
print(x[np.array([[0, 1], [3, 4]])])           # result has the index's shape

m = np.arange(12, dtype=np.int64).reshape(3, 4)
rows = np.array([0, 2])
cols = np.array([1, 3])
print(m[rows, cols])          # pairs: (0,1) and (2,3) -> 2 values
print(m[np.ix_(rows, cols)])  # cross product: 2x2 block
print(m[rows[:, None], cols]) # same as ix_, via broadcasting
```

Multiple index arrays are **broadcast together** and zipped into coordinate tuples. That is why
`m[[0, 2], [1, 3]]` gives two elements, not a 2x2 block. `np.ix_` builds the open mesh that gives the block.

## Boolean masks filter

A boolean array of the same shape selects the `True` positions and returns a flat 1-D copy.
Combine conditions with `&`, `|`, `~` and **parentheses**, because `&` binds tighter than `>`.
`and`/`or` raise "truth value of an array is ambiguous".

```python run
import numpy as np

a = np.array([3, -1, 7, 0, -5, 8], dtype=np.int64)
mask = (a > 0) & (a % 2 == 1)
print(mask, a[mask])
print(np.nonzero(a < 0)[0])          # indices of True
print(np.where(a < 0, 0, a))         # elementwise choose
print(np.count_nonzero(a > 0), (a > 0).mean())
a[a < 0] *= -1                       # boolean assignment is in place
print(a)
```

## The repeated-index trap

`x[idx] += 1` is `x[idx] = x[idx] + 1`: the gathered values are computed once and written back, so a
repeated index is only incremented **once**. Use the unbuffered `np.add.at` or `np.bincount`.

```python run
import numpy as np

x = np.zeros(3, dtype=np.int64)
idx = np.array([0, 0, 2, 0])
x[idx] += 1
print(x)                          # [1 0 1], not [3 0 1]
y = np.zeros(3, dtype=np.int64)
np.add.at(y, idx, 1)
print(y, np.bincount(idx, minlength=3))
```

## Exercise: one-hot encode

Turn `labels = [2, 0, 1, 2]` with 3 classes into a one-hot `int64` matrix of shape (4, 3) with a single
fancy-index assignment, then print it and the class counts as `matrix.sum(axis=0)`.

```python exercise id=onehot
import numpy as np

labels = np.array([2, 0, 1, 2])
# TODO
```

```text expect id=onehot
[[0 0 1]
 [1 0 0]
 [0 1 0]
 [0 0 1]]
[1 1 2]
```

```python solution id=onehot
import numpy as np

labels = np.array([2, 0, 1, 2])
oh = np.zeros((labels.size, 3), dtype=np.int64)
oh[np.arange(labels.size), labels] = 1
print(oh)
print(oh.sum(axis=0))
```

## Exercise: replace outliers

Replace values in `v` that are more than 2 standard deviations (population std, `ddof=0`) from the mean
with the median of `v`. Print the result as a list of floats rounded to 1 decimal.

```python exercise id=outliers
import numpy as np

v = np.array([10.0, 12.0, 11.0, 13.0, 95.0, 12.0, 11.0, 10.0])
# TODO
```

```text expect id=outliers
[10.0, 12.0, 11.0, 13.0, 11.5, 12.0, 11.0, 10.0]
```

```python solution id=outliers
import numpy as np

v = np.array([10.0, 12.0, 11.0, 13.0, 95.0, 12.0, 11.0, 10.0])
z = np.abs(v - v.mean()) > 2 * v.std()
out = np.where(z, np.median(v), v)
print([round(float(t), 1) for t in out])
```

Check: mean 21.75, std about 27.7, so only 95 is beyond 55.4 above the mean; median of the original is 11.5.

## Interview check

**Q: Why does `m[[0, 2], [1, 3]]` return 2 elements, not a 2x2 block?**
> Index arrays broadcast together into coordinate pairs (0,1) and (2,3). Use `np.ix_` or
> `rows[:, None]` for the cross product.

**Q: Why use `&` not `and` with masks?**
> `and` calls `bool()` on the whole array, which is ambiguous. `&` is elementwise; wrap each comparison in
> parentheses because `&` has higher precedence than comparisons.

**Q: Is `a[mask]` a view?**
> No, it is a copy (1-D). But `a[mask] = v` writes in place.

**Q: How do you count occurrences per index with repeats?**
> `np.add.at(x, idx, 1)` or `np.bincount(idx)`. `x[idx] += 1` counts each distinct index once.

**Q: `np.where` with one argument?**
> Equivalent to `np.nonzero`: returns a tuple of index arrays of the True positions.
