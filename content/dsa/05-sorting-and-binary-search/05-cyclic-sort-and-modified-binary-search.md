---
title: Cyclic sort and modified binary search
description: Placing values 1..n at their own index to find missing and duplicate numbers in O(n) and O(1) space, and binary search variants for peaks, 2D matrices, unknown sizes and wrap-around ceilings.
minutes: 15
objectives:
  - Apply cyclic sort to missing, duplicate and first-missing-positive problems
  - Explain why cyclic sort is O(n) despite its inner loop
  - Adapt binary search to peaks, 2D matrices, unbounded arrays and circular ceilings
---

## Explain it like I'm 10

Cyclic sort is a trick for lists holding numbers 1 to n: put each number at its own seat, and missing or doubled numbers show up. Modified binary search applies halving to unusual shapes, like peaks or grids.

**Picture it:** a classroom with seats numbered 1 to 5 and pupils holding number cards. Each pupil walks to their numbered seat, swapping with whoever is there. A pupil who finds their seat already taken by a twin stays put. At the end, any seat holding the wrong number shows a missing number, and the pupil sitting there is the duplicate.

**Tiny example:** [3, 1, 5, 2, 2]. After placing: seat 4 holds a 2, so 4 is missing and 2 is duplicated. For a peak in [1, 3, 5, 4, 2]: the middle 5 is higher than its right neighbour, so a peak is at or left of it; 5 is the peak.

**Words to know:**
- **Cyclic sort**: placing each value v at index v minus 1 by swaps.
- **Missing number**: a value from 1 to n that does not appear.
- **First missing positive**: the smallest positive number not in the list.
- **Peak element**: bigger than its neighbours.
- **Sorted 2D matrix**: a grid sorted along rows and columns.
- **Circular ceiling**: the smallest item at least the target, wrapping to the start if none.

## Cyclic sort

**Trigger**: the values lie in a known range such as 1..n (or 0..n), and you must find what is missing or duplicated with O(1) extra space.

Idea: value v belongs at index v − 1. Walk i from left to right. While `a[i]` is in range and is not already at its home (`a[a[i] - 1] !== a[i]`), swap it home. Otherwise move on. Afterwards, any index i with `a[i] !== i + 1` reveals a missing value (i + 1) and a misplaced duplicate (`a[i]`).

**Why O(n)**: every swap puts at least one value at its final home, where it never moves again. So there are at most n swaps in total, plus n increments of i.

```js run
function cyclicSort(a) {
  let i = 0;
  while (i < a.length) {
    const j = a[i] - 1;
    if (a[i] !== a[j]) [a[i], a[j]] = [a[j], a[i]];
    else i++;
  }
  return a;
}
console.log(JSON.stringify(cyclicSort([3, 1, 5, 4, 2])), JSON.stringify(cyclicSort([2, 6, 4, 3, 1, 5])));
```

The test `a[i] !== a[j]` (rather than `j !== i`) is what stops an infinite loop when a duplicate's home is already occupied by the same value.

## Exercise: missing, duplicates and first missing positive

1. `disappeared(a)`: the values are in 1..n and some appear twice. Return the missing values, ascending.
2. `duplicates(a)`: same input, return the values that appear twice, ascending.
3. `firstMissingPositive(a)`: any integers. Return the smallest missing positive in O(n) time and O(1) extra space. Ignore values outside 1..n during the cyclic sort, then the first index with `a[i] !== i + 1` gives the answer, or n + 1.

Each function should work on its own copy of the input.

```js exercise id=dsa-cyclic-sort
function disappeared(a) { return []; }
function duplicates(a) { return []; }
function firstMissingPositive(a) { return 1; }
const t = [4, 3, 2, 7, 8, 2, 3, 1];
console.log(JSON.stringify(disappeared(t)), JSON.stringify(duplicates(t)), JSON.stringify(t));
console.log(JSON.stringify(disappeared([1, 1])), JSON.stringify(duplicates([1, 1, 2])), JSON.stringify(duplicates([1])));
console.log(firstMissingPositive([3, 4, -1, 1]), firstMissingPositive([1, 2, 0]), firstMissingPositive([7, 8, 9, 11, 12]), firstMissingPositive([1, 1]), firstMissingPositive([]));
```

```text expect id=dsa-cyclic-sort
[5,6] [2,3] [4,3,2,7,8,2,3,1]
[2] [1] []
2 3 1 2 1
```

```js solution id=dsa-cyclic-sort
function place(a, n) {           // cyclic sort, ignoring values outside 1..n
  let i = 0;
  while (i < a.length) {
    const v = a[i];
    if (v >= 1 && v <= n && a[v - 1] !== v) [a[i], a[v - 1]] = [a[v - 1], v];
    else i++;
  }
  return a;
}
function disappeared(a) {
  const b = place([...a], a.length), out = [];
  b.forEach((v, i) => { if (v !== i + 1) out.push(i + 1); });
  return out;
}
function duplicates(a) {
  const b = place([...a], a.length), out = [];
  b.forEach((v, i) => { if (v !== i + 1) out.push(v); });
  return out.sort((x, y) => x - y);
}
function firstMissingPositive(a) {
  const b = place([...a], a.length);
  for (let i = 0; i < b.length; i++) if (b[i] !== i + 1) return i + 1;
  return b.length + 1;
}
const t = [4, 3, 2, 7, 8, 2, 3, 1];
console.log(JSON.stringify(disappeared(t)), JSON.stringify(duplicates(t)), JSON.stringify(t));
console.log(JSON.stringify(disappeared([1, 1])), JSON.stringify(duplicates([1, 1, 2])), JSON.stringify(duplicates([1])));
console.log(firstMissingPositive([3, 4, -1, 1]), firstMissingPositive([1, 2, 0]), firstMissingPositive([7, 8, 9, 11, 12]), firstMissingPositive([1, 1]), firstMissingPositive([]));
```

> Caution in `duplicates`: if a value appeared three times it would be reported twice. The classic problem guarantees "at most twice". Say that assumption aloud.

## Modified binary search

Lesson 3 covered bounds and rotated arrays. The same "monotonic predicate" idea covers more shapes:

| Problem | Predicate / trick |
|---|---|
| Peak element (any local maximum) | if `a[m] < a[m+1]` a peak lies to the right, else at m or to the left |
| Mountain (bitonic) array: search a value | find the peak, then binary search the ascending half and the descending half |
| 2D matrix, each row starts above the previous row's end | treat it as one sorted array of R·C: `a[m] = M[m / C | 0][m % C]` |
| Row- and column-sorted matrix (not fully sorted) | start top-right: move left if too big, down if too small, O(R + C) |
| Sorted array of unknown size | double `hi` until `a[hi] ≥ target` (exponential search), then binary search: O(log p) |
| Smallest letter greater than target, circular | upper_bound, wrapping to index 0 |

```js run
// Exponential search over a reader that returns Infinity past the end.
const reader = (arr) => ({ get: (i) => (i < arr.length ? arr[i] : Infinity) });
function searchUnknown(r, target) {
  let hi = 1;
  while (r.get(hi - 1) < target) hi *= 2;      // now target <= r.get(hi - 1)
  let lo = hi >> 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (r.get(m) >= target) hi = m; else lo = m + 1; }
  return r.get(lo) === target ? lo : -1;
}
const rd = reader([-1, 0, 3, 5, 9, 12]);
console.log(searchUnknown(rd, 9), searchUnknown(rd, 2), searchUnknown(rd, -1), searchUnknown(rd, 12));
```

## Exercise: peak, 2D matrix and circular ceiling

1. `findPeak(a)`: return the index of a peak (neighbours outside the array count as −∞), using the rule in the table. With this rule the answer is deterministic.
2. `searchMatrix(M, x)`: the fully sorted 2D matrix, in O(log(R·C)).
3. `nextLetter(letters, target)`: the smallest letter strictly greater than target in a sorted array, wrapping around to the first letter.

```js exercise id=dsa-modified-binary-search
function findPeak(a) { return -1; }
function searchMatrix(M, x) { return false; }
function nextLetter(letters, target) { return ""; }
console.log(findPeak([1, 2, 3, 1]), findPeak([1, 2, 1, 3, 5, 6, 4]), findPeak([5]), findPeak([3, 2, 1]));
const M = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]];
console.log(searchMatrix(M, 3), searchMatrix(M, 13), searchMatrix(M, 60), searchMatrix(M, 0));
console.log(nextLetter(["c", "f", "j"], "a"), nextLetter(["c", "f", "j"], "c"), nextLetter(["c", "f", "j"], "j"), nextLetter(["x", "x", "y", "y"], "x"));
```

```text expect id=dsa-modified-binary-search
2 5 0 0
true false true false
c f c y
```

```js solution id=dsa-modified-binary-search
function findPeak(a) {
  let lo = 0, hi = a.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < a[m + 1]) lo = m + 1; else hi = m; }
  return lo;
}
function searchMatrix(M, x) {
  if (!M.length) return false;
  const C = M[0].length;
  let lo = 0, hi = M.length * C - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1, v = M[(m / C) | 0][m % C];
    if (v === x) return true;
    if (v < x) lo = m + 1; else hi = m - 1;
  }
  return false;
}
function nextLetter(letters, target) {
  let lo = 0, hi = letters.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (letters[m] > target) hi = m; else lo = m + 1; }
  return letters[lo % letters.length];
}
console.log(findPeak([1, 2, 3, 1]), findPeak([1, 2, 1, 3, 5, 6, 4]), findPeak([5]), findPeak([3, 2, 1]));
const M = [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]];
console.log(searchMatrix(M, 3), searchMatrix(M, 13), searchMatrix(M, 60), searchMatrix(M, 0));
console.log(nextLetter(["c", "f", "j"], "a"), nextLetter(["c", "f", "j"], "c"), nextLetter(["c", "f", "j"], "j"), nextLetter(["x", "x", "y", "y"], "x"));
```

## Interview check

**Q: When do you reach for cyclic sort instead of a hash set?**
> When the values are confined to 1..n (or 0..n) and the interviewer asks for O(1) extra space. A Set solves the same problems in O(n) time and O(n) space. Cyclic sort reuses the array's indices as the "set", which mutates the input, so ask whether that is allowed or work on a copy.

**Q: Why does cyclic sort terminate with duplicates present?**
> The swap condition is `a[v - 1] !== v`. If the home slot already holds v, the current element is a duplicate, so the loop advances i instead of swapping forever. Each swap fixes one value permanently, so there are at most n swaps.

**Q: Why does the peak-finding binary search work on an unsorted array?**
> If `a[m] < a[m+1]`, walking right from m rises at least once, and since the array ends at −∞, it must come down somewhere, so a peak exists in (m, hi]. Otherwise a peak exists in [lo, m]. The interval always contains a peak and shrinks every step, so it is O(log n).

**Q: Search a matrix whose rows and columns are sorted, but rows don't continue each other?**
> Start at the top-right corner. If the value is too big, every cell below it in that column is bigger too, so move left. If it is too small, move down. That is O(R + C). Binary searching each row is O(R log C), which is better only when R is much smaller than C.

**Q: How do you binary search when you don't know the array's length?**
> Exponential (galloping) search. Probe indices 1, 2, 4, 8, … until the value there is ≥ the target or out of bounds, then binary search the last doubling interval. It is O(log p), where p is the target's position, which is also why TimSort gallops when merging runs.
