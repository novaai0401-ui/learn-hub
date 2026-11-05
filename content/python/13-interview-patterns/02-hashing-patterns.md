---
title: Hashing patterns
description: Complement lookups, frequency counting, grouping by canonical key, prefix sums with a hash map, and longest consecutive sequence.
minutes: 14
objectives:
  - Trade O(n) memory for O(n) time with dicts and sets
  - Choose a canonical key to group equivalent items
  - Combine prefix sums with a hash map for subarray problems
---

## Explain it like I'm 10

Hashing patterns use dicts and sets to remember what you have seen, answering questions in one pass instead of comparing everything with everything. A little extra memory buys a lot of speed.

Think of a party where you want two guests whose ages add to 9. As each arrives, check your notebook: "is anyone here aged 9 minus this age?" If yes, found; if not, write this age down. One pass at the door. Grouping by a "canonical key" is sorting jigsaw pieces by colour first: same colour, same tray.

Tiny example: in 2, 7, 11, 15 looking for 9, when 7 arrives the notebook already has 2, so the answer is positions 0 and 1. Sorting the letters of "eat", "tea" and "ate" gives "aet" each time, so they group together. Using running totals, 1, 1, 1 has two stretches adding to 2.

Words to know:
- **Hash map (dict)**: fast key-to-value lookup.
- **Set**: fast "seen this?" check.
- **Complement**: the missing piece, target minus current.
- **Frequency count**: how often each item appears.
- **Canonical key**: a standard form shared by equivalent items.
- **Prefix sum**: running total up to each position.
- **Subarray**: a stretch of consecutive items.
- **Bijection**: a perfect one-to-one matching.

## Complement lookup: two-sum on unsorted input

Store what you've seen; for each `x`, ask whether `target - x` is already there.

```python run
def two_sum(nums, target):
    seen = {}                        # value -> index
    for i, x in enumerate(nums):
        if target - x in seen:
            return seen[target - x], i
        seen[x] = i
    return None

print(two_sum([2, 7, 11, 15], 9), two_sum([3, 2, 4], 6), two_sum([1], 2))
```

O(n) time, O(n) space. Insert **after** checking, so an element isn't paired with itself.

## Frequency counting

```python run
from collections import Counter

def top_k(words, k):
    c = Counter(words)
    return sorted(c, key=lambda w: (-c[w], w))[:k]    # ties broken alphabetically

def is_anagram(a, b):
    return Counter(a) == Counter(b)

print(top_k("the cat the dog the cat a".split(), 2))
print(is_anagram("listen", "silent"), is_anagram("ab", "abb"))
```

## Grouping by a canonical key

```python run
from collections import defaultdict

def group_anagrams(words):
    groups = defaultdict(list)
    for w in words:
        groups["".join(sorted(w))].append(w)     # or tuple of 26 counts: O(k) instead of O(k log k)
    return sorted(sorted(g) for g in groups.values())

print(group_anagrams(["eat", "tea", "tan", "ate", "nat", "bat"]))
```

## Prefix sums + hash map

Number of subarrays summing to `k`: if `prefix[j] - prefix[i] == k`, the subarray `(i, j]`
qualifies. Count earlier prefixes equal to `current - k`. Works with negatives, where a
sliding window doesn't.

```python run
from collections import defaultdict

def subarray_sum(nums, k):
    counts = defaultdict(int)
    counts[0] = 1                    # empty prefix
    total = found = 0
    for x in nums:
        total += x
        found += counts[total - k]
        counts[total] += 1
    return found

print(subarray_sum([1, 1, 1], 2), subarray_sum([1, -1, 0], 0), subarray_sum([3, 4, 7, 2, -3, 1, 4, 2], 7))
```

## Exercise 1: longest consecutive sequence

Return the length of the longest run of consecutive integers in an unsorted list in O(n):
put everything in a set and only start counting from numbers whose `n - 1` is absent.

```python exercise id=consecutive
def longest_consecutive(nums):
    # TODO
    return 0

print(longest_consecutive([100, 4, 200, 1, 3, 2]))
print(longest_consecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1]))
print(longest_consecutive([]))
```

```text expect id=consecutive
4
9
0
```

```python solution id=consecutive
def longest_consecutive(nums):
    s = set(nums)
    best = 0
    for n in s:
        if n - 1 not in s:           # n starts a run
            length = 1
            while n + length in s:
                length += 1
            best = max(best, length)
    return best

print(longest_consecutive([100, 4, 200, 1, 3, 2]))
print(longest_consecutive([0, 3, 7, 2, 5, 8, 4, 6, 0, 1]))
print(longest_consecutive([]))
```

## Exercise 2: first unique character

Return the index of the first non-repeating character, or -1. Two passes, O(n).

```python exercise id=firstunique
def first_unique(s):
    # TODO
    return -1

print(first_unique("leetcode"), first_unique("loveleetcode"), first_unique("aabb"))
```

```text expect id=firstunique
0 2 -1
```

```python solution id=firstunique
from collections import Counter

def first_unique(s):
    c = Counter(s)
    return next((i for i, ch in enumerate(s) if c[ch] == 1), -1)

print(first_unique("leetcode"), first_unique("loveleetcode"), first_unique("aabb"))
```

## Exercise 3: isomorphic strings

Two strings are isomorphic if characters of `a` can be replaced one-to-one to get `b`. Use two
dicts (or one dict plus a set) to enforce the bijection.

```python exercise id=isomorphic
def isomorphic(a, b):
    # TODO
    return False

print(isomorphic("egg", "add"), isomorphic("foo", "bar"), isomorphic("badc", "baba"), isomorphic("paper", "title"))
```

```text expect id=isomorphic
True False False True
```

```python solution id=isomorphic
def isomorphic(a, b):
    if len(a) != len(b):
        return False
    fwd, back = {}, {}
    for x, y in zip(a, b):
        if fwd.setdefault(x, y) != y or back.setdefault(y, x) != x:
            return False
    return True

print(isomorphic("egg", "add"), isomorphic("foo", "bar"), isomorphic("badc", "baba"), isomorphic("paper", "title"))
```

## Interview check

- **Two-sum: hash map or two pointers?**
  > Hash map for unsorted input and when you need original indices (O(n) time and space); two pointers if already sorted (O(1) space).
- **Why seed `counts[0] = 1` in subarray-sum?**
  > It represents the empty prefix, so subarrays starting at index 0 are counted.
- **Why is longest-consecutive O(n) despite the inner while loop?**
  > The while only runs from run starts, so each number is visited at most twice overall.
- **How do you pick a grouping key?**
  > A canonical form equal for all equivalent items: sorted letters for anagrams, a frozenset, a tuple of counts, or a normalized string.
- **What's the hidden cost of hashing approaches?**
  > O(n) extra memory and hashing cost per key (e.g. O(k) for strings); worst-case collisions are rare but possible.
