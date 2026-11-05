---
title: "Dynamic programming: memoization vs tabulation"
description: Recognising overlapping subproblems and optimal substructure, top-down memo vs bottom-up tables, state design, and space optimisation on 1D problems.
minutes: 16
objectives:
  - Identify overlapping subproblems and optimal substructure
  - Convert a recurrence to memoized recursion and to a bottom-up table
  - Reduce O(n) tables to O(1) rolling variables
---

## Explain it like I'm 10

Dynamic programming solves a big problem by solving smaller versions once, saving their answers, and reusing them. It works when the same small questions come up again and again.

**Picture it:** climbing stairs where you can step 1 or 2 at a time. The number of ways to reach step 5 is the ways to reach step 4 plus the ways to reach step 3. Without saving answers, you work out step 3 many times. With a notebook of answers, each step is worked out once.

**Tiny example:** ways for steps 1 to 5: 1, 2, 3, 5, 8. Coin change with coins [1, 2, 5] for 11: the fewest coins is 3 (5 + 5 + 1).

Memoisation starts from the big question and caches as it recurses; tabulation fills a table from the smallest up.

**Words to know:**
- **Dynamic programming (DP)**: reusing answers to overlapping subproblems.
- **Overlapping subproblems**: the same smaller question appears many times.
- **Optimal substructure**: the best answer is built from best answers to parts.
- **Memoisation**: top-down recursion with a cache.
- **Tabulation**: bottom-up table filling.
- **State**: the few values that identify a subproblem.
- **Space optimisation**: keeping only the last few rows or values.

## When DP applies

1. **Optimal substructure**: an optimal answer is built from optimal answers to subproblems.
2. **Overlapping subproblems**: the same subproblems recur, so caching pays off. Without overlap you have plain divide and conquer, as in merge sort.

The recipe:

1. Define the **state**: what does `dp[i]` mean, in words?
2. Write the **transition** (the recurrence).
3. Set the **base cases**.
4. Fix the **evaluation order** (tabulation) or rely on recursion (memo).
5. Return the answer cell, and consider space optimisation.

## Memoization vs tabulation

| | Top-down memo | Bottom-up tabulation |
|---|---|---|
| Style | recursion plus a cache | loops filling a table |
| Computes | only the reachable states | all states |
| Stack | O(depth), so overflow risk | none |
| Space optimisation | hard | easy (rolling arrays) |
| Interview tip | fastest to derive from brute force | cleaner final answer |

```js run
// Climbing stairs: ways(n) = ways(n-1) + ways(n-2)
const memo = new Map();
const waysMemo = (n) => n <= 1 ? 1 : memo.get(n) ?? (memo.set(n, waysMemo(n - 1) + waysMemo(n - 2)), memo.get(n));
function waysTab(n) { const dp = [1, 1]; for (let i = 2; i <= n; i++) dp[i] = dp[i - 1] + dp[i - 2]; return dp[n]; }
function waysO1(n) { let a = 1, b = 1; for (let i = 2; i <= n; i++) [a, b] = [b, a + b]; return b; }
console.log(waysMemo(10), waysTab(10), waysO1(10), waysO1(45));
```

All three are O(n) time. Their space is O(n) for memo and the table, and O(1) for the rolling version.

## Exercise: house robber

You can't rob two adjacent houses. Maximise the loot. Define `dp[i]` as the best loot from houses 0..i, so `dp[i] = max(dp[i-1], dp[i-2] + a[i])`. Use O(1) space.

```js exercise id=dsa-house-robber
function rob(a) {
  return 0;
}
console.log(rob([1, 2, 3, 1]), rob([2, 7, 9, 3, 1]), rob([]), rob([5]), rob([2, 1, 1, 2]));
```

```text expect id=dsa-house-robber
4 12 0 5 4
```

```js solution id=dsa-house-robber
function rob(a) {
  let prev2 = 0, prev1 = 0;
  for (const x of a) [prev2, prev1] = [prev1, Math.max(prev1, prev2 + x)];
  return prev1;
}
console.log(rob([1, 2, 3, 1]), rob([2, 7, 9, 3, 1]), rob([]), rob([5]), rob([2, 1, 1, 2]));
```

## Exercise: coin change (min coins and number of ways)

1. `minCoins(coins, amount)`: `dp[x] = min over c of dp[x-c] + 1`. Return −1 if the amount can't be made.
2. `countWays(coins, amount)` counts **combinations** (order doesn't matter). Loop over the **coins on the outside** and the amounts on the inside. Swapping the loops counts permutations instead.

Both are O(amount · coins) time and O(amount) space.

```js exercise id=dsa-coin-change
function minCoins(coins, amount) { return -1; }
function countWays(coins, amount) { return 0; }
console.log(minCoins([1, 2, 5], 11), minCoins([2], 3), minCoins([1], 0), minCoins([186, 419, 83, 408], 6249));
console.log(countWays([1, 2, 5], 5), countWays([2], 3), countWays([10], 10), countWays([1, 2, 3], 4));
```

```text expect id=dsa-coin-change
3 -1 0 20
4 0 1 4
```

```js solution id=dsa-coin-change
function minCoins(coins, amount) {
  const dp = new Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let x = 1; x <= amount; x++) for (const c of coins) if (c <= x && dp[x - c] + 1 < dp[x]) dp[x] = dp[x - c] + 1;
  return dp[amount] === Infinity ? -1 : dp[amount];
}
function countWays(coins, amount) {
  const dp = new Array(amount + 1).fill(0);
  dp[0] = 1;
  for (const c of coins) for (let x = c; x <= amount; x++) dp[x] += dp[x - c];
  return dp[amount];
}
console.log(minCoins([1, 2, 5], 11), minCoins([2], 3), minCoins([1], 0), minCoins([186, 419, 83, 408], 6249));
console.log(countWays([1, 2, 5], 5), countWays([2], 3), countWays([10], 10), countWays([1, 2, 3], 4));
```

## Exercise: word break

Can `s` be split into dictionary words? Let `dp[i]` mean that the prefix of length i is breakable. Then `dp[i] = some j < i with dp[j] && dict.has(s.slice(j, i))`. That's O(n²) substring checks, each O(n) to hash, so O(n³) worst case. Bound j by the maximum word length to speed it up.

```js exercise id=dsa-word-break
function wordBreak(s, words) {
  return false;
}
console.log(wordBreak("leetcode", ["leet", "code"]));
console.log(wordBreak("applepenapple", ["apple", "pen"]));
console.log(wordBreak("catsandog", ["cats", "dog", "sand", "and", "cat"]));
console.log(wordBreak("", ["a"]));
```

```text expect id=dsa-word-break
true
true
false
true
```

```js solution id=dsa-word-break
function wordBreak(s, words) {
  const dict = new Set(words), maxLen = Math.max(0, ...words.map((w) => w.length));
  const dp = new Array(s.length + 1).fill(false);
  dp[0] = true;
  for (let i = 1; i <= s.length; i++)
    for (let j = Math.max(0, i - maxLen); j < i; j++)
      if (dp[j] && dict.has(s.slice(j, i))) { dp[i] = true; break; }
  return dp[s.length];
}
console.log(wordBreak("leetcode", ["leet", "code"]));
console.log(wordBreak("applepenapple", ["apple", "pen"]));
console.log(wordBreak("catsandog", ["cats", "dog", "sand", "and", "cat"]));
console.log(wordBreak("", ["a"]));
```

## Interview check

**Q: How do you tell DP from greedy?**
> Greedy commits to a locally best choice and never revisits it, which is valid only when an exchange argument proves it safe. DP considers all the choices at each state. Coin change with `[1, 3, 4]` and amount 6 breaks greedy (4+1+1 is 3 coins, while 3+3 is 2), so it needs DP.

**Q: Memo or tabulation in an interview?**
> Start with recursion plus memo, because it falls straight out of the brute force. Then offer tabulation to remove the stack-depth risk and enable rolling-array space optimisation. Mention that memo skips unreachable states, which can help on sparse state spaces.

**Q: In coin change ways, why does loop order matter?**
> Coins on the outside means each combination is built in a fixed coin order, so {1,2} and {2,1} count once. Amounts on the outside lets any coin come last at every step, which counts ordered sequences (permutations).

**Q: What is the time complexity of a DP?**
> The number of states × the work per transition. For coin change that's amount × coins. For word break it's n states × n split points × O(n) substring hashing.

**Q: How do you reconstruct the actual solution, not just its value?**
> Store a parent or choice pointer per state (which coin, which split) and walk back from the answer. Or recompute: from the final state, find any transition whose value matches.
