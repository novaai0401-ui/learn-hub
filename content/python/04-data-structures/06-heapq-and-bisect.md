---
title: heapq and bisect
description: Priority queues with heapq, top-k in O(n log k), and binary search / sorted insertion with bisect.
minutes: 13
objectives:
  - Use heapq as a min-heap and simulate a max-heap
  - Solve top-k and k-way merge problems with heapq
  - Use bisect for O(log n) search and insertion into sorted lists
---

## heapq: a binary min-heap on a plain list

`heapq` provides functions, not a class. The list is kept as a heap where `h[0]` is always the
smallest. `heappush`/`heappop` are O(log n); `heapify` is O(n).

```python run
import heapq

h = []
for x in [5, 1, 8, 3]:
    heapq.heappush(h, x)
print(h[0], h)            # h[0] is min; the rest is heap order, not sorted
print(heapq.heappop(h), heapq.heappop(h))

nums = [9, 4, 7, 1]
heapq.heapify(nums)       # O(n) in place
print(nums[0])
print(heapq.heappushpop(nums, 0))     # push then pop (faster than both)
print(heapq.heapreplace(nums, 10))    # pop then push
print(sorted(nums))
```

## Max-heap and tie-breaking with tuples

Negate numbers for a max-heap. For records, push `(priority, tiebreaker, item)` so comparison
never reaches an incomparable payload.

```python run
import heapq
import itertools

maxh = []
for x in [5, 1, 8]:
    heapq.heappush(maxh, -x)
print(-heapq.heappop(maxh))

tasks = []
counter = itertools.count()      # unique, increasing tiebreaker
for prio, name in [(2, "write"), (1, "read"), (2, "sync")]:
    heapq.heappush(tasks, (prio, next(counter), name))
while tasks:
    prio, _, name = heapq.heappop(tasks)
    print(prio, name)
```

## nlargest / nsmallest and k-way merge

```python run
import heapq

scores = [("a", 7), ("b", 2), ("c", 9), ("d", 5)]
print(heapq.nlargest(2, scores, key=lambda s: s[1]))
print(heapq.nsmallest(2, [5, 3, 9, 1]))
print(list(heapq.merge([1, 4, 9], [2, 3, 10], [0])))   # lazy merge of sorted inputs
```

Top-k with a heap of size k is O(n log k), better than sorting (O(n log n)) when k ≪ n.

## bisect: binary search on sorted lists

```python run
import bisect

a = [1, 3, 3, 5, 8]
print(bisect.bisect_left(a, 3), bisect.bisect_right(a, 3))   # 1, 3
print(bisect.bisect_left(a, 4))      # insertion point keeping order
bisect.insort(a, 4)                  # O(log n) search + O(n) insert
print(a)

def grade(score, breakpoints=(60, 70, 80, 90), grades="FDCBA"):
    return grades[bisect.bisect(breakpoints, score)]
print([grade(s) for s in [55, 60, 75, 89, 90]])
```

Counting occurrences of `x` in a sorted list: `bisect_right(a, x) - bisect_left(a, x)` in
O(log n). The `key=` parameter (3.10+) lets you search records by a field.

```python run
import bisect
rows = [("a", 1), ("b", 4), ("c", 9)]
i = bisect.bisect_left(rows, 4, key=lambda r: r[1])
print(i, rows[i])
```

## Exercise 1: k closest numbers

Return the `k` numbers closest to `target` (ties broken by smaller value) using `heapq.nsmallest` with a
key.

```python exercise id=kclosest
import heapq

def k_closest(nums, target, k):
    # TODO
    return []

print(k_closest([10, 2, 14, 7, 5], 6, 3))
```

```text expect id=kclosest
[5, 7, 2]
```

```python solution id=kclosest
import heapq

def k_closest(nums, target, k):
    return heapq.nsmallest(k, nums, key=lambda x: (abs(x - target), x))

print(k_closest([10, 2, 14, 7, 5], 6, 3))
```

## Exercise 2: running median

Maintain two heaps (max-heap of the lower half, min-heap of the upper half). After each number,
print the median.

```python exercise id=median
import heapq

def running_medians(stream):
    low, high = [], []     # low is a max-heap via negation
    out = []
    for x in stream:
        # TODO: push, rebalance so len(low) >= len(high), append median
        pass
    return out

print(running_medians([5, 15, 1, 3]))
```

```text expect id=median
[5, 10.0, 5, 4.0]
```

```python solution id=median
import heapq

def running_medians(stream):
    low, high = [], []
    out = []
    for x in stream:
        heapq.heappush(low, -x)
        heapq.heappush(high, -heapq.heappop(low))
        if len(high) > len(low):
            heapq.heappush(low, -heapq.heappop(high))
        if len(low) > len(high):
            out.append(-low[0])
        else:
            out.append((-low[0] + high[0]) / 2)
    return out

print(running_medians([5, 15, 1, 3]))
```

## Exercise 3: count in range with bisect

Given a sorted list, count how many values fall in `[lo, hi]` inclusive, in O(log n).

```python exercise id=countrange
import bisect

def count_in_range(sorted_vals, lo, hi):
    # TODO
    return 0

vals = [1, 2, 2, 3, 5, 8, 13]
print(count_in_range(vals, 2, 5))
print(count_in_range(vals, 6, 7))
print(count_in_range(vals, 0, 100))
```

```text expect id=countrange
4
0
7
```

```python solution id=countrange
import bisect

def count_in_range(sorted_vals, lo, hi):
    return bisect.bisect_right(sorted_vals, hi) - bisect.bisect_left(sorted_vals, lo)

vals = [1, 2, 2, 3, 5, 8, 13]
print(count_in_range(vals, 2, 5))
print(count_in_range(vals, 6, 7))
print(count_in_range(vals, 0, 100))
```

## Interview check

- **Why is the heap list not sorted when printed?**
  > A heap only guarantees the parent ≤ children invariant (`h[k] <= h[2k+1]` and `h[2k+2]`); the array order is not fully sorted, only `h[0]` is the minimum.
- **How do you make a max-heap with heapq?**
  > Push negated values, or wrap items in a class with an inverted `__lt__`. For tuples, negate the priority field.
- **Top-k from n items: heap or sort?**
  > A size-k heap is O(n log k) and streams the data; sorting is O(n log n) and needs everything in memory. For k close to n, sorting is simpler and fast enough.
- **Difference between `bisect_left` and `bisect_right`?**
  > Both return an insertion index that keeps the list sorted; `left` goes before existing equal elements, `right` after. Their difference counts occurrences.
- **Why is `insort` not O(log n)?**
  > The search is logarithmic but inserting into a list shifts elements, so it is O(n). Use it for small or rarely updated lists; otherwise consider a balanced tree or `sortedcontainers`.
