---
title: Queues, ring buffers and deques
description: FIFO queues without O(n) shift, a circular buffer, and the monotonic deque for sliding window maximum.
minutes: 13
objectives:
  - Implement an O(1) queue in JavaScript without Array.shift
  - Build a fixed-capacity ring buffer
  - Solve sliding window maximum in O(n) with a monotonic deque
---

## Explain it like I'm 10

A queue is first in, first out, like a line at a shop. A deque lets you add and remove at both ends. A monotonic deque keeps only useful items to answer "biggest in the window" fast.

**Picture it:** a queue at the ice-cream van. In JavaScript, removing from the front of an array makes everyone shuffle forward, which is slow for big queues. A ring buffer is a round table of seats where the "front" marker just moves around the circle, so nobody shuffles.

**Tiny example:** numbers [1, 3, 2, 5], window of 3. The window [1, 3, 2] has max 3. Slide: [3, 2, 5] has max 5. The deque throws away smaller numbers when a bigger one arrives, because they can never be the max again while the big one is in the window.

**Words to know:**
- **Queue**: first in, first out.
- **FIFO**: first in, first out.
- **Enqueue / dequeue**: add to back / remove from front.
- **shift()**: removes an array's first item, which costs O(n) in general.
- **Ring buffer**: a fixed-size array used in a circle.
- **Deque**: double-ended queue.
- **Monotonic deque**: a deque kept in sorted order for window maximum or minimum.

## Queues in JavaScript

`Array.prototype.shift` reindexes the array, which is O(n) in general. A BFS over 10⁵ nodes using `shift` can degrade to quadratic. Options:

1. **Head index.** Push to the array, read `q[head++]`, and occasionally compact. This is the simplest choice for BFS.
2. **Ring buffer.** A fixed array with `head` and `tail` modulo the capacity. O(1), with no garbage.
3. **Linked list.** O(1), but it allocates a node per item.

```js run
const q = [1, 2, 3];
let head = 0;
q.push(4);
const out = [];
while (head < q.length) out.push(q[head++]);
console.log(out.join(","), "remaining", q.length - head);
```

## Deque and the monotonic deque

A deque supports push and pop at both ends. For **sliding window maximum**, keep indices whose values are **decreasing**:

- Before pushing i, pop from the back while `a[back] <= a[i]`. Those can never be a maximum again, because i is newer and bigger.
- Pop from the front if it has fallen out of the window.
- The front is the current maximum.

Each index enters and leaves once, so this is O(n), against O(n·k) naive or O(n log k) with a heap.

## Exercise: ring buffer

Implement `RingBuffer(capacity)` with `enqueue(x)` (returns false when full), `dequeue()` (returns undefined when empty), `peek()`, and `size`.

```js exercise id=dsa-ring-buffer
class RingBuffer {
  constructor(cap) { this.buf = new Array(cap); this.cap = cap; this.head = 0; this.size = 0; }
  enqueue(x) { return false; }
  dequeue() { return undefined; }
  peek() { return undefined; }
}
const r = new RingBuffer(3);
console.log(r.enqueue(1), r.enqueue(2), r.enqueue(3), r.enqueue(4));
console.log(r.dequeue(), r.peek(), r.size);
console.log(r.enqueue(5), r.dequeue(), r.dequeue(), r.dequeue(), r.dequeue(), r.size);
```

```text expect id=dsa-ring-buffer
true true true false
1 2 2
true 2 3 5 undefined 0
```

```js solution id=dsa-ring-buffer
class RingBuffer {
  constructor(cap) { this.buf = new Array(cap); this.cap = cap; this.head = 0; this.size = 0; }
  enqueue(x) {
    if (this.size === this.cap) return false;
    this.buf[(this.head + this.size) % this.cap] = x;
    this.size++;
    return true;
  }
  dequeue() {
    if (this.size === 0) return undefined;
    const x = this.buf[this.head];
    this.buf[this.head] = undefined;
    this.head = (this.head + 1) % this.cap;
    this.size--;
    return x;
  }
  peek() { return this.size ? this.buf[this.head] : undefined; }
}
const r = new RingBuffer(3);
console.log(r.enqueue(1), r.enqueue(2), r.enqueue(3), r.enqueue(4));
console.log(r.dequeue(), r.peek(), r.size);
console.log(r.enqueue(5), r.dequeue(), r.dequeue(), r.dequeue(), r.dequeue(), r.size);
```

## Exercise: sliding window maximum

Return the max of every window of size k. Use an array as the deque, with a `front` index so the front pop is O(1).

```js exercise id=dsa-sliding-max
function maxSlidingWindow(a, k) {
  return [];
}
console.log(JSON.stringify(maxSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3)));
console.log(JSON.stringify(maxSlidingWindow([1], 1)));
console.log(JSON.stringify(maxSlidingWindow([9, 8, 7, 6], 2)));
console.log(JSON.stringify(maxSlidingWindow([4, 4, 4, 1], 2)));
```

```text expect id=dsa-sliding-max
[3,3,5,5,6,7]
[1]
[9,8,7]
[4,4,4]
```

```js solution id=dsa-sliding-max
function maxSlidingWindow(a, k) {
  const dq = [];
  let front = 0;
  const out = [];
  for (let i = 0; i < a.length; i++) {
    while (dq.length > front && a[dq[dq.length - 1]] <= a[i]) dq.pop();
    dq.push(i);
    if (dq[front] <= i - k) front++;
    if (i >= k - 1) out.push(a[dq[front]]);
  }
  return out;
}
console.log(JSON.stringify(maxSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3)));
console.log(JSON.stringify(maxSlidingWindow([1], 1)));
console.log(JSON.stringify(maxSlidingWindow([9, 8, 7, 6], 2)));
console.log(JSON.stringify(maxSlidingWindow([4, 4, 4, 1], 2)));
```

## Complexity

| Structure | enqueue | dequeue | Notes |
|---|---|---|---|
| Array with `shift` | O(1) | O(n) | avoid for large queues |
| Array with head index | amortized O(1) | O(1) | memory grows until you compact |
| Ring buffer | O(1) | O(1) | fixed capacity |
| Monotonic deque window max | — | — | O(n) total, O(k) space |

## Interview check

**Q: Why not `shift()` in BFS?**
> In general it is O(n) per call because every element is reindexed, which can make BFS O(V²). Use a head index or a ring buffer for O(1) dequeue.

**Q: Why can we discard smaller elements behind a new one in window-max?**
> A smaller, older element will leave the window before the newer, larger one. While both are in the window, the newer one dominates, so the older can never be the answer again.

**Q: Where are ring buffers used in real systems?**
> Audio and video frame buffers, log tails, network packet queues, the Linux io_uring submission and completion rings, and bounded metrics windows. They give O(1) operations with no allocation per item.

**Q: Window max with a heap instead of a deque?**
> Push `[value, index]` and lazily pop the top while its index is outside the window. That's O(n log n) worst case. It is simpler to get right under pressure, but slower than the O(n) deque.

**Q: What does a deque enable that a queue doesn't?**
> Removal from the back. Monotonic window algorithms, 0-1 BFS (push weight-0 edges to the front and weight-1 edges to the back), and work-stealing schedulers all rely on it.
