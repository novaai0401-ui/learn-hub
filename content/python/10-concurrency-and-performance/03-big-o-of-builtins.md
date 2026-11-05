---
title: Big-O of built-in operations
description: Time complexity of list, dict, set and deque operations, amortized append, string building, and measuring with timeit.
minutes: 12
objectives:
  - Recall the cost of common list/dict/set/deque operations
  - Spot accidental O(n^2) code
  - Measure with timeit instead of guessing
---

## Explain it like I'm 10

Big-O describes how the time a job takes grows as the data grows. Some operations take the same time for 10 items or 10 million; others get slower and slower. Knowing which is which keeps programs from becoming surprisingly slow.

Think of finding a friend in a hall. If you know their seat number, you walk straight there: same time however big the hall. If you check every seat, a bigger hall takes longer. If for every person you check every other person, a bigger hall takes much, much longer.

Tiny example: "is 9,999 in this list?" may look at 10,000 items, but a set jumps straight there. Removing duplicates by checking a growing list does about half a million checks for 1,000 items; a set needs about 1,000. Taking from the front of a list shuffles everything; a deque does it instantly.

Words to know:
- **Big-O**: how work grows with data size.
- **O(1)**: constant time.
- **O(n)**: grows in step with size.
- **O(n log n)**: a bit more than linear, like good sorting.
- **O(n^2)**: quadratic, often an accident.
- **Amortised**: cheap on average.
- **Hash collision**: two keys in one spot, slowing lookup.
- **timeit**: measures small pieces of code.
- **Sliding window**: counting only the last stretch of time.

## The table interviewers expect

| Operation | list | dict / set | deque |
|---|---|---|---|
| index `x[i]` | O(1) | n/a | O(n) (O(1) at ends) |
| `x in c` | O(n) | **O(1)** avg | O(n) |
| append / add | O(1) amortized | O(1) avg | O(1) |
| pop from end | O(1) | n/a | O(1) |
| insert / pop at front | **O(n)** | n/a | **O(1)** |
| delete by value | O(n) | O(1) avg | O(n) |
| `sort` | O(n log n) | n/a | n/a |
| slice `x[a:b]` | O(b-a) copy | n/a | n/a |
| `len` | O(1) | O(1) | O(1) |

Dict/set worst case is O(n) with many hash collisions, but that is rare with good hashes.

## Amortized append: over-allocation

Lists over-allocate so most appends don't reallocate. We can watch capacity growth via
`sys.getsizeof` (exact byte counts vary by build, so we print only *when* it changes).

```python run
import sys
lst, last, grew_at = [], sys.getsizeof([]), []
for i in range(40):
    lst.append(i)
    size = sys.getsizeof(lst)
    if size != last:
        grew_at.append(len(lst))
        last = size
print("reallocated at lengths:", grew_at)
```

Resizes become rarer as the list grows (geometric growth), so n appends cost O(n) total.

## Accidental quadratic code

```python run
# Counting operations makes the difference visible deterministically.
def count_ops_list(n):
    seen, ops = [], 0
    for i in range(n):
        ops += len(seen)          # `i in seen` scans the list
        seen.append(i)
    return ops

def count_ops_set(n):
    return n                      # one hash lookup per element

for n in (10, 100, 1000):
    print(n, count_ops_list(n), count_ops_set(n))
```

Classic traps:

* `x in some_list` inside a loop: convert to a set first.
* `lst.pop(0)` / `lst.insert(0, x)` in a loop: use `collections.deque`.
* `s += piece` in a loop for strings: may be O(n^2); use `"".join(parts)`.
* `sum(list_of_lists, [])`: quadratic; use `itertools.chain.from_iterable`.
* Repeated slicing `lst[1:]` in recursion: each slice copies.

## Measuring with timeit

Timings vary by machine, so they're shown as a static example. Use `timeit` (not
`time.time()` around one call): it runs many loops, disables GC, and picks a precise clock.

```python
import timeit
setup = "data = list(range(10_000)); s = set(data)"
print(timeit.timeit("9_999 in data", setup=setup, number=1_000))   # ~0.05 s
print(timeit.timeit("9_999 in s", setup=setup, number=1_000))      # ~0.00002 s
# CLI: python -m timeit -s "data=list(range(10000))" "9999 in data"
# Profiling whole programs: python -m cProfile -s cumtime app.py
```

## Exercise 1: fix the quadratic dedupe

`slow_unique` is O(n^2). Write `fast_unique` with the same output in O(n).

```python exercise id=unique
def slow_unique(items):
    out = []
    for x in items:
        if x not in out:
            out.append(x)
    return out

def fast_unique(items):
    # TODO
    return slow_unique(items)

data = [3, 1, 3, 2, 1, 5, 2]
print(fast_unique(data), fast_unique(data) == slow_unique(data))
```

```text expect id=unique
[3, 1, 2, 5] True
```

```python solution id=unique
def slow_unique(items):
    out = []
    for x in items:
        if x not in out:
            out.append(x)
    return out

def fast_unique(items):
    seen, out = set(), []
    for x in items:
        if x not in seen:
            seen.add(x)
            out.append(x)
    return out

data = [3, 1, 3, 2, 1, 5, 2]
print(fast_unique(data), fast_unique(data) == slow_unique(data))
```

## Exercise 2: queue with deque

Simulate a print queue: jobs arrive in `jobs`; process them FIFO, but a job named with a `!`
prefix jumps to the front. Use `deque` so both ends are O(1). Print the processing order.

```python exercise id=deque
from collections import deque
jobs = ["a", "b", "!urgent", "c", "!fire"]
# TODO: enqueue all, then pop and print processing order as a list
```

```text expect id=deque
['!fire', '!urgent', 'a', 'b', 'c']
```

```python solution id=deque
from collections import deque
jobs = ["a", "b", "!urgent", "c", "!fire"]
q = deque()
for j in jobs:
    if j.startswith("!"):
        q.appendleft(j)
    else:
        q.append(j)
print([q.popleft() for _ in range(len(q))])
```

## Exercise 3: a sliding-window rate limiter

This is the sliding-window-log rate limiter that interviewers ask for. `allow(client)` returns
`True` if the client made fewer than `limit` accepted requests in the last `window` seconds. A
hit exactly `window` seconds old has expired. Rejected requests are not recorded. Keep one
`deque` of timestamps per client: appending and popping from the left are both O(1). The clock
is injected so the test is deterministic.

```python exercise id=ratelimit
from collections import defaultdict, deque

class SlidingWindowLimiter:
    def __init__(self, limit, window, clock):
        self.limit, self.window, self.clock = limit, window, clock
        self.hits = defaultdict(deque)
    def allow(self, client):
        # TODO: drop timestamps <= now - window, refuse when `limit` remain,
        # otherwise record now. Rejected requests are not recorded.
        return True

t = [0.0]
rl = SlidingWindowLimiter(limit=3, window=10, clock=lambda: t[0])
out = []
for at, who in [(0, "a"), (1, "a"), (2, "a"), (3, "a"), (3, "b"), (10, "a"), (11, "a"), (12, "a"), (12.5, "a")]:
    t[0] = at
    out.append(f"{at}{who}:{'Y' if rl.allow(who) else 'N'}")
print(" ".join(out))
print(len(rl.hits["a"]))
```

```text expect id=ratelimit
0a:Y 1a:Y 2a:Y 3a:N 3b:Y 10a:Y 11a:Y 12a:Y 12.5a:N
3
```

```python solution id=ratelimit
from collections import defaultdict, deque

class SlidingWindowLimiter:
    def __init__(self, limit, window, clock):
        self.limit, self.window, self.clock = limit, window, clock
        self.hits = defaultdict(deque)
    def allow(self, client):
        now = self.clock()
        q = self.hits[client]
        while q and q[0] <= now - self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        return True

t = [0.0]
rl = SlidingWindowLimiter(limit=3, window=10, clock=lambda: t[0])
out = []
for at, who in [(0, "a"), (1, "a"), (2, "a"), (3, "a"), (3, "b"), (10, "a"), (11, "a"), (12, "a"), (12.5, "a")]:
    t[0] = at
    out.append(f"{at}{who}:{'Y' if rl.allow(who) else 'N'}")
print(" ".join(out))
print(len(rl.hits["a"]))
```

## Interview check

- **Why is `list.append` O(1) amortized but sometimes slow?**
  > Occasionally it reallocates and copies into a larger buffer (geometric growth); averaged over n appends the cost is O(1) each.
- **Cost of `lst.pop(0)` and the fix?**
  > O(n), since every element shifts left. Use `collections.deque.popleft()`, O(1).
- **When is dict lookup not O(1)?**
  > With heavy hash collisions (bad `__hash__` or adversarial keys) lookups degrade toward O(n); also during resize, amortized.
- **How do you build a big string efficiently?**
  > Collect pieces in a list and `"".join(parts)` once; or use `io.StringIO`.
- **How do you find what's slow?**
  > Profile first (`cProfile`, `py-spy`), then micro-benchmark candidates with `timeit`. Don't guess.
