---
title: Broadcasting rules
description: The three broadcasting rules, how stride-0 views make them free, column normalisation, outer operations and a loop-free pairwise distance matrix.
minutes: 15
objectives:
  - Apply the broadcasting rules to predict result shapes or errors
  - Normalise columns and rows without loops
  - Build a pairwise distance matrix and know its memory cost
---

## Explain it like I'm 10

You have 3 kids and want to give each of them the same 2 sweets. You do not write the list "2, 2, 2"; you just say "everyone gets 2". **Broadcasting** is NumPy doing that: a small thing is stretched to match a bigger one, without really copying it.

Tiny example: `[[1, 2, 3], [4, 5, 6]] + [10, 20, 30]` adds the row `[10, 20, 30]` to *each* row: `[[11, 22, 33], [14, 25, 36]]`. And `[[1], [2]] + [10, 20]` makes a 2x2 "times table" of sums: `[[11, 21], [12, 22]]`.

The rule in one line: line the shapes up from the right; each pair of sizes must be equal, or one of them must be 1 (which gets stretched).

Words used below: **shape** = sizes per direction, like `(2, 3)`; **stride 0** = "stay on the same cup", the trick that makes stretching free.

## The rules

To combine arrays of shapes A and B, NumPy compares shapes **from the right**:

1. If the arrays have different `ndim`, prepend 1s to the shorter shape.
2. Two dimensions are compatible if they are equal or one of them is 1.
3. A dimension of 1 is stretched to match the other. Otherwise: `ValueError: operands could not be broadcast together`.

| A | B | Result |
|---|---|---|
| `(3, 4)` | `(4,)` | `(3, 4)` |
| `(3, 4)` | `(3,)` | error (4 vs 3) |
| `(3, 1)` | `(1, 4)` | `(3, 4)` |
| `(5, 1, 7)` | `(6, 1)` | `(5, 6, 7)` |
| `(2, 3)` | `()` scalar | `(2, 3)` |

Stretching never copies: NumPy uses a stride of 0 for the broadcast axis.

```python run
import numpy as np

row = np.array([1, 2, 3], dtype=np.int64)
b = np.broadcast_to(row, (4, 3))
print(b.strides, b.flags.writeable)
print(np.broadcast_shapes((5, 1, 7), (6, 1)))
col = np.array([[10], [20]], dtype=np.int64)
print(col + row)                   # (2,1) + (3,) -> (2,3)
try:
    np.ones((3, 4)) + np.ones(3)
except ValueError as e:
    print("ValueError:", str(e).split(" with")[0])
```

## Normalising columns and rows

Column statistics have shape `(n_cols,)`, which broadcasts against `(n_rows, n_cols)` directly.
Row statistics have shape `(n_rows,)` and need `keepdims=True` or `[:, None]`.

```python run
import numpy as np

X = np.array([[1.0, 200.0], [2.0, 400.0], [3.0, 600.0]])
Z = (X - X.mean(axis=0)) / X.std(axis=0)
print(np.round(Z, 4))
R = X / X.sum(axis=1, keepdims=True)    # each row sums to 1
print(np.round(R, 4), R.sum(axis=1))
```

## Pairwise distances without loops

For points `P` of shape `(n, d)` and `Q` of shape `(m, d)`, `P[:, None, :] - Q[None, :, :]` has shape
`(n, m, d)`. Summing squares over the last axis gives `(n, m)`. That intermediate is `n*m*d` elements: for
large inputs use the identity `|p-q|^2 = |p|^2 + |q|^2 - 2 p.q`, which needs only `(n, m)` memory and one matmul.

```python run
import numpy as np

P = np.array([[0.0, 0.0], [3.0, 4.0]])
Q = np.array([[0.0, 0.0], [6.0, 8.0], [3.0, 0.0]])
D = np.sqrt(((P[:, None, :] - Q[None, :, :]) ** 2).sum(axis=-1))
print(D)
sq = (P**2).sum(1)[:, None] + (Q**2).sum(1)[None, :] - 2 * P @ Q.T
print(np.allclose(np.sqrt(np.maximum(sq, 0)), D))
```

`np.maximum(sq, 0)` guards against tiny negative values from rounding, a classic gotcha.

## Exercise: min-max scale each column

Scale each column of `X` to the range [0, 1] with `(X - min) / (max - min)` using broadcasting. Print the
result rounded to 3 decimals.

```python exercise id=minmax
import numpy as np

X = np.array([[1.0, 10.0, 5.0], [3.0, 30.0, 5.5], [2.0, 20.0, 6.0]])
# TODO
```

```text expect id=minmax
[[0.  0.  0. ]
 [1.  1.  0.5]
 [0.5 0.5 1. ]]
```

```python solution id=minmax
import numpy as np

X = np.array([[1.0, 10.0, 5.0], [3.0, 30.0, 5.5], [2.0, 20.0, 6.0]])
lo, hi = X.min(axis=0), X.max(axis=0)
print(np.round((X - lo) / (hi - lo), 3))
```

## Exercise: nearest centroid

Assign each point in `P` to the index of its nearest centroid in `C` (Euclidean), with no Python loops.
Print the label array.

```python exercise id=nearest
import numpy as np

P = np.array([[0.0, 0.1], [5.0, 5.2], [0.3, -0.2], [9.0, 0.5], [4.8, 4.9]])
C = np.array([[0.0, 0.0], [5.0, 5.0], [9.0, 0.0]])
# TODO
```

```text expect id=nearest
[0 1 0 2 1]
```

```python solution id=nearest
import numpy as np

P = np.array([[0.0, 0.1], [5.0, 5.2], [0.3, -0.2], [9.0, 0.5], [4.8, 4.9]])
C = np.array([[0.0, 0.0], [5.0, 5.0], [9.0, 0.0]])
d2 = ((P[:, None, :] - C[None, :, :]) ** 2).sum(-1)
print(d2.argmin(axis=1))
```

## Interview check

**Q: State the broadcasting rules.**
> Align shapes from the right, pad the shorter with leading 1s, each dimension pair must be equal or contain
> a 1, and 1s stretch. Otherwise ValueError.

**Q: Does broadcasting copy data?**
> No. The stretched axis gets stride 0. The *result* of the operation is a new full-size array, though,
> and large broadcast intermediates (like `(n, m, d)` differences) can exhaust memory.

**Q: Why does `X - X.mean(axis=1)` fail for a (3, 4) X?**
> The row means have shape `(3,)`, aligned against the last axis of length 4. Use `keepdims=True` or
> `[:, None]`.

**Q: How to compute an outer product?**
> `a[:, None] * b[None, :]`, `np.outer(a, b)` or `np.multiply.outer(a, b)`.

**Q: Memory-efficient pairwise distances?**
> Expand `|p|^2 + |q|^2 - 2PQ^T` so the only big array is `(n, m)`, compute in chunks if needed, clamp
> negatives to 0 before `sqrt`.
