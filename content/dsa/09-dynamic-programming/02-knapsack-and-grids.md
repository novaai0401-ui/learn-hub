---
title: Knapsack and grid DP
description: 0/1 knapsack and its 1D reverse-loop optimisation, unbounded knapsack, partition equal subset sum, and 2D grid path DP.
minutes: 16
objectives:
  - Solve 0/1 knapsack with a 2D table and a 1D reverse-iterated array
  - Distinguish 0/1 from unbounded knapsack by the loop direction
  - Apply 2D DP to grid path counting and minimum path sum
---

## Explain it like I'm 10

The knapsack problem asks: with a bag that holds limited weight, which items should you pack to get the most value? Grid DP counts or scores paths across a grid.

**Picture it:** packing a school bag that holds 5 kilograms. Each item has a weight and a "how useful" score. For each item you decide: take it or leave it, and you remember the best score for every bag size so far.

**Tiny example:** items weight 1 value 1, weight 3 value 4, weight 4 value 5; bag 4. Best is the weight-1 plus weight-3 items, value 5, tied with the single weight-4 item. On a 3 by 3 grid moving only right or down, there are 6 paths from corner to corner; each square's count is the square above plus the square to the left.

When squeezing the table to one row for 0/1 knapsack, loop capacity from high to low, so each item is used at most once.

**Words to know:**
- **0/1 knapsack**: each item taken once or not at all.
- **Unbounded knapsack**: items may be taken many times.
- **Capacity**: the bag's weight limit.
- **Partition equal subset sum**: can the numbers be split into two halves with equal sums.
- **Grid DP**: filling a table that matches the grid.
- **Obstacle**: a blocked square with zero paths through it.

## 0/1 knapsack

There are n items with weight wᵢ and value vᵢ, and a capacity W. Each item is used at most once. Maximise the value.

- **State**: `dp[i][c]` is the best value using the first i items with capacity c.
- **Transition**: `dp[i][c] = max(dp[i-1][c], dp[i-1][c-wᵢ] + vᵢ)` when wᵢ ≤ c.
- O(n·W) time. This is **pseudo-polynomial**: it is polynomial in the *value* of W, not in its bit length. Knapsack is NP-hard in general.

```text
 items (w,v): (1,1) (3,4) (4,5) (5,7)   W = 7
 c:      0  1  2  3  4  5  6  7
 i=1     0  1  1  1  1  1  1  1
 i=2     0  1  1  4  5  5  5  5
 i=3     0  1  1  4  5  6  6  9
 i=4     0  1  1  4  5  7  8  9      answer 9 = (3,4)+(4,5)
```

**1D optimisation.** Keep one row and iterate c **downwards**, so that `dp[c - w]` still holds the previous row's value and no item is reused. Iterating **upwards** lets an item be reused, which is exactly the **unbounded** knapsack.

```js run
function knap01(items, W) {
  const dp = new Array(W + 1).fill(0);
  for (const [w, v] of items) for (let c = W; c >= w; c--) dp[c] = Math.max(dp[c], dp[c - w] + v);
  return dp[W];
}
function knapUnbounded(items, W) {
  const dp = new Array(W + 1).fill(0);
  for (const [w, v] of items) for (let c = w; c <= W; c++) dp[c] = Math.max(dp[c], dp[c - w] + v);
  return dp[W];
}
const items = [[1, 1], [3, 4], [4, 5], [5, 7]];
console.log(knap01(items, 7), knapUnbounded(items, 7));
```

## Exercise: partition equal subset sum

Can the array be split into two subsets with equal sums? This is a 0/1 subset-sum to `total / 2` using a boolean 1D array iterated downwards. O(n · sum) time.

```js exercise id=dsa-partition-equal
function canPartition(nums) {
  return false;
}
console.log(canPartition([1, 5, 11, 5]), canPartition([1, 2, 3, 5]), canPartition([2, 2]), canPartition([1]), canPartition([3, 3, 3, 4, 5]));
```

```text expect id=dsa-partition-equal
true false true false true
```

```js solution id=dsa-partition-equal
function canPartition(nums) {
  const total = nums.reduce((s, x) => s + x, 0);
  if (total % 2) return false;
  const T = total / 2, dp = new Array(T + 1).fill(false);
  dp[0] = true;
  for (const x of nums) for (let c = T; c >= x; c--) dp[c] = dp[c] || dp[c - x];
  return dp[T];
}
console.log(canPartition([1, 5, 11, 5]), canPartition([1, 2, 3, 5]), canPartition([2, 2]), canPartition([1]), canPartition([3, 3, 3, 4, 5]));
```

## Exercise: 0/1 knapsack with chosen items

Return `{ best, chosen }`, where `chosen` is the list of item indices. Use the **2D** table so you can backtrack: walking from i = n down, item i−1 was taken if `dp[i][c] !== dp[i-1][c]`.

```js exercise id=dsa-knapsack-items
function knapsack(items, W) {
  return { best: 0, chosen: [] };
}
console.log(JSON.stringify(knapsack([[1, 1], [3, 4], [4, 5], [5, 7]], 7)));
console.log(JSON.stringify(knapsack([[10, 60], [20, 100], [30, 120]], 50)));
console.log(JSON.stringify(knapsack([[5, 10]], 4)));
```

```text expect id=dsa-knapsack-items
{"best":9,"chosen":[1,2]}
{"best":220,"chosen":[1,2]}
{"best":0,"chosen":[]}
```

```js solution id=dsa-knapsack-items
function knapsack(items, W) {
  const n = items.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(W + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    const [w, v] = items[i - 1];
    for (let c = 0; c <= W; c++) {
      dp[i][c] = dp[i - 1][c];
      if (w <= c) dp[i][c] = Math.max(dp[i][c], dp[i - 1][c - w] + v);
    }
  }
  const chosen = [];
  for (let i = n, c = W; i > 0; i--) if (dp[i][c] !== dp[i - 1][c]) { chosen.push(i - 1); c -= items[i - 1][0]; }
  return { best: dp[n][W], chosen: chosen.reverse() };
}
console.log(JSON.stringify(knapsack([[1, 1], [3, 4], [4, 5], [5, 7]], 7)));
console.log(JSON.stringify(knapsack([[10, 60], [20, 100], [30, 120]], 50)));
console.log(JSON.stringify(knapsack([[5, 10]], 4)));
```

## Grid DP

`dp[r][c]` depends on the cells above and to the left. Unique paths is `dp[r][c] = dp[r-1][c] + dp[r][c-1]`, with obstacles set to 0. Minimum path sum is `grid[r][c] + min(up, left)`. Either can be done in O(C) space with one row.

## Exercise: unique paths with obstacles, and minimum path sum

```js exercise id=dsa-grid-dp
function uniquePathsObstacles(g) { return 0; }
function minPathSum(g) { return 0; }
console.log(uniquePathsObstacles([[0, 0, 0], [0, 1, 0], [0, 0, 0]]), uniquePathsObstacles([[0, 1], [0, 0]]), uniquePathsObstacles([[1]]), uniquePathsObstacles(Array.from({ length: 3 }, () => new Array(7).fill(0))));
console.log(minPathSum([[1, 3, 1], [1, 5, 1], [4, 2, 1]]), minPathSum([[1, 2, 3], [4, 5, 6]]), minPathSum([[7]]));
```

```text expect id=dsa-grid-dp
2 1 0 28
7 12 7
```

```js solution id=dsa-grid-dp
function uniquePathsObstacles(g) {
  const C = g[0].length, dp = new Array(C).fill(0);
  dp[0] = g[0][0] === 1 ? 0 : 1;
  for (const row of g) for (let c = 0; c < C; c++) {
    if (row[c] === 1) dp[c] = 0;
    else if (c > 0) dp[c] += dp[c - 1];
  }
  return dp[C - 1];
}
function minPathSum(g) {
  const C = g[0].length, dp = new Array(C).fill(Infinity);
  dp[0] = 0;
  for (const row of g) for (let c = 0; c < C; c++) dp[c] = row[c] + Math.min(dp[c], c > 0 ? dp[c - 1] : Infinity);
  return dp[C - 1];
}
console.log(uniquePathsObstacles([[0, 0, 0], [0, 1, 0], [0, 0, 0]]), uniquePathsObstacles([[0, 1], [0, 0]]), uniquePathsObstacles([[1]]), uniquePathsObstacles(Array.from({ length: 3 }, () => new Array(7).fill(0))));
console.log(minPathSum([[1, 3, 1], [1, 5, 1], [4, 2, 1]]), minPathSum([[1, 2, 3], [4, 5, 6]]), minPathSum([[7]]));
```

## Interview check

**Q: Why iterate capacity downwards in 1D 0/1 knapsack?**
> `dp[c - w]` must still hold the value from *before* this item was considered. Going downwards, smaller capacities are updated after larger ones, so each item counts at most once. Going upwards uses the already-updated value, which allows unlimited copies (unbounded knapsack).

**Q: Is O(n·W) knapsack polynomial?**
> It is pseudo-polynomial. W can be exponential in its bit length (W = 2⁶⁰ needs 60 bits), so for large W the table is infeasible. Knapsack is NP-hard, and for large capacities you would use meet-in-the-middle, branch and bound, or approximation (FPTAS).

**Q: How do you recognise a knapsack in disguise?**
> Look for "choose a subset, subject to a budget or target sum, optimise or check". Examples are partition equal subset, target sum with ±, last stone weight II, and ones and zeros (a 2D capacity).

**Q: Space-optimise grid DP?**
> Keep one row: `dp[c]` holds the value from above before the update, and `dp[c−1]` the value from the left after it. That's O(C) space, and you can transpose so C = min(R, C).

**Q: How many unique paths are there in an empty m×n grid, in closed form?**
> C(m+n−2, m−1): you choose which of the m+n−2 moves go down. Compute it with a multiplicative loop to avoid overflowing factorials, or with BigInt.
