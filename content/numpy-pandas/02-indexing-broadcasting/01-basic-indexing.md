---
title: Basic indexing and slicing
description: Integer and slice indexing in N dimensions, negative steps, Ellipsis and np.newaxis, and how each maps to a view.
minutes: 11
objectives:
  - Index and slice N-dimensional arrays fluently
  - Use Ellipsis and np.newaxis to add or skip axes
  - Know which index forms drop a dimension
---

## Explain it like I'm 10

An array is like a **chocolate box** with rows and columns. **Indexing** is pointing at one chocolate: "row 2, column 3". **Slicing** is taking a range: "rows 1 to 2, every other column". Counting starts at 0, and `-1` means "the last one".

Tiny example: `x = [10, 20, 30, 40]`. `x[0]` is 10, `x[-1]` is 40, `x[1:3]` is `[20, 30]` (stop is not included), `x[::-1]` is the box read backwards.

Words used below: **axis** = one direction of the box (rows are axis 0, columns axis 1); **dimension** = how many directions there are; **newaxis** = adding an extra direction of size 1, like putting the box inside a bigger box that holds just it; **Ellipsis** (`...`) = "all the directions I did not mention".

## One index per axis

`a[i, j]` is a single tuple index. `a[i][j]` gives the same value but builds an intermediate array first,
so prefer the tuple form. Each position in the tuple is one of:

| Index item | Effect on that axis | Dimension kept? |
|---|---|---|
| integer `2` | pick one position | **dropped** |
| slice `1:3`, `::-1` | range with step | kept |
| `np.newaxis` (`None`) | insert a new axis of length 1 | added |
| `...` (Ellipsis) | "as many `:` as needed" | kept |

Missing trailing indices mean `:`. So `a[0]` on a 3-D array is `a[0, :, :]`.

```python run
import numpy as np

a = np.arange(24, dtype=np.int64).reshape(2, 3, 4)
print(a[1, 2, 3], a[-1, -1, -1])
print(a[0, :, 1])            # shape (3,)
print(a[0, 1:2, 1].shape, a[0, 1, 1].shape if hasattr(a[0, 1, 1], "shape") else ())
print(a[..., 0])             # same as a[:, :, 0]
print(a[0, ::-1, ::2])       # reversed rows, every other column
print(a[:, None, 0, :].shape)
```

Keeping a dimension matters for broadcasting later: `a[:, 0]` has shape `(n,)` but `a[:, 0:1]` keeps
`(n, 1)`, which broadcasts against columns.

## Slices are views, assignments broadcast

```python run
import numpy as np

g = np.zeros((4, 5), dtype=np.int64)
g[1:3, 1:4] = 7          # scalar broadcast into a 2x3 window
g[:, -1] = [1, 2, 3, 4]  # 1-D array into a column
g[0] = np.arange(5)      # a whole row
print(g)
```

## Exercise: borders and interior

Given a 5x5 array of zeros, set the border to 1 and the interior (rows 1 to 3, columns 1 to 3) to its
row index times 10 plus its column index, using slicing only (no Python loops). Print the array.

```python exercise id=border
import numpy as np

g = np.zeros((5, 5), dtype=np.int64)
# TODO
print(g)
```

```text expect id=border
[[ 1  1  1  1  1]
 [ 1 11 12 13  1]
 [ 1 21 22 23  1]
 [ 1 31 32 33  1]
 [ 1  1  1  1  1]]
```

```python solution id=border
import numpy as np

g = np.zeros((5, 5), dtype=np.int64)
g[[0, -1], :] = 1
g[:, [0, -1]] = 1
r = np.arange(1, 4)
g[1:4, 1:4] = r[:, None] * 10 + r[None, :]
print(g)
```

## Exercise: reverse and every other

From `x = np.arange(10)` print, each on its own line: the reversed array, every third element starting at
index 1, and the last three elements in reverse order.

```python exercise id=steps
import numpy as np

x = np.arange(10, dtype=np.int64)
# TODO
```

```text expect id=steps
[9 8 7 6 5 4 3 2 1 0]
[1 4 7]
[9 8 7]
```

```python solution id=steps
import numpy as np

x = np.arange(10, dtype=np.int64)
print(x[::-1])
print(x[1::3])
print(x[:-4:-1])
```

## Interview check

**Q: Difference between `a[0, 1]` and `a[0][1]`?**
> Same value, but `a[0][1]` creates a temporary view `a[0]` first. With fancy indexes the two forms can
> even give different results, so always use the tuple form.

**Q: How do you add a dimension?**
> `a[:, np.newaxis]`, `a[:, None]`, `np.expand_dims(a, 1)` or `a.reshape(-1, 1)`.

**Q: What does `...` do?**
> Expands to as many full slices as needed, so `a[..., 0]` selects the first element of the last axis
> regardless of `ndim`.

**Q: Why does `a[:, 0]` vs `a[:, 0:1]` matter?**
> An integer drops the axis (shape `(n,)`); a length-1 slice keeps it (shape `(n, 1)`), which changes how
> the result broadcasts.

**Q: Is `x[::-1]` a copy?**
> No, a view with a negative stride. `np.flip` is the same.
