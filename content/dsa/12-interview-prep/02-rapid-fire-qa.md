---
title: Rapid-fire DSA Q&A
description: A dense review of complexities and one-line answers across every module, plus a self-quiz on matching problems to patterns.
minutes: 14
objectives:
  - Recall the complexity of every core operation without hesitation
  - Map problem statements to patterns in seconds
  - Spot the classic traps interviewers probe
---

## Explain it like I'm 10

This lesson is a fast review of the whole track: the costs of common structures and algorithms, plus one-line answers you should be able to give instantly.

**Picture it:** a times-table test, but for algorithms. "Binary search?" "O(log n)." "Heap push?" "O(log n)." "Hash map lookup?" "O(1) on average." Saying them quickly frees your mind for the hard parts in a real interview.

**Tiny example:** pattern matching drill: "longest substring without repeats" is sliding window. "Number of islands" is BFS or DFS on a grid. "Kth largest" is a heap or quickselect. "Course order" is topological sort.

**Words to know:**
- **Cheat sheet**: a compact list of key facts.
- **Average vs worst case**: typical cost / cost in the unluckiest input.
- **Amortised**: averaged over many operations.
- **Pattern classifier**: matching a problem to its technique.
- **Rapid-fire**: very short questions with short answers.

## Complexity cheat sheet

| Structure / algorithm | Access/search | Insert | Delete | Notes |
|---|---|---|---|---|
| Array | O(1) index, O(n) search | O(1) amortized at the end, O(n) in the middle | O(n) | cache-friendly |
| Linked list | O(n) | O(1) at a known node | O(1) doubly, at a known node | |
| Hash map | O(1) average, O(n) worst | O(1) average | O(1) average | resize is amortized |
| BST (balanced) | O(log n) | O(log n) | O(log n) | ordered |
| Binary heap | O(1) peek | O(log n) | O(log n) pop | O(n) heapify |
| Trie | O(L) | O(L) | O(L) | prefix queries |
| Union-find | O(α(n)) | — | — | with compression and rank |
| Sort (comparison) | — | — | — | Ω(n log n) |
| BFS/DFS | O(V + E) | | | |
| Dijkstra (heap) | O((V + E) log V) | | | no negative edges |
| Bellman-Ford | O(V·E) | | | negative edges OK |
| Kruskal | O(E log E) | | | |
| Topological sort | O(V + E) | | | DAG only |

```js run
// Pattern-matching drill: each problem statement -> pattern
const drill = [
  ["Longest substring with at most 2 distinct chars", "sliding window"],
  ["Count subarrays with sum k (negatives allowed)", "prefix sum + hash map"],
  ["Next warmer day", "monotonic stack"],
  ["K closest points to origin", "heap of size k"],
  ["Minimum days to make m bouquets", "binary search on answer"],
  ["Order of tasks with prerequisites", "topological sort"],
  ["Are accounts linked by shared emails", "union-find"],
  ["Ways to decode a digit string", "1D DP"],
  ["Generate all valid parentheses", "backtracking"],
  ["Find the duplicate in [1..n], O(1) space", "Floyd cycle detection"],
];
for (const [q, p] of drill) console.log(`${q.padEnd(48)} -> ${p}`);
```

## Exercise: pattern classifier

Write `classify(statement)` with keyword rules (lowercase matching) that maps the statements below to the right pattern. This is a fun way to memorise the triggers. Rules are checked in order. Return `"unknown"` if none matches.

The rules, in order:

| Keywords (any) | Pattern |
|---|---|
| "prerequisite", "dependency" | topo sort |
| "k-th", "kth", "top k", "median" | heap |
| "prefix", "autocomplete" | trie |
| "minimum speed", "minimize the maximum", "minimise the maximum" | binary search on answer |
| "substring", "subarray of size", "window" | sliding window |
| "shortest", "fewest steps" | bfs |
| "number of ways", "minimum cost" | dp |
| "all combinations", "all permutations" | backtracking |

```js exercise id=dsa-pattern-classifier
function classify(statement) {
  return "unknown";
}
const qs = [
  "Find the kth largest element in a stream",
  "Course schedule: can you finish given prerequisite pairs?",
  "Return the number of ways to climb n stairs",
  "Longest substring without repeating characters",
  "Shortest path in a binary maze",
  "Implement autocomplete for a search box",
  "Minimum speed to arrive on time",
  "Return all permutations of a string",
  "Reverse a linked list",
];
for (const q of qs) console.log(classify(q));
```

```text expect id=dsa-pattern-classifier
heap
topo sort
dp
sliding window
bfs
trie
binary search on answer
backtracking
unknown
```

```js solution id=dsa-pattern-classifier
const RULES = [
  [["prerequisite", "dependency"], "topo sort"],
  [["k-th", "kth", "top k", "median"], "heap"],
  [["prefix", "autocomplete"], "trie"],
  [["minimum speed", "minimize the maximum", "minimise the maximum"], "binary search on answer"],
  [["substring", "subarray of size", "window"], "sliding window"],
  [["shortest", "fewest steps"], "bfs"],
  [["number of ways", "minimum cost"], "dp"],
  [["all combinations", "all permutations"], "backtracking"],
];
function classify(statement) {
  const s = statement.toLowerCase();
  for (const [words, pattern] of RULES) if (words.some((w) => s.includes(w))) return pattern;
  return "unknown";
}
const qs = [
  "Find the kth largest element in a stream",
  "Course schedule: can you finish given prerequisite pairs?",
  "Return the number of ways to climb n stairs",
  "Longest substring without repeating characters",
  "Shortest path in a binary maze",
  "Implement autocomplete for a search box",
  "Minimum speed to arrive on time",
  "Return all permutations of a string",
  "Reverse a linked list",
];
for (const q of qs) console.log(classify(q));
```

Real problems need judgment, not keywords: "shortest path" with weights is Dijkstra, not BFS. The exercise is a memory aid.

## Rapid-fire round

1. **Amortized cost of `push` on a JavaScript array?** O(1), because capacity grows geometrically.
2. **Why is `shift()` dangerous in BFS?** It is O(n) per call. Use a head index.
3. **Is `Array.prototype.sort` stable?** Yes, since ES2019. V8 uses TimSort.
4. **Default `sort()` on numbers?** It compares as strings. Pass `(a, b) => a - b`.
5. **What's the worst case of quicksort?** O(n²). Randomise the pivot.
6. **Which sort is stable and O(n log n) worst case?** Merge sort (and TimSort).
7. **Heapify cost?** O(n).
8. **Top-k largest uses which heap?** A min-heap of size k.
9. **Why mark BFS nodes on enqueue?** To avoid duplicate enqueues and wrong distances.
10. **Dijkstra with negative edges?** It's incorrect. Use Bellman-Ford.
11. **Cycle detection in a directed graph?** Three-colour DFS, or a Kahn count < V.
12. **Union-find complexity?** O(α(n)) amortized with both optimisations.
13. **0/1 knapsack 1D loop direction?** Capacity descending.
14. **LIS in O(n log n)?** Patience tails plus lower_bound.
15. **Edit distance transitions?** Insert, delete and replace, all from neighbouring cells.
16. **`x & (x − 1)`?** It clears the lowest set bit.
17. **`1 << 31` in JavaScript?** −2147483648, a signed 32-bit result.
18. **LRU in O(1)?** A hash map plus a doubly linked list, or JavaScript Map ordering.
19. **React diff complexity?** O(n), using the type and key heuristics.
20. **Binary search requirement?** A monotonic predicate.

## Interview check

**Q: What is the space complexity of quicksort?**
> O(log n) expected stack, and O(n) worst case unless you recurse on the smaller partition first, which bounds it at O(log n) even in the worst case.

**Q: Hash map vs balanced BST: when is the BST better?**
> When you need ordered operations: range queries, floor and ceiling, min and max, or iteration in order. A BST also guarantees O(log n) worst case, while a hash map's worst case is O(n).

**Q: Why is DFS not suitable for unweighted shortest paths?**
> DFS can reach a node first along a long path. Only BFS's layer-by-layer order guarantees that the first visit uses the fewest edges.

**Q: Explain O(n log n) to a non-engineer.**
> Sorting a deck by repeatedly splitting it in half: there are about log₂ n levels of splitting, and at each level you touch every card once while merging. So it's n cards × log n levels.

**Q: What's the fastest way to check membership among 10⁹ URLs with limited memory?**
> A Bloom filter: k hash functions setting bits in an m-bit array. It never gives false negatives, has a tunable false-positive rate (about 1% at ~9.6 bits per item), and needs O(k) per query. If an exact answer is required, confirm the positives against storage.
