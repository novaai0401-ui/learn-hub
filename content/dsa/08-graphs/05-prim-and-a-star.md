---
title: Prim's MST and A* search
description: Prim's algorithm with a lazy min-heap, when to choose it over Kruskal, and A* search with admissible and consistent heuristics on a grid.
minutes: 17
objectives:
  - Implement Prim's MST with a heap and state its O(E log V) cost
  - Implement A* on a grid and explain admissible vs consistent heuristics
  - Explain when A* degenerates to Dijkstra and when it beats it
---

## Explain it like I'm 10

Prim's algorithm builds a minimum spanning tree by growing it outward from one starting point. A* finds a shortest path faster than Dijkstra by using a good guess of the remaining distance.

**Picture it:** Prim: building a road network from your village, always adding the cheapest road that reaches a new village. A*: finding your way across a city with a compass. You still check the roads, but you prefer ones heading toward the goal, because "distance as the crow flies" is a hint.

**Tiny example:** on a grid, from (0,0) to (2,2), the Manhattan distance hint is 4: two steps right and two down. A* explores squares with the lowest "steps so far plus hint" first, so it wastes little time going the wrong way.

The hint must never overestimate, or A* may miss the best path.

**Words to know:**
- **Prim's algorithm**: grows an MST using a min-heap of edges leaving the tree.
- **Lazy heap**: allowing outdated entries and skipping them.
- **Dense / sparse graph**: many edges / few edges; Prim suits dense, Kruskal suits sparse.
- **A***: best-first search using cost so far plus a heuristic.
- **Heuristic**: an estimate of remaining cost.
- **Admissible**: never overestimates.
- **Consistent**: the estimate never drops by more than an edge's cost.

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

The `PriorityQueue` from module 07 is preloaded in every cell of this lesson.

## Prim's algorithm

Prim grows **one** tree from a start node. At every step it adds the cheapest edge that leaves the tree. Correctness is the same **cut property** as Kruskal: the cut is (tree, everything else), and the lightest crossing edge belongs to some MST.

Lazy heap version:

1. Mark the start node as in the tree and push all its edges `[w, to, from]`.
2. Pop the cheapest entry. If `to` is already in the tree, it is stale, so skip it.
3. Otherwise add `to` and the edge, then push every edge from `to` into nodes not yet in the tree.
4. Stop after V − 1 edges. If the heap empties first, the graph is disconnected.

| Variant | Cost | Best for |
|---|---|---|
| Lazy heap (this lesson) | O(E log E) = O(E log V) | sparse graphs, adjacency lists |
| Indexed heap with decrease-key | O(E log V) | same, with a smaller heap |
| Array of best edges, no heap | O(V²) | dense graphs, adjacency matrix (E ≈ V²) |
| Kruskal | O(E log E) | edge lists, or edges already sorted |

```js run
function primDense(w) {                 // O(V^2) Prim on an adjacency matrix (Infinity = no edge)
  const n = w.length, inTree = new Array(n).fill(false), best = new Array(n).fill(Infinity);
  best[0] = 0; let cost = 0;
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let v = 0; v < n; v++) if (!inTree[v] && (u === -1 || best[v] < best[u])) u = v;
    if (best[u] === Infinity) return null;   // disconnected
    inTree[u] = true; cost += best[u];
    for (let v = 0; v < n; v++) if (!inTree[v] && w[u][v] < best[v]) best[v] = w[u][v];
  }
  return cost;
}
const I = Infinity;
console.log(primDense([[I, 10, 6, 5], [10, I, I, 15], [6, I, I, 4], [5, 15, 4, I]]));
```

## Exercise: Prim with a heap

`prim(n, edges)` takes an undirected edge list `[u, v, w]` and starts at node 0. Return `{ cost, edges }`, where `edges` lists `[from, to]` in the order the nodes joined the tree, or `null` if the graph is disconnected. Order the heap by weight, then by `to`, so ties are deterministic.

```js exercise id=dsa-prim
function prim(n, edges) {
  return null;
}
console.log(JSON.stringify(prim(4, [[0, 1, 10], [0, 2, 6], [0, 3, 5], [1, 3, 15], [2, 3, 4]])));
console.log(JSON.stringify(prim(5, [[0, 1, 2], [0, 3, 6], [1, 2, 3], [1, 3, 8], [1, 4, 5], [2, 4, 7], [3, 4, 9]])));
console.log(JSON.stringify(prim(1, [])));
console.log(JSON.stringify(prim(3, [[0, 1, 1]])));
```

```text expect id=dsa-prim
{"cost":19,"edges":[[0,3],[3,2],[0,1]]}
{"cost":16,"edges":[[0,1],[1,2],[1,4],[0,3]]}
{"cost":0,"edges":[]}
null
```

```js solution id=dsa-prim
function prim(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v, w] of edges) { adj[u].push([v, w]); adj[v].push([u, w]); }
  const inTree = new Array(n).fill(false);
  const pq = new PriorityQueue((a, b) => a[0] - b[0] || a[1] - b[1]);
  const visit = (u) => { inTree[u] = true; for (const [v, w] of adj[u]) if (!inTree[v]) pq.push([w, v, u]); };
  visit(0);
  const chosen = []; let cost = 0;
  while (pq.size && chosen.length < n - 1) {
    const [w, v, from] = pq.pop();
    if (inTree[v]) continue;               // stale entry
    chosen.push([from, v]); cost += w;
    visit(v);
  }
  return chosen.length === n - 1 ? { cost, edges: chosen } : null;
}
console.log(JSON.stringify(prim(4, [[0, 1, 10], [0, 2, 6], [0, 3, 5], [1, 3, 15], [2, 3, 4]])));
console.log(JSON.stringify(prim(5, [[0, 1, 2], [0, 3, 6], [1, 2, 3], [1, 3, 8], [1, 4, 5], [2, 4, 7], [3, 4, 9]])));
console.log(JSON.stringify(prim(1, [])));
console.log(JSON.stringify(prim(3, [[0, 1, 1]])));
```

The first graph is the one from the Kruskal exercise. Both find cost 19, but they add the edges in a different order: Kruskal adds them globally by weight, and Prim adds them in the order the tree reaches new nodes.

## A* search

Dijkstra expands nodes in order of `g(n)`, the known cost from the start, so it searches in every direction. A* orders the frontier by **f(n) = g(n) + h(n)**, where h estimates the remaining cost to the goal. A good h pulls the search toward the goal.

- **Admissible**: h never overestimates the true remaining cost. Then the first time the goal is popped, its g is optimal.
- **Consistent** (monotone): `h(u) ≤ w(u, v) + h(v)` for every edge, and `h(goal) = 0`. Then f never decreases along a path, so each node is settled once, exactly like Dijkstra. Consistent implies admissible.
- **h = 0** turns A* into Dijkstra. **h = exact distance** expands only nodes on an optimal path.
- An **inadmissible** h (for example, 2 × Manhattan) is faster but may return a non-shortest path. That is "weighted A*", a deliberate trade-off in games.

| Movement | Admissible, consistent heuristic |
|---|---|
| 4-directional grid, unit cost | Manhattan distance `|dr| + |dc|` |
| 8-directional, diagonal cost 1 | Chebyshev `max(|dr|, |dc|)` |
| 8-directional, diagonal cost √2 | octile distance |
| Road network | straight-line distance ÷ max speed |

Break ties in f by preferring the **larger g** (equivalently the smaller h). Among equal-f nodes this favours the ones closer to the goal and avoids expanding a whole plateau.

## Exercise: A* on a grid

`astar(grid, start, goal)` uses 4-directional moves, `0` for free and `1` for wall, and the Manhattan heuristic. Return `{ dist, expanded }`, where `expanded` counts the nodes settled (popped and not stale), or `{ dist: -1, expanded }` if the goal is unreachable. Order the heap by f, then by h. `bfsExpanded` is provided for comparison.

```js exercise id=dsa-astar
function astar(grid, [sr, sc], [gr, gc]) {
  return { dist: -1, expanded: 0 };
}
function bfsExpanded(grid, [sr, sc], [gr, gc]) {
  const R = grid.length, C = grid[0].length, seen = new Set([sr * C + sc]), q = [[sr, sc]];
  for (let h = 0; h < q.length; h++) {
    const [r, c] = q[h];
    if (r === gr && c === gc) return h + 1;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < R && nc >= 0 && nc < C && !grid[nr][nc] && !seen.has(nr * C + nc)) { seen.add(nr * C + nc); q.push([nr, nc]); }
    }
  }
  return q.length;
}
const maze = ["00000", "11110", "00000", "01111", "00000"].map((r) => [...r].map(Number));
console.log(astar(maze, [0, 0], [4, 4]).dist);
console.log(astar([[0, 0, 0], [0, 0, 0], [0, 0, 0]], [0, 0], [2, 2]).dist, astar([[0, 1], [1, 0]], [0, 0], [1, 1]).dist, astar([[0]], [0, 0], [0, 0]).dist);
const open = Array.from({ length: 20 }, () => new Array(20).fill(0));
const a = astar(open, [0, 0], [19, 19]);
console.log(a.dist, a.expanded < bfsExpanded(open, [0, 0], [19, 19]), bfsExpanded(open, [0, 0], [19, 19]));
```

```text expect id=dsa-astar
16
4 -1 0
38 true 400
```

```js solution id=dsa-astar
function astar(grid, [sr, sc], [gr, gc]) {
  const R = grid.length, C = grid[0].length;
  const h = (r, c) => Math.abs(r - gr) + Math.abs(c - gc);
  const g = new Map([[sr * C + sc, 0]]);
  const pq = new PriorityQueue((a, b) => a[0] - b[0] || a[1] - b[1]); // [f, h, g, r, c]
  pq.push([h(sr, sc), h(sr, sc), 0, sr, sc]);
  let expanded = 0;
  while (pq.size) {
    const [, , d, r, c] = pq.pop();
    if (d > g.get(r * C + c)) continue;               // stale
    expanded++;
    if (r === gr && c === gc) return { dist: d, expanded };
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= R || nc < 0 || nc >= C || grid[nr][nc]) continue;
      const k = nr * C + nc, nd = d + 1;
      if (nd < (g.has(k) ? g.get(k) : Infinity)) { g.set(k, nd); pq.push([nd + h(nr, nc), h(nr, nc), nd, nr, nc]); }
    }
  }
  return { dist: -1, expanded };
}
function bfsExpanded(grid, [sr, sc], [gr, gc]) {
  const R = grid.length, C = grid[0].length, seen = new Set([sr * C + sc]), q = [[sr, sc]];
  for (let h = 0; h < q.length; h++) {
    const [r, c] = q[h];
    if (r === gr && c === gc) return h + 1;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < R && nc >= 0 && nc < C && !grid[nr][nc] && !seen.has(nr * C + nc)) { seen.add(nr * C + nc); q.push([nr, nc]); }
    }
  }
  return q.length;
}
const maze = ["00000", "11110", "00000", "01111", "00000"].map((r) => [...r].map(Number));
console.log(astar(maze, [0, 0], [4, 4]).dist);
console.log(astar([[0, 0, 0], [0, 0, 0], [0, 0, 0]], [0, 0], [2, 2]).dist, astar([[0, 1], [1, 0]], [0, 0], [1, 1]).dist, astar([[0]], [0, 0], [0, 0]).dist);
const open = Array.from({ length: 20 }, () => new Array(20).fill(0));
const a = astar(open, [0, 0], [19, 19]);
console.log(a.dist, a.expanded < bfsExpanded(open, [0, 0], [19, 19]), bfsExpanded(open, [0, 0], [19, 19]));
```

On the open 20×20 grid the goal is the far corner, so BFS (and Dijkstra) settle all 400 cells before reaching it. A* with the f-then-h tie-break heads straight for the goal and settles only a few dozen.

## Interview check

**Q: Prim or Kruskal?**
> Both are O(E log V) with a heap and give the same total weight. Kruskal suits an edge list and needs a DSU. Prim suits an adjacency list and grows one connected tree, which is handy when you want to stop early or start from a given node. On a dense graph (E ≈ V²) the heap-free O(V²) Prim beats both, because O(E log V) becomes O(V² log V).

**Q: Why can Prim skip stale heap entries safely?**
> An entry whose target is already in the tree describes an edge with both ends inside the tree, so it can't cross the cut. Skipping it is lazy deletion, the same trick as in Dijkstra, and the heap holds at most E entries.

**Q: What makes an A* heuristic admissible, and why does it matter?**
> It never overestimates the true remaining cost. When the goal is popped with cost g, every other frontier node has f = g' + h ≥ g, and since h underestimates, no path through them can be cheaper. With an overestimating h, A* can pop the goal along a worse path first.

**Q: Admissible vs consistent?**
> Consistent means `h(u) ≤ w(u, v) + h(v)` on every edge (a triangle inequality). It guarantees f is non-decreasing along any path, so a node's first settlement is final and you never reopen closed nodes. An admissible but inconsistent h is still optimal, but it may have to re-expand nodes.

**Q: When does A* not help?**
> When h is weak (close to 0) it behaves like Dijkstra. When there is no single goal (all-pairs or one-to-all distances) there is nothing to aim at. And when the heuristic is costly to compute, it can lose to plain Dijkstra. Huge road networks use precomputation instead, such as contraction hierarchies or ALT landmarks.
