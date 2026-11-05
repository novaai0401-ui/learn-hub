---
title: Binary search and its bounds
description: Invariant-driven binary search, lower and upper bound, rotated sorted arrays, and avoiding the classic off-by-one and infinite-loop bugs.
minutes: 15
objectives:
  - Write binary search from a stated loop invariant
  - Implement lower_bound and upper_bound and derive first/last occurrence
  - Search rotated sorted arrays and find their minimum
---

## Explain it like I'm 10

Binary search finds an item in a sorted list by checking the middle and throwing away the half that cannot contain it. Each step halves the search.

**Picture it:** guessing a number from 1 to 100 when you are told "higher" or "lower". Guess 50, then 75, then 62, and so on. You need at most 7 guesses. The hard part is being exact about the edges so you never skip the answer or loop forever.

**Tiny example:** [1, 3, 3, 3, 7], find the first and last 3. Lower bound: the first position whose value is at least 3, index 1. Upper bound: the first position whose value is more than 3, index 4; so the last 3 is at index 3.

In a sorted list that has been rotated, like [4, 5, 1, 2, 3], one half is always still sorted, which tells you where to go.

**Words to know:**
- **Binary search**: halving search on sorted data.
- **Invariant**: a fact that stays true every loop, like "the answer is between lo and hi".
- **Lower bound**: first index with value at least the target.
- **Upper bound**: first index with value greater than the target.
- **Off-by-one**: an error from using the wrong edge.
- **Rotated sorted array**: a sorted array shifted around.

## Think in invariants, not templates

Binary search finds the **boundary of a monotonic predicate**: a run of falses followed by trues. Pick one convention and state it:

**Half-open `[lo, hi)`**: the answer is in `[lo, hi]`, everything before `lo` is false, and everything from `hi` on is true.

```text
 while lo < hi:
     mid = lo + ((hi - lo) >> 1)
     if pred(mid): hi = mid      # mid might be the answer
     else:         lo = mid + 1  # mid is definitely not
 return lo                        # first index where pred is true (or n)
```

It terminates because the interval strictly shrinks each step. O(log n).

```js run
const lowerBound = (a, x) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >>> 1; if (a[m] >= x) hi = m; else lo = m + 1; } return lo; };
const upperBound = (a, x) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >>> 1; if (a[m] > x) hi = m; else lo = m + 1; } return lo; };
const a = [1, 2, 2, 2, 5, 7];
console.log(lowerBound(a, 2), upperBound(a, 2), "count of 2:", upperBound(a, 2) - lowerBound(a, 2));
console.log(lowerBound(a, 6), lowerBound(a, 0), lowerBound(a, 99));
```

`(lo + hi) >>> 1` avoids overflow in languages with fixed-width ints. In JavaScript, doubles are safe below 2⁵³, and `>>>` works up to 2³²−1, which is fine for array indices.

## Classic bugs

- `while (lo <= hi)` combined with `hi = mid` loops forever.
- `lo = mid` with floor division loops forever when `hi = lo + 1`. Use the ceiling `mid` if you must write `lo = mid`.
- Returning `mid` instead of checking `lo < n && a[lo] === x`.

## Exercise: first and last position

Return `[first, last]` of target in a sorted array, or `[-1, -1]`, in O(log n) using two bound searches.

```js exercise id=dsa-search-range
function searchRange(a, x) {
  return [-1, -1];
}
console.log(JSON.stringify(searchRange([5, 7, 7, 8, 8, 10], 8)));
console.log(JSON.stringify(searchRange([5, 7, 7, 8, 8, 10], 6)));
console.log(JSON.stringify(searchRange([], 0)));
console.log(JSON.stringify(searchRange([2, 2], 2)));
```

```text expect id=dsa-search-range
[3,4]
[-1,-1]
[-1,-1]
[0,1]
```

```js solution id=dsa-search-range
function searchRange(a, x) {
  const bound = (strict) => {
    let lo = 0, hi = a.length;
    while (lo < hi) { const m = (lo + hi) >>> 1; if (strict ? a[m] > x : a[m] >= x) hi = m; else lo = m + 1; }
    return lo;
  };
  const first = bound(false);
  if (first === a.length || a[first] !== x) return [-1, -1];
  return [first, bound(true) - 1];
}
console.log(JSON.stringify(searchRange([5, 7, 7, 8, 8, 10], 8)));
console.log(JSON.stringify(searchRange([5, 7, 7, 8, 8, 10], 6)));
console.log(JSON.stringify(searchRange([], 0)));
console.log(JSON.stringify(searchRange([2, 2], 2)));
```

## Exercise: search in a rotated sorted array

The values are distinct, and the array is a sorted array rotated at an unknown pivot. At each step **one half is sorted**: check whether the target lies inside that sorted half, and discard the other half if not. O(log n).

```js exercise id=dsa-rotated-search
function searchRotated(a, x) {
  return -1;
}
const r = [4, 5, 6, 7, 0, 1, 2];
console.log(searchRotated(r, 0), searchRotated(r, 3), searchRotated(r, 4), searchRotated(r, 2));
console.log(searchRotated([1], 0), searchRotated([3, 1], 1), searchRotated([5, 1, 3], 5));
```

```text expect id=dsa-rotated-search
4 -1 0 6
-1 1 0
```

```js solution id=dsa-rotated-search
function searchRotated(a, x) {
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >>> 1;
    if (a[m] === x) return m;
    if (a[lo] <= a[m]) {               // left half sorted
      if (a[lo] <= x && x < a[m]) hi = m - 1; else lo = m + 1;
    } else {                           // right half sorted
      if (a[m] < x && x <= a[hi]) lo = m + 1; else hi = m - 1;
    }
  }
  return -1;
}
const r = [4, 5, 6, 7, 0, 1, 2];
console.log(searchRotated(r, 0), searchRotated(r, 3), searchRotated(r, 4), searchRotated(r, 2));
console.log(searchRotated([1], 0), searchRotated([3, 1], 1), searchRotated([5, 1, 3], 5));
```

## Exercise: minimum in a rotated sorted array

Compare `a[mid]` with `a[hi]`. If it is greater, the minimum is to the right of mid. Otherwise it is at mid or to the left.

```js exercise id=dsa-rotated-min
function findMin(a) {
  return null;
}
console.log(findMin([3, 4, 5, 1, 2]), findMin([4, 5, 6, 7, 0, 1, 2]), findMin([11, 13, 15, 17]), findMin([2, 1]), findMin([1]));
```

```text expect id=dsa-rotated-min
1 0 11 1 1
```

```js solution id=dsa-rotated-min
function findMin(a) {
  let lo = 0, hi = a.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (a[m] > a[hi]) lo = m + 1; else hi = m;
  }
  return a[lo];
}
console.log(findMin([3, 4, 5, 1, 2]), findMin([4, 5, 6, 7, 0, 1, 2]), findMin([11, 13, 15, 17]), findMin([2, 1]), findMin([1]));
```

## Interview check

**Q: What does binary search fundamentally require?**
> A monotonic predicate over the search space (false…false, true…true), not necessarily a sorted array. That's why it works on rotated arrays, answer spaces and real-valued functions.

**Q: Rotated array with duplicates: what changes?**
> When `a[lo] === a[m] === a[hi]` you can't tell which half is sorted, so shrink with `lo++` and `hi--`. The worst case degrades to O(n), for example `[1,1,1,1,0,1,1]`.

**Q: lower_bound vs upper_bound?**
> lower_bound is the first index with `a[i] >= x`. upper_bound is the first index with `a[i] > x`. Their difference counts the occurrences of x, and lower_bound is the insertion point that keeps the array sorted (as in Python's `bisect_left`).

**Q: Why `while (lo < hi)` with `hi = mid`, but `while (lo <= hi)` with `hi = mid - 1`?**
> They are different invariants. In the first, hi is a possible answer, so you stop when lo meets hi. In the second, you're looking for an exact match and exclude mid on both sides, so the interval can be empty when lo > hi.

**Q: Binary search on a linked list?**
> It's pointless: finding the middle costs O(n), so the total is O(n). Use a skip list, a balanced BST or an array instead.
