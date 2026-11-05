---
title: Union-find and minimum spanning trees
description: Disjoint set union with path compression and union by rank, redundant connections, Kruskal's and Prim's MST algorithms.
minutes: 16
objectives:
  - Implement union-find with path compression and union by rank
  - Explain the inverse-Ackermann bound and when DSU beats BFS
  - Build an MST with Kruskal (DSU) and know Prim's heap version
---

## Explain it like I'm 10

Union-find keeps track of which items are in the same group, and can merge groups quickly. A minimum spanning tree connects every town with roads of the smallest total length.

**Picture it:** a playground where children form clubs. Each club has a leader. To check if two children are in the same club, ask each "who is your leader?" To merge two clubs, one leader joins the other. Path compression is every child remembering the top leader directly, so later questions are quick.

**Tiny example:** towns A, B, C with roads A-B 1, B-C 2, A-C 3. Kruskal sorts roads: take A-B (1), take B-C (2), skip A-C because A and C are already connected. Total 3.

A road that joins two towns already in the same group is redundant.

**Words to know:**
- **Union-find / DSU**: disjoint set union, tracking groups.
- **find**: returns the group's representative.
- **union**: merges two groups.
- **Path compression**: pointing nodes straight at the root.
- **Union by rank or size**: attaching the smaller tree under the larger.
- **Spanning tree**: edges connecting all nodes with no loops.
- **Kruskal / Prim**: MST algorithms by sorted edges / by growing from a start node.

## Disjoint set union (DSU)

DSU tracks a partition of the elements into groups.

- `find(x)` returns the group's representative (root).
- `union(a, b)` merges two groups and returns false if they were already together.

There are two optimisations:

- **Path compression**: during `find`, point each visited node straight at the root.
- **Union by rank or size**: attach the shorter tree under the taller one.

Together they make each operation **O(α(n))** amortized, where α is the inverse Ackermann function, which is ≤ 4 for any practical n. Either optimisation alone gives O(log n) amortized.

```text
 before find(4):  1 <- 2 <- 3 <- 4       after:   1
                                                / | \
                                               2  3  4
```

```js run
class DSU {
  constructor(n) { this.parent = Array.from({ length: n }, (_, i) => i); this.rank = new Array(n).fill(0); this.count = n; }
  find(x) { while (this.parent[x] !== x) { this.parent[x] = this.parent[this.parent[x]]; x = this.parent[x]; } return x; } // path halving
  union(a, b) {
    let ra = this.find(a), rb = this.find(b);
    if (ra === rb) return false;
    if (this.rank[ra] < this.rank[rb]) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    if (this.rank[ra] === this.rank[rb]) this.rank[ra]++;
    this.count--;
    return true;
  }
}
const d = new DSU(6);
d.union(0, 1); d.union(1, 2); d.union(3, 4);
console.log(d.count, d.find(2) === d.find(0), d.find(3) === d.find(5), d.union(0, 2));
```

The `find` above uses **path halving** (each node points to its grandparent), an iterative variant with the same bound and no recursion.

## When to use DSU

Use it for dynamic connectivity, where edges arrive over time and you ask "are x and y connected?". Examples are counting components, detecting a cycle in an undirected graph (union returns false), Kruskal's MST, grouping accounts or emails, and percolation. DSU cannot **split** groups, so deletions need other tools.

## Exercise: union-find with size and redundant connection

1. Implement `DSU` with `find` (path compression), `union` (by **size**), `connected` and a `size(x)` method.
2. `redundantConnection(edges)` returns the last edge that closes a cycle in an undirected graph whose nodes are 1-indexed.

```js exercise id=dsa-union-find
class DSU {
  constructor(n) { this.parent = []; this.sz = []; }
  find(x) { return x; }
  union(a, b) { return false; }
  connected(a, b) { return false; }
  size(x) { return 1; }
}
function redundantConnection(edges) { return null; }
const d = new DSU(8);
for (const [a, b] of [[0, 1], [2, 3], [1, 3], [5, 6]]) d.union(a, b);
console.log(d.connected(0, 2), d.connected(0, 5), d.size(3), d.size(6), d.size(7), d.union(0, 3));
console.log(JSON.stringify(redundantConnection([[1, 2], [1, 3], [2, 3]])));
console.log(JSON.stringify(redundantConnection([[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]])));
```

```text expect id=dsa-union-find
true false 4 2 1 false
[2,3]
[1,4]
```

```js solution id=dsa-union-find
class DSU {
  constructor(n) { this.parent = Array.from({ length: n }, (_, i) => i); this.sz = new Array(n).fill(1); }
  find(x) {
    let root = x;
    while (this.parent[root] !== root) root = this.parent[root];
    while (this.parent[x] !== root) { const nx = this.parent[x]; this.parent[x] = root; x = nx; }
    return root;
  }
  union(a, b) {
    let ra = this.find(a), rb = this.find(b);
    if (ra === rb) return false;
    if (this.sz[ra] < this.sz[rb]) [ra, rb] = [rb, ra];
    this.parent[rb] = ra;
    this.sz[ra] += this.sz[rb];
    return true;
  }
  connected(a, b) { return this.find(a) === this.find(b); }
  size(x) { return this.sz[this.find(x)]; }
}
function redundantConnection(edges) {
  const d = new DSU(edges.length + 1);
  for (const e of edges) if (!d.union(e[0], e[1])) return e;
  return null;
}
const d = new DSU(8);
for (const [a, b] of [[0, 1], [2, 3], [1, 3], [5, 6]]) d.union(a, b);
console.log(d.connected(0, 2), d.connected(0, 5), d.size(3), d.size(6), d.size(7), d.union(0, 3));
console.log(JSON.stringify(redundantConnection([[1, 2], [1, 3], [2, 3]])));
console.log(JSON.stringify(redundantConnection([[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]])));
```

## Minimum spanning tree

An MST connects all V nodes with V − 1 edges of minimum total weight in an undirected, connected graph.

- **Kruskal**: sort the edges by weight and add each edge whose endpoints are in different DSU sets. O(E log E). Its correctness comes from the **cut property**: the lightest edge crossing any cut is in some MST.
- **Prim**: grow the tree from a start node, always taking the cheapest edge out of the tree, using a heap. O(E log V) with an adjacency list. On a dense graph, the heap-free O(V²) version over an adjacency matrix is the fastest choice. Lesson 5 implements Prim and A*.

## Exercise: Kruskal MST

Return `{ cost, edges }` with the chosen edges in the order they were added, or `null` if the graph is disconnected. Sort by weight, breaking ties by input order (JavaScript's sort is stable).

```js exercise id=dsa-kruskal
function kruskal(n, edges) {
  return null;
}
console.log(JSON.stringify(kruskal(4, [[0, 1, 10], [0, 2, 6], [0, 3, 5], [1, 3, 15], [2, 3, 4]])));
console.log(JSON.stringify(kruskal(3, [[0, 1, 1], [1, 2, 1], [0, 2, 1]])));
console.log(JSON.stringify(kruskal(4, [[0, 1, 1], [2, 3, 1]])));
```

```text expect id=dsa-kruskal
{"cost":19,"edges":[[2,3],[0,3],[0,1]]}
{"cost":2,"edges":[[0,1],[1,2]]}
null
```

```js solution id=dsa-kruskal
function kruskal(n, edges) {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const sorted = [...edges].sort((a, b) => a[2] - b[2]);
  const chosen = [];
  let cost = 0;
  for (const [u, v, w] of sorted) {
    const ru = find(u), rv = find(v);
    if (ru === rv) continue;
    parent[ru] = rv;
    chosen.push([u, v]);
    cost += w;
    if (chosen.length === n - 1) break;
  }
  return chosen.length === n - 1 ? { cost, edges: chosen } : null;
}
console.log(JSON.stringify(kruskal(4, [[0, 1, 10], [0, 2, 6], [0, 3, 5], [1, 3, 15], [2, 3, 4]])));
console.log(JSON.stringify(kruskal(3, [[0, 1, 1], [1, 2, 1], [0, 2, 1]])));
console.log(JSON.stringify(kruskal(4, [[0, 1, 1], [2, 3, 1]])));
```

## Interview check

**Q: What does each DSU optimisation buy?**
> Union by rank alone keeps the trees O(log n) tall. Path compression alone gives O(log n) amortized. Both together give O(α(n)) amortized, effectively constant (Tarjan, 1975).

**Q: DSU vs BFS for counting components?**
> On a static graph both are O(V + E). DSU wins when edges stream in and you query between insertions (online), or when you only have an edge list. BFS wins when you also need distances or paths.

**Q: Why is Kruskal correct?**
> By the cut property: for any partition of the nodes, the minimum-weight edge crossing it belongs to some MST. When Kruskal takes the lightest edge joining two components, that edge is the lightest crossing the cut between one of those components and the rest.

**Q: Kruskal or Prim?**
> Kruskal is simple with an edge list, at O(E log E), and suits sparse graphs. Prim with a heap is O(E log V). With an adjacency matrix it is O(V²), which is better for dense graphs. Both give the same total cost, and the MST is unique if all the weights are distinct.

**Q: Is the MST the same as the shortest-path tree?**
> No. An MST minimises the total edge weight. A shortest-path tree (from Dijkstra) minimises each node's distance from the source. On a triangle with edges 1, 1, 1.5, the MST from A may route C through B even though A–C is direct.
