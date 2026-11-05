---
title: Two pointers and sliding window
description: Opposite-end pointers on sorted data, fast/slow pointers, and fixed and variable sliding windows in O(n).
minutes: 15
objectives:
  - Recognize when a sorted input enables two pointers
  - Write variable-size sliding windows with a counter
  - State time and space complexity for each solution
---

## Explain it like I'm 10

Many list and word puzzles are solved fast with two moving "fingers" instead of checking every pair. Two pointers start at both ends, or one reads while one writes. A sliding window is a stretch that grows on one side and shrinks on the other as you move along.

Think of children lined up by height, and you want two whose heights add to a target. Put one finger on the shortest and one on the tallest. Too small a total? Move the left finger up. Too big? Move the right one down. A sliding window is a magnifying glass sliding along a sentence, looking only at the letters under it.

Tiny example: in 1, 3, 4, 6, 9, 11, a total of 13 is found at 4 and 9. For three in a row of 2, 1, 5, 1, 3, 2, the best total is 9, found by adding the newcomer and subtracting the leaver. The longest no-repeat stretch of "abcabcbb" is 3. Where the picture stops working: the both-ends trick needs sorted data.

Words to know:
- **Pointer**: a position you move along a list.
- **Read / write pointers**: one scans, one marks where to keep items.
- **Sliding window**: a moving stretch of consecutive items.
- **Fixed / variable window**: one size / grows and shrinks.
- **Contiguous**: next to each other, no gaps.
- **Brute force**: trying every possibility.
- **Time / space complexity**: how time / memory grows with input.

## Pattern 1: pointers from both ends

On **sorted** input, compare the pair at `lo`/`hi` and move the pointer that brings you closer.
O(n) time, O(1) space, versus O(n^2) brute force.

```python run
def pair_sum_sorted(nums, target):
    lo, hi = 0, len(nums) - 1
    while lo < hi:
        s = nums[lo] + nums[hi]
        if s == target:
            return lo, hi
        if s < target:
            lo += 1
        else:
            hi -= 1
    return None

print(pair_sum_sorted([1, 3, 4, 6, 9, 11], 13), pair_sum_sorted([1, 2], 9))

def is_pal(s):
    l, r = 0, len(s) - 1
    while l < r:
        if not s[l].isalnum(): l += 1
        elif not s[r].isalnum(): r -= 1
        elif s[l].lower() != s[r].lower(): return False
        else: l, r = l + 1, r - 1
    return True
print(is_pal("A man, a plan, a canal: Panama"), is_pal("race a car"))
```

## Pattern 2: read/write pointers (in-place)

```python run
def dedupe_sorted(nums):
    """Remove duplicates in place, return new length. O(n) time, O(1) space."""
    w = 0
    for r in range(len(nums)):
        if r == 0 or nums[r] != nums[r - 1]:
            nums[w] = nums[r]
            w += 1
    return w

a = [1, 1, 2, 3, 3, 3, 4]
k = dedupe_sorted(a)
print(k, a[:k])
```

## Pattern 3: sliding window

**Fixed window**: add the entering element, subtract the leaving one.
**Variable window**: expand `right`; while the window is invalid, shrink `left`.

```python run
def max_sum_k(nums, k):
    window = best = sum(nums[:k])
    for i in range(k, len(nums)):
        window += nums[i] - nums[i - k]
        best = max(best, window)
    return best

def longest_unique(s):
    last = {}
    left = best = 0
    for right, ch in enumerate(s):
        if last.get(ch, -1) >= left:     # repeat inside window: jump left past it
            left = last[ch] + 1
        last[ch] = right
        best = max(best, right - left + 1)
    return best

print(max_sum_k([2, 1, 5, 1, 3, 2], 3))
print(longest_unique("abcabcbb"), longest_unique("bbbbb"), longest_unique("pwwkew"))
```

## Exercise 1: three-sum

Return all unique triplets summing to zero, as sorted tuples in sorted order. Sort, then run
two pointers for each anchor, skipping duplicates. Target O(n^2).

```python exercise id=threesum
def three_sum(nums):
    # TODO
    return []

print(three_sum([-1, 0, 1, 2, -1, -4]))
print(three_sum([0, 0, 0, 0]))
print(three_sum([1, 2, 3]))
```

```text expect id=threesum
[(-1, -1, 2), (-1, 0, 1)]
[(0, 0, 0)]
[]
```

```python solution id=threesum
def three_sum(nums):
    nums = sorted(nums)
    out = []
    for i in range(len(nums) - 2):
        if i and nums[i] == nums[i - 1]:
            continue
        lo, hi = i + 1, len(nums) - 1
        while lo < hi:
            s = nums[i] + nums[lo] + nums[hi]
            if s < 0:
                lo += 1
            elif s > 0:
                hi -= 1
            else:
                out.append((nums[i], nums[lo], nums[hi]))
                lo += 1
                while lo < hi and nums[lo] == nums[lo - 1]:
                    lo += 1
                hi -= 1
    return out

print(three_sum([-1, 0, 1, 2, -1, -4]))
print(three_sum([0, 0, 0, 0]))
print(three_sum([1, 2, 3]))
```

## Exercise 2: minimum window length

Return the length of the shortest contiguous subarray of positive integers with sum `>= target`,
or 0. Use a variable sliding window, O(n).

```python exercise id=minwindow
def min_len(target, nums):
    # TODO
    return 0

print(min_len(7, [2, 3, 1, 2, 4, 3]))
print(min_len(4, [1, 4, 4]))
print(min_len(11, [1, 1, 1, 1]))
```

```text expect id=minwindow
2
1
0
```

```python solution id=minwindow
def min_len(target, nums):
    left = total = 0
    best = float("inf")
    for right, x in enumerate(nums):
        total += x
        while total >= target:
            best = min(best, right - left + 1)
            total -= nums[left]
            left += 1
    return 0 if best == float("inf") else best

print(min_len(7, [2, 3, 1, 2, 4, 3]))
print(min_len(4, [1, 4, 4]))
print(min_len(11, [1, 1, 1, 1]))
```

## Exercise 3: anagram windows

Return start indices of all anagrams of `p` in `s` using a fixed window and `Counter`.

```python exercise id=anagrams
from collections import Counter

def find_anagrams(s, p):
    # TODO
    return []

print(find_anagrams("cbaebabacd", "abc"))
print(find_anagrams("abab", "ab"))
```

```text expect id=anagrams
[0, 6]
[0, 1, 2]
```

```python solution id=anagrams
from collections import Counter

def find_anagrams(s, p):
    k, need = len(p), Counter(p)
    window = Counter(s[:k])
    out = [0] if window == need else []
    for i in range(k, len(s)):
        window[s[i]] += 1
        window[s[i - k]] -= 1
        if window[s[i - k]] == 0:
            del window[s[i - k]]
        if window == need:
            out.append(i - k + 1)
    return out

print(find_anagrams("cbaebabacd", "abc"))
print(find_anagrams("abab", "ab"))
```

## Interview check

- **When do two pointers work for pair sum?**
  > When the input is sorted (or you can sort it): moving `lo` increases the sum, moving `hi` decreases it, so each step safely discards a candidate. Unsorted input uses a hash set instead.
- **Complexity of three-sum with sorting + two pointers?**
  > O(n^2) time, O(1) extra space (plus the sort's O(n) in Python).
- **What makes a problem a sliding-window problem?**
  > A contiguous subarray/substring with a property that can be updated incrementally when an element enters or leaves.
- **Why does the variable window stay O(n) despite the inner while?**
  > Each element enters once and leaves once; `left` only moves forward, so total work is 2n.
