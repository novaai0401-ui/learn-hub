---
title: Stacks, queues, BFS and DFS
description: Bracket matching and monotonic stacks, BFS with deque for shortest paths, DFS on grids and graphs, and topological sort.
minutes: 15
objectives:
  - Use a list as a stack and deque as a queue
  - Apply a monotonic stack to next-greater-element problems
  - Run BFS/DFS on adjacency lists and grids, and topologically sort a DAG
---

## Explain it like I'm 10

Stacks take from the top (last in, first out); queues serve the front (first in, first out). With them you can match brackets, find the next bigger number, and explore maps and networks: breadth-first search spreads level by level, depth-first follows one path as deep as it goes.

Think of a pile of plates: you take the top one. Think of the ice-cream van queue: first come, first served. BFS in a maze is ripples spreading one ring at a time, so the first time you reach the exit is by a shortest route. DFS is walking one corridor to its end before trying another.

Tiny example: "{[()]}" is balanced because each closer matches the last opener; "([)]" is not. For 2, 1, 2, 4, 3 the next bigger numbers are 4, 2, 4, -1, -1. From A to F, BFS finds A, B, D, F. Ordering by dependencies puts utils before lib, before app, before tests.

Words to know:
- **Stack / queue**: last in first out (a list) / first in first out (a deque).
- **Monotonic stack**: kept in increasing or decreasing order.
- **Graph**: nodes joined by edges.
- **Adjacency list**: each node's neighbours.
- **BFS / DFS**: level by level / one path fully first.
- **Visited set**: nodes already reached.
- **Topological sort**: each task after what it depends on.
- **DAG**: directed links, no cycles.

## Stacks: matching and monotonic

```python run
def balanced(s):
    pairs = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in s:
        if ch in "([{":
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return not stack

def next_greater(nums):
    """For each element, the next element to the right that is larger (or -1). O(n)."""
    out = [-1] * len(nums)
    stack = []                       # indices with decreasing values
    for i, x in enumerate(nums):
        while stack and nums[stack[-1]] < x:
            out[stack.pop()] = x
        stack.append(i)
    return out

print(balanced("{[()]}"), balanced("([)]"), balanced("(("))
print(next_greater([2, 1, 2, 4, 3]))
```

## BFS: shortest path in unweighted graphs

Use `collections.deque` (O(1) `popleft`), and mark nodes visited **when enqueued**.

```python run
from collections import deque

graph = {"A": ["B", "C"], "B": ["D"], "C": ["D", "E"], "D": ["F"], "E": ["F"], "F": []}

def shortest_path(g, start, goal):
    prev = {start: None}
    q = deque([start])
    while q:
        node = q.popleft()
        if node == goal:
            path = []
            while node is not None:
                path.append(node)
                node = prev[node]
            return path[::-1]
        for nxt in g[node]:
            if nxt not in prev:
                prev[nxt] = node
                q.append(nxt)
    return None

print(shortest_path(graph, "A", "F"), shortest_path(graph, "F", "A"))
```

## DFS: recursive and iterative

```python run
graph = {"A": ["B", "C"], "B": ["D"], "C": ["D", "E"], "D": ["F"], "E": ["F"], "F": []}

def dfs_rec(g, node, seen=None, order=None):
    if seen is None:
        seen, order = set(), []
    seen.add(node)
    order.append(node)
    for nxt in g[node]:
        if nxt not in seen:
            dfs_rec(g, nxt, seen, order)
    return order

def dfs_iter(g, start):
    seen, order, stack = set(), [], [start]
    while stack:
        node = stack.pop()
        if node in seen:
            continue
        seen.add(node)
        order.append(node)
        stack.extend(reversed(g[node]))   # reversed to match recursive order
    return order

print(dfs_rec(graph, "A"), dfs_iter(graph, "A"))
```

## Topological sort (Kahn's algorithm)

```python run
from collections import deque

def topo_sort(deps):
    """deps: node -> list of nodes it must come after. Returns an order or None if cyclic."""
    nodes = set(deps) | {d for ds in deps.values() for d in ds}
    indeg = {n: 0 for n in nodes}
    children = {n: [] for n in nodes}
    for n, ds in deps.items():
        for d in ds:
            children[d].append(n)
            indeg[n] += 1
    q = deque(sorted(n for n in nodes if indeg[n] == 0))
    order = []
    while q:
        n = q.popleft()
        order.append(n)
        for c in sorted(children[n]):
            indeg[c] -= 1
            if indeg[c] == 0:
                q.append(c)
    return order if len(order) == len(nodes) else None

print(topo_sort({"app": ["lib", "utils"], "lib": ["utils"], "tests": ["app"]}))
print(topo_sort({"a": ["b"], "b": ["a"]}))
```

## Exercise 1: number of islands

Count groups of `"1"` cells connected horizontally/vertically. Use BFS or iterative DFS so large
grids don't hit the recursion limit.

```python exercise id=islands
def num_islands(grid):
    # TODO
    return 0

g1 = ["11000",
      "11000",
      "00100",
      "00011"]
g2 = ["111",
      "010",
      "111"]
print(num_islands(g1), num_islands(g2), num_islands([]))
```

```text expect id=islands
3 1 0
```

```python solution id=islands
from collections import deque

def num_islands(grid):
    if not grid:
        return 0
    rows, cols = len(grid), len(grid[0])
    seen = set()
    count = 0
    for r in range(rows):
        for c in range(cols):
            if grid[r][c] == "1" and (r, c) not in seen:
                count += 1
                seen.add((r, c))
                q = deque([(r, c)])
                while q:
                    y, x = q.popleft()
                    for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                        if 0 <= ny < rows and 0 <= nx < cols and grid[ny][nx] == "1" and (ny, nx) not in seen:
                            seen.add((ny, nx))
                            q.append((ny, nx))
    return count

g1 = ["11000",
      "11000",
      "00100",
      "00011"]
g2 = ["111",
      "010",
      "111"]
print(num_islands(g1), num_islands(g2), num_islands([]))
```

## Exercise 2: daily temperatures

For each day, how many days until a warmer temperature (0 if none)? Use a monotonic stack, O(n).

```python exercise id=temps
def days_until_warmer(temps):
    # TODO
    return [0] * len(temps)

print(days_until_warmer([73, 74, 75, 71, 69, 72, 76, 73]))
print(days_until_warmer([30, 20, 10]))
```

```text expect id=temps
[1, 1, 4, 2, 1, 1, 0, 0]
[0, 0, 0]
```

```python solution id=temps
def days_until_warmer(temps):
    out = [0] * len(temps)
    stack = []
    for i, t in enumerate(temps):
        while stack and temps[stack[-1]] < t:
            j = stack.pop()
            out[j] = i - j
        stack.append(i)
    return out

print(days_until_warmer([73, 74, 75, 71, 69, 72, 76, 73]))
print(days_until_warmer([30, 20, 10]))
```

## Exercise 3: word ladder length

Return the number of words in the shortest transformation from `begin` to `end`, changing one
letter at a time, with every intermediate word in `words`; 0 if impossible. BFS over words.

```python exercise id=ladder
from collections import deque

def ladder(begin, end, words):
    # TODO
    return 0

words = {"hot", "dot", "dog", "lot", "log", "cog"}
print(ladder("hit", "cog", words), ladder("hit", "cog", words - {"cog"}))
```

```text expect id=ladder
5 0
```

```python solution id=ladder
from collections import deque
import string

def ladder(begin, end, words):
    if end not in words:
        return 0
    q, seen = deque([(begin, 1)]), {begin}
    while q:
        w, d = q.popleft()
        if w == end:
            return d
        for i in range(len(w)):
            for ch in string.ascii_lowercase:
                nxt = w[:i] + ch + w[i + 1:]
                if nxt in words and nxt not in seen:
                    seen.add(nxt)
                    q.append((nxt, d + 1))
    return 0

words = {"hot", "dot", "dog", "lot", "log", "cog"}
print(ladder("hit", "cog", words), ladder("hit", "cog", words - {"cog"}))
```

## Interview check

- **Why BFS for shortest path in an unweighted graph?**
  > BFS explores in order of distance, so the first time it reaches a node is via a shortest path. With weights, use Dijkstra (`heapq`).
- **Why mark visited on enqueue rather than dequeue?**
  > Otherwise a node can be enqueued many times by different neighbors, wasting time and memory.
- **Why use `deque` instead of `list.pop(0)` for BFS?**
  > `list.pop(0)` is O(n); `deque.popleft()` is O(1).
- **What is a monotonic stack good for?**
  > "Next greater/smaller element" and span problems in O(n): each index is pushed and popped once.
- **How does Kahn's algorithm detect a cycle?**
  > If fewer nodes are output than exist, some nodes never reached in-degree 0, which means a cycle.
