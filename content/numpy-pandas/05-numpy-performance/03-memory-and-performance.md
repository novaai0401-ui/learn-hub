---
title: Memory and performance
description: Temporaries and in-place operations, choosing smaller dtypes, cache-friendly access, sliding_window_view and the as_strided danger, cumsum moving averages, memmap for data larger than RAM, and the threads behind BLAS.
minutes: 15
objectives:
  - Cut memory with in-place ops, out= and dtype choices
  - Build windows without copies, and know why as_strided is dangerous
  - Process arrays larger than memory
---

## Explain it like I'm 10

Your desk is small (the **RAM**, the computer's working memory). Every time you do `a * 2 + 1`, NumPy makes a
fresh sheet of paper for `a * 2`, then another for `+ 1`: **temporaries**. With big sheets your desk fills up.
Writing the answer onto the same sheet (**in place**) saves space.

A **sliding window** is like reading a long word through a small cardboard slot that you slide one letter at
a time: you see `abc`, then `bcd`, then `cde` without rewriting the word.

Tiny example: moving average of `[1, 2, 3, 4]` with window 2 is `[1.5, 2.5, 3.5]`.

Words used below: **cache** = a tiny super-fast memory next to the CPU; **memmap** = treating a file on disk
like an array, loading only the parts you touch; **BLAS** = the fast maths library NumPy calls for matrix work.

## Temporaries and in-place operations

`y = a * 2 + 1` allocates two full arrays. `np.multiply(a, 2, out=a); a += 1` allocates none. In-place
operators (`+=`, `*=`) write into the existing buffer, which also means **every view of it changes**.

```python run
import numpy as np

a = np.ones(1_000_000, dtype=np.float64)
print(a.nbytes // 1_000_000, "MB")
buf = a.copy()
np.multiply(buf, 2, out=buf); buf += 1
print(float(buf[0]), np.shares_memory(buf, a))
print(np.ones(1_000_000, dtype=np.float32).nbytes // 1_000_000, "MB as float32")
print(np.zeros(1_000_000, dtype=np.int8).nbytes // 1_000_000, "MB as int8")
```

Dtype choice is the biggest lever: `float32` halves memory, `int8`/`uint8`/`bool` for flags and small codes,
`np.float16` mainly for storage. Check the ranges first (previous lessons).

## Windows without copies

`np.lib.stride_tricks.sliding_window_view(x, w)` returns a read-only **view** of shape `(n-w+1, w)` that reuses
`x`'s buffer with a repeated stride. `as_strided` lets you set arbitrary shapes and strides, and can read out of
bounds memory or create overlapping writable views; prefer `sliding_window_view`.

For a moving average, the `cumsum` trick is O(n) regardless of window size:
`(c[w:] - c[:-w]) / w` with `c = cumsum` padded by a leading zero.

```python run
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

x = np.array([1.0, 2.0, 3.0, 4.0, 5.0, 6.0])
W = sliding_window_view(x, 3)
print(W.shape, W.strides, np.shares_memory(W, x), W.flags.writeable)
print(W.mean(axis=1))
c = np.concatenate([[0.0], np.cumsum(x)])
print((c[3:] - c[:-3]) / 3)
```

## Arrays bigger than RAM

* `np.memmap(path, dtype, mode, shape)` maps a binary file into memory: the OS pages in only what you touch.
* `np.load(path, mmap_mode="r")` does the same for `.npy` files.
* Process in **chunks** and combine partial results (sum, count, min/max are easy; mean = sum/count; variance
  via Welford or by combining counts, means and M2).

```python
# production pattern (static: these cells cannot write large files)
arr = np.load("features.npy", mmap_mode="r")         # no full read
total, count = 0.0, 0
for start in range(0, arr.shape[0], 1_000_000):
    chunk = np.asarray(arr[start:start + 1_000_000], dtype=np.float64)
    total += chunk.sum(); count += chunk.shape[0]
mean = total / count
```

## Threads

NumPy element-wise ufuncs run on one core. Matrix multiply, `solve`, `svd` run in BLAS, which is usually
multithreaded; control it with `OMP_NUM_THREADS` / `OPENBLAS_NUM_THREADS` or `threadpoolctl`. In a pod with 2
CPUs, BLAS defaulting to the host's 64 cores causes oversubscription and slowdowns. Many ufuncs release the GIL,
so Python threads can parallelise large array work.

## Exercise: moving average with cumsum

Implement `moving_average(x, w)` with the cumsum trick (no loops, no sliding_window_view). Print it for the
data below with w=3, rounded to 3.

```python exercise id=movavg
import numpy as np

def moving_average(x, w):
    pass  # TODO

x = np.array([3.0, 5.0, 2.0, 8.0, 7.0, 1.0])
print(np.round(moving_average(x, 3), 3))
```

```text expect id=movavg
[3.333 5.    5.667 5.333]
```

```python solution id=movavg
import numpy as np

def moving_average(x, w):
    c = np.concatenate([[0.0], np.cumsum(x)])
    return (c[w:] - c[:-w]) / w

x = np.array([3.0, 5.0, 2.0, 8.0, 7.0, 1.0])
print(np.round(moving_average(x, 3), 3))
```

By hand: (3+5+2)/3, (5+2+8)/3, (2+8+7)/3, (8+7+1)/3 = 3.333, 5, 5.667, 5.333.

## Exercise: chunked mean and std

Compute the mean and population std of `data` by processing chunks of 4 elements, combining only sums and sums of
squares (in float64). Print both rounded to 4 and whether they match `np.mean`/`np.std`.

```python exercise id=chunked
import numpy as np

data = np.arange(1, 11, dtype=np.float64)
# TODO
```

```text expect id=chunked
5.5 2.8723 True
```

```python solution id=chunked
import numpy as np

data = np.arange(1, 11, dtype=np.float64)
s = ss = 0.0; n = 0
for i in range(0, data.size, 4):
    ch = data[i:i + 4]
    s += ch.sum(); ss += (ch ** 2).sum(); n += ch.size
mean = s / n
std = (ss / n - mean ** 2) ** 0.5
print(round(mean, 4), round(std, 4), bool(np.isclose(mean, data.mean()) and np.isclose(std, data.std())))
```

Sum-of-squares is fine here because the values are small; for data with a large mean, combine per-chunk
`(count, mean, M2)` (Chan's parallel algorithm) to avoid cancellation.

## Interview check

**Q: How do you reduce NumPy memory use?**
> Smaller dtypes, in-place ops and `out=`, avoid huge broadcast temporaries, process in chunks, memmap,
> and `.copy()` small slices of big arrays so the big buffer can be freed.

**Q: What does `sliding_window_view` return?**
> A read-only view with an extra window axis using overlapping strides; no data copied.

**Q: Why is `as_strided` dangerous?**
> No bounds checking: wrong strides read garbage or crash, and writable overlapping views make writes alias.

**Q: Is NumPy multithreaded?**
> BLAS/LAPACK calls usually are; plain ufuncs are single-threaded but release the GIL. Limit BLAS threads in containers.

**Q: Fastest moving average?**
> Cumsum difference, O(n) independent of window size; or `np.convolve(x, np.ones(w)/w, "valid")`.
