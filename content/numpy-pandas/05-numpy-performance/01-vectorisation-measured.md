---
title: Vectorisation versus loops, measured
description: Time a Python loop, a list comprehension, np.vectorize and true vectorised code with time.perf_counter, understand where the speed comes from, and know when loops still win.
minutes: 13
objectives:
  - Measure rather than guess, with perf_counter and repeats
  - Rewrite loop logic as array expressions
  - Know the limits of vectorisation (memory, branching, sequential dependencies)
---

## Explain it like I'm 10

You need to stamp 10,000 envelopes. **Looping** in Python is picking up each envelope, reading the
instructions card again, stamping, putting it down: slow, because of all the reading. **Vectorising** is
putting the whole stack into a stamping machine that does them all at once.

Tiny example: to double `[1, 2, 3]` the loop version says "for each number, multiply by 2, add to a new
list"; the vectorised version is just `arr * 2`.

Words used below: **interpreter overhead** = the time Python spends reading and checking each step;
**benchmark** = a fair timing test; **perf_counter** = a precise stopwatch in the `time` module.

## Where the time goes

A Python loop over a million numbers does, for each element: fetch a boxed object, look up `__mul__`,
allocate a new object, append to a list. A vectorised `arr * 2` runs one C loop over raw doubles, often using
SIMD instructions that process 4 or 8 values per CPU instruction. Speed-ups of 20x to 200x are normal.

```python run
import time
import numpy as np

def bench(f, repeat=3):
    best = float("inf")
    for _ in range(repeat):
        t0 = time.perf_counter(); f(); best = min(best, time.perf_counter() - t0)
    return best

n = 200_000
xs = list(range(n))
arr = np.arange(n, dtype=np.float64)

t_loop = bench(lambda: [x * 2.0 + 1.0 for x in xs])
t_vec = bench(lambda: arr * 2.0 + 1.0)
t_vz = bench(lambda: np.vectorize(lambda x: x * 2.0 + 1.0)(arr[:20_000])) * 10
print("vectorised at least 5x faster than the comprehension:", t_loop / t_vec > 5)
print("np.vectorize is far slower than real vectorisation:", t_vz > t_vec * 5)
# Print rough ratios yourself if you like; they vary by machine and by browser:
# print(round(t_loop / t_vec), round(t_vz / t_vec))
```

Rules for honest measurement: repeat and take the minimum (noise only adds time), warm up first, keep inputs
the same size, and in notebooks use `%timeit`. In production code, measure with `timeit` or a profiler
(`cProfile`, `line_profiler`, `py-spy`) before optimising.

## Rewriting branches

`if` inside a loop becomes `np.where` (two branches) or `np.select` (several). A running state that depends
on the previous step can often become `cumsum`, `cumprod`, `maximum.accumulate` or `np.diff`.

```python run
import numpy as np

temps = np.array([12.0, 25.0, 31.0, 18.0, 35.0])
label = np.select([temps >= 30, temps >= 20], ["hot", "warm"], default="cold")
print(label.tolist())
balance_changes = np.array([100, -30, -80, 50], dtype=np.int64)
print(np.cumsum(balance_changes), np.diff(np.array([1, 4, 9, 16], dtype=np.int64)))
```

## When vectorisation stops helping

* **Memory**: `a * b + c` creates temporaries; huge expressions can exceed RAM. Use `out=`, chunks, or numexpr.
* **True sequential dependencies** (each step needs the previous result non-linearly, like a simulation with
  branching) cannot be expressed as a single ufunc. Numba's `@njit` compiles the loop instead.
* **Tiny arrays**: per-call overhead (a microsecond or so) dominates; a plain loop over 5 items is fine.

## Exercise: vectorise a loop

Rewrite `slow` as a one-line NumPy expression in `fast` and print whether the two outputs are equal, and the
sum of `fast(x)` rounded to 2.

```python exercise id=vecrewrite
import numpy as np

def slow(x):
    out = []
    for v in x:
        if v < 0:
            out.append(0.0)
        elif v > 10:
            out.append(10.0)
        else:
            out.append(v ** 2 / 10)
    return np.array(out)

def fast(x):
    pass  # TODO

x = np.array([-3.0, 2.0, 5.0, 11.0, 9.0])
```

```text expect id=vecrewrite
True 21.0
```

```python solution id=vecrewrite
import numpy as np

def slow(x):
    out = []
    for v in x:
        if v < 0:
            out.append(0.0)
        elif v > 10:
            out.append(10.0)
        else:
            out.append(v ** 2 / 10)
    return np.array(out)

def fast(x):
    return np.select([x < 0, x > 10], [0.0, 10.0], default=x ** 2 / 10)

x = np.array([-3.0, 2.0, 5.0, 11.0, 9.0])
print(bool(np.array_equal(slow(x), fast(x))), round(float(fast(x).sum()), 2))
```

By hand: 0 + 0.4 + 2.5 + 10 + 8.1 = 21.0.

## Interview check

**Q: Why is vectorised NumPy faster than a loop?**
> The loop runs in C over raw contiguous values with no per-element interpreter dispatch, boxing or
> allocation, and can use SIMD and BLAS.

**Q: Does `np.vectorize` make code faster?**
> No; it calls the Python function per element. It only adds broadcasting convenience.

**Q: How do you benchmark correctly?**
> Repeat, take the minimum (or median) with `timeit`/`perf_counter`, warm up, same data, and profile the
> whole program to find the real hotspot first.

**Q: When would you keep a loop?**
> Small n, complex sequential logic, or memory limits; then consider Numba or Cython.

**Q: How do you vectorise if/else?**
> `np.where(cond, a, b)` or `np.select(conditions, choices, default)`; both evaluate every branch on all
> elements, so guard against invalid operations (division by zero) with `where=` or `np.errstate`.
