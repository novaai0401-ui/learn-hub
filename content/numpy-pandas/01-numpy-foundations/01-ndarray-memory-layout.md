---
title: The ndarray memory layout
description: An ndarray is a flat buffer plus a dtype, a shape and strides. Learn C and Fortran order, itemsize, nbytes and why this makes NumPy fast.
minutes: 15
objectives:
  - Name the four parts of an ndarray and how indexing uses them
  - Compute strides by hand for C and Fortran order
  - Explain why a NumPy array beats a Python list for numeric work
---

## Explain it like I'm 10

Picture an **egg carton**: one long tray, every cup the same size, every cup holding the same kind of thing. A Python list is more like a **bag of notes**, where each note says "the egg is in that drawer over there", so you keep walking to drawers.

A NumPy **array** (an `ndarray`, "n-dimensional array") is the egg carton. To find an egg you only need a rule: "each row of the carton is 4 cups long, each cup is 8 bytes wide". That rule is called the **strides**: how many steps you jump to get to the next row or the next cup.

Tiny example: the numbers `[[1, 2], [3, 4]]` sit in memory as one line `1 2 3 4`. To reach `4` (row 1, column 1) you jump 1 row (2 cups) plus 1 cup: cup number 3.

Words used below: **buffer** = the raw tray of bytes; **dtype** = what kind of egg is in each cup (whole numbers, decimals...); **shape** = how many rows and columns; **itemsize** = bytes per cup; **contiguous** = cups next to each other with no gaps.

## A Python list is an array of pointers

A Python `list` of a million floats is a million pointers, each pointing to a separate heap-allocated
`float` object (24 bytes each on CPython, plus the 8-byte pointer). Summing it means chasing pointers,
checking each object's type and unboxing it, one element at a time, in the interpreter.

An `ndarray` is a **single contiguous block of raw bytes** plus metadata that says how to read it:

| Part | What it is | Example for `np.zeros((3, 4), dtype=np.float64)` |
|---|---|---|
| data buffer | raw bytes | 96 bytes |
| `dtype` | how to interpret each element | `float64`, 8 bytes |
| `shape` | size of each dimension | `(3, 4)` |
| `strides` | bytes to step to get to the next element along each dimension | `(32, 8)` |

Because every element has the same type and the bytes are packed, a loop in C can stream through
memory with no type checks. That, plus SIMD instructions and CPU caches, is the whole "why is NumPy
fast" answer.

## Strides: how an index becomes a byte offset

For index `(i, j)` the element lives at byte `offset = i * strides[0] + j * strides[1]`.
In **C order** (row-major, the default) the last axis is contiguous, so for shape `(3, 4)` of 8-byte
floats the strides are `(4*8, 8) = (32, 8)`. In **Fortran order** (column-major) the first axis is
contiguous: `(8, 3*8) = (8, 24)`.

```python run
import numpy as np

a = np.arange(12, dtype=np.float64).reshape(3, 4)
print(a)
print("shape", a.shape, "ndim", a.ndim, "size", a.size)
print("itemsize", a.itemsize, "nbytes", a.nbytes)
print("C strides", a.strides)

f = np.asfortranarray(a)
print("F strides", f.strides)
print("C-contig", a.flags["C_CONTIGUOUS"], "F-contig", f.flags["F_CONTIGUOUS"])

# the byte offset formula, done by hand
i, j = 2, 1
off = i * a.strides[0] + j * a.strides[1]
print("offset", off, "-> element index", off // a.itemsize, "value", float(a[i, j]))
```

> Always pass an explicit integer dtype when the size matters. NumPy 2's default integer is `intp`,
> 64-bit on 64-bit Windows, Linux and macOS, but 32-bit on 32-bit platforms such as the WebAssembly build
> that runs these cells in your browser. `np.arange(12)` can therefore have itemsize 4 or 8.

## Transpose is free: it only swaps strides

`a.T` does not move any data. It returns a new array object over the same buffer with the shape and
strides reversed. That is why `a.T` is O(1), and also why `a.T` is no longer C-contiguous.

```python run
import numpy as np

a = np.arange(6, dtype=np.int64).reshape(2, 3)
t = a.T
print(a.strides, t.strides)
print("same buffer:", np.shares_memory(a, t))
print("t C-contiguous:", t.flags["C_CONTIGUOUS"])
s = a[:, ::2]            # every other column: stride along axis 1 doubles
print(s, s.strides)
```

## Why contiguity matters for speed

CPUs fetch memory in 64-byte cache lines. Walking along the contiguous axis uses every byte of each line;
walking across it touches a new line per element. Summing rows of a big C-ordered matrix is faster than
summing columns for this reason, and calling a C or Fortran library (BLAS, LAPACK) with the "wrong"
order can force a hidden copy. `np.ascontiguousarray(x)` makes the layout explicit.

## Exercise: predict the strides

Create a `float32` array of shape `(2, 3, 4)` in C order. Print its strides, then the strides of its
transpose with axes `(2, 0, 1)` (use `np.transpose`), then the byte offset of element `[1, 2, 3]` in
the original computed from its strides.

```python exercise id=strides
import numpy as np

x = np.zeros((2, 3, 4), dtype=np.float32)
# TODO: print x.strides
# TODO: print np.transpose(x, (2, 0, 1)).strides
# TODO: print the byte offset of x[1, 2, 3]
```

```text expect id=strides
(48, 16, 4)
(4, 48, 16)
92
```

```python solution id=strides
import numpy as np

x = np.zeros((2, 3, 4), dtype=np.float32)
print(x.strides)
print(np.transpose(x, (2, 0, 1)).strides)
print(1 * x.strides[0] + 2 * x.strides[1] + 3 * x.strides[2])
```

By hand: itemsize 4, last axis stride 4, middle `4*4 = 16`, first `3*16 = 48`. Transposing to
`(2, 0, 1)` reorders strides to `(4, 48, 16)`. Offset `48 + 32 + 12 = 92`.

## Exercise: list versus array memory

Using `sys.getsizeof`, print the total bytes of a list of 1000 Python floats (the list itself plus each
float object) and the `nbytes` of the equivalent `float64` array, as two integers on one line.

```python exercise id=listmem
import sys
import numpy as np

vals = [float(i) for i in range(1000)]
arr = np.array(vals, dtype=np.float64)
# TODO: print list_total, arr.nbytes
```

```text expect id=listmem
True 8000
```

```python solution id=listmem
import sys
import numpy as np

vals = [float(i) for i in range(1000)]
arr = np.array(vals, dtype=np.float64)
list_total = sys.getsizeof(vals) + sum(sys.getsizeof(v) for v in vals)
print(list_total > 3 * arr.nbytes, arr.nbytes)
```

The solution prints a comparison rather than the exact list size, because `sys.getsizeof` of a list
depends on over-allocation and pointer width; the point is that the list costs more than three times as much.

## Interview check

**Q: Why is a NumPy array faster than a Python list for numeric work?**
> Homogeneous, packed, contiguous memory: the loop runs in compiled C over raw values with no per-element
> type dispatch or pointer chasing, uses SIMD, and is cache friendly. A list holds pointers to boxed objects.

**Q: What are strides?**
> A tuple of byte steps, one per dimension: how many bytes to move to reach the next element along that
> axis. Offset of `(i, j)` is `i*s0 + j*s1`. Strides make transposes, slicing with steps and broadcasting
> possible without copying.

**Q: What does `a.T` cost?**
> O(1). It creates a new view with reversed shape and strides over the same buffer. No data moves; the
> result is F-contiguous if `a` was C-contiguous.

**Q: C order vs Fortran order?**
> C (row-major) makes the last axis contiguous, Fortran (column-major) the first. Choose the order that
> matches your access pattern or the library you call (LAPACK expects Fortran order) to avoid copies.

**Q: Can strides be zero or negative?**
> Yes. `a[::-1]` has a negative stride (a view reading backwards), and `np.broadcast_to` produces
> stride 0, repeating one element without storing copies.
