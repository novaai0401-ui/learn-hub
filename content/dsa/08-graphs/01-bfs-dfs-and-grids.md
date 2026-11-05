---
title: Graph representations, BFS and DFS
description: Adjacency lists vs matrices, BFS for unweighted shortest paths, DFS for connectivity, grids as implicit graphs, and multi-source BFS.
minutes: 16
objectives:
  - Choose an adjacency list or matrix and state its space
  - Use BFS for shortest paths in unweighted graphs and DFS for components
  - Treat grids as implicit graphs, including multi-source BFS
---

## Explain it like I'm 10

A graph is a set of points joined by lines, like towns and roads. BFS and DFS are the two basic ways to explore it, and a grid is just a graph where each square connects to its neighbours.

**Picture it:** ripples in a pond. Drop a stone and the ripple reaches nearby spots first, then further ones. That is BFS, and it finds the shortest number of steps. DFS is like exploring a cave by following one tunnel to its end before trying another.

**Tiny example:** a map with 1 for land and 0 for water. Counting islands: each time you find unvisited land, count one island and explore all connected land so you do not count it again. Rotting oranges: every rotten orange starts a ripple at the same time, and the number of ripple rounds is the minutes needed.

**Words to know:**
- **Graph**: nodes connected by edges.
- **Adjacency list**: for each node, a list of its neighbours.
- **Adjacency matrix**: a grid saying whether each pair is connected.
- **BFS**: breadth-first, level by level, using a queue.
- **DFS**: depth-first, using recursion or a stack.
- **Multi-source BFS**: BFS starting from several nodes at once.
- **Unweighted shortest path**: fewest edges, found by BFS.

## Representations

| | Adjacency list | Adjacency matrix |
|---|---|---|
| Space | O(V + E) | O(V²) |
| Iterate the neighbours of v | O(deg v) | O(V) |
| Is (u, v) an edge? | O(deg u), or O(1) with a Set | O(1) |
| Good for | sparse graphs (most real ones) | dense graphs, Floyd-Warshall |

Both BFS and DFS are **O(V + E)** with an adjacency list.

- **BFS** explores in layers, so the first time it reaches a node is along a shortest path, **in unweighted graphs only**. Use a queue and mark nodes visited **when enqueued**, not when dequeued, to avoid duplicates.
- **DFS** goes deep first. Use it for connectivity, cycle detection, topological order and backtracking. Recursion depth can reach V, so use an explicit stack for big graphs.

```js run
const edges = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [5, 6]];
const n = 7, adj = Array.from({ length: n }, () => []);
for (const [u, v] of edges) { adj[u].push(v); adj[v].push(u); }

function bfsDist(src) {
  const dist = new Array(n).fill(-1); dist[src] = 0;
  const q = [src];
  for (let h = 0; h < q.length; h++) for (const v of adj[q[h]]) if (dist[v] === -1) { dist[v] = dist[q[h]] + 1; q.push(v); }
  return dist;
}
console.log("dist from 0:", bfsDist(0).join(","));

let comps = 0; const seen = new Array(n).fill(false);
for (let s = 0; s < n; s++) {
  if (seen[s]) continue; comps++;
  const st = [s]; seen[s] = true;
  while (st.length) for (const v of adj[st.pop()]) if (!seen[v]) { seen[v] = true; st.push(v); }
}
console.log("components:", comps);
```

## Grids are graphs

Each cell is a node, and its 4 (or 8) neighbours are edges. Store the directions as `[[1,0],[-1,0],[0,1],[0,-1]]` and bounds-check them. You can mark visited cells in place when mutation is allowed.

## Exercise: number of islands

Count the connected groups of `"1"` cells (4-directional). Use iterative DFS or BFS, mark the cells as `"0"`, and work on a copy. O(R·C).

```js exercise id=dsa-num-islands
function numIslands(grid) {
  return 0;
}
const g1 = ["11110", "11010", "11000", "00000"].map((r) => [...r]);
const g2 = ["11000", "11000", "00100", "00011"].map((r) => [...r]);
const g3 = ["101", "010", "101"].map((r) => [...r]);
console.log(numIslands(g1), numIslands(g2), numIslands(g3), numIslands([["0"]]));
```

```text expect id=dsa-num-islands
1 3 5 0
```

```js solution id=dsa-num-islands
function numIslands(grid) {
  const g = grid.map((r) => [...r]), R = g.length, C = g[0].length;
  let count = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    if (g[r][c] !== "1") continue;
    count++;
    const st = [[r, c]]; g[r][c] = "0";
    while (st.length) {
      const [y, x] = st.pop();
      for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ny = y + dy, nx = x + dx;
        if (ny >= 0 && nx >= 0 && ny < R && nx < C && g[ny][nx] === "1") { g[ny][nx] = "0"; st.push([ny, nx]); }
      }
    }
  }
  return count;
}
const g1 = ["11110", "11010", "11000", "00000"].map((r) => [...r]);
const g2 = ["11000", "11000", "00100", "00011"].map((r) => [...r]);
const g3 = ["101", "010", "101"].map((r) => [...r]);
console.log(numIslands(g1), numIslands(g2), numIslands(g3), numIslands([["0"]]));
```

## Exercise: rotting oranges (multi-source BFS)

`2` is rotten, `1` is fresh and `0` is empty. Each minute, rot spreads to the 4 neighbours. Return the minutes until no fresh orange remains, or −1 if that's impossible. Enqueue **all** rotten cells at time 0, then BFS by layers.

```js exercise id=dsa-rotting-oranges
function orangesRotting(grid) {
  return -1;
}
console.log(orangesRotting([[2, 1, 1], [1, 1, 0], [0, 1, 1]]));
console.log(orangesRotting([[2, 1, 1], [0, 1, 1], [1, 0, 1]]));
console.log(orangesRotting([[0, 2]]));
console.log(orangesRotting([[2, 1, 0, 1, 2]]));
```

```text expect id=dsa-rotting-oranges
4
-1
0
1
```

```js solution id=dsa-rotting-oranges
function orangesRotting(grid) {
  const g = grid.map((r) => [...r]), R = g.length, C = g[0].length;
  let q = [], fresh = 0;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { if (g[r][c] === 2) q.push([r, c]); else if (g[r][c] === 1) fresh++; }
  let minutes = 0;
  while (q.length && fresh) {
    const next = [];
    for (const [y, x] of q) for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ny = y + dy, nx = x + dx;
      if (ny >= 0 && nx >= 0 && ny < R && nx < C && g[ny][nx] === 1) { g[ny][nx] = 2; fresh--; next.push([ny, nx]); }
    }
    q = next; minutes++;
  }
  return fresh ? -1 : minutes;
}
console.log(orangesRotting([[2, 1, 1], [1, 1, 0], [0, 1, 1]]));
console.log(orangesRotting([[2, 1, 1], [0, 1, 1], [1, 0, 1]]));
console.log(orangesRotting([[0, 2]]));
console.log(orangesRotting([[2, 1, 0, 1, 2]]));
```

## Exercise: word ladder length

Find the shortest transformation from `begin` to `end`, changing one letter at a time, where every intermediate word must be in the list. Return the number of words in the path, or 0. Use BFS, generating neighbours by trying all 26 letters at each position against a Set. O(N·L·26).

```js exercise id=dsa-word-ladder
function ladderLength(begin, end, words) {
  return 0;
}
console.log(ladderLength("hit", "cog", ["hot", "dot", "dog", "lot", "log", "cog"]));
console.log(ladderLength("hit", "cog", ["hot", "dot", "dog", "lot", "log"]));
console.log(ladderLength("a", "c", ["a", "b", "c"]));
```

```text expect id=dsa-word-ladder
5
0
2
```

```js solution id=dsa-word-ladder
function ladderLength(begin, end, words) {
  const dict = new Set(words);
  if (!dict.has(end)) return 0;
  let q = [begin], steps = 1;
  const seen = new Set([begin]);
  while (q.length) {
    const next = [];
    for (const w of q) {
      if (w === end) return steps;
      for (let i = 0; i < w.length; i++) for (let c = 97; c < 123; c++) {
        const cand = w.slice(0, i) + String.fromCharCode(c) + w.slice(i + 1);
        if (dict.has(cand) && !seen.has(cand)) { seen.add(cand); next.push(cand); }
      }
    }
    q = next; steps++;
  }
  return 0;
}
console.log(ladderLength("hit", "cog", ["hot", "dot", "dog", "lot", "log", "cog"]));
console.log(ladderLength("hit", "cog", ["hot", "dot", "dog", "lot", "log"]));
console.log(ladderLength("a", "c", ["a", "b", "c"]));
```

## Interview check

**Q: Why mark visited on enqueue in BFS?**
> If you mark on dequeue, a node can be enqueued many times by different neighbours before it's processed. That inflates the queue to O(E) entries and can record wrong distances.

**Q: BFS shortest path with weights 0 and 1?**
> 0-1 BFS: use a deque, push a 0-weight neighbour to the front and a 1-weight neighbour to the back. O(V + E). For general non-negative weights use Dijkstra.

**Q: When would DFS overflow, and what do you do?**
> Recursion depth equals the longest DFS path, up to V. A 1000×1000 grid that is all land gives depth about 10⁶, far past V8's default stack. Use an explicit stack or BFS.

**Q: How do you speed up word ladder?**
> Bidirectional BFS: expand the smaller frontier from each end until they meet. That cuts the explored nodes from about b^d to about 2·b^(d/2). Precomputing wildcard buckets (`h*t`) avoids the 26-letter scans.

**Q: Count connected components without traversal?**
> Union-find (lesson 4): union every edge, then count the roots. It also handles edges arriving dynamically, online.
