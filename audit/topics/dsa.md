# DSA track: topic checklist (acceptance test)

Sources consulted:
- Blind 75 (LeetCode discuss): https://leetcode.com/discuss/general-discussion/460599/blind-75-leetcode-questions
- Grind 75 / Tech Interview Handbook: https://www.techinterviewhandbook.org/grind75/about
- 14 Patterns to Ace Any Coding Interview Question (LeetCode discuss): https://leetcode.com/discuss/post/4039411/14-Patterns-to-Ace-Any-Coding-Interview-Question/
- Grokking the Coding Interview patterns (DesignGurus): https://www.designgurus.io/blog/grokking-the-coding-interview-patterns
- Coding Interview Pattern with Questions (GitHub): https://github.com/abhinavroy23/Coding-Interview-Pattern-with-Questions
- GreatFrontEnd, Data Structures Interview Questions for Senior Frontend Engineers: https://www.greatfrontend.com/blog/data-structures-interview-questions-for-senior-frontend-engineers
- GreatFrontEnd GFE 75: https://www.greatfrontend.com/interviews/study-plans/gfe75
- TSiege Tech Interview Cheat Sheet: https://github.com/TSiege/Tech-Interview-Cheat-Sheet

## Core topics
1. Big-O time and space, best/average/worst — 01/02 — Covered
2. Amortized analysis (dynamic array push, two-stack queue) — 01/03 — Covered
3. Recurrences and master theorem intuition — 01/03 — Covered
4. Two pointers (opposite ends, same direction) — 02/01 — Covered
5. Sliding window fixed and variable — 02/02 — Covered
6. Prefix sums, prefix sum + hash map (subarray sum = k) — 02/03 — Covered
7. Hashing: Map/Set, frequency counts, collisions, JS Map vs object — 02/04 — Covered
8. Linked list reversal, dummy head, merge — 03/01 — Covered
9. Fast/slow pointers: cycle, middle, Floyd entry — 03/02 — Covered
10. Stacks: valid parentheses, monotonic stack — 03/03 — Covered
11. Queues and deque, sliding window maximum — 03/04 — Covered
12. Recursion, call stack, base cases — 04/01 — Covered
13. Backtracking: subsets, permutations, combination sum, N-Queens — 04/02, 04/03 — Covered
14. Sorting: merge, quick, heap, counting; stability; JS sort — 05/01, 05/02 — Covered
15. Binary search, bounds, rotated array — 05/03 — Covered
16. Binary search on the answer — 05/04 — Covered
17. Tree traversals (recursive, iterative, level order) — 06/01 — Covered
18. BST insert/search/delete/validate — 06/02 — Covered
19. LCA, diameter, depth — 06/03 — Covered
20. Tree serialization — 06/04 — Covered
21. Heap from scratch, top-K, merge K lists, running median — 07/01, 07/02 — Covered
22. Trie — 07/03 — Covered
23. Graph BFS/DFS, grids, shortest path unweighted — 08/01 — Covered
24. Topological sort, cycle detection — 08/02 — Covered
25. Dijkstra — 08/03 — Covered
26. Union-find, MST (Kruskal) — 08/04 — Covered
27. DP 1D/2D, knapsack, LIS, LCS, edit distance, interval DP, memo vs tabulation — module 09 — Covered
28. Greedy and intervals — 10/01, 10/02 — Covered
29. Bit manipulation — 10/03 — Covered

## Senior topics
1. Choosing structures and stating complexity before coding — 12/01 — Covered
2. JS engine realities: Array.prototype.sort stability (ES2019), V8 TimSort, number precision, 32-bit bitwise ops — 05/02, 10/03 — Covered
3. Recursion depth limits and converting to iteration — 04/01, 06/01 — Covered
4. Quickselect average vs worst, randomised pivots — 05/01 — Covered
5. Heap vs sort vs quickselect for top-K trade-offs — 07/02 — Covered
6. Dijkstra with negative edges fails; Bellman-Ford mention; binary heap complexity — 08/03 — Covered
7. Union-find with path compression + union by rank, inverse Ackermann — 08/04 — Covered
8. DP state design and space optimisation (rolling arrays) — 09 — Covered
9. LIS O(n log n) patience sorting — 09/03 — Covered
10. LRU with Map ordering vs doubly linked list — 11/02 — Covered
11. Virtual DOM diff as heuristic O(n) tree diff, keys, LIS-based move minimisation — 11/03 — Covered
12. Debounce/throttle cost model — 11/01 — Covered
13. Hash flooding / worst-case hashing — 02/04 — Covered

## Top 20 asked questions (all implemented as exercises or examples)
1. Two Sum — Blind 75 — 02/04
2. Longest Substring Without Repeating Characters — Blind 75 — 02/02
3. Valid Parentheses — Blind 75 — 03/03
4. Merge Two Sorted Lists / Reverse Linked List — Blind 75 — 03/01
5. Linked List Cycle — Blind 75 — 03/02
6. Best Time to Buy and Sell Stock — Blind 75 — 10/01
7. Product of Array Except Self — Blind 75 — 02/03
8. 3Sum — Blind 75 — 02/01
9. Container With Most Water — Blind 75 — 02/01
10. Search in Rotated Sorted Array — Blind 75 — 05/03
11. Top K Frequent Elements — Blind 75 — 07/02
12. Merge K Sorted Lists — Blind 75 — 07/02
13. Find Median from Data Stream — Blind 75 — 07/02
14. Implement Trie — Blind 75 — 07/03
15. Number of Islands — Blind 75 — 08/01
16. Course Schedule — Blind 75 — 08/02
17. Coin Change / Climbing Stairs — Blind 75 — 09/01, 09/02
18. Longest Increasing Subsequence / LCS — Blind 75 — 09/03
19. Merge Intervals — Blind 75 — 10/02
20. LRU Cache — GreatFrontEnd senior DS list — 11/02

## Hands-on tasks
1. Implement a binary min-heap — 07/01
2. Implement a trie with prefix search — 07/03
3. Implement union-find — 08/04
4. Implement an LRU cache — 11/02
5. Implement merge sort and quicksort — 05/01
6. Implement Dijkstra with your heap — 08/03
7. Implement a keyed list diff — 11/03
8. Serialize/deserialize a binary tree — 06/04

## Auditor additions

Added 2026-10-26 after comparing against Grokking / DesignGurus pattern lists (https://www.designgurus.io/blog/grokking-the-coding-interview-patterns), NeetCode 150 categories (https://leetcode.com/discuss/post/5808617/heres-the-list-of-neetcodes-top-150-ques-rydm/, https://www.educative.io/blog/neetcode-150-vs-leetcode-patterns), the 14-patterns LeetCode post and the reselect v5 release notes (https://github.com/reduxjs/reselect/discussions/658).

Core
30. Cyclic sort (missing/duplicate numbers, first missing positive) — 05/05
31. K-way merge (merge K sorted lists, external sort runs) — 07/02
32. Modified binary search (peak, 2D matrix, unknown size, circular ceiling) — 05/03, 05/05
33. Bitwise XOR tricks (single number family, XOR of 0..n, prefix XOR) — 10/03, 10/04
34. Matrix traversal (spiral order, rotate in place) — 02/05
35. String matching: KMP prefix function and Rabin-Karp rolling hash — 02/05
36. Monotonic queue (sliding window maximum) — 03/04
37. Multi-source BFS — 08/01
38. 0-1 BFS with a deque — 08/06
39. Topological sort with Kahn's algorithm — 08/02
40. Bipartite check / odd cycles — 08/06
41. Reservoir sampling and Fisher-Yates shuffle — 10/04

Senior
14. Master theorem stated formally (ε gap, regularity, extended case 2, gaps) — 01/03
15. Prim's MST implementation and Prim vs Kruskal vs O(V²) dense Prim — 08/05
16. A* with admissible vs consistent heuristics — 08/05
17. Fenwick tree (binary indexed tree) — 06/05
18. Segment tree and lazy propagation — 06/05
19. Binary lifting for k-th ancestor and LCA — 06/05
20. Strongly connected components (Kosaraju; Tarjan and condensation DAG at concept level) — 08/06

Hands-on
9. Implement a Fenwick tree and count-smaller-after-self — 06/05
10. Implement a segment tree — 06/05
11. Implement A* on a grid — 08/05
12. Implement Prim's MST — 08/05
13. Implement KMP search — 02/05
