---
title: Merge sort, quicksort and quickselect
description: Divide-and-conquer sorting, Lomuto vs Hoare partitions, pivot choice and worst cases, and quickselect for k-th element in average O(n).
minutes: 16
objectives:
  - Implement merge sort and analyse it with the master theorem
  - Implement quicksort and explain why random pivots avoid O(n²)
  - Use quickselect for k-th smallest in average linear time
---

## Explain it like I'm 10

Merge sort and quicksort are fast sorting methods that split the problem into smaller pieces. Quickselect uses the same idea to find, say, the 3rd largest item without sorting everything.

**Picture it:** merge sort: split a pile of exam papers in half again and again until each pile has one paper, then merge pairs of piles by always taking the lower score off the top. Quicksort: pick one paper as a pivot, put lower scores to its left and higher to its right, then do the same on each side.

**Tiny example:** [5, 2, 4, 1]. Merge sort: [5, 2] becomes [2, 5], [4, 1] becomes [1, 4], merge to [1, 2, 4, 5]. Counting inversions, pairs out of order, falls out of merging: here there are 5.

Quicksort is slow, n squared, when the pivot is always the smallest or largest, so pivots are often chosen at random.

**Words to know:**
- **Divide and conquer**: split, solve parts, combine.
- **Merge**: combine two sorted lists into one.
- **Pivot**: the item used to split in quicksort.
- **Partition**: rearranging around the pivot; Lomuto and Hoare are two ways.
- **Quickselect**: find the k-th item in average O(n).
- **Inversion**: a pair in the wrong order.

## Merge sort

Split in half, sort each half, and merge. T(n) = 2T(n/2) + n = **Θ(n log n) in every case**. It needs **O(n) extra space** for merging and is **stable** (take from the left on ties). Linked lists merge without extra arrays, which makes merge sort the go-to for sorting a list.

## Quicksort

Pick a pivot, partition into less-than and greater-than parts, and recurse.

- Average **O(n log n)** with in-place partitioning and O(log n) stack.
- Worst case **O(n²)**, when the pivot is always the min or max (for example a sorted input with a first-element pivot).
- **Not stable.**
- A random pivot (or median-of-three) makes the worst case vanishingly unlikely. Recursing on the smaller side first bounds the stack at O(log n).

```text
 Lomuto: pivot = a[hi], i marks end of "< pivot" zone
 [3, 7, 1, 8, 2, 5]  pivot 5
  i=0: 3<5 swap->[3,...] i=1 ; 7 no ; 1 swap ; 8 no ; 2 swap
 -> [3, 1, 2, | 5 | 7, 8]
```

```js run
function quickSort(a, lo = 0, hi = a.length - 1) {
  while (lo < hi) {
    const p = partition(a, lo, hi);
    // recurse into smaller side, loop on larger side -> O(log n) stack
    if (p - lo < hi - p) { quickSort(a, lo, p - 1); lo = p + 1; }
    else { quickSort(a, p + 1, hi); hi = p - 1; }
  }
  return a;
}
function partition(a, lo, hi) {        // Lomuto, middle element as pivot (deterministic)
  const mid = (lo + hi) >> 1;
  [a[mid], a[hi]] = [a[hi], a[mid]];
  const pivot = a[hi];
  let i = lo;
  for (let j = lo; j < hi; j++) if (a[j] < pivot) { [a[i], a[j]] = [a[j], a[i]]; i++; }
  [a[i], a[hi]] = [a[hi], a[i]];
  return i;
}
console.log(JSON.stringify(quickSort([3, 7, 1, 8, 2, 5, 5, 0])));
console.log(JSON.stringify(quickSort([])), JSON.stringify(quickSort([1])));
```

Production code uses a seeded or random pivot. This lesson uses the middle element so the output stays deterministic.

## Exercise: merge sort and count inversions

Implement `mergeSort(a)`, returning `{ sorted, inversions }`. An inversion is a pair i < j with a[i] > a[j]. While merging, when you take from the right half, every remaining left element forms an inversion with it. O(n log n).

```js exercise id=dsa-merge-sort-inversions
function mergeSort(a) {
  return { sorted: a, inversions: 0 };
}
for (const t of [[2, 4, 1, 3, 5], [5, 4, 3, 2, 1], [1, 2, 3], [], [3, 1, 2, 1]]) {
  const r = mergeSort(t);
  console.log(JSON.stringify(r.sorted), r.inversions);
}
```

```text expect id=dsa-merge-sort-inversions
[1,2,3,4,5] 3
[1,2,3,4,5] 10
[1,2,3] 0
[] 0
[1,1,2,3] 4
```

```js solution id=dsa-merge-sort-inversions
function mergeSort(a) {
  if (a.length <= 1) return { sorted: [...a], inversions: 0 };
  const mid = a.length >> 1;
  const L = mergeSort(a.slice(0, mid)), R = mergeSort(a.slice(mid));
  const out = [];
  let i = 0, j = 0, inv = L.inversions + R.inversions;
  while (i < L.sorted.length && j < R.sorted.length) {
    if (L.sorted[i] <= R.sorted[j]) out.push(L.sorted[i++]);
    else { out.push(R.sorted[j++]); inv += L.sorted.length - i; }
  }
  while (i < L.sorted.length) out.push(L.sorted[i++]);
  while (j < R.sorted.length) out.push(R.sorted[j++]);
  return { sorted: out, inversions: inv };
}
for (const t of [[2, 4, 1, 3, 5], [5, 4, 3, 2, 1], [1, 2, 3], [], [3, 1, 2, 1]]) {
  const r = mergeSort(t);
  console.log(JSON.stringify(r.sorted), r.inversions);
}
```

## Exercise: k-th largest with quickselect

Partition, then recurse into **one** side only. T(n) = T(n/2) + n = O(n) average, O(n²) worst. Find the k-th largest, which is index `n - k` in ascending order. Use the middle-pivot Lomuto partition for determinism.

```js exercise id=dsa-quickselect
function kthLargest(nums, k) {
  return null;
}
console.log(kthLargest([3, 2, 1, 5, 6, 4], 2));
console.log(kthLargest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4));
console.log(kthLargest([7], 1));
console.log(kthLargest([-1, -1, -1], 2));
```

```text expect id=dsa-quickselect
5
4
7
-1
```

```js solution id=dsa-quickselect
function kthLargest(nums, k) {
  const a = [...nums], target = a.length - k;
  let lo = 0, hi = a.length - 1;
  while (true) {
    const mid = (lo + hi) >> 1;
    [a[mid], a[hi]] = [a[hi], a[mid]];
    const pivot = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) if (a[j] < pivot) { [a[i], a[j]] = [a[j], a[i]]; i++; }
    [a[i], a[hi]] = [a[hi], a[i]];
    if (i === target) return a[i];
    if (i < target) lo = i + 1; else hi = i - 1;
  }
}
console.log(kthLargest([3, 2, 1, 5, 6, 4], 2));
console.log(kthLargest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4));
console.log(kthLargest([7], 1));
console.log(kthLargest([-1, -1, -1], 2));
```

## Comparison

| | Best | Average | Worst | Extra space | Stable |
|---|---|---|---|---|---|
| Merge sort | n log n | n log n | n log n | O(n) | yes |
| Quicksort | n log n | n log n | n² | O(log n) stack | no |
| Quickselect | n | n | n² | O(1) iterative | — |

Introsort, used by C++ `std::sort`, starts with quicksort and switches to heapsort when the recursion gets too deep, which guarantees O(n log n).

## Interview check

**Q: When does quicksort hit O(n²), and how do you prevent it?**
> When partitions are maximally unbalanced: a sorted or reverse-sorted input with a first or last pivot, or many duplicates with Lomuto. Prevent it with a random pivot or median-of-three, three-way partitioning (Dutch flag) for duplicates, or an introsort fallback.

**Q: Why is quicksort often faster than merge sort in practice despite its worse worst case?**
> It works in place, with sequential memory access and good cache behaviour, a small constant, and no O(n) allocation. Merge sort wins on linked lists, external sorting and when stability is required.

**Q: Lower bound for comparison sorting?**
> Ω(n log n). A decision tree must distinguish n! orderings, and log₂(n!) = Θ(n log n). Non-comparison sorts (counting, radix) escape this by exploiting the key structure.

**Q: Can quickselect be made worst-case linear?**
> Yes, with median-of-medians pivot selection (groups of 5), which gives O(n) worst case. It has big constants and is rarely used. In practice use a random pivot, or introselect.

**Q: How would you sort 100 GB of data with 1 GB of RAM?**
> External merge sort. Sort 1 GB chunks in memory and write them out as sorted runs, then do a k-way merge of the runs with a min-heap, streaming buffered reads and writes. That is O(N log N) comparisons and roughly two passes over disk.
