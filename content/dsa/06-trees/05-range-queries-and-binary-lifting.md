---
title: Fenwick trees, segment trees and binary lifting
description: Range queries under point updates with a Fenwick tree and a segment tree, lazy propagation for range updates, and binary lifting for k-th ancestor and LCA queries.
minutes: 18
objectives:
  - Implement a Fenwick tree (binary indexed tree) and explain the i & -i step
  - Implement an iterative segment tree for any associative combine, and explain lazy propagation
  - Answer k-th ancestor and LCA queries in O(log n) with binary lifting
---

## Explain it like I'm 10

Prefix sums answer "total of a range" instantly, but break when values keep changing. Fenwick trees and segment trees answer range questions and handle changes, both in about log n steps.

**Picture it:** a school with classes, year groups and a whole-school total. If one pupil's score changes, you update their class, their year and the school, just a few totals, not every pupil. To get the total for years 7 to 9, you add a few year totals instead of every pupil.

**Tiny example:** values [2, 1, 3, 4]. A segment tree stores pair sums 3 and 7, and the top total 10. Change 1 to 5: update 3 to 7 and 10 to 14. Lazy propagation lets you say "add 1 to everything in years 7 to 9" and only pass it down when someone looks.

Binary lifting is the tree trick of storing jumps of 1, 2, 4, 8 ancestors.

**Words to know:**
- **Point update**: change one value.
- **Range query**: ask about a stretch, such as its sum or minimum.
- **Fenwick tree**: a compact array-based structure for prefix sums with updates.
- **Segment tree**: a tree where each node stores a summary of a range.
- **Lazy propagation**: delaying range updates until needed.
- **Binary lifting**: precomputed power-of-two ancestor jumps.

## Why prefix sums are not enough

A prefix array answers a range sum in O(1), but one point update forces an O(n) rebuild. When updates and queries interleave (a live leaderboard, a counter per time bucket, "count smaller after self"), you want both operations in **O(log n)**.

| Structure | Build | Point update | Range query | Range update | Supports |
|---|---|---|---|---|---|
| Prefix array | O(n) | O(n) | O(1) | O(n) | invertible ops (sum, xor) |
| Fenwick tree | O(n) or O(n log n) | O(log n) | O(log n) | O(log n) with a difference trick | invertible ops (sum, xor, count) |
| Segment tree | O(n) | O(log n) | O(log n) | O(log n) with lazy propagation | any associative op (min, max, gcd, sum) |
| Sparse table | O(n log n) | not supported | O(1) for idempotent ops (min, max, gcd) | not supported | static data only |

## Fenwick tree (binary indexed tree)

Use 1-based indices. Cell `t[i]` stores the sum of the range `(i - lowbit(i), i]`, where `lowbit(i) = i & -i` is the value of the lowest set bit.

- `prefix(i)`: add `t[i]`, then strip the low bit (`i -= i & -i`). There are at most log₂ n steps, one per set bit.
- `add(i, delta)`: add to `t[i]`, then climb to the next range that covers i (`i += i & -i`).

```text
 i (binary)   covers           i=6 (110): prefix = t[6] (5..6) + t[4] (1..4)
 1  0001      [1,1]            add at 3 (011): t[3], t[4] (100), t[8] (1000)
 2  0010      [1,2]
 3  0011      [3,3]
 4  0100      [1,4]
 6  0110      [5,6]
 8  1000      [1,8]
```

A range sum is `prefix(r) - prefix(l - 1)`, so the operation must be invertible. That is why a Fenwick tree cannot answer range **min** directly.

```js run
class Fenwick {
  constructor(n) { this.n = n; this.t = new Array(n + 1).fill(0); }
  add(i, d) { for (i++; i <= this.n; i += i & -i) this.t[i] += d; }    // i is 0-based outside
  prefix(i) { let s = 0; for (i++; i > 0; i -= i & -i) s += this.t[i]; return s; } // sum of a[0..i]
}
const f = new Fenwick(8);
[3, 1, 4, 1, 5, 9, 2, 6].forEach((x, i) => f.add(i, x));
console.log(f.prefix(3), f.prefix(7), f.prefix(5) - f.prefix(1)); // 9, 31, 4+1+5+9 = 19
console.log(JSON.stringify(f.t));
```

## Exercise: Fenwick tree and count of smaller numbers after self

1. Complete `Fenwick` with `add(i, delta)`, `prefix(i)` (the sum of a[0..i], with `prefix(-1) = 0`) and `rangeSum(l, r)`, all with 0-based indices.
2. `countSmaller(nums)` returns, for each i, how many elements to the right of i are strictly smaller. Compress the values to ranks, scan from right to left, query the count of ranks below the current one, then add 1 at its rank. O(n log n).

```js exercise id=dsa-fenwick
class Fenwick {
  constructor(n) { this.n = n; this.t = new Array(n + 1).fill(0); }
  add(i, d) {}
  prefix(i) { return 0; }
  rangeSum(l, r) { return 0; }
}
function countSmaller(nums) { return []; }
const f = new Fenwick(5);
[1, 2, 3, 4, 5].forEach((x, i) => f.add(i, x));
const before = [f.rangeSum(0, 4), f.rangeSum(1, 3)];
f.add(2, 10);
console.log(...before, f.rangeSum(1, 3), f.rangeSum(2, 2), f.prefix(4), f.prefix(-1));
console.log(JSON.stringify(countSmaller([5, 2, 6, 1])), JSON.stringify(countSmaller([-1, -1])), JSON.stringify(countSmaller([2, 0, 1])));
```

```text expect id=dsa-fenwick
15 9 19 13 25 0
[2,1,1,0] [0,0] [2,0,0]
```

```js solution id=dsa-fenwick
class Fenwick {
  constructor(n) { this.n = n; this.t = new Array(n + 1).fill(0); }
  add(i, d) { for (i++; i <= this.n; i += i & -i) this.t[i] += d; }
  prefix(i) { let s = 0; for (i++; i > 0; i -= i & -i) s += this.t[i]; return s; }
  rangeSum(l, r) { return this.prefix(r) - this.prefix(l - 1); }
}
function countSmaller(nums) {
  const sorted = [...new Set(nums)].sort((a, b) => a - b);
  const rank = new Map(sorted.map((v, i) => [v, i]));
  const bit = new Fenwick(sorted.length), out = new Array(nums.length);
  for (let i = nums.length - 1; i >= 0; i--) {
    const r = rank.get(nums[i]);
    out[i] = bit.prefix(r - 1);
    bit.add(r, 1);
  }
  return out;
}
const f = new Fenwick(5);
[1, 2, 3, 4, 5].forEach((x, i) => f.add(i, x));
const before = [f.rangeSum(0, 4), f.rangeSum(1, 3)];
f.add(2, 10);
console.log(...before, f.rangeSum(1, 3), f.rangeSum(2, 2), f.prefix(4), f.prefix(-1));
console.log(JSON.stringify(countSmaller([5, 2, 6, 1])), JSON.stringify(countSmaller([-1, -1])), JSON.stringify(countSmaller([2, 0, 1])));
```

## Segment tree

A segment tree stores an aggregate for every node's range: a leaf per element, and each internal node combines its two children. Any **associative** combine works (min, max, sum, gcd, "max subarray" tuples), with no inverse needed.

The compact **iterative** form uses an array of size 2n. Leaves live at `n..2n-1`, and node i has children `2i` and `2i+1`.

- **Update** a leaf, then walk up recomputing parents: O(log n).
- **Query** `[l, r]`: move l and r up from the leaves. When l is a right child, take it and step right. When r is a left child, take it and step left. O(log n).

```text
 n = 4, a = [5, 3, 8, 6], combine = min
 index:  1     2     3     4  5  6  7
 value:  3     3     6     5  3  8  6
         root  [0,1] [2,3] leaves
```

**Lazy propagation** handles range updates ("add 5 to a[2..7]"). The recursive tree stores a pending tag on a node whose whole range is covered and pushes it to the children only when a later operation goes inside that node. Both range update and range query stay O(log n). Interviewers rarely ask you to code it, but they do ask what it is and why it keeps the bound.

```text
 update(l, r, v, node, nl, nr):
     if [nl, nr] inside [l, r]: apply v to node aggregate; tag[node] += v; return
     push(node)                      # hand the pending tag to both children
     recurse into the children that overlap [l, r]; recompute node from them
```

## Exercise: generic segment tree

Implement `SegTree(arr, combine, identity)` with `query(l, r)` (inclusive, 0-based) and `update(i, value)` (assignment) using the iterative 2n layout. The identity is the value that does not change a combine (Infinity for min, 0 for sum).

```js exercise id=dsa-segment-tree
class SegTree {
  constructor(arr, combine, identity) { this.n = arr.length; this.f = combine; this.id = identity; this.t = []; }
  update(i, v) {}
  query(l, r) { return this.id; }
}
const mn = new SegTree([5, 3, 8, 6, 1, 4, 7, 2], Math.min, Infinity);
const r1 = [mn.query(0, 7), mn.query(0, 3), mn.query(5, 7), mn.query(2, 2)];
mn.update(4, 9);
console.log(r1.join(" "), "|", mn.query(0, 7), mn.query(3, 5));
const sum = new SegTree([1, 2, 3, 4, 5], (a, b) => a + b, 0);
const s1 = sum.query(1, 3);
sum.update(0, 10);
console.log(s1, sum.query(0, 4), sum.query(4, 4));
```

```text expect id=dsa-segment-tree
1 3 2 8 | 2 4
9 24 5
```

```js solution id=dsa-segment-tree
class SegTree {
  constructor(arr, combine, identity) {
    this.n = arr.length; this.f = combine; this.id = identity;
    this.t = new Array(2 * this.n).fill(identity);
    for (let i = 0; i < this.n; i++) this.t[this.n + i] = arr[i];
    for (let i = this.n - 1; i > 0; i--) this.t[i] = this.f(this.t[2 * i], this.t[2 * i + 1]);
  }
  update(i, v) {
    i += this.n; this.t[i] = v;
    for (i >>= 1; i >= 1; i >>= 1) this.t[i] = this.f(this.t[2 * i], this.t[2 * i + 1]);
  }
  query(l, r) {
    let resL = this.id, resR = this.id;
    for (l += this.n, r += this.n + 1; l < r; l >>= 1, r >>= 1) {
      if (l & 1) resL = this.f(resL, this.t[l++]);
      if (r & 1) resR = this.f(this.t[--r], resR);
    }
    return this.f(resL, resR);
  }
}
const mn = new SegTree([5, 3, 8, 6, 1, 4, 7, 2], Math.min, Infinity);
const r1 = [mn.query(0, 7), mn.query(0, 3), mn.query(5, 7), mn.query(2, 2)];
mn.update(4, 9);
console.log(r1.join(" "), "|", mn.query(0, 7), mn.query(3, 5));
const sum = new SegTree([1, 2, 3, 4, 5], (a, b) => a + b, 0);
const s1 = sum.query(1, 3);
sum.update(0, 10);
console.log(s1, sum.query(0, 4), sum.query(4, 4));
```

Keeping `resL` and `resR` separate preserves the left-to-right order, so the same code works for non-commutative combines such as string concatenation or matrix products.

## Binary lifting

For many ancestor queries on a static rooted tree, precompute `up[j][v]`, the 2^j-th ancestor of v: `up[0][v] = parent[v]` and `up[j][v] = up[j-1][ up[j-1][v] ]`. That is O(n log n) time and space.

- **k-th ancestor**: write k in binary and jump by `2^j` for every set bit j. O(log n).
- **LCA(u, v)**: lift the deeper node by the depth difference. If they are now equal, that is the LCA. Otherwise, for j from high to low, jump both while `up[j][u] !== up[j][v]`. The answer is then `up[0][u]`. O(log n).

```text
 jumps for k = 5 (101): 2^0 then 2^2     depth(u)=7, depth(v)=4: lift u by 3 (011)
```

## Exercise: k-th ancestor and LCA with binary lifting

`parent[v]` is v's parent, with −1 for the root. Build depths with a BFS from the root (do not assume parents have smaller indices), then the `up` table. `kth(v, k)` returns −1 when the ancestor does not exist.

```js exercise id=dsa-binary-lifting
class Lifting {
  constructor(parent) { this.n = parent.length; }
  kth(v, k) { return -1; }
  lca(u, v) { return -1; }
}
//            0   1  2  3  4  5  6  7  8  9
const L = new Lifting([-1, 0, 0, 1, 1, 2, 2, 3, 3, 4]);
console.log(L.kth(7, 1), L.kth(7, 2), L.kth(7, 3), L.kth(7, 4), L.kth(9, 2), L.kth(5, 0));
console.log(L.lca(7, 8), L.lca(7, 9), L.lca(7, 6), L.lca(3, 7), L.lca(5, 5));
const M = new Lifting([2, 2, -1, 0]); // root is 2, and node 3's parent 0 has a smaller index than node 2
console.log(M.kth(3, 2), M.lca(3, 1), M.lca(3, 2));
```

```text expect id=dsa-binary-lifting
3 1 0 -1 1 5
3 1 0 3 5
2 2 2
```

```js solution id=dsa-binary-lifting
class Lifting {
  constructor(parent) {
    const n = (this.n = parent.length);
    this.LOG = Math.max(1, Math.ceil(Math.log2(n + 1)));
    const kids = Array.from({ length: n }, () => []);
    let root = -1;
    parent.forEach((p, v) => (p === -1 ? (root = v) : kids[p].push(v)));
    this.depth = new Array(n).fill(0);
    const q = [root];
    for (let h = 0; h < q.length; h++) for (const c of kids[q[h]]) { this.depth[c] = this.depth[q[h]] + 1; q.push(c); }
    this.up = [parent.slice()];
    for (let j = 1; j < this.LOG; j++) {
      const prev = this.up[j - 1];
      this.up.push(prev.map((a) => (a === -1 ? -1 : prev[a])));
    }
  }
  kth(v, k) {
    for (let j = 0; v !== -1 && k > 0; j++, k >>= 1) {
      if (j >= this.LOG) return -1;
      if (k & 1) v = this.up[j][v];
    }
    return v;
  }
  lca(u, v) {
    if (this.depth[u] < this.depth[v]) [u, v] = [v, u];
    u = this.kth(u, this.depth[u] - this.depth[v]);
    if (u === v) return u;
    for (let j = this.LOG - 1; j >= 0; j--)
      if (this.up[j][u] !== this.up[j][v]) { u = this.up[j][u]; v = this.up[j][v]; }
    return this.up[0][u];
  }
}
const L = new Lifting([-1, 0, 0, 1, 1, 2, 2, 3, 3, 4]);
console.log(L.kth(7, 1), L.kth(7, 2), L.kth(7, 3), L.kth(7, 4), L.kth(9, 2), L.kth(5, 0));
console.log(L.lca(7, 8), L.lca(7, 9), L.lca(7, 6), L.lca(3, 7), L.lca(5, 5));
const M = new Lifting([2, 2, -1, 0]);
console.log(M.kth(3, 2), M.lca(3, 1), M.lca(3, 2));
```

## Interview check

**Q: Why does `i & -i` give the lowest set bit?**
> In two's complement, `-i` is `~i + 1`. Inverting flips every bit, and adding 1 carries through the trailing ones (the original trailing zeros) up to the lowest set bit. So `i` and `-i` share only that bit, and the AND isolates it.

**Q: Fenwick tree or segment tree?**
> A Fenwick tree is about 10 lines, uses n + 1 cells, and is fast, but it needs an invertible operation (sum, xor, counts) for arbitrary ranges. A segment tree handles any associative operation (min, max, gcd), range assignment and lazy range updates, at the cost of more code and 2n to 4n memory. Default to Fenwick for sums and counts, and to a segment tree otherwise.

**Q: What does lazy propagation buy you?**
> A range update touches O(log n) "fully covered" nodes and stores a pending tag on each instead of visiting every leaf. Tags are pushed down only when a later query or update enters that node, so both range update and range query stay O(log n) instead of O(n).

**Q: How do you get range updates with point queries from a Fenwick tree?**
> Store a difference array in it: to add v to [l, r], do `add(l, v)` and `add(r + 1, -v)`. The value at i is then `prefix(i)`. With two Fenwick trees you can also support range update plus range sum.

**Q: Binary lifting vs walking parent pointers for LCA?**
> Walking up is O(h) per query, which is O(n) on a skewed tree. Binary lifting spends O(n log n) up front and answers each k-th ancestor or LCA query in O(log n). For a single query, the O(n) DFS LCA is simpler. For q queries on a static tree, lifting gives O((n + q) log n). Euler tour plus a sparse table gives O(1) queries if needed.
