---
title: "Graph patterns: 0-1 BFS, bipartite check, strongly connected components"
description: Deque-based 0-1 BFS, two-colouring for bipartite graphs and odd cycles, and Kosaraju's algorithm for strongly connected components and the condensation DAG.
minutes: 17
objectives:
  - Implement 0-1 BFS with a deque and explain why it matches Dijkstra in O(V + E)
  - Check bipartiteness by two-colouring and relate it to odd cycles
  - Find strongly connected components with Kosaraju and explain the condensation DAG
---

## Explain it like I'm 10

Three graph patterns. 0-1 BFS finds cheapest paths when every road costs 0 or 1. A bipartite check asks whether nodes can be split into two teams with every edge between teams. Strongly connected components are groups where everyone can reach everyone.

**Picture it:** 0-1 BFS: walking through a building where open doors are free and walls cost 1 to break; free moves go to the front of the line, costly ones to the back. Bipartite: can you colour a friendship map red and blue so friends always have different colours? A triangle of friends cannot. Strongly connected: one-way streets where, inside a neighbourhood, you can drive from any house to any other.

**Tiny example:** a cycle of 4 nodes is bipartite (red, blue, red, blue); a cycle of 3 is not.

**Words to know:**
- **0-1 BFS**: shortest paths with edge weights 0 or 1, using a deque.
- **Deque**: a queue you can add to at both ends.
- **Bipartite graph**: nodes split into two sets with edges only between sets.
- **Odd cycle**: a loop of odd length; its presence means not bipartite.
- **SCC**: strongly connected component.
- **Kosaraju's algorithm**: two DFS passes, the second on the reversed graph.
- **Condensation DAG**: the graph of SCCs, always loop-free.

## Pattern map for graph questions

| Signal | Pattern | Cost |
|---|---|---|
| fewest steps, unit edges | BFS (lesson 1) | O(V + E) |
| several starting points spreading at once (rotting oranges, walls and gates) | multi-source BFS: enqueue all sources at distance 0 (lesson 1) | O(V + E) |
| edge costs only 0 or 1 ("free" moves vs "paid" moves) | 0-1 BFS with a deque | O(V + E) |
| prerequisites, order | topological sort, Kahn or DFS (lesson 2) | O(V + E) |
| split into two groups, no conflict inside a group | bipartite two-colouring | O(V + E) |
| "mutually reachable" groups, cycles in a directed graph, 2-SAT | strongly connected components | O(V + E) |

## 0-1 BFS

When every edge weighs 0 or 1, Dijkstra's heap is overkill. Use a **deque**: a 0-weight neighbour goes to the **front** (same distance as the current node) and a 1-weight neighbour to the **back** (distance + 1). The deque then always holds nodes at distance d followed by nodes at d + 1, which is exactly the order a heap would produce. As in Dijkstra, a node may be pushed more than once, so skip entries that are stale.

```js run
// A deque on a plain object with two indices: O(1) at both ends.
class Deque {
  constructor() { this.m = {}; this.h = 0; this.t = 0; }
  get size() { return this.t - this.h; }
  pushFront(x) { this.m[--this.h] = x; }
  pushBack(x) { this.m[this.t++] = x; }
  popFront() { const x = this.m[this.h]; delete this.m[this.h++]; return x; }
}
// Directed graph with 0/1 weights: shortest distances from node 0.
const adj = [[[1, 1], [2, 0]], [[3, 0]], [[1, 0], [3, 1]], []];
const dist = [0, Infinity, Infinity, Infinity], dq = new Deque();
dq.pushBack(0);
while (dq.size) {
  const u = dq.popFront();
  for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; w ? dq.pushBack(v) : dq.pushFront(v); }
}
console.log(dist.join(","));
```

## Exercise: minimum walls to break (0-1 BFS)

`grid` rows are strings. `.` is open and `#` is a wall you may break at cost 1. Moving into an open cell costs 0. Return the minimum number of walls to break to get from the top-left to the bottom-right cell (4-directional). The start cell is always open.

```js exercise id=dsa-zero-one-bfs
function minWalls(grid) {
  return -1;
}
console.log(
  minWalls([".#..", ".##.", "..#.", "#..."]),
  minWalls([".#.", "##.", ".#."]),
  minWalls([".##", "###", "##."]),
  minWalls(["."]),
);
```

```text expect id=dsa-zero-one-bfs
0 1 3 0
```

```js solution id=dsa-zero-one-bfs
function minWalls(grid) {
  const R = grid.length, C = grid[0].length;
  const dist = Array.from({ length: R }, () => new Array(C).fill(Infinity));
  const dq = new Array(2 * R * C * 4 + 2); let h = R * C * 4 + 1, t = h; // array deque with room both ways
  dist[0][0] = 0; dq[t++] = [0, 0];
  while (h < t) {
    const [r, c] = dq[h++];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
      const w = grid[nr][nc] === "#" ? 1 : 0;
      if (dist[r][c] + w < dist[nr][nc]) {
        dist[nr][nc] = dist[r][c] + w;
        if (w === 0) dq[--h] = [nr, nc]; else dq[t++] = [nr, nc];
      }
    }
  }
  return dist[R - 1][C - 1];
}
console.log(
  minWalls([".#..", ".##.", "..#.", "#..."]),
  minWalls([".#.", "##.", ".#."]),
  minWalls([".##", "###", "##."]),
  minWalls(["."]),
);
```

Each cell's distance can only drop a bounded number of times, and each push is O(1), so the total is O(R·C) against O(R·C·log(R·C)) for Dijkstra.

## Bipartite graphs

A graph is **bipartite** if its nodes split into two sides with every edge crossing between them. Check it by BFS or DFS two-colouring: colour the start 0, every neighbour the opposite colour, and fail on an edge whose two ends share a colour. Run it from every uncoloured node, because the graph may be disconnected.

**Theorem**: a graph is bipartite if and only if it has no **odd cycle**. A triangle is the smallest counterexample. Uses include "possible bipartition" (people who dislike each other), two-team scheduling, and matching problems.

## Exercise: is the graph bipartite?

`isBipartite(adj)` takes an adjacency list and returns `{ ok, sides }`. When ok is true, `sides` is `[nodes coloured 0, nodes coloured 1]`, each ascending, from BFS starting at the lowest uncoloured node with colour 0. When false, `sides` is `null`.

```js exercise id=dsa-bipartite
function isBipartite(adj) {
  return { ok: false, sides: null };
}
console.log(JSON.stringify(isBipartite([[1, 2, 3], [0, 2], [0, 1, 3], [0, 2]])));
console.log(JSON.stringify(isBipartite([[1, 3], [0, 2], [1, 3], [0, 2]])));
console.log(JSON.stringify(isBipartite([[1], [0], [3], [2]])));
console.log(JSON.stringify(isBipartite([[1, 4], [0, 2], [1, 3], [2, 4], [3, 0]])));
console.log(JSON.stringify(isBipartite([])));
```

```text expect id=dsa-bipartite
{"ok":false,"sides":null}
{"ok":true,"sides":[[0,2],[1,3]]}
{"ok":true,"sides":[[0,2],[1,3]]}
{"ok":false,"sides":null}
{"ok":true,"sides":[[],[]]}
```

```js solution id=dsa-bipartite
function isBipartite(adj) {
  const n = adj.length, color = new Array(n).fill(-1);
  for (let s = 0; s < n; s++) {
    if (color[s] !== -1) continue;
    color[s] = 0;
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const u = q[h];
      for (const v of adj[u]) {
        if (color[v] === -1) { color[v] = 1 - color[u]; q.push(v); }
        else if (color[v] === color[u]) return { ok: false, sides: null };
      }
    }
  }
  const sides = [[], []];
  color.forEach((c, v) => sides[c].push(v));
  return { ok: true, sides };
}
console.log(JSON.stringify(isBipartite([[1, 2, 3], [0, 2], [0, 1, 3], [0, 2]])));
console.log(JSON.stringify(isBipartite([[1, 3], [0, 2], [1, 3], [0, 2]])));
console.log(JSON.stringify(isBipartite([[1], [0], [3], [2]])));
console.log(JSON.stringify(isBipartite([[1, 4], [0, 2], [1, 3], [2, 4], [3, 0]])));
console.log(JSON.stringify(isBipartite([])));
```

The fourth graph is a 5-cycle, an odd cycle, so it is not bipartite.

## Strongly connected components

In a **directed** graph, u and v are strongly connected when each can reach the other. The SCCs partition the nodes. Collapsing each SCC to one node gives the **condensation**, which is always a **DAG**, so you can topologically sort it. That is how you reason about cycles in dependency graphs, find "groups of mutually importing modules" (circular imports in a bundler), and solve 2-SAT.

**Kosaraju's algorithm**, O(V + E), two DFS passes:

1. DFS the graph and record nodes in order of **finish time**.
2. Reverse every edge.
3. Take nodes in **decreasing** finish time. Each DFS in the reversed graph from an unvisited node collects exactly one SCC.

Why it works: the node that finishes last lies in a "source" SCC of the condensation. In the reversed graph that SCC becomes a sink, so a DFS from it cannot leak into any other component.

**Tarjan's algorithm** finds the same SCCs in one DFS using discovery indices and low-links (the smallest index reachable through the DFS subtree plus one back edge). It is the one usually quoted in textbooks. Kosaraju is easier to get right in an interview.

## Exercise: Kosaraju SCCs

`scc(n, edges)` returns the components, each sorted ascending, with the list sorted by each component's smallest node. Use iterative DFS for both passes so deep graphs don't overflow the stack.

```js exercise id=dsa-scc
function scc(n, edges) {
  return [];
}
console.log(JSON.stringify(scc(8, [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 5], [5, 3], [6, 5], [6, 7], [7, 6]])));
console.log(JSON.stringify(scc(3, [])));
console.log(JSON.stringify(scc(3, [[0, 1], [1, 2]])));
console.log(JSON.stringify(scc(4, [[0, 1], [1, 2], [2, 0], [3, 2]])));
```

```text expect id=dsa-scc
[[0,1,2],[3,4,5],[6,7]]
[[0],[1],[2]]
[[0],[1],[2]]
[[0,1,2],[3]]
```

```js solution id=dsa-scc
function scc(n, edges) {
  const g = Array.from({ length: n }, () => []), rg = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) { g[u].push(v); rg[v].push(u); }
  const seen = new Array(n).fill(false), order = [];
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    seen[s] = true;
    const st = [[s, 0]];
    while (st.length) {
      const top = st[st.length - 1], [u, i] = top;
      if (i < g[u].length) {
        top[1]++;
        const v = g[u][i];
        if (!seen[v]) { seen[v] = true; st.push([v, 0]); }
      } else { st.pop(); order.push(u); }      // finished
    }
  }
  const comp = new Array(n).fill(-1), out = [];
  for (let k = order.length - 1; k >= 0; k--) {
    const s = order[k];
    if (comp[s] !== -1) continue;
    const members = [], st = [s];
    comp[s] = out.length;
    while (st.length) {
      const u = st.pop(); members.push(u);
      for (const v of rg[u]) if (comp[v] === -1) { comp[v] = out.length; st.push(v); }
    }
    out.push(members.sort((a, b) => a - b));
  }
  return out.sort((a, b) => a[0] - b[0]);
}
console.log(JSON.stringify(scc(8, [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 5], [5, 3], [6, 5], [6, 7], [7, 6]])));
console.log(JSON.stringify(scc(3, [])));
console.log(JSON.stringify(scc(3, [[0, 1], [1, 2]])));
console.log(JSON.stringify(scc(4, [[0, 1], [1, 2], [2, 0], [3, 2]])));
```

## Interview check

**Q: Why is 0-1 BFS correct without a heap?**
> The deque keeps the invariant that it holds nodes at distance d at the front and d + 1 at the back. Pushing a 0-edge neighbour to the front keeps it at d, and a 1-edge neighbour to the back puts it at d + 1. So nodes come off in non-decreasing distance, which is what Dijkstra's heap guarantees, at O(1) per operation.

**Q: Multi-source BFS vs running BFS from every source?**
> Enqueue every source at distance 0 and run one BFS: O(V + E) total, and each cell gets its distance to the **nearest** source. Running a BFS per source is O(k·(V + E)). It is like adding a virtual super-source with 0-weight edges to all the sources.

**Q: How do you prove a graph is not bipartite to an interviewer?**
> Show an odd cycle. The two-colouring BFS fails on an edge (u, v) with the same colour, and the BFS tree paths from u and v back to their common ancestor plus that edge form a cycle of odd length.

**Q: What is the condensation of a directed graph and why is it useful?**
> Collapse each SCC to one node and keep the edges between different SCCs. The result is a DAG, so you can topologically sort it, compute longest paths over it, or answer reachability. For example, "minimum edges to add to make the graph strongly connected" is max(#sources, #sinks) of the condensation (when there is more than one SCC).

**Q: Kosaraju vs Tarjan?**
> Both are O(V + E). Kosaraju needs the reversed graph and two passes but is simple to reason about. Tarjan uses one DFS with discovery and low-link values and no reversed graph, so it uses less memory. In either case write the DFS iteratively for large inputs in JavaScript.
