---
title: Topological sort and cycle detection
description: Kahn's algorithm and DFS post-order for DAGs, three-colour cycle detection in directed graphs, parent tracking in undirected graphs, and build-order problems.
minutes: 15
objectives:
  - Produce a topological order with Kahn's algorithm and with DFS
  - Detect cycles in directed graphs (three colours) and undirected graphs (parent check)
  - Apply topological sort to course schedules and build/dependency ordering
---

## Explain it like I'm 10

A topological sort puts tasks in an order where every task comes after the things it depends on. It is only possible if there are no loops of dependencies.

**Picture it:** getting dressed. Socks before shoes, pants before trousers, trousers before shoes. A valid order might be pants, socks, trousers, shoes. But if shoes needed trousers and trousers needed shoes, it would be impossible: a cycle.

**Tiny example:** courses: 0 has no prerequisites, 1 needs 0, 2 needs 1. Kahn's method: start with courses needing nothing (0), take it, which frees 1, then 2. Order 0, 1, 2. If you cannot take every course, there is a cycle.

A depth-first method colours nodes white, grey and black: reaching a grey node again means a loop.

**Words to know:**
- **Directed graph**: edges have a direction.
- **DAG**: directed acyclic graph, no loops.
- **Topological order**: an order respecting every dependency.
- **In-degree**: how many edges point into a node.
- **Kahn's algorithm**: repeatedly take nodes with in-degree zero.
- **Three-colour DFS**: unvisited, in progress, done; finding "in progress" again means a cycle.
- **Undirected cycle check**: ignore the edge back to your parent.

## What topological order means

In a **DAG** (directed acyclic graph), a topological order lists every node before all nodes it points to. It exists **iff there is no directed cycle**. Real uses include build systems (Webpack's module graph, Tekton task `runAfter`), package installs, spreadsheet recalculation and course prerequisites.

### Kahn's algorithm (BFS)

1. Compute the in-degrees.
2. Enqueue every node with in-degree 0.
3. Pop a node, output it, and decrement its neighbours, enqueueing any that reach 0.
4. If fewer than V nodes were output, there is a cycle.

O(V + E). Using a min-heap instead of a queue gives the **lexicographically smallest** order.

### DFS post-order

DFS, and append a node **after** all its descendants finish. The reversed post-order is a topological order. Cycle detection uses three colours: **white** (unvisited), **gray** (on the current recursion stack) and **black** (done). Meeting a gray node means you have found a back edge, which is a cycle.

```text
 a -> b -> d          Kahn: indeg a0 b1 c1 d2
 a -> c -> d          queue [a] -> a ; b,c -> 0 ; queue [b,c] -> b, c ; d -> 0 -> d
                      order: a b c d
```

```js run
function kahn(n, edges) {
  const adj = Array.from({ length: n }, () => []), indeg = new Array(n).fill(0);
  for (const [u, v] of edges) { adj[u].push(v); indeg[v]++; }
  const q = []; for (let i = 0; i < n; i++) if (indeg[i] === 0) q.push(i);
  const order = [];
  for (let h = 0; h < q.length; h++) { const u = q[h]; order.push(u); for (const v of adj[u]) if (--indeg[v] === 0) q.push(v); }
  return order.length === n ? order : null;
}
console.log(JSON.stringify(kahn(4, [[0, 1], [0, 2], [1, 3], [2, 3]])));
console.log(JSON.stringify(kahn(3, [[0, 1], [1, 2], [2, 0]])));
```

## Exercise: course schedule II

Given `numCourses` and the pairs `[course, prereq]` (meaning prereq comes before course), return an order, or `[]` if it's impossible. Use **DFS with three colours**, and visit the starting nodes and neighbours in ascending order for determinism.

```js exercise id=dsa-course-schedule
function findOrder(n, prereqs) {
  return [];
}
console.log(JSON.stringify(findOrder(2, [[1, 0]])));
console.log(JSON.stringify(findOrder(4, [[1, 0], [2, 0], [3, 1], [3, 2]])));
console.log(JSON.stringify(findOrder(2, [[1, 0], [0, 1]])));
console.log(JSON.stringify(findOrder(3, [])));
```

```text expect id=dsa-course-schedule
[0,1]
[0,2,1,3]
[]
[2,1,0]
```

```js solution id=dsa-course-schedule
function findOrder(n, prereqs) {
  const adj = Array.from({ length: n }, () => []);
  for (const [c, p] of prereqs) adj[p].push(c);
  for (const l of adj) l.sort((a, b) => a - b);
  const color = new Array(n).fill(0), post = [];
  const dfs = (u) => {
    color[u] = 1;
    for (const v of adj[u]) {
      if (color[v] === 1) return false;
      if (color[v] === 0 && !dfs(v)) return false;
    }
    color[u] = 2; post.push(u);
    return true;
  };
  for (let i = 0; i < n; i++) if (color[i] === 0 && !dfs(i)) return [];
  return post.reverse();
}
console.log(JSON.stringify(findOrder(2, [[1, 0]])));
console.log(JSON.stringify(findOrder(4, [[1, 0], [2, 0], [3, 1], [3, 2]])));
console.log(JSON.stringify(findOrder(2, [[1, 0], [0, 1]])));
console.log(JSON.stringify(findOrder(3, [])));
```

## Exercise: build order with names, and cycle in an undirected graph

1. `buildOrder(deps)` takes `{ pkg: [dependencies] }` and returns a Kahn order where dependencies come first. Ties break alphabetically, so process the ready set in sorted order. If there is a cycle, return the string `"cycle: " + remaining.sort().join(",")`.
2. `hasUndirectedCycle(n, edges)` does a DFS that skips the edge back to the parent. Any other visited neighbour means a cycle.

```js exercise id=dsa-build-order
function buildOrder(deps) {
  return [];
}
function hasUndirectedCycle(n, edges) {
  return false;
}
console.log(JSON.stringify(buildOrder({ app: ["react", "router"], router: ["react"], react: [], lodash: [] })));
console.log(JSON.stringify(buildOrder({ a: ["b"], b: ["c"], c: ["a"], d: [] })));
console.log(hasUndirectedCycle(4, [[0, 1], [1, 2], [2, 3]]), hasUndirectedCycle(4, [[0, 1], [1, 2], [2, 0], [2, 3]]), hasUndirectedCycle(2, []));
```

```text expect id=dsa-build-order
["lodash","react","router","app"]
"cycle: a,b,c"
false true false
```

```js solution id=dsa-build-order
function buildOrder(deps) {
  const indeg = new Map(), users = new Map();
  for (const p of Object.keys(deps)) { indeg.set(p, indeg.get(p) || 0); users.set(p, users.get(p) || []); }
  for (const [p, ds] of Object.entries(deps)) for (const d of ds) {
    if (!indeg.has(d)) { indeg.set(d, 0); users.set(d, []); }
    indeg.set(p, indeg.get(p) + 1);
    users.get(d).push(p);
  }
  let ready = [...indeg].filter(([, k]) => k === 0).map(([p]) => p).sort();
  const order = [];
  while (ready.length) {
    const p = ready.shift();
    order.push(p);
    for (const u of users.get(p)) { indeg.set(u, indeg.get(u) - 1); if (indeg.get(u) === 0) ready.push(u); }
    ready.sort();
  }
  if (order.length < indeg.size) return "cycle: " + [...indeg.keys()].filter((p) => !order.includes(p)).sort().join(",");
  return order;
}
function hasUndirectedCycle(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v] of edges) { adj[u].push(v); adj[v].push(u); }
  const seen = new Array(n).fill(false);
  const dfs = (u, parent) => {
    seen[u] = true;
    for (const v of adj[u]) {
      if (v === parent) continue;
      if (seen[v] || dfs(v, u)) return true;
    }
    return false;
  };
  for (let i = 0; i < n; i++) if (!seen[i] && dfs(i, -1)) return true;
  return false;
}
console.log(JSON.stringify(buildOrder({ app: ["react", "router"], router: ["react"], react: [], lodash: [] })));
console.log(JSON.stringify(buildOrder({ a: ["b"], b: ["c"], c: ["a"], d: [] })));
console.log(hasUndirectedCycle(4, [[0, 1], [1, 2], [2, 3]]), hasUndirectedCycle(4, [[0, 1], [1, 2], [2, 0], [2, 3]]), hasUndirectedCycle(2, []));
```

The `ready.sort()` and `shift()` calls make this O(V² log V) worst case, which is fine for small dependency graphs. A min-heap gives O((V + E) log V).

## Interview check

**Q: Why does a visited set alone fail to detect cycles in directed graphs?**
> A node can be reached twice along different paths without any cycle (a diamond: a→b→d, a→c→d). Only reaching a node that is **still on the current DFS stack** (gray) proves a back edge, and therefore a cycle.

**Q: Why skip only the parent in undirected cycle detection?**
> Every undirected edge appears in both adjacency lists, so the edge straight back to the parent is not a cycle. With multi-edges (two parallel edges), skip the parent by edge id instead.

**Q: Kahn's algorithm or DFS?**
> Kahn is iterative (no stack overflow), naturally detects cycles by count, and gives layer-by-layer "waves" that suit parallel builds. DFS is shorter to write and finds the cycle path itself for error messages.

**Q: How does a CI system like Tekton or Harness use this?**
> Tasks with `runAfter` or `needs` form a DAG. The scheduler runs every in-degree-0 task in parallel, then releases dependants as each finishes, which is Kahn's algorithm with concurrency. A cycle is rejected at validation time.

**Q: Longest path in a DAG?**
> Process the nodes in topological order and relax `dist[v] = max(dist[v], dist[u] + w)`. O(V + E). This is the critical path in project scheduling. Longest path in a general graph is NP-hard.
