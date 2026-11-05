---
title: Dijkstra and weighted shortest paths
description: Dijkstra with a binary heap and lazy deletion, why negative edges break it, Bellman-Ford for K-stop limits, and path reconstruction.
minutes: 16
objectives:
  - Implement Dijkstra with a min-heap in O((V + E) log V)
  - Explain the greedy invariant and why negative edges break it
  - Use Bellman-Ford style relaxation for at-most-K-edges problems
---

## Explain it like I'm 10

Dijkstra's algorithm finds the cheapest route from one place to all others when roads have different lengths. It always extends the closest unfinished place first.

**Picture it:** spilling water at one town on a map where roads are pipes of different lengths. The water reaches nearby towns first, and the moment it first arrives at a town is its shortest time. Dijkstra copies this by always picking the town with the smallest known distance next, using a heap.

**Tiny example:** A to B costs 4, A to C costs 1, C to B costs 2. Start at A: C is 1. From C, B is 1 + 2 = 3, which beats 4. So the best route to B is 3, through C.

Negative road costs break it, because a later road could make an already "finished" town cheaper. Bellman-Ford handles those, and can also limit the number of stops.

**Words to know:**
- **Weighted graph**: edges have costs.
- **Dijkstra**: shortest paths with non-negative weights.
- **Relaxation**: updating a distance when a cheaper route is found.
- **Lazy deletion**: leaving old heap entries and skipping them when popped.
- **Bellman-Ford**: repeatedly relaxes all edges; handles negative weights.
- **Path reconstruction**: remembering each node's previous node to rebuild the route.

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

## The algorithm

Dijkstra solves single-source shortest paths with **non-negative** weights.

1. Set `dist[src] = 0` and every other distance to ∞. Push `[0, src]`.
2. Pop the smallest `[d, u]`. If `d > dist[u]`, the entry is **stale**, so skip it (lazy deletion).
3. For each edge (u, v, w): if `d + w < dist[v]`, update it and push `[dist[v], v]`.

**Invariant.** When u is popped with an up-to-date distance, that distance is final. Any other path to u would leave the settled set through some node with a distance ≥ d, and with non-negative edges it can only grow from there. **A negative edge breaks this**: a later path could lower the distance of an already settled node.

**Complexity.** O((V + E) log V) with a binary heap. Lazy deletion allows up to E entries in the heap, which makes it O(E log E) = O(E log V). With a Fibonacci heap it's O(E + V log V), mostly of theoretical interest. On a dense graph, the O(V²) array version is competitive.

```js run
function dijkstra(n, edges, src) {
  const adj = Array.from({ length: n }, () => []);
  for (const [u, v, w] of edges) adj[u].push([v, w]);
  const dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1);
  dist[src] = 0;
  const pq = new PriorityQueue((a, b) => a[0] - b[0]);
  pq.push([0, src]);
  while (pq.size) {
    const [d, u] = pq.pop();
    if (d > dist[u]) continue;
    for (const [v, w] of adj[u]) if (d + w < dist[v]) { dist[v] = d + w; prev[v] = u; pq.push([dist[v], v]); }
  }
  return { dist, prev };
}
const { dist, prev } = dijkstra(5, [[0, 1, 4], [0, 2, 1], [2, 1, 2], [1, 3, 1], [2, 3, 5], [3, 4, 3]], 0);
const path = []; for (let v = 4; v !== -1; v = prev[v]) path.push(v);
console.log(dist.join(","), "path to 4:", path.reverse().join("->"));
```

## Exercise: network delay time

Signals start at node k (nodes are 1-indexed). Return the time for all nodes to receive the signal, which is the maximum shortest distance, or −1 if some node is unreachable.

```js exercise id=dsa-network-delay
function networkDelay(times, n, k) {
  return -1;
}
console.log(networkDelay([[2, 1, 1], [2, 3, 1], [3, 4, 1]], 4, 2));
console.log(networkDelay([[1, 2, 1]], 2, 1));
console.log(networkDelay([[1, 2, 1]], 2, 2));
console.log(networkDelay([[1, 2, 5], [1, 3, 1], [3, 2, 1], [2, 4, 1]], 4, 1));
```

```text expect id=dsa-network-delay
2
1
-1
3
```

```js solution id=dsa-network-delay
function networkDelay(times, n, k) {
  const adj = Array.from({ length: n + 1 }, () => []);
  for (const [u, v, w] of times) adj[u].push([v, w]);
  const dist = new Array(n + 1).fill(Infinity);
  dist[k] = 0;
  const pq = new PriorityQueue((a, b) => a[0] - b[0]);
  pq.push([0, k]);
  while (pq.size) {
    const [d, u] = pq.pop();
    if (d > dist[u]) continue;
    for (const [v, w] of adj[u]) if (d + w < dist[v]) { dist[v] = d + w; pq.push([dist[v], v]); }
  }
  const worst = Math.max(...dist.slice(1));
  return worst === Infinity ? -1 : worst;
}
console.log(networkDelay([[2, 1, 1], [2, 3, 1], [3, 4, 1]], 4, 2));
console.log(networkDelay([[1, 2, 1]], 2, 1));
console.log(networkDelay([[1, 2, 1]], 2, 2));
console.log(networkDelay([[1, 2, 5], [1, 3, 1], [3, 2, 1], [2, 4, 1]], 4, 1));
```

## Bellman-Ford and K stops

Bellman-Ford relaxes **every** edge V − 1 times. That is O(V·E), but it handles negative weights, and one extra pass detects a negative cycle. Limiting it to K + 1 rounds gives "cheapest flight with at most K stops". Plain Dijkstra fails at that, because the cheapest-so-far path to a node may use too many stops. Relax from a **copy** of the previous round's distances so that a single round cannot chain several edges.

## Exercise: cheapest flights within K stops

```js exercise id=dsa-cheapest-k-stops
function findCheapestPrice(n, flights, src, dst, k) {
  return -1;
}
const f = [[0, 1, 100], [1, 2, 100], [2, 0, 100], [1, 3, 600], [2, 3, 200]];
console.log(findCheapestPrice(4, f, 0, 3, 1));
console.log(findCheapestPrice(4, f, 0, 3, 2));
console.log(findCheapestPrice(3, [[0, 1, 100], [1, 2, 100], [0, 2, 500]], 0, 2, 0));
console.log(findCheapestPrice(3, [[0, 1, 100]], 0, 2, 5));
```

```text expect id=dsa-cheapest-k-stops
700
400
500
-1
```

```js solution id=dsa-cheapest-k-stops
function findCheapestPrice(n, flights, src, dst, k) {
  let dist = new Array(n).fill(Infinity);
  dist[src] = 0;
  for (let round = 0; round <= k; round++) {
    const next = [...dist];
    for (const [u, v, w] of flights) if (dist[u] + w < next[v]) next[v] = dist[u] + w;
    dist = next;
  }
  return dist[dst] === Infinity ? -1 : dist[dst];
}
const f = [[0, 1, 100], [1, 2, 100], [2, 0, 100], [1, 3, 600], [2, 3, 200]];
console.log(findCheapestPrice(4, f, 0, 3, 1));
console.log(findCheapestPrice(4, f, 0, 3, 2));
console.log(findCheapestPrice(3, [[0, 1, 100], [1, 2, 100], [0, 2, 500]], 0, 2, 0));
console.log(findCheapestPrice(3, [[0, 1, 100]], 0, 2, 5));
```

## Choosing an algorithm

| Graph | Algorithm | Cost |
|---|---|---|
| Unweighted | BFS | O(V + E) |
| Weights 0/1 | 0-1 BFS (deque) | O(V + E) |
| Non-negative weights | Dijkstra (heap) | O((V + E) log V) |
| Negative weights, no negative cycles | Bellman-Ford | O(V·E) |
| DAG, any weights | relax in topological order | O(V + E) |
| All pairs | Floyd-Warshall | O(V³) |
| Single target, with a good heuristic | A* | depends on the heuristic |

## Interview check

**Q: Why does Dijkstra fail with negative edges?**
> It finalises a node when it is popped, assuming no later path can be shorter. A negative edge discovered later can produce a shorter path to an already finalised node, which breaks the greedy invariant.

**Q: What is lazy deletion, and why is it OK?**
> Instead of decrease-key, push a new `[dist, node]` entry and ignore popped entries whose dist is larger than the recorded best. The heap holds O(E) entries, so the cost is O(E log E) = O(E log V), because log E ≤ 2 log V.

**Q: How do you reconstruct the path?**
> Record `prev[v] = u` on each successful relaxation, then walk prev back from the target and reverse.

**Q: Why copy `dist` each round in K-stops Bellman-Ford?**
> Without the copy, relaxing edges in a lucky order inside a single round can chain several edges, so a round would no longer mean "at most one more edge", and the stop limit would be violated.

**Q: Where does A* improve on Dijkstra?**
> With an admissible heuristic h (it never overestimates, like straight-line distance on maps), ordering by `g + h` steers the search toward the target and explores far fewer nodes. With h = 0 it is Dijkstra.
