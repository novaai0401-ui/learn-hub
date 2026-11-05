---
title: Reshaping, stacking and splitting
description: reshape and -1, ravel versus flatten, transpose and moveaxis, concatenate versus stack, vstack/hstack/column_stack, split and the reading order that reshape uses.
minutes: 12
objectives:
  - Reshape with confidence about element order
  - Pick concatenate vs stack correctly
  - Move axes for image and batch layouts
---

## Explain it like I'm 10

Think of 6 LEGO bricks in a line. **Reshaping** snaps them into a different rectangle, 2 rows of 3 or 3 rows of 2, without changing the order you read them in (left to right, top to bottom).

**Transposing** is different: it turns the rectangle on its side, so rows become columns.

**Stacking** puts two rectangles on top of each other or side by side. **Splitting** cuts one into pieces.

Tiny example: `[0 1 2 3 4 5]` reshaped to 2x3 is `[[0 1 2], [3 4 5]]`; transposed it is `[[0 3], [1 4], [2 5]]`.

Words used below: **ravel/flatten** = squash back into one line; **concatenate** = glue along an existing direction; **stack** = glue along a new direction.

## reshape keeps the reading order

`reshape` reads elements in C order (last axis fastest) and refills the new shape in the same order. One
dimension may be `-1`, meaning "whatever makes the size work". `order="F"` reads and writes column-major.

```python run
import numpy as np

a = np.arange(6, dtype=np.int64)
print(a.reshape(2, 3))
print(a.reshape(3, -1))
print(a.reshape(2, 3, order="F"))
m = a.reshape(2, 3)
print(m.T.reshape(-1))         # transposing changes the reading order: [0 3 1 4 2 5]
print(m.ravel(), np.shares_memory(m, m.ravel()), np.shares_memory(m, m.flatten()))
```

A classic bug: going from `(channels, h, w)` to `(h, w, channels)` with `reshape` scrambles pixels.
You need `np.transpose(x, (1, 2, 0))` or `np.moveaxis(x, 0, -1)`, which reorder axes; `reshape` only
regroups the flat sequence.

## Joining arrays

| Function | Axis | Shapes |
|---|---|---|
| `np.concatenate([a, b], axis=k)` | existing axis k | must match except on k |
| `np.stack([a, b], axis=k)` | **new** axis k | must be identical |
| `np.vstack` / `np.hstack` | rows / columns (1-D treated as a row for vstack) | |
| `np.column_stack` | 1-D arrays become columns | |

```python run
import numpy as np

a = np.array([1, 2, 3], dtype=np.int64)
b = np.array([4, 5, 6], dtype=np.int64)
print(np.concatenate([a, b]))
print(np.stack([a, b]).shape, np.stack([a, b], axis=1).shape)
print(np.vstack([a, b]))
print(np.column_stack([a, b]))
parts = np.split(np.arange(9, dtype=np.int64), 3)
print([p.tolist() for p in parts])
print([p.tolist() for p in np.array_split(np.arange(7, dtype=np.int64), 3)])
```

Appending inside a loop with `np.append` or `np.concatenate` copies the whole array each time, O(n^2).
Collect into a Python list and concatenate once, or preallocate.

## Exercise: channels last

`x` has shape `(3, 2, 2)` (channels, height, width). Print the shape after moving channels last, then the
pixel at height 1, width 0 (its 3 channel values).

```python exercise id=chlast
import numpy as np

x = np.arange(12, dtype=np.int64).reshape(3, 2, 2)
# TODO
```

```text expect id=chlast
(2, 2, 3)
[ 2  6 10]
```

```python solution id=chlast
import numpy as np

x = np.arange(12, dtype=np.int64).reshape(3, 2, 2)
y = np.moveaxis(x, 0, -1)
print(y.shape)
print(y[1, 0])
```

By hand: channel c holds `4c .. 4c+3`, and position (1, 0) is flat offset 2 in each channel: 2, 6, 10.

## Exercise: batch into windows

Split `np.arange(10)` into non-overlapping batches of 4, padding the last batch with -1, and print the
resulting `(3, 4)` matrix.

```python exercise id=batches
import numpy as np

x = np.arange(10, dtype=np.int64)
# TODO
```

```text expect id=batches
[[ 0  1  2  3]
 [ 4  5  6  7]
 [ 8  9 -1 -1]]
```

```python solution id=batches
import numpy as np

x = np.arange(10, dtype=np.int64)
n = -(-x.size // 4) * 4
print(np.pad(x, (0, n - x.size), constant_values=-1).reshape(-1, 4))
```

## Interview check

**Q: reshape vs transpose?**
> reshape regroups the flat element sequence into a new shape; transpose permutes axes (changes strides).
> Mixing them up scrambles data.

**Q: ravel vs flatten?**
> `ravel` returns a view when possible; `flatten` always copies.

**Q: concatenate vs stack?**
> concatenate joins along an existing axis; stack creates a new axis and needs identical shapes.

**Q: Why is `np.append` in a loop slow?**
> Each call allocates and copies the whole array: quadratic. Append to a list and convert once.

**Q: What does `-1` in reshape do?**
> Infers that dimension from the total size. Only one `-1` is allowed.
