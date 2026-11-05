---
title: A binary heap from scratch
description: The array-backed binary heap, sift-up and sift-down, a comparator-based priority queue class, and O(n) heapify.
minutes: 15
objectives:
  - Map a complete binary tree onto an array with index arithmetic
  - Implement push, pop and peek with sift-up and sift-down in O(log n)
  - Build a reusable comparator-based PriorityQueue for later lessons
---

## Explain it like I'm 10

A heap is a structure that always gives you the smallest (or largest) item instantly, and lets you add or remove items in about log n steps. It is the usual way to build a priority queue.

**Picture it:** a human pyramid in a min-heap where every child is shorter than the children standing below them, so the shortest child is always at the top. When a new child joins at the bottom, they swap upward with their parent while they are smaller. When the top leaves, the last child moves up to the top and sinks down until they fit.

**Tiny example:** stored in an array [1, 3, 2, 7]. Item at index i has children at 2i+1 and 2i+2, so 1's children are 3 and 2, and 3's child is 7. Add 0: it bubbles up past 3 and 1 to the top.

Building a heap from n items at once takes only O(n), because most items are near the bottom and move little.

**Words to know:**
- **Heap**: a complete binary tree where every parent is smaller (min-heap) or larger (max-heap) than its children.
- **Priority queue**: a queue that always removes the highest-priority item.
- **Sift up / sift down**: moving an item up or down to restore order.
- **Heapify**: building a heap from an unordered array.
- **Comparator**: a function deciding which item has priority.

## Shape and order

A binary heap is a **complete** binary tree (every level is full except the last, which is filled from the left) with the **heap property**: each parent is ≤ its children (min-heap). Completeness lets it live in a plain array with no pointers:

```text
 index:     0  1  2  3  4  5  6
 values:   [1, 3, 2, 7, 4, 5, 6]          parent(i) = (i - 1) >> 1
                1                          left(i)   = 2i + 1
              /   \                        right(i)  = 2i + 2
             3     2
            / \   / \
           7   4 5   6
```

| Operation | Cost |
|---|---|
| peek | O(1) |
| push (sift up) | O(log n) |
| pop (move last to root, sift down) | O(log n) |
| heapify n items bottom-up | O(n) |
| search for an arbitrary value | O(n), because a heap is not a BST |

JavaScript has no built-in priority queue, so in interviews you write this class or state its interface.

```js run
class MinHeap {
  constructor() { this.a = []; }
  push(x) {
    const a = this.a; a.push(x);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p] <= a[i]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a; if (!a.length) return undefined;
    const top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      while (true) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l] < a[m]) m = l;
        if (r < a.length && a[r] < a[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}
const h = new MinHeap();
for (const x of [5, 3, 8, 1, 9, 2]) h.push(x);
const out = []; let v; while ((v = h.pop()) !== undefined) out.push(v);
console.log(out.join(" "));
```

## Exercise: a comparator-based PriorityQueue

Generalise the heap: `new PriorityQueue((a, b) => a - b)` with `push`, `pop`, `peek` and a `size` getter. Also write `static heapify(arr, cmp)`, which builds in O(n) by sifting down from the last parent to the root. Later lessons reuse exactly this class.

```js exercise id=dsa-priority-queue
class PriorityQueue {
  constructor(cmp = (a, b) => a - b) { this.cmp = cmp; this.a = []; }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x) { /* TODO */ }
  pop() { /* TODO */ return undefined; }
  static heapify(arr, cmp) { const pq = new PriorityQueue(cmp); /* TODO */ return pq; }
}
const pq = new PriorityQueue((a, b) => b.pri - a.pri || a.id.localeCompare(b.id));
for (const [id, pri] of [["write", 2], ["deploy", 5], ["test", 3], ["lint", 3], ["docs", 1]]) pq.push({ id, pri });
const order = []; while (pq.size) order.push(pq.pop().id);
console.log(order.join(" > "));
const h = PriorityQueue.heapify([9, 4, 7, 1, 8, 2, 2, 6]);
console.log(h.peek(), h.size);
const drained = []; while (h.size) drained.push(h.pop());
console.log(drained.join(","), h.pop());
```

```text expect id=dsa-priority-queue
deploy > lint > test > write > docs
1 8
1,2,2,4,6,7,8,9 undefined
```

```js solution id=dsa-priority-queue
class PriorityQueue {
  constructor(cmp = (a, b) => a - b) { this.cmp = cmp; this.a = []; }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x) { this.a.push(x); this.up(this.a.length - 1); }
  pop() {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0], last = a.pop();
    if (a.length) { a[0] = last; this.down(0); }
    return top;
  }
  up(i) {
    const a = this.a;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.cmp(a[p], a[i]) <= 0) break;
      [a[p], a[i]] = [a[i], a[p]]; i = p;
    }
  }
  down(i) {
    const a = this.a, n = a.length;
    while (true) {
      const l = 2 * i + 1, r = l + 1; let m = i;
      if (l < n && this.cmp(a[l], a[m]) < 0) m = l;
      if (r < n && this.cmp(a[r], a[m]) < 0) m = r;
      if (m === i) return;
      [a[m], a[i]] = [a[i], a[m]]; i = m;
    }
  }
  static heapify(arr, cmp) {
    const pq = new PriorityQueue(cmp);
    pq.a = [...arr];
    for (let i = (pq.a.length >> 1) - 1; i >= 0; i--) pq.down(i);
    return pq;
  }
}
const pq = new PriorityQueue((a, b) => b.pri - a.pri || a.id.localeCompare(b.id));
for (const [id, pri] of [["write", 2], ["deploy", 5], ["test", 3], ["lint", 3], ["docs", 1]]) pq.push({ id, pri });
const order = []; while (pq.size) order.push(pq.pop().id);
console.log(order.join(" > "));
const h = PriorityQueue.heapify([9, 4, 7, 1, 8, 2, 2, 6]);
console.log(h.peek(), h.size);
const drained = []; while (h.size) drained.push(h.pop());
console.log(drained.join(","), h.pop());
```

## Why heapify is O(n)

About half the nodes are leaves (0 work), a quarter sift at most 1 level, an eighth at most 2, and so on. Σ h·n/2^(h+1) = n·Σ h/2^(h+1) = O(n). Pushing the items one at a time is O(n log n).

## Interview check

**Q: Why a heap and not a sorted array for a priority queue?**
> A sorted array costs O(n) to insert (shifting), with O(1) pop from the end. A heap gives O(log n) for both. With m mixed operations, the heap is O(m log n) and the sorted array O(m·n).

**Q: Is a heap's array sorted?**
> No. Only the parent-child order holds, and siblings are unordered. In-order traversal means nothing. Draining with repeated pops yields sorted order, which is heapsort.

**Q: How do you get a max-heap from a min-heap class?**
> Pass the comparator `(a, b) => b - a`, or push negated numbers. With objects, invert the comparison or add tie-breakers in the comparator.

**Q: How do you support decrease-key (as Dijkstra wants)?**
> Keep a Map from item to heap index, updated on every swap, then sift up after decreasing. Alternatively use **lazy deletion**: push a new entry and skip stale ones when popped. That's simpler and still O(E log E).

**Q: Why must comparators return a number, not a boolean?**
> The heap checks `cmp(a, b) < 0` and `<= 0`. A boolean comparator returns `true`/`false`, which coerce to 1/0, so "less than" is never signalled and the order silently breaks. The same rule applies to `Array.prototype.sort`.
