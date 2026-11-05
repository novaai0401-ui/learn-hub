---
title: "Heap patterns: top-K, K-way merge, running median"
description: Size-k heaps for top-K in O(n log k), merging K sorted lists, and the two-heap running median, with trade-offs against sorting, quickselect and bucket sort.
minutes: 16
objectives:
  - Use a size-k min-heap for top-K and justify the heap direction
  - Merge K sorted sequences in O(N log K)
  - Maintain a running median with two balanced heaps
---

## Explain it like I'm 10

Heaps solve three classic jobs: finding the top k items, merging many sorted lists, and keeping track of the middle value as numbers stream in.

**Picture it:** top k: a "top three" shelf that only has room for three trophies. Each new trophy is compared with the smallest one on the shelf; if it is bigger, swap them. Merge k: several sorted queues of children; repeatedly take whichever front child is shortest. Running median: two teams, short half and tall half, kept the same size, so the middle is always at the edge between them.

**Tiny example:** numbers 5, 1, 9, 3 with k = 2. Shelf after all: [5, 9]. Running median of 5, 1, 9: after 5 it is 5; after 1 it is 3; after 9 it is 5.

**Words to know:**
- **Top-K**: the k largest or most frequent items.
- **Size-k heap**: a heap capped at k items, giving O(n log k).
- **K-way merge**: merging k sorted lists using a heap of their fronts.
- **Running median**: the median updated after each new number.
- **Two heaps**: a max-heap for the lower half and a min-heap for the upper half.
- **Bucket sort**: grouping by count, an alternative for top-K frequency.

```js setup
class PriorityQueue {
  constructor(cmp = (a, b) => a - b) { this.cmp = cmp; this.a = []; }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x) { const a = this.a; a.push(x); let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (this.cmp(a[p], a[i]) <= 0) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; if (!a.length) return undefined; const top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0, n = a.length;
      while (true) { const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < n && this.cmp(a[l], a[m]) < 0) m = l; if (r < n && this.cmp(a[r], a[m]) < 0) m = r;
        if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top; }
}
```

The `PriorityQueue` from the previous lesson is preloaded in every cell here.

## Top-K: keep a heap of size k

For the k **largest**, keep a **min-heap** of size k. Its root is the smallest of the current top k, the "bouncer". Each new item that beats the root replaces it. O(n log k) time, O(k) space, and it works on **streams** too.

| Approach | Time | Space | Notes |
|---|---|---|---|
| Sort everything | O(n log n) | O(n) | simplest |
| Size-k heap | O(n log k) | O(k) | streaming, k ≪ n |
| Quickselect | O(n) avg, O(n²) worst | O(1) | unordered top-k, mutates the input |
| Bucket by frequency | O(n) | O(n) | top-k frequent only, since counts are ≤ n |

```js run
function kLargest(nums, k) {
  const h = new PriorityQueue();
  for (const x of nums) { h.push(x); if (h.size > k) h.pop(); }
  const out = []; while (h.size) out.push(h.pop());
  return out.reverse();
}
console.log(kLargest([3, 1, 5, 12, 2, 11, 7], 3).join(","));
```

## Exercise: top K frequent elements

Count with a Map, then keep a size-k min-heap keyed on `[count, value]`. Break ties by **smaller value first** in the output. Return them sorted by frequency descending, then value ascending.

```js exercise id=dsa-top-k-frequent
function topKFrequent(nums, k) {
  return [];
}
console.log(JSON.stringify(topKFrequent([1, 1, 1, 2, 2, 3], 2)));
console.log(JSON.stringify(topKFrequent([1], 1)));
console.log(JSON.stringify(topKFrequent([4, 4, 5, 5, 6, 6, 6, 7], 3)));
console.log(JSON.stringify(topKFrequent([9, 8, 7], 2)));
```

```text expect id=dsa-top-k-frequent
[1,2]
[1]
[6,4,5]
[7,8]
```

```js solution id=dsa-top-k-frequent
function topKFrequent(nums, k) {
  const freq = new Map();
  for (const x of nums) freq.set(x, (freq.get(x) || 0) + 1);
  // min-heap: "worst" kept item at root = lower count, or same count with larger value
  const h = new PriorityQueue((a, b) => a[0] - b[0] || b[1] - a[1]);
  for (const [v, c] of freq) { h.push([c, v]); if (h.size > k) h.pop(); }
  const out = []; while (h.size) out.push(h.pop()[1]);
  return out.reverse();
}
console.log(JSON.stringify(topKFrequent([1, 1, 1, 2, 2, 3], 2)));
console.log(JSON.stringify(topKFrequent([1], 1)));
console.log(JSON.stringify(topKFrequent([4, 4, 5, 5, 6, 6, 6, 7], 3)));
console.log(JSON.stringify(topKFrequent([9, 8, 7], 2)));
```

## Exercise: merge K sorted lists

Arrays stand in for linked lists here. Seed the heap with `[value, listIndex, elementIndex]` for each list's head. Pop the minimum, then push its successor. O(N log K) for N total elements, against O(N·K) if you scan all K heads every step.

```js exercise id=dsa-merge-k
function mergeK(lists) {
  return [];
}
console.log(JSON.stringify(mergeK([[1, 4, 5], [1, 3, 4], [2, 6]])));
console.log(JSON.stringify(mergeK([])));
console.log(JSON.stringify(mergeK([[], [0], []])));
console.log(JSON.stringify(mergeK([[5, 10], [1, 2, 3, 20], [7]])));
```

```text expect id=dsa-merge-k
[1,1,2,3,4,4,5,6]
[]
[0]
[1,2,3,5,7,10,20]
```

```js solution id=dsa-merge-k
function mergeK(lists) {
  const h = new PriorityQueue((a, b) => a[0] - b[0] || a[1] - b[1]);
  lists.forEach((l, i) => { if (l.length) h.push([l[0], i, 0]); });
  const out = [];
  while (h.size) {
    const [v, li, ei] = h.pop();
    out.push(v);
    if (ei + 1 < lists[li].length) h.push([lists[li][ei + 1], li, ei + 1]);
  }
  return out;
}
console.log(JSON.stringify(mergeK([[1, 4, 5], [1, 3, 4], [2, 6]])));
console.log(JSON.stringify(mergeK([])));
console.log(JSON.stringify(mergeK([[], [0], []])));
console.log(JSON.stringify(mergeK([[5, 10], [1, 2, 3, 20], [7]])));
```

## Exercise: running median (two heaps)

Keep `low` as a **max-heap** of the smaller half and `high` as a **min-heap** of the larger half, with `low.size === high.size` or `low.size === high.size + 1`. Insert is O(log n) and the median is O(1).

```text
   low (max-heap)        high (min-heap)
   [1, 2, 3]  top=3  |  top=5 [5, 8]        median = 3
```

```js exercise id=dsa-running-median
class MedianFinder {
  constructor() { this.low = new PriorityQueue((a, b) => b - a); this.high = new PriorityQueue(); }
  add(x) { /* TODO */ }
  median() { return null; }
}
const mf = new MedianFinder();
const meds = [];
for (const x of [5, 15, 1, 3, 8, 7, 9, 10, 20, 2]) { mf.add(x); meds.push(mf.median()); }
console.log(meds.join(" "));
```

```text expect id=dsa-running-median
5 10 5 4 5 6 7 7.5 8 7.5
```

```js solution id=dsa-running-median
class MedianFinder {
  constructor() { this.low = new PriorityQueue((a, b) => b - a); this.high = new PriorityQueue(); }
  add(x) {
    this.low.push(x);
    this.high.push(this.low.pop());              // ensure every low <= every high
    if (this.high.size > this.low.size) this.low.push(this.high.pop());
  }
  median() {
    if (this.low.size > this.high.size) return this.low.peek();
    return (this.low.peek() + this.high.peek()) / 2;
  }
}
const mf = new MedianFinder();
const meds = [];
for (const x of [5, 15, 1, 3, 8, 7, 9, 10, 20, 2]) { mf.add(x); meds.push(mf.median()); }
console.log(meds.join(" "));
```

## Interview check

**Q: Top-k largest: why a min-heap, not a max-heap?**
> The min-heap's root is the weakest of the current top k, which is exactly the element to evict when something better arrives. A max-heap of all n items costs O(n) space and O(n + k log n) time.

**Q: Top-K frequent in O(n)?**
> Bucket sort by frequency. Make an array of n + 1 buckets where index c holds the values with count c, then walk from the highest bucket down until k are collected. O(n) time and space.

**Q: Running median when 99% of the numbers are in [0, 100]?**
> Use a 101-bucket count array for the in-range values plus two small heaps or counters for the outliers. The median is found by walking the counts, which makes it O(1) amortized. This is the standard follow-up to the two-heaps question.

**Q: Merge K lists by pairwise merging: complexity?**
> Divide and conquer (merge pairs, then pairs of pairs) takes log K rounds of O(N) each, so O(N log K), the same as the heap with O(1) extra space for linked lists. Merging one list at a time into an accumulator is O(N·K).

**Q: Real-world uses of these patterns?**
> K-way merge appears in external sorting, LSM-tree compaction (RocksDB, Cassandra) and merging sorted log streams. Top-K appears in trending queries and leaderboards. Two-heaps median appears in latency monitoring, though production systems usually use approximate sketches (t-digest, HDR histogram) for p50/p99.
