---
title: Heapsort, counting sort and stability
description: In-place heapsort, linear-time counting and radix sorts, what stability means, and how JavaScript's Array.prototype.sort behaves.
minutes: 14
objectives:
  - Implement heapsort in place with sift-down
  - Use counting sort when keys are small integers, and explain radix sort
  - Explain stability and JavaScript sort semantics (ES2019 stable, string default)
---

## Explain it like I'm 10

More sorting methods. Heapsort uses a heap to pull out the biggest item repeatedly. Counting sort and radix sort avoid comparisons for small whole numbers. Stability is whether equal items keep their original order.

**Picture it:** counting sort is like sorting marbles by colour: count how many of each colour, then lay them out. No marble is compared with another. Stability: if two pupils both score 80 and Ana was listed before Ben, a stable sort keeps Ana before Ben.

**Tiny example:** colours [2, 0, 1, 2, 0]. Count: two 0s, one 1, two 2s. Output [0, 0, 1, 2, 2]. The Dutch national flag method does this in one pass with three markers: low, middle and high.

JavaScript's built-in sort is stable in modern engines, and sorts as text unless you give it a compare function, so [10, 9] stays in that order without one.

**Words to know:**
- **Heapsort**: in-place O(n log n) sort using a heap.
- **Counting sort**: counts occurrences of each small key.
- **Radix sort**: sorts digit by digit using a stable sort.
- **Stable sort**: equal keys keep their original order.
- **Comparator**: a function telling sort which of two items comes first.
- **Dutch national flag**: three-way partition into low, middle and high.

## Heapsort

Build a max-heap in place (O(n) bottom-up heapify), then repeatedly swap the root to the end and sift down. **O(n log n) worst case, O(1) extra space, not stable**, with poor cache locality, which is why it's slower than quicksort in practice.

```js run
function heapSort(a) {
  const n = a.length;
  const sift = (i, size) => {
    while (true) {
      let big = i; const l = 2 * i + 1, r = l + 1;
      if (l < size && a[l] > a[big]) big = l;
      if (r < size && a[r] > a[big]) big = r;
      if (big === i) return;
      [a[i], a[big]] = [a[big], a[i]]; i = big;
    }
  };
  for (let i = (n >> 1) - 1; i >= 0; i--) sift(i, n); // O(n) heapify
  for (let end = n - 1; end > 0; end--) { [a[0], a[end]] = [a[end], a[0]]; sift(0, end); }
  return a;
}
console.log(JSON.stringify(heapSort([5, 1, 9, 3, 7, 2, 2])));
```

Bottom-up heapify is O(n), not O(n log n). Most nodes are near the bottom and sift only a little: Σ (n/2^(h+1))·h = O(n).

## Counting and radix sort

If the keys are integers in a small range `[0, k)`, count the occurrences and rebuild. **O(n + k)**, and stable if you place items using prefix sums and a right-to-left scan. **Radix sort** applies a stable counting sort per digit (least significant first), giving O(d·(n + b)) for d digits in base b.

## Stability

A sort is **stable** if equal keys keep their original relative order. That matters for multi-key sorting: sort by name, then stable-sort by department, and you get department, then name.

**JavaScript facts:**
- `Array.prototype.sort` has been **required to be stable since ES2019**. V8 switched to TimSort in v7.0 (Chrome 70, Node 11).
- With no comparator, elements are **converted to strings** and compared by UTF-16 code units, so `[10, 9, 1].sort()` gives `[1, 10, 9]`.
- The comparator must be consistent (negative, zero or positive). `(a, b) => a > b` returns a boolean, which is wrong and engine-dependent.
- `toSorted()` (ES2023) returns a copy instead of mutating.

```js run
console.log(JSON.stringify([10, 9, 1, 100].sort()));
console.log(JSON.stringify([10, 9, 1, 100].sort((a, b) => a - b)));
const people = [{ n: "Ann", d: "eng" }, { n: "Bob", d: "ops" }, { n: "Cy", d: "eng" }, { n: "Di", d: "ops" }];
console.log(people.toSorted((a, b) => a.d.localeCompare(b.d)).map((p) => p.n).join(","));
```

## Exercise: stable counting sort by key

`countingSortBy(items, key, k)` sorts objects by integer `key(item)` in `[0, k)`, stably, in O(n + k). Use counts, then prefix sums, then place items from right to left.

```js exercise id=dsa-counting-sort
function countingSortBy(items, key, k) {
  return items;
}
const orders = [{ id: "a", p: 2 }, { id: "b", p: 0 }, { id: "c", p: 2 }, { id: "d", p: 1 }, { id: "e", p: 0 }];
console.log(countingSortBy(orders, (o) => o.p, 3).map((o) => o.id + o.p).join(" "));
console.log(JSON.stringify(countingSortBy([3, 1, 2, 3, 0], (x) => x, 4)));
console.log(JSON.stringify(countingSortBy([], (x) => x, 1)));
```

```text expect id=dsa-counting-sort
b0 e0 d1 a2 c2
[0,1,2,3,3]
[]
```

```js solution id=dsa-counting-sort
function countingSortBy(items, key, k) {
  const count = new Array(k).fill(0);
  for (const it of items) count[key(it)]++;
  for (let i = 1; i < k; i++) count[i] += count[i - 1];
  const out = new Array(items.length);
  for (let i = items.length - 1; i >= 0; i--) out[--count[key(items[i])]] = items[i];
  return out;
}
const orders = [{ id: "a", p: 2 }, { id: "b", p: 0 }, { id: "c", p: 2 }, { id: "d", p: 1 }, { id: "e", p: 0 }];
console.log(countingSortBy(orders, (o) => o.p, 3).map((o) => o.id + o.p).join(" "));
console.log(JSON.stringify(countingSortBy([3, 1, 2, 3, 0], (x) => x, 4)));
console.log(JSON.stringify(countingSortBy([], (x) => x, 1)));
```

## Exercise: sort colors (Dutch national flag)

Sort an array of 0s, 1s and 2s in one pass with O(1) space, using three pointers `lo`, `mid` and `hi`. This is also the three-way partition that rescues quicksort on many duplicates.

```js exercise id=dsa-sort-colors
function sortColors(a) {
  return a;
}
console.log(JSON.stringify(sortColors([2, 0, 2, 1, 1, 0])));
console.log(JSON.stringify(sortColors([2, 0, 1])));
console.log(JSON.stringify(sortColors([1, 1, 1])));
console.log(JSON.stringify(sortColors([])));
```

```text expect id=dsa-sort-colors
[0,0,1,1,2,2]
[0,1,2]
[1,1,1]
[]
```

```js solution id=dsa-sort-colors
function sortColors(a) {
  let lo = 0, mid = 0, hi = a.length - 1;
  while (mid <= hi) {
    if (a[mid] === 0) { [a[lo], a[mid]] = [a[mid], a[lo]]; lo++; mid++; }
    else if (a[mid] === 1) mid++;
    else { [a[mid], a[hi]] = [a[hi], a[mid]]; hi--; }
  }
  return a;
}
console.log(JSON.stringify(sortColors([2, 0, 2, 1, 1, 0])));
console.log(JSON.stringify(sortColors([2, 0, 1])));
console.log(JSON.stringify(sortColors([1, 1, 1])));
console.log(JSON.stringify(sortColors([])));
```

## Interview check

**Q: Is JavaScript's sort stable?**
> Yes, since ES2019 the spec requires it. V8 uses TimSort (since 7.0), a hybrid of merge and insertion sort: O(n log n) worst case, O(n) on already-sorted runs.

**Q: Why does `[10, 9, 1].sort()` give `[1, 10, 9]`?**
> Without a comparator, the elements are stringified and compared lexicographically by UTF-16 code units. Always pass `(a, b) => a - b` for numbers.

**Q: When is counting sort the right choice?**
> When the keys are integers in a small range k, roughly k = O(n): ages, grades, priorities, bytes. Its cost is O(n + k) time and O(n + k) space. With a huge k (for example 32-bit values), use radix sort instead.

**Q: Why use heapsort at all if quicksort is faster?**
> It guarantees O(n log n) worst case with O(1) extra space. Introsort uses it as the fallback, and it suits memory-constrained or adversarial settings.

**Q: Why scan right to left in stable counting sort?**
> After the prefix sums, `count[k]` is one past the last slot for key k. Filling from the right places the last equal item in the last slot, which preserves the original order among equal keys.
