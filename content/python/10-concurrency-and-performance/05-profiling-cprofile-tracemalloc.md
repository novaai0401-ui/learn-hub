---
title: Profiling with cProfile, pstats and tracemalloc
description: An optimize workflow, CPU profiling with cProfile and pstats, memory profiling with tracemalloc snapshots, reference cycles with __del__, and tools beyond the stdlib.
minutes: 16
objectives:
  - Follow a measure-first optimization workflow
  - Find hot functions with cProfile and read pstats output
  - Locate allocation growth with tracemalloc snapshot diffs
---

## Explain it like I'm 10

Profiling measures where a program actually spends time and memory, instead of guessing. The rule: measure, fix the biggest problem, measure again. Python includes tools for counting and timing function calls and for finding which lines use memory.

Think of a slow school morning. You could guess why you are late, or time each step: teeth 2 minutes, finding shoes 15 minutes. Now you know to fix the shoes. Memory profiling is checking which drawer keeps overflowing: photograph the drawers, wait, photograph again, and compare.

Tiny example: profiling a report over 10 lines shows report called once, parse 10 times and normalize 30 times, so normalize is the place to look. A memory snapshot, then storing 5,000 long strings, then another snapshot points straight at the line that made them.

Words to know:
- **Profiling**: measuring where time or memory goes.
- **cProfile / pstats**: records every call / sorts and reads the results.
- **ncalls / tottime / cumtime**: call count / time in the function itself / including what it calls.
- **Hotspot**: where most time goes.
- **Sampling profiler**: peeks now and then, low overhead (py-spy).
- **tracemalloc**: tracks memory allocations.
- **Snapshot diff**: compare snapshots to see what grew.
- **Finalizer (__del__)**: runs when an object is freed.

## The workflow

1. Reproduce with realistic input and define a target (p95 latency, peak memory).
2. **Profile** to find where time or memory actually goes; do not guess.
3. Fix the biggest item: algorithm or data structure first, then fewer calls/allocations,
   caching, batching I/O, then vectorization (NumPy), compiled code (Cython, Rust/PyO3) or
   concurrency.
4. Re-measure, and add a benchmark or test so it does not regress.

| Tool | Use |
|---|---|
| `timeit` | Micro-benchmarks of a snippet |
| `cProfile` + `pstats` | Deterministic per-function call counts and times (stdlib) |
| `py-spy`, `scalene` | Sampling profilers: attach to a live process, low overhead, flame graphs |
| `line_profiler` | Per-line timings for decorated functions |
| `tracemalloc` | Where Python memory was allocated (stdlib) |
| `objgraph`, `memray` | Object reference graphs, native allocation tracking |

## cProfile and pstats

cProfile records every function call. Timings vary per run, so below we print only call counts,
which are deterministic.

```python run
import cProfile, pstats, io

def is_prime(n):
    return n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))

def primes(limit):
    return [n for n in range(limit) if is_prime(n)]

prof = cProfile.Profile()
prof.enable()
primes(200)
prof.disable()

stats = pstats.Stats(prof)
for (file, line, name), (cc, ncalls, tt, ct, callers) in stats.stats.items():
    if name in ("is_prime", "primes"):
        print(name, ncalls)
```

In real use you print a report sorted by cumulative time:

```bash
python -m cProfile -o out.prof app.py
python -c "import pstats; pstats.Stats('out.prof').sort_stats('cumulative').print_stats(15)"
```

Columns: `ncalls` (calls), `tottime` (time in the function itself), `cumtime` (including
callees). High `tottime` means the function is the hotspot; high `cumtime` with low `tottime`
means look at what it calls.

## tracemalloc

`tracemalloc` hooks Python's allocator. Take snapshots before and after, then diff by line.

```python run
import tracemalloc

tracemalloc.start()
before = tracemalloc.take_snapshot()
cache = [str(i) * 50 for i in range(5000)]       # the "leak"
after = tracemalloc.take_snapshot()
current, peak = tracemalloc.get_traced_memory()
tracemalloc.stop()

top = after.compare_to(before, "lineno")[0]
print(top.size_diff > 200_000, top.count_diff >= 5000)
print(peak >= current > 0)
```

The top entry's `traceback` points at the line that allocated. In production, compare snapshots
taken minutes apart to see what keeps growing (unbounded caches, lists of callbacks, globals).

## Cycles and __del__

Reference counting frees most objects immediately; the cycle collector handles cycles. Since
Python 3.4 (PEP 442) cycles with `__del__` are collected too, but the finalizer order is not
defined, so prefer `weakref.finalize` or context managers for cleanup.

```python run
import gc

class Node:
    def __init__(self, name):
        self.name, self.other = name, None
    def __del__(self):
        print("del", self.name)

a, b = Node("a"), Node("b")
a.other, b.other = b, a
del a, b                     # refcounts never reach 0: cycle
found = gc.collect()
print(found >= 2)
```

## Exercise 1: find the hot function

Profile `report()` and print each of `parse`, `normalize` and `report` with its call count,
sorted by name.

```python exercise id=hot
import cProfile, pstats

def normalize(s):
    return s.strip().lower()

def parse(line):
    return [normalize(p) for p in line.split(",")]

def report(lines):
    return sum(len(parse(l)) for l in lines)

lines = [" A, b ,C "] * 10
# TODO: profile report(lines), then print "<name> <ncalls>" sorted by name
```

```text expect id=hot
normalize 30
parse 10
report 1
```

```python solution id=hot
import cProfile, pstats

def normalize(s):
    return s.strip().lower()

def parse(line):
    return [normalize(p) for p in line.split(",")]

def report(lines):
    return sum(len(parse(l)) for l in lines)

lines = [" A, b ,C "] * 10
prof = cProfile.Profile()
prof.enable()
report(lines)
prof.disable()

wanted = {"parse", "normalize", "report"}
rows = [(name, nc) for (_, _, name), (_, nc, *_rest) in pstats.Stats(prof).stats.items() if name in wanted]
for name, nc in sorted(rows):
    print(name, nc)
```

## Exercise 2: catch the growing allocation

Use tracemalloc snapshots around `leaky()` and print whether the top diff is at least 100 KB and
whether its traceback frame is in the same file as `leaky`
(compare with `leaky.__code__.co_filename`).

```python exercise id=leak
import tracemalloc

_store = []
def leaky():
    for i in range(3000):
        _store.append(bytearray(100))

# TODO: snapshot, call leaky(), snapshot, compare_to(..., "lineno")
```

```text expect id=leak
True
True
```

```python solution id=leak
import tracemalloc

_store = []
def leaky():
    for i in range(3000):
        _store.append(bytearray(100))

tracemalloc.start()
s1 = tracemalloc.take_snapshot()
leaky()
s2 = tracemalloc.take_snapshot()
tracemalloc.stop()

top = s2.compare_to(s1, "lineno")[0]
frame = top.traceback[0]
print(top.size_diff >= 100_000)
print(frame.filename == leaky.__code__.co_filename)
```

## Interview check

- **How do you approach "this endpoint is slow"?**
  > Measure first: reproduce, profile (py-spy on the live process or cProfile locally), find whether it is CPU, I/O or DB bound, fix the top item (often an N+1 query or quadratic loop), re-measure, add a regression benchmark.
- **tottime vs cumtime?**
  > `tottime` excludes time in callees; `cumtime` includes it. Hotspots have high tottime; orchestrators have high cumtime only.
- **Deterministic vs sampling profiler?**
  > cProfile instruments every call (exact counts, notable overhead, distorts tiny functions); sampling profilers like py-spy read stacks periodically, have low overhead and can attach to production.
- **How do you find a memory leak in Python?**
  > tracemalloc snapshot diffs grouped by line or traceback; `gc.get_objects()`/objgraph to see what holds references; check unbounded caches, globals, closures and cycles. memray for native allocations.
- **When is pure Python not enough?**
  > For tight numeric loops: vectorize with NumPy, or move the hot loop to Cython/Rust/C extensions, which can also release the GIL. Use multiprocessing for CPU-bound parallelism.
