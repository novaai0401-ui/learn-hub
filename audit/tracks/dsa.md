# DSA track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/dsa.md` (29 core + 12 added = 41, 13 senior + 7 added = 20, 20 top questions, 8 hands-on + 5 added = 13).

## Final scores

| Area | Round 1 (strengthened checklist) | Round 2 (final) |
|---|---|---|
| Core (41) | 34 Covered, 3 Partial, 4 Missing = 82.9% | 41 Covered = **100%** |
| Senior (20) | 13 Covered, 6 Partial, 1 Missing = 65.0% | 20 Covered = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (13) | 8 Covered, 0 Partial, 5 Missing = 61.5% | 13 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was core 29/29, senior 13/13, top-20 20/20 and hands-on 8/8. The author's own weak spots (Prim and A* without code, Fenwick/segment trees and binary lifting only in Q&A, master theorem as intuition) were real and are graded Partial in round 1.

Final verify line: `48 lessons, 110 exercises, 110 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (was 42 lessons, 93 exercises).

## New lessons and edits

| File | Adds | Exercises |
|---|---|---|
| 02/05 string-matching-and-matrix-traversal | KMP prefix function, Rabin-Karp, spiral, rotate | dsa-kmp, dsa-rabin-karp, dsa-matrix-traversal |
| 05/05 cyclic-sort-and-modified-binary-search | cyclic sort, peak, 2D matrix, exponential search, circular ceiling | dsa-cyclic-sort, dsa-modified-binary-search |
| 06/05 range-queries-and-binary-lifting | Fenwick, iterative segment tree, lazy propagation, binary lifting | dsa-fenwick, dsa-segment-tree, dsa-binary-lifting |
| 08/05 prim-and-a-star | heap Prim, O(V²) Prim, A*, admissible vs consistent | dsa-prim, dsa-astar |
| 08/06 graph-patterns-0-1-bfs-bipartite-scc | 0-1 BFS, bipartite, Kosaraju, Tarjan and condensation (concept) | dsa-zero-one-bfs, dsa-bipartite, dsa-scc |
| 10/04 reservoir-sampling-shuffling-and-xor-ranges | Algorithm R, Fisher-Yates, bias demo, XOR 0..n, prefix XOR | dsa-reservoir, dsa-fisher-yates, dsa-xor-ranges |
| 01/03 (edit) | formal master theorem, ε gap, regularity, extended case 2, gaps, Akra-Bazzi pointer | dsa-master-theorem |

Each new lesson has at least one `run` cell, 2–3 checked exercises and a 5-question Interview check. Randomised exercises inject a scripted or seeded random source so output is deterministic. Module descriptions for 02, 05, 06, 08 and 10, and the 01/01 pattern map, were updated.

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Big-O | Covered | 01/02 "The notation", "Growth classes" |
| 2 | Amortized | Covered | 01/03 "Amortized cost", two-stack queue exercise |
| 3 | Recurrences, master theorem | Covered | 01/03 "Recurrences", "Master theorem, stated precisely" |
| 4 | Two pointers | Covered | 02/01 |
| 5 | Sliding window | Covered | 02/02 |
| 6 | Prefix sums + map | Covered | 02/03 |
| 7 | Hashing | Covered | 02/04 |
| 8 | List reversal, dummy, merge | Covered | 03/01 |
| 9 | Fast/slow | Covered | 03/02 Floyd derivation |
| 10 | Stacks, monotonic stack | Covered | 03/03 |
| 11 | Queues, deque, window max | Covered | 03/04 |
| 12 | Recursion | Covered | 04/01 |
| 13 | Backtracking | Covered | 04/02, 04/03 |
| 14 | Sorting, JS sort | Covered | 05/01, 05/02 |
| 15 | Binary search, rotated | Covered | 05/03 |
| 16 | Search on answer | Covered | 05/04 |
| 17 | Tree traversals | Covered | 06/01 |
| 18 | BST | Covered | 06/02 |
| 19 | LCA, diameter | Covered | 06/03, 06/01 |
| 20 | Serialization | Covered | 06/04 |
| 21 | Heaps, top-K, merge K, median | Covered | 07/01, 07/02 |
| 22 | Trie | Covered | 07/03 |
| 23 | BFS/DFS, grids | Covered | 08/01 |
| 24 | Topo sort, cycles | Covered | 08/02 |
| 25 | Dijkstra | Covered | 08/03 |
| 26 | DSU, Kruskal | Covered | 08/04 |
| 27 | DP family | Covered | 09/01–09/04 |
| 28 | Greedy, intervals | Covered | 10/01, 10/02 |
| 29 | Bits | Covered | 10/03 |
| 30 | Cyclic sort (added) | Covered (R1 Missing: no mention anywhere) | 05/05 "Cyclic sort", dsa-cyclic-sort |
| 31 | K-way merge (added) | Covered | 07/02 merge-K exercise, 05/01 external sort Q&A |
| 32 | Modified binary search (added) | Covered (R1 Partial: rotated and bounds only) | 05/03, 05/05 "Modified binary search" table and exercise |
| 33 | XOR tricks (added) | Covered | 10/03 single-number exercise, 10/04 "XOR range tricks" |
| 34 | Spiral / rotate (added) | Covered (R1 Missing) | 02/05 "Matrix traversal", dsa-matrix-traversal |
| 35 | KMP / Rabin-Karp (added) | Covered (R1 Partial: one KMP mention in a 06/04 answer) | 02/05 KMP and Rabin-Karp sections, 2 exercises |
| 36 | Monotonic queue (added) | Covered | 03/04 "Deque and the monotonic deque", dsa-sliding-max |
| 37 | Multi-source BFS (added) | Covered | 08/01 rotting oranges; 08/06 pattern table and Q&A |
| 38 | 0-1 BFS (added) | Covered (R1 Partial: Q&A one-liners in 03/04, 08/01, 08/03) | 08/06 "0-1 BFS", dsa-zero-one-bfs |
| 39 | Kahn's algorithm (added) | Covered | 08/02 "Kahn's algorithm", run cell, dsa-build-order |
| 40 | Bipartite (added) | Covered (R1 Missing) | 08/06 "Bipartite graphs", dsa-bipartite |
| 41 | Reservoir sampling (added) | Covered (R1 Missing) | 10/04, dsa-reservoir, dsa-fisher-yates |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | State structure and complexity first | Covered | 12/01 |
| 2 | JS engine realities | Covered | 05/02 "JavaScript facts", 10/03 |
| 3 | Recursion depth | Covered | 04/01 |
| 4 | Quickselect | Covered | 05/01 |
| 5 | Top-K trade-offs | Covered | 07/02 table |
| 6 | Dijkstra negatives, Bellman-Ford | Covered | 08/03 |
| 7 | DSU α(n) | Covered | 08/04 |
| 8 | DP state/space | Covered | 09/01, 09/02 |
| 9 | LIS n log n | Covered | 09/03 |
| 10 | LRU | Covered | 11/02 |
| 11 | VDOM diff | Covered | 11/03 |
| 12 | Debounce/throttle | Covered | 11/01 |
| 13 | Hash flooding | Covered | 02/04 |
| 14 | Formal master theorem (added) | Covered (R1 Partial: case table without ε or regularity) | 01/03 "stated precisely", dsa-master-theorem |
| 15 | Prim (added) | Covered (R1 Partial: two sentences, no code) | 08/05 "Prim's algorithm", dsa-prim, O(V²) run cell |
| 16 | A* (added) | Covered (R1 Partial: one table row and one answer) | 08/05 "A* search", dsa-astar |
| 17 | Fenwick (added) | Covered (R1 Partial: Q&A in 02/03) | 06/05, dsa-fenwick |
| 18 | Segment tree, lazy (added) | Covered (R1 Partial: Q&A only) | 06/05 "Segment tree", dsa-segment-tree |
| 19 | Binary lifting (added) | Covered (R1 Partial: one paragraph in 06/03) | 06/05 "Binary lifting", dsa-binary-lifting |
| 20 | SCC (added) | Covered (R1 Missing: only a grep false-positive) | 08/06 "Strongly connected components", dsa-scc |

Top-20: all 20 Covered at the locations listed in the checklist. Each was read and is an implemented exercise or run cell (Two Sum 02/04, longest substring 02/02, valid parentheses 03/03 run cell, merge/reverse list 03/01, cycle 03/02 run cell, stock 10/01 run cell, product except self 02/03, 3Sum and container 02/01, rotated search 05/03, top-K frequent, merge K and median 07/02, trie 07/03, islands 08/01, course schedule 08/02, coin change and stairs 09/01, LIS/LCS 09/03, merge intervals 10/02 run cell, LRU 11/02).

Hands-on: 1–8 Covered at the author's locations. 9–13 (Fenwick, segment tree, A*, Prim, KMP) were Missing in R1 and are now Covered by the exercises listed above.

## Fact corrections

1. 08/04: "Prim … Prefer it for dense graphs with an adjacency list" was wrong. The heap version suits sparse adjacency lists. Dense graphs favour the O(V²) array Prim over an adjacency matrix. Fixed, and the new 08/05 shows both.
2. 11/02: "`reselect`'s `lruMemoize` in v5" was accurate but misleading, because v5's default is `weakMapMemoize`. It now says that `lruMemoize` is the renamed `defaultMemoize` and that `weakMapMemoize` is the default.
3. 12/03 run cell label: "<- second should be 1" pointed at the wrong value. The output is `6 2 2`, and the **last** value is the one the leaked memo corrupts. The label is fixed.
4. 01/01: "about 15 patterns" was understated against the strengthened list. It now says about 20 to 25, and the pattern map lists the new topics.

Verified correct with no change: `Array.prototype.sort` stable since ES2019; V8 TimSort since v7.0 (Chrome 70, Node 11); proper tail calls only in JavaScriptCore; `toSorted` in ES2023; reselect v5 has `lruMemoize`; Java 8 HashMap treeifies chains; tree edit distance O(n³) (Demaine et al. 2007); edit distance SETH bound (Backurs and Indyk 2015).

## Expected outputs checked by hand (30)

Derived from first principles, not by running the author's solution: dsa-count-pairs, dsa-fib-calls (2F(n+1)−1 and 2n−1), dsa-two-stack-queue (6 moves), dsa-three-sum, dsa-container-water, dsa-subarray-sum-k, dsa-min-window, dsa-longest-consecutive, dsa-two-sum, dsa-largest-rectangle, dsa-hanoi, dsa-subsets-dup (10), dsa-combinations (120), dsa-n-queens (1/2/10/92/0 and the first boards), dsa-word-search, dsa-merge-sort-inversions, dsa-quickselect, dsa-koko, dsa-split-array, dsa-rotated-search, dsa-running-median, dsa-top-k-frequent, dsa-max-path-sum (48), dsa-bst-delete, dsa-course-schedule (reversed post-order), dsa-cheapest-k-stops, dsa-network-delay, dsa-kruskal, dsa-coin-change, dsa-knapsack-items, dsa-stock-states, dsa-task-scheduler, dsa-count-bits (reverseBits values), dsa-debounce (all three modes traced), dsa-throttle, dsa-lru-ttl, dsa-token-bucket. All matched. No author solution encoded wrong behaviour.

Every expect block in the new exercises was derived by hand before running. One of my own was wrong: dsa-fisher-yates's naive-shuffle distribution. I had recalled the forward-loop variant's counts, but the exercise loops backwards. The enumeration is exhaustive (27 sequences) and the corrected counts still sum to 27 with three orders at 5 and three at 4, as the prose states.

## Run-cell output vs prose (coordinator step)

I extracted every `run` cell (with its lesson's `setup`) and ran it in node with `vm` (script in the session scratchpad: `runcells/run.mjs`). That covered all 48 lessons: 6 new, 1 edited and 41 others. I compared each output with the comments and prose around it: for example the DynArray ratios below 2, `pairSumSorted` → [2,4], `maxSumK` → 9, Fenwick `9 31 19`, the Lomuto diagram, isqrt(2147395599) = 46339, the Dijkstra path 0->2->1->3->4, lps("character") = 5, `-8 >>> 28` = 15, and reservoir frequencies of 0.20.

Mismatches found: 1, the 12/03 label (fact correction 3). The 02/04 cell's blank `get("yak")` is an artefact of my harness's formatter (`undefined` was stringified as empty). A real console prints `undefined`, which the prose does not contradict.

## Checklist additions

These are listed under "## Auditor additions" in `audit/topics/dsa.md`: 12 core (cyclic sort, K-way merge, modified binary search, XOR, matrix traversal, KMP/Rabin-Karp, monotonic queue, multi-source BFS, 0-1 BFS, Kahn, bipartite, reservoir sampling), 7 senior (formal master theorem, Prim, A*, Fenwick, segment tree and lazy propagation, binary lifting, SCC) and 5 hands-on (Fenwick, segment tree, A*, Prim, KMP).
