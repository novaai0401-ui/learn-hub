---
title: Amortized analysis and recurrences
description: Why push is O(1) amortized, the two-stack queue, recursion trees and the master theorem intuition.
minutes: 14
objectives:
  - Explain amortized cost with the doubling-array argument
  - Solve divide-and-conquer recurrences with a recursion tree
  - Apply the three cases of the master theorem
---

## Explain it like I'm 10

Sometimes an operation is usually cheap but occasionally expensive. Amortised cost is the average over a long run. A recurrence is a formula describing how much work a recursive function does in terms of smaller copies of itself.

**Picture it:** a piggy bank that fills up. Most days you drop a coin in, one step. When it is full you buy a bank twice as big and move every coin across, which is slow. But because each new bank is double the size, those big moves happen rarely, so on average each coin costs only a few steps.

**Tiny example:** splitting a pile of 8 cards in half, sorting each half, then merging: halves of 4, then 2, then 1. That is 3 levels of splitting, each level touching all 8 cards, so about 8 times 3 is 24 steps, which is n log n.

The master theorem is a shortcut for solving such "split into pieces" formulas.

**Words to know:**
- **Amortised cost**: average cost per operation over many operations.
- **Dynamic array**: a list that grows by doubling its storage.
- **Two-stack queue**: a queue made from two stacks, amortised O(1).
- **Recurrence**: a formula like T(n) = 2T(n/2) + n.
- **Recursion tree**: a picture of all the recursive calls and their work.
- **Master theorem**: a rule for solving common divide-and-conquer recurrences.

## Amortized cost

An operation is **amortized O(1)** if any sequence of m operations costs O(m) in total, even though a single operation is occasionally expensive. This is not an average over random inputs. It is a worst-case guarantee over a sequence.

A dynamic array doubles its capacity when full. Copying is O(n) on a resize, but resizes happen at sizes 1, 2, 4, 8, … The total copy work for n pushes is 1 + 2 + 4 + … + n < 2n, so it is O(1) per push.

```js run
class DynArray {
  constructor() { this.cap = 1; this.len = 0; this.data = new Array(1); this.copies = 0; }
  push(x) {
    if (this.len === this.cap) {
      this.cap *= 2;
      const next = new Array(this.cap);
      for (let i = 0; i < this.len; i++) { next[i] = this.data[i]; this.copies++; }
      this.data = next;
    }
    this.data[this.len++] = x;
  }
}
for (const n of [8, 1000, 100000]) {
  const d = new DynArray();
  for (let i = 0; i < n; i++) d.push(i);
  console.log(n, "pushes ->", d.copies, "copies, ratio", (d.copies / n).toFixed(2));
}
```

If instead you grow by a **constant** (+10), the total copying is about n²/20, which is O(n) per push. Geometric growth is what makes the cost amortized O(1). Real engines use factors of about 1.5 to 2.

### The two-stack queue

Push onto `inbox`. On dequeue, if `outbox` is empty, pour all of `inbox` into it. Each element moves at most twice, so dequeue is amortized O(1).

## Recurrences

A recursive algorithm's cost is a recurrence. Merge sort splits the input in half, recurses on both halves, and merges in linear time:

T(n) = 2T(n/2) + O(n)

The **recursion tree** has log₂ n levels. Each level does n total work, so the total is O(n log n).

```text
 level 0:         n                 -> n
 level 1:     n/2   n/2             -> n
 level 2:  n/4 n/4 n/4 n/4          -> n
 ...       log2(n) levels           -> n log n total
```

## Master theorem intuition

For T(n) = a·T(n/b) + f(n), compare f(n) with n^(log_b a), the work done at the leaves.

| Case | Condition | Result | Example |
|---|---|---|---|
| 1, leaves dominate | f(n) grows slower than n^(log_b a) | Θ(n^(log_b a)) | T = 8T(n/2) + n² gives n³ (naive matrix multiplication) |
| 2, balanced | f(n) = Θ(n^(log_b a)) | Θ(n^(log_b a) · log n) | merge sort 2T(n/2)+n gives n log n; binary search T(n/2)+1 gives log n |
| 3, root dominates | f(n) grows faster (plus a regularity condition) | Θ(f(n)) | T = 2T(n/2) + n² gives n² |

## The master theorem, stated precisely

Let a ≥ 1 and b > 1 be constants, let f(n) be asymptotically positive, and let T(n) = a·T(n/b) + f(n). Write c = log_b a, the **critical exponent**.

1. If f(n) = O(n^(c − ε)) for some constant ε > 0, then T(n) = Θ(n^c).
2. If f(n) = Θ(n^c · log^k n) for some k ≥ 0, then T(n) = Θ(n^c · log^(k+1) n). The textbook form is k = 0.
3. If f(n) = Ω(n^(c + ε)) for some ε > 0, **and** the regularity condition a·f(n/b) ≤ k·f(n) holds for some constant k < 1 and all large n, then T(n) = Θ(f(n)).

The ε matters: case 1 and case 3 need a **polynomial** gap, not just "smaller" or "bigger". When f(n) = n^d is a plain polynomial, the test collapses to comparing a with b^d (equivalently d with c): d < c gives n^c, d = c gives n^d log n, and d > c gives n^d. Regularity always holds for polynomials.

**Gaps.** T(n) = 2T(n/2) + n/log n has f smaller than n, but not polynomially smaller, so none of the three cases applies (the answer is Θ(n log log n)). T(n) = 2T(n/2) + n log n is covered only by the extended case 2 (k = 1), giving Θ(n log² n). Uneven splits such as T(n) = T(n/3) + T(2n/3) + n need the recursion tree or the Akra-Bazzi theorem (Θ(n log n) here).

| Recurrence | a, b, f | c = log_b a | Case | Result |
|---|---|---|---|---|
| Binary search T(n/2) + 1 | 1, 2, n⁰ | 0 | 2 | Θ(log n) |
| Merge sort 2T(n/2) + n | 2, 2, n¹ | 1 | 2 | Θ(n log n) |
| Karatsuba 3T(n/2) + n | 3, 2, n¹ | ≈ 1.585 | 1 | Θ(n^1.585) |
| Strassen 7T(n/2) + n² | 7, 2, n² | ≈ 2.807 | 1 | Θ(n^2.807) |
| Tree height 2T(n/2) + 1 | 2, 2, n⁰ | 1 | 1 | Θ(n) |
| Quickselect average T(n/2) + n | 1, 2, n¹ | 0 | 3 | Θ(n) |

## Exercise: a master theorem solver

`master(a, b, d)` solves T(n) = a·T(n/b) + Θ(n^d) and returns the bound as a string. Format the exponent with `fmt(e)`: `"1"` for 0, `"n"` for 1, `"n^" + e` for other integers, and `"n^" + e.toFixed(2)` otherwise. Append `" log n"` in case 2, but write a bare `"log n"` when the polynomial part is `"1"`. Compare d with c using a tolerance of 1e-9.

```js exercise id=dsa-master-theorem
function fmt(e) { return ""; }
function master(a, b, d) { return ""; }
const cases = [[2, 2, 1], [1, 2, 0], [2, 2, 0], [8, 2, 2], [2, 2, 2], [7, 2, 2], [3, 2, 1], [4, 2, 2], [1, 2, 1]];
console.log(cases.map(([a, b, d]) => master(a, b, d)).join(" | "));
```

```text expect id=dsa-master-theorem
n log n | log n | n | n^3 | n^2 | n^2.81 | n^1.58 | n^2 log n | n
```

```js solution id=dsa-master-theorem
function fmt(e) {
  if (Math.abs(e) < 1e-9) return "1";
  if (Math.abs(e - Math.round(e)) < 1e-9) return Math.round(e) === 1 ? "n" : "n^" + Math.round(e);
  return "n^" + e.toFixed(2);
}
function master(a, b, d) {
  const c = Math.log(a) / Math.log(b);
  if (Math.abs(d - c) < 1e-9) { const p = fmt(d); return p === "1" ? "log n" : p + " log n"; }
  return d < c ? fmt(c) : fmt(d);
}
const cases = [[2, 2, 1], [1, 2, 0], [2, 2, 0], [8, 2, 2], [2, 2, 2], [7, 2, 2], [3, 2, 1], [4, 2, 2], [1, 2, 1]];
console.log(cases.map(([a, b, d]) => master(a, b, d)).join(" | "));
```

The theorem does not apply to subtract-and-conquer recurrences such as T(n) = T(n−1) + O(1), which is O(n), or naive Fibonacci T(n) = T(n−1) + T(n−2), which is O(φⁿ) ≈ O(1.618ⁿ). Draw those trees directly.

## Exercise: two-stack queue

Implement `Queue` with `enqueue`, `dequeue` (returns `undefined` when empty) and `size`, using only two arrays with `push` and `pop`. Also count the total element moves in `this.moves` to see the amortized bound.

```js exercise id=dsa-two-stack-queue
class Queue {
  constructor() { this.inbox = []; this.outbox = []; this.moves = 0; }
  enqueue(x) { /* TODO */ }
  dequeue() { /* TODO */ return undefined; }
  size() { return 0; }
}
const q = new Queue();
for (let i = 1; i <= 5; i++) q.enqueue(i);
console.log(q.dequeue(), q.dequeue());
q.enqueue(6);
const rest = [];
while (q.size()) rest.push(q.dequeue());
console.log(rest.join(","), q.dequeue(), "moves:", q.moves);
```

```text expect id=dsa-two-stack-queue
1 2
3,4,5,6 undefined moves: 6
```

```js solution id=dsa-two-stack-queue
class Queue {
  constructor() { this.inbox = []; this.outbox = []; this.moves = 0; }
  enqueue(x) { this.inbox.push(x); }
  dequeue() {
    if (this.outbox.length === 0) {
      while (this.inbox.length) { this.outbox.push(this.inbox.pop()); this.moves++; }
    }
    return this.outbox.pop();
  }
  size() { return this.inbox.length + this.outbox.length; }
}
const q = new Queue();
for (let i = 1; i <= 5; i++) q.enqueue(i);
console.log(q.dequeue(), q.dequeue());
q.enqueue(6);
const rest = [];
while (q.size()) rest.push(q.dequeue());
console.log(rest.join(","), q.dequeue(), "moves:", q.moves);
```

## Exercise: count recursive calls

Count the calls made by naive `fib(n)` and by a memoized version, for n = 10, 20 and 25. Print `n naive memo` per line. Naive grows as about 1.618ⁿ. Memoized makes 2n − 1 calls (each n is computed once, and each computed value makes two calls).

```js exercise id=dsa-fib-calls
function countNaive(n) {
  let calls = 0;
  // TODO: define fib that increments calls, run it
  return calls;
}
function countMemo(n) {
  let calls = 0;
  // TODO: memoized fib that increments calls on every invocation
  return calls;
}
for (const n of [10, 20, 25]) console.log(n, countNaive(n), countMemo(n));
```

```text expect id=dsa-fib-calls
10 177 19
20 21891 39
25 242785 49
```

```js solution id=dsa-fib-calls
function countNaive(n) {
  let calls = 0;
  const fib = (k) => { calls++; return k < 2 ? k : fib(k - 1) + fib(k - 2); };
  fib(n);
  return calls;
}
function countMemo(n) {
  let calls = 0;
  const memo = new Map();
  const fib = (k) => {
    calls++;
    if (k < 2) return k;
    if (memo.has(k)) return memo.get(k);
    const v = fib(k - 1) + fib(k - 2);
    memo.set(k, v);
    return v;
  };
  fib(n);
  return calls;
}
for (const n of [10, 20, 25]) console.log(n, countNaive(n), countMemo(n));
```

## Interview check

**Q: Is amortized O(1) the same as average-case O(1)?**
> No. Average case is about a distribution of inputs, as with hash tables under random keys. Amortized is a worst-case bound over any sequence of operations. A dynamic array guarantees n pushes cost O(n) total no matter what.

**Q: Why must a dynamic array grow geometrically?**
> With growth by a constant c, resizes happen every c pushes and copy O(n) each, so n pushes cost O(n²/c). Multiplying capacity by a factor makes the copy costs a geometric series bounded by O(n).

**Q: Solve T(n) = 2T(n/2) + O(1).**
> a = 2, b = 2, so n^(log₂2) = n. Since f = O(1) is smaller, case 1 applies and the result is Θ(n). An example is computing a tree's height.

**Q: Solve T(n) = T(n/2) + O(n).**
> Case 3: the root's n dominates, and n + n/2 + n/4 + … = 2n, so Θ(n). Quickselect's average case follows this shape.

**Q: What is the time of the two-stack queue's worst single dequeue?**
> O(n), when the outbox is empty and the whole inbox is poured over. Amortized it is O(1), because each element is pushed and popped at most twice in total.
