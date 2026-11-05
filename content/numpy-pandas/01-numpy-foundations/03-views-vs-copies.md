---
title: Views versus copies
description: Which operations return views over the same buffer and which copy, how to check with base and np.shares_memory, and the NumPy 2 copy keyword.
minutes: 13
objectives:
  - Predict whether an operation returns a view or a copy
  - Prove it with np.shares_memory and .base
  - Use the copy= keyword and np.asarray correctly
---

## Explain it like I'm 10

Imagine a class photo. A **view** is a pair of binoculars pointed at part of the photo: you see only the front row, but if someone draws a moustache on the photo, you see it through the binoculars too. A **copy** is a photocopy of the front row: drawing on the original does not change it.

Tiny example: `a = [1, 2, 3, 4]`, `v = a[1:3]` is binoculars on `2, 3`. Set `v[0] = 99` and `a` becomes `[1, 99, 3, 4]`.

Words used below: **buffer** = the actual photo (the memory); **base** = which array owns the photo; **slicing** = picking a range with `start:stop:step`; **fancy indexing** = picking positions from a list like `a[[0, 3]]`.

## The rule

A **view** is a new array object that reuses another array's buffer with different shape, strides or
offset. Writing through a view changes the original. A **copy** owns fresh memory.

| Operation | Result |
|---|---|
| basic slicing `a[1:3]`, `a[::2]`, `a[..., 0]`, `a[None]` | view |
| `a.T`, `a.transpose()`, `a.swapaxes()` | view |
| `a.reshape(...)` | view when strides allow, otherwise a copy |
| `a.ravel()` | view if contiguous, else copy |
| `a.view(dtype)` | view, reinterpreting bytes |
| fancy indexing `a[[0, 2]]`, boolean `a[a > 0]` | **copy** |
| `a.flatten()`, `a.copy()`, `np.array(a)` | copy |
| arithmetic `a + 1` | new array |

The reason fancy indexing must copy: an arbitrary set of positions cannot be described by a single
offset plus constant strides.

```python run
import numpy as np

a = np.arange(10, dtype=np.int64)
s = a[2:6]
s[0] = 99
print(a)                       # changed through the view
print(s.base is a, np.shares_memory(a, s))

f = a[[2, 3]]
f[0] = -1
print(a[2], np.shares_memory(a, f))     # fancy index: copy, original untouched

m = np.arange(6, dtype=np.int64).reshape(2, 3)
print(np.shares_memory(m, m.T.reshape(6)))   # T is not contiguous so reshape(6) must copy
print(np.shares_memory(m, m.ravel()), np.shares_memory(m, m.flatten()))
```

## A view keeps the whole buffer alive

`small = big[:10]` holds a reference to `big`'s entire buffer through `.base`. If `big` is a gigabyte
and you only keep `small`, the gigabyte stays allocated. Use `big[:10].copy()` when you keep a small
piece of a large array.

## The copy keyword in NumPy 2

`np.array(x, copy=...)` now has three meanings:

| Value | Meaning |
|---|---|
| `copy=True` (default for `np.array`) | always copy |
| `copy=None` | copy only if needed (what `np.asarray` does) |
| `copy=False` | **never** copy; raise `ValueError` if a copy is required |

In NumPy 1.x `copy=False` meant "copy if needed", so code written for 1.x should switch to
`np.asarray`.

```python run
import numpy as np

a = np.arange(4, dtype=np.float64)
print(np.asarray(a) is a)                    # no copy needed
print(np.shares_memory(np.asarray(a, dtype=np.float64), a))
try:
    np.array(a, dtype=np.int64, copy=False)  # a dtype change requires a copy
except ValueError as e:
    print("ValueError")
```

## Exercise: classify operations

For each operation on `a = np.arange(12, dtype=np.int64).reshape(3, 4)` print `view` or `copy` using
`np.shares_memory`: `a[1]`, `a[:, 1]`, `a[[0, 1]]`, `a[a > 5]`, `a.reshape(4, 3)`, `a.T.ravel()`.
Print them on one line separated by spaces.

```python exercise id=viewcopy
import numpy as np

a = np.arange(12, dtype=np.int64).reshape(3, 4)
ops = [a[1], a[:, 1], a[[0, 1]], a[a > 5], a.reshape(4, 3), a.T.ravel()]
# TODO
```

```text expect id=viewcopy
view view copy copy view copy
```

```python solution id=viewcopy
import numpy as np

a = np.arange(12, dtype=np.int64).reshape(3, 4)
ops = [a[1], a[:, 1], a[[0, 1]], a[a > 5], a.reshape(4, 3), a.T.ravel()]
print(" ".join("view" if np.shares_memory(a, o) else "copy" for o in ops))
```

## Exercise: zero the negatives in place

Write `clip_neg(x)` that sets negative values of `x` to 0 **in place** (no new array returned) and use
it on a slice so that the original array is modified.

```python exercise id=inplace
import numpy as np

def clip_neg(x):
    pass  # TODO

a = np.array([-1, 2, -3, 4, -5, 6], dtype=np.int64)
clip_neg(a[::2])
print(a)
```

```text expect id=inplace
[0 2 0 4 0 6]
```

```python solution id=inplace
import numpy as np

def clip_neg(x):
    x[x < 0] = 0          # boolean *assignment* writes into x (it is __setitem__, not a copy)

a = np.array([-1, 2, -3, 4, -5, 6], dtype=np.int64)
clip_neg(a[::2])
print(a)
```

Note the subtlety: `a[mask]` as an *expression* copies, but `a[mask] = v` is `__setitem__` and writes in place.
Same for `np.clip(x, 0, None, out=x)`.

## Interview check

**Q: Does slicing copy in NumPy?**
> Basic slicing never copies: it returns a view. Fancy and boolean indexing always copy. (Python lists
> are the opposite: slicing a list copies.)

**Q: How do you check if two arrays share memory?**
> `np.shares_memory(a, b)` (exact) or `np.may_share_memory` (fast bounds check). `.base` points at the
> owner for views.

**Q: When does reshape copy?**
> When the requested shape cannot be expressed with strides over the existing buffer, typically after a
> transpose or non-unit-step slicing. Assigning to `a.shape` instead raises rather than copying.

**Q: What changed about `copy=False`?**
> In NumPy 2 it means never copy and raises if impossible. Use `np.asarray` for "copy only if needed".

**Q: Why might a tiny slice keep huge memory alive?**
> A view references its base buffer; the whole buffer stays allocated as long as the view lives.
> `.copy()` the slice to release it.
