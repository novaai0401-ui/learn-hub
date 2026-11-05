---
title: Why DSA, and how this track works
description: What coding rounds actually score, the pattern map this track follows, and how to use the runnable cells.
minutes: 10
objectives:
  - Explain what interviewers score in a coding round beyond a correct answer
  - Map the common problem patterns to the modules of this track
  - Run and check JavaScript cells in the browser
---

## Explain it like I'm 10

Data structures are ways of arranging information so certain jobs are quick. Algorithms are step-by-step recipes for solving a problem. Coding interviews test both, and also how clearly you explain your choices.

**Picture it:** a toy room. If toys are in one big heap, finding the red car takes ages. If they are in labelled boxes, it is quick. Choosing the boxes is the data structure; your plan for searching is the algorithm. Most puzzles you will meet are variations of about twenty common plans, so learning those plans is the shortcut.

**Tiny example:** finding the biggest gap between any two of the 5 numbers [3, 9, 1, 7, 5]. Comparing every pair takes 10 checks. Noticing that the biggest gap is just the largest minus the smallest (9 minus 1 is 8) needs only one pass over the 5 numbers.

**Words to know:**
- **Data structure**: a way to store data, like a list, map or tree.
- **Algorithm**: a precise set of steps to solve a problem.
- **Time complexity**: how the number of steps grows as input grows.
- **Space complexity**: how much extra memory grows as input grows.
- **Brute force**: the simplest correct method, usually slow.
- **Pattern**: a reusable problem-solving approach, like "two pointers".

## What this track is

Data structures are ways to lay out data so that specific operations are cheap. Algorithms are step-by-step procedures whose cost you can predict. Coding rounds test both at once. You get a problem, you choose a representation, and you defend its **time and space complexity**.

For a senior or lead candidate the bar is different from a new graduate's. Interviewers expect you to:

- **clarify** constraints before coding (input size, duplicates, empty input, value ranges)
- **state a brute force** and its cost, then improve it with a named pattern
- **write clean, bug-free code** without being steered
- **test** it by hand on edge cases
- **discuss trade-offs** such as memory against speed, readability, or how it behaves at production scale

## Prerequisites

You need comfortable modern JavaScript (`Map`, `Set`, destructuring, classes, closures, arrays). Everything else is built here from scratch, including heaps, tries, union-find and LRU caches. JavaScript's standard library has no heap or balanced tree.

## The pattern map

Most interview questions are variations on about 20 to 25 patterns. The track follows them in order:

```text
 Module                      Patterns / structures
 ------------------------    --------------------------------------------------
 01 Orientation              Big-O, amortized cost, recurrences
 02 Arrays/strings/hashing   two pointers, sliding window, prefix sums, hash map,
                             KMP, Rabin-Karp, spiral/rotate matrix
 03 Lists/stacks/queues      reversal, fast/slow, monotonic stack, deque
 04 Recursion/backtracking   subsets, permutations, pruning
 05 Sorting/binary search    merge/quick/heap/counting, bounds, search on answer,
                             cyclic sort, modified binary search
 06 Trees                    DFS/BFS, BST, LCA, serialization, Fenwick/segment
                             trees, binary lifting
 07 Heaps/tries              top-K, K-way merge, two heaps, prefix tree
 08 Graphs                   BFS/DFS, multi-source BFS, topo sort (Kahn), Dijkstra,
                             union-find, Kruskal/Prim, A*, 0-1 BFS, bipartite, SCC
 09 Dynamic programming      1D/2D, knapsack, LIS, LCS, edit distance, intervals
 10 Greedy/intervals/bits    exchange argument, sweep, XOR tricks, reservoir sampling
 11 Front-end algorithms     debounce/throttle, LRU, virtual-DOM diff
 12 Interview prep           method, rapid-fire, scenarios
```

## How the cells work

Cells marked runnable execute in an isolated Web Worker. There is no DOM, no `import` and no network, and there is a 5-second timeout. `console.log` of an object prints JSON. Exercises compare your output with a hidden expected output, so print exactly what the task says.

```js run
// A taste: the same question, two complexities.
const nums = [3, 9, 1, 7, 5];
// O(n^2): compare every pair
let bestPair = 0;
for (let i = 0; i < nums.length; i++)
  for (let j = i + 1; j < nums.length; j++)
    bestPair = Math.max(bestPair, Math.abs(nums[i] - nums[j]));
// O(n): the max difference is just max - min
const best = Math.max(...nums) - Math.min(...nums);
console.log(bestPair, best);
```

## Exercise: count operations

Interviewers often ask you to *count* work. Fill in `countPairs(n)` so it returns how many times the inner body of a double loop `for i<n, for j>i` runs. Then print it for n = 1, 5 and 100. The closed form is n(n-1)/2, which is O(n²).

```js exercise id=dsa-count-pairs
function countPairs(n) {
  // TODO: return the number of (i, j) with 0 <= i < j < n
  return 0;
}
console.log(countPairs(1), countPairs(5), countPairs(100));
```

```text expect id=dsa-count-pairs
0 10 4950
```

```js solution id=dsa-count-pairs
function countPairs(n) {
  return (n * (n - 1)) / 2;
}
console.log(countPairs(1), countPairs(5), countPairs(100));
```

## Complexity of this lesson's examples

- Pairwise max difference: O(n²) time, O(1) space.
- Max minus min: O(n) time, O(1) extra space. Spreading into `Math.max(...nums)` does put n arguments on the stack, so very large arrays can throw `RangeError`. A loop is safer for millions of items.

## Interview check

**Q: What is a coding interviewer scoring besides correctness?**
> Communication, problem decomposition, the choice of data structure, stated complexity, code quality, and testing. A correct but silent solution scores lower than a well-explained near-solution at most companies.

**Q: Why learn patterns instead of memorising problems?**
> New problems are disguised variants. Recognising "contiguous subarray with a constraint" as a sliding window, or "minimise the maximum" as binary search on the answer, transfers to problems you have never seen.

**Q: JavaScript lacks a built-in heap. What do you do in an interview?**
> Say so, then either implement a small binary heap (about 30 lines, which module 07 covers) or ask whether you may assume a `PriorityQueue` interface. Many interviewers accept the interface if you state its O(log n) costs.

**Q: When is O(n²) acceptable?**
> When n is small and bounded (n ≤ ~10⁴ for simple loops in a 1-second budget), or when the clearer code matters more. Always state the bound you are assuming.

**Q: What does `Math.max(...arr)` risk on huge arrays?**
> Spread passes each element as an argument. Engines cap the argument count (often around 10⁵ to 10⁶), so it can throw `RangeError: Maximum call stack size exceeded`. Use a loop or `reduce`.
