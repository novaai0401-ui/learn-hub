---
title: Dartmouth 1956 and AI as search
description: The workshop that named the field, the Logic Theorist and GPS, and search as the core idea, with breadth-first and A* run by hand.
minutes: 14
objectives:
  - Say who organised Dartmouth and what they claimed
  - Implement breadth-first search and A* on a small puzzle
  - Explain the combinatorial explosion that limited symbolic AI
---

## Explain it like I'm 10

In summer 1956 a few scientists met at Dartmouth College and gave the field its name, "artificial
intelligence". Their big idea: thinking is like finding your way through a maze. You list every place you can be
(**states**), every step you can take (**moves**), and check if you have arrived (**goal**). A computer tries paths until
one works. That is **search**.

**Example:** you have a 4-litre jug and a 3-litre jug and need exactly 2 litres. Try fill, empty and pour, again and again,
until you get 2. A computer can try every combination fast.

A **heuristic** is a smart guess, like "walk towards the tall tower you can see", that saves you trying every path. The
problem: in big puzzles like chess the number of paths grows so fast that even computers cannot try them all. That is the
**combinatorial explosion**.

Now the full adult version.

## The workshop that named the field

The proposal for the *Dartmouth Summer Research Project on Artificial Intelligence* was written in 1955 by John McCarthy,
Marvin Minsky, Nathaniel Rochester and Claude Shannon. It coined the term "artificial intelligence" and claimed that
"every aspect of learning or any other feature of intelligence can in principle be so precisely described that a machine
can be made to simulate it". The workshop ran in summer 1956. They expected "a significant advance" in two months with ten
people. That optimism is the template for every hype cycle since.

At the workshop, Allen Newell and Herbert Simon (with Cliff Shaw) showed the **Logic Theorist**, which proved theorems from
*Principia Mathematica*. Their **General Problem Solver** (1957 to 1959) generalised it with means-ends analysis.
McCarthy invented **Lisp** in 1958, the language of AI for thirty years.

## The core idea: intelligence as search

Symbolic AI framed problems as a **state space**: states, moves and a goal test. Solving means searching for a path.
Chess, theorem proving and planning all fit.

```python run
from collections import deque

# Water jugs: 4-litre and 3-litre jugs, get exactly 2 litres in the big one.
def moves(s):
    a, b = s
    yield (4, b); yield (a, 3); yield (0, b); yield (a, 0)
    t = min(a, 3 - b); yield (a - t, b + t)
    t = min(b, 4 - a); yield (a + t, b - t)

def bfs(start, goal):
    q, parent = deque([start]), {start: None}
    while q:
        s = q.popleft()
        if goal(s):
            path = []
            while s is not None:
                path.append(s); s = parent[s]
            return path[::-1], len(parent)
        for n in moves(s):
            if n not in parent:
                parent[n] = s; q.append(n)

path, seen = bfs((0, 0), lambda s: s[0] == 2)
print("path:", path)
print("states explored:", seen)
```

## Heuristics: A*

Blind search explodes. The fix was **heuristic search**: A* (Hart, Nilsson and Raphael, 1968) orders states by
`f = g + h`, cost so far plus an estimate of cost to go. If `h` never overestimates (is *admissible*), A* finds an
optimal path.

```python run
import heapq

grid = ["S.........",
        "..........",
        "....###...",
        "......#...",
        "......#...",
        "......#..G"]
R, C = len(grid), len(grid[0])
find = lambda ch: next((r, c) for r in range(R) for c in range(C) if grid[r][c] == ch)
start, goal = find("S"), find("G")

def astar(use_h):
    h = (lambda p: abs(p[0] - goal[0]) + abs(p[1] - goal[1])) if use_h else (lambda p: 0)
    pq, g, expanded = [(h(start), 0, start)], {start: 0}, 0
    while pq:
        f, negc, p = heapq.heappop(pq)   # ties broken towards deeper nodes
        cost = -negc
        if cost > g[p]:
            continue
        expanded += 1
        if p == goal:
            return cost, expanded
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (p[0] + dr, p[1] + dc)
            if 0 <= n[0] < R and 0 <= n[1] < C and grid[n[0]][n[1]] != "#":
                if cost + 1 < g.get(n, 1e9):
                    g[n] = cost + 1
                    heapq.heappush(pq, (cost + 1 + h(n), -(cost + 1), n))

print("uniform cost (h=0):", astar(False))
print("A* manhattan h   :", astar(True))
```

Same optimal cost (14), but 15 expansions instead of 54. Heuristics are how symbolic AI fought the explosion, and the same idea returns in
AlphaGo (learned value function guiding tree search) and in today's tree-of-thought methods
([agents track](/learn/agents/06-planning-reflection/02-tree-of-thoughts-and-lats)).

## The combinatorial explosion

With branching factor `b` and depth `d`, a search tree has about `b^d` leaves. Chess has `b` around 35. Toy demos
worked, real problems did not. The 1973 Lighthill report named this "combinatorial explosion" as a key reason AI had not
delivered.

## Exercise: count the explosion

Print the number of leaves `b**d` for chess-like `b=35` at depths 2, 4, 6 and 8, formatted with thousands separators.

```python exercise id=explosion
b = 35
for d in [2, 4, 6, 8]:
    leaves = 0  # TODO
    print(d, f"{leaves:,}")
```

```python solution id=explosion
b = 35
for d in [2, 4, 6, 8]:
    leaves = b ** d
    print(d, f"{leaves:,}")
```

```text expect id=explosion
2 1,225
4 1,500,625
6 1,838,265,625
8 2,251,875,390,625
```

## Interview check

**Q: Who organised Dartmouth and what did they claim?**
> McCarthy, Minsky, Rochester and Shannon. The 1955 proposal coined "artificial intelligence" and claimed every feature of intelligence could be described precisely enough to simulate, with a big advance expected in one summer.

**Q: What was the Logic Theorist?**
> Newell, Simon and Shaw's 1956 program that proved theorems from Principia Mathematica by heuristic search. Often called the first AI program.

**Q: Why is A* optimal?**
> With an admissible heuristic, when the goal is popped its f equals its true cost, and every unexpanded node has f at least that, so no cheaper path remains. With a consistent heuristic, each node is expanded once.

**Q: What is the combinatorial explosion?**
> Search trees grow as b to the d. Methods that work on toy problems become infeasible on real ones. It was a central criticism in the 1973 Lighthill report.

**Q: Where does search survive in modern AI?**
> Game-playing (AlphaGo and AlphaZero combine Monte Carlo tree search with learned networks), planners, beam search in decoding, and test-time search over reasoning paths.
