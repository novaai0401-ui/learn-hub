---
title: itertools recipes
description: chain, islice, groupby, accumulate, product, permutations, combinations, pairwise and tee.
minutes: 12
objectives:
  - Replace hand-written loops with itertools building blocks
  - Use groupby correctly (sort first)
  - Generate combinatorics for brute-force interview solutions
---

## Infinite and slicing tools

```python run
from itertools import count, cycle, repeat, islice, chain

print(list(islice(count(10, 5), 4)))
print(list(islice(cycle("AB"), 5)))
print(list(repeat(0, 3)))
print(list(chain([1, 2], (3,), "ab")))
print(list(chain.from_iterable([[1], [2, 3]])))
```

## groupby groups *consecutive* keys

`groupby` is like Unix `uniq`: it only merges adjacent equal keys. Sort by the same key first.

```python run
from itertools import groupby

words = ["apple", "bob", "avocado", "banana", "cherry"]
print([(k, list(g)) for k, g in groupby(words, key=lambda w: w[0])])   # a, b, a, b, c

words.sort(key=lambda w: w[0])
print({k: list(g) for k, g in groupby(words, key=lambda w: w[0])})

s = "aaabccdd"
print("".join(f"{k}{len(list(g))}" for k, g in groupby(s)))   # run-length encoding
```

## accumulate, pairwise, starmap, takewhile

```python run
from itertools import accumulate, pairwise, starmap, takewhile, dropwhile
import operator

print(list(accumulate([1, 2, 3, 4])))                 # prefix sums
print(list(accumulate([3, 1, 4, 1, 5], max)))         # running max
print(list(pairwise([1, 4, 9, 16])))                  # 3.10+
print([b - a for a, b in pairwise([1, 4, 9, 16])])
print(list(starmap(operator.mul, [(2, 3), (4, 5)])))
print(list(takewhile(lambda x: x < 3, [1, 2, 5, 1])), list(dropwhile(lambda x: x < 3, [1, 2, 5, 1])))
```

## Combinatorics

```python run
from itertools import product, permutations, combinations, combinations_with_replacement

print(list(product("ab", [0, 1])))
print(len(list(product(range(10), repeat=3))))
print(list(permutations("abc", 2)))
print(list(combinations([1, 2, 3, 4], 2)))
print(list(combinations_with_replacement("ab", 2)))
```

| Function | Count for n items, r chosen |
|---|---|
| `product(..., repeat=r)` | n^r |
| `permutations(x, r)` | n! / (n-r)! |
| `combinations(x, r)` | n! / (r!(n-r)!) |

## tee: split one iterator

```python run
from itertools import tee
a, b = tee(iter([1, 2, 3]))
print(list(a), list(b))
```

## Exercise 1: run-length encoding

Encode `"WWWWBBBWWC"` to a list of `(char, count)` tuples using `groupby`.

```python exercise id=rle
from itertools import groupby
s = "WWWWBBBWWC"
# TODO
```

```text expect id=rle
[('W', 4), ('B', 3), ('W', 2), ('C', 1)]
```

```python solution id=rle
from itertools import groupby
s = "WWWWBBBWWC"
print([(k, len(list(g))) for k, g in groupby(s)])
```

## Exercise 2: subset sums

Print every 2- or 3-element combination of `nums` (in `combinations` order) that sums to 10.

```python exercise id=subsets
from itertools import combinations
nums = [2, 3, 5, 7, 8]
# TODO
```

```text expect id=subsets
(2, 8)
(3, 7)
(2, 3, 5)
```

```python solution id=subsets
from itertools import combinations
nums = [2, 3, 5, 7, 8]
for r in (2, 3):
    for combo in combinations(nums, r):
        if sum(combo) == 10:
            print(combo)
```

## Interview check

- **Why does `groupby` return the same key twice sometimes?**
  > It groups only consecutive equal keys. Sort by the key first to group globally.
- **permutations vs combinations?**
  > Permutations are ordered (ab and ba differ); combinations are unordered subsets.
- **How do you compute prefix sums idiomatically?**
  > `itertools.accumulate(nums)` (optionally `initial=0`).
- **What's the memory cost of `tee`?**
  > It buffers items consumed by one copy but not yet by the other; if one runs far ahead, it can store almost everything. Use `list()` in that case.
