---
title: numpy, the common substrate
description: dtypes, shapes, broadcasting, views versus copies and vectorization, the ideas every tensor library inherits.
minutes: 14
objectives:
  - Predict the shape of a broadcast result
  - Tell a view from a copy
  - Replace a Python loop with a vectorized expression
---

## Explain it like I'm 10

**What it is for:** numpy holds lots of numbers in a grid and does maths on the whole grid at once, very fast.

**Analogy:** a teacher marking 30 tests one by one is a Python loop. A machine that marks all 30 in one go is numpy. **Vectorized** means "do it to the whole grid in one step".

**Words:** the **shape** is the grid's size, like `(4, 3)` for 4 rows and 3 columns. **Broadcasting** means a small grid is stretched to fit a big one, like adding the same bonus marks row to every student's row. A **view** is a window onto the same numbers (change it and the original changes); a **copy** is a photocopy (changes stay on the photocopy). A **dtype** is the kind of number stored, such as whole numbers or decimals, and how many bytes each takes.

**Tiny example:** `np.array([1, 2, 3]) * 10` gives `[10, 20, 30]` without writing a loop.

PyTorch tensors and JAX arrays copy numpy's semantics almost exactly. They use the same broadcasting rules, the same
slicing and similar dtype names, so you only have to learn them once.

## Broadcasting

Align shapes from the **right**. Two dimensions are compatible if they are equal or one of them is 1. Missing leading
dimensions count as 1.

```python run
import numpy as np
X = np.arange(12, dtype=np.float64).reshape(4, 3)    # 4 samples, 3 features
mu = X.mean(axis=0)                                   # shape (3,)
sd = X.std(axis=0)
Z = (X - mu) / sd                                     # (4,3) - (3,) -> (4,3)
print(Z.shape, np.round(Z[0], 4).tolist())

# pairwise distances without loops: (4,1,3) - (1,4,3) -> (4,4,3)
D = np.sqrt(((X[:, None, :] - X[None, :, :]) ** 2).sum(-1))
print(D.shape, round(float(D[0, 3]), 4))
```

Rows 0 and 3 differ by 9 in each of the 3 features, so `D[0,3]` is `sqrt(3*81) = 15.5885`.

## Views and copies

Basic slicing returns a **view**, which shares memory. Fancy indexing (an integer array or a boolean mask) returns a
**copy**. `reshape` returns a view when it can. PyTorch behaves the same way, and `.contiguous()` exists because a
transposed view has non-standard strides.

```python run
import numpy as np
a = np.zeros(6)
s = a[1:4]; s[:] = 7          # view: writes through
f = a[[0, 5]]; f[:] = 9       # copy: does not
print(a.tolist())
b = np.arange(6, dtype=np.int64).reshape(2, 3).T
print(b.flags["C_CONTIGUOUS"], b.strides)
```

## dtypes that matter in AI

| dtype | bytes | Used for |
|---|---|---|
| float32 | 4 | default for training weights |
| float16 / bfloat16 | 2 | mixed precision; bf16 keeps float32's exponent range |
| int8 / 4-bit | 1 / 0.5 | quantized inference |
| int64 | 8 | token ids and labels (PyTorch `cross_entropy` wants `long` targets) |

numpy has no bfloat16. That is one reason the frameworks have their own tensor type.

## Exercise: softmax that does not overflow

Write a row-wise `softmax(x)` for a 2-D array that subtracts the row max first. Print each row rounded to 4 places.

```python exercise id=softmax
import numpy as np

def softmax(x):
    # TODO: stable, row-wise
    return x

x = np.array([[1.0, 2.0, 3.0], [1000.0, 1000.0, 1000.0]])
for row in softmax(x):
    print(np.round(row, 4).tolist())
```

```text expect id=softmax
[0.09, 0.2447, 0.6652]
[0.3333, 0.3333, 0.3333]
```

```python solution id=softmax
import numpy as np

def softmax(x):
    z = x - x.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)

x = np.array([[1.0, 2.0, 3.0], [1000.0, 1000.0, 1000.0]])
for row in softmax(x):
    print(np.round(row, 4).tolist())
```

Without the subtraction, `exp(1000)` is `inf` and the second row becomes `nan`.

## Exercise: predict a broadcast shape

Write `broadcast_shape(a, b)` that applies the rule above to two shape tuples and returns the result shape, or the
string `"error"` when they are incompatible. The last line compares your answers with `np.broadcast_shapes`.

```python exercise id=bshape
import numpy as np

def broadcast_shape(a, b):
    # TODO: pad the shorter shape with leading 1s, then compare pairs from the right
    return ()

cases = [((4, 3), (3,)), ((4, 1, 3), (1, 4, 3)), ((2, 3), (3, 2)), ((5, 1), (1,)), ((8, 1, 6, 1), (7, 1, 5))]
for a, b in cases:
    print(a, b, "->", broadcast_shape(a, b))
def ref(a, b):
    try: return tuple(np.broadcast_shapes(a, b))
    except ValueError: return "error"
print(all(broadcast_shape(a, b) == ref(a, b) for a, b in cases))
```

```text expect id=bshape
(4, 3) (3,) -> (4, 3)
(4, 1, 3) (1, 4, 3) -> (4, 4, 3)
(2, 3) (3, 2) -> error
(5, 1) (1,) -> (5, 1)
(8, 1, 6, 1) (7, 1, 5) -> (8, 7, 6, 5)
True
```

```python solution id=bshape
def broadcast_shape(a, b):
    n = max(len(a), len(b))
    a = (1,) * (n - len(a)) + tuple(a); b = (1,) * (n - len(b)) + tuple(b)
    out = []
    for x, y in zip(a, b):
        if x != y and 1 not in (x, y):
            return "error"
        out.append(max(x, y))
    return tuple(out)

import numpy as np
cases = [((4, 3), (3,)), ((4, 1, 3), (1, 4, 3)), ((2, 3), (3, 2)), ((5, 1), (1,)), ((8, 1, 6, 1), (7, 1, 5))]
for a, b in cases:
    print(a, b, "->", broadcast_shape(a, b))
def ref(a, b):
    try: return tuple(np.broadcast_shapes(a, b))
    except ValueError: return "error"
print(all(broadcast_shape(a, b) == ref(a, b) for a, b in cases))
```

By hand: `(8, 1, 6, 1)` and `(7, 1, 5)` pad to `(8, 1, 6, 1)` and `(1, 7, 1, 5)`; every pair has a 1 or is equal, so the
result is `(8, 7, 6, 5)`. `(2, 3)` against `(3, 2)` fails on the last pair, 3 against 2.

## Interview check

**Q: State the broadcasting rule.**
> Compare shapes from the trailing dimension backwards. Each pair must be equal or contain a 1, and missing leading dimensions are treated as 1. The result takes the larger size in each position. If any pair conflicts, it is an error.

**Q: Why does `x.T.view(-1)` fail in PyTorch while `x.T.reshape(-1)` works?**
> `.T` creates a view with swapped strides, so it is not contiguous. `view` requires a compatible memory layout and refuses. `reshape` falls back to a copy when needed. `x.T.contiguous().view(-1)` also works.

**Q: Why subtract the max in softmax?**
> Softmax does not change when you add a constant to all logits, and subtracting the max makes the largest exponent `exp(0)=1`, so nothing overflows. Libraries combine this with the log for `log_softmax` and cross-entropy.

**Q: bfloat16 versus float16?**
> Both are 16 bits. bfloat16 keeps float32's 8 exponent bits, giving the same range with less precision, so it rarely overflows and usually needs no loss scaling. float16 has more mantissa bits but a small range, so training in fp16 needs a gradient scaler.

**Q: How do you know whether an operation copied?**
> Use `np.shares_memory(a, b)` or check `.base`; in PyTorch, compare `data_ptr()`. As a rule, basic slices and reshapes are views, while fancy indexing, boolean masks and most arithmetic create new arrays.
