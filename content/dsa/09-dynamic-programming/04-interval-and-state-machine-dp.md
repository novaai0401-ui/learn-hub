---
title: Interval DP and state-machine DP
description: Interval DP over substrings (palindromes, burst balloons, matrix-chain order) and state-machine DP for stock trading with cooldown.
minutes: 16
objectives:
  - Fill interval DP tables by increasing length
  - Solve longest palindromic substring/subsequence and burst balloons
  - Model problems as states with transitions (buy/sell/cooldown)
---

## Explain it like I'm 10

Interval DP solves a problem for every stretch of a sequence, small stretches first. State-machine DP tracks which "mode" you are in at each step, like holding a share or not.

**Picture it:** interval DP: to find the best way to eat a row of sweets, you first solve every pair, then every three in a row, and build up to the whole row. State-machine DP: each day you are in one of a few moods, like "holding", "just sold, must rest", or "free", and each mood has rules for tomorrow.

**Tiny example:** the longest palindrome in "babad" is "bab", found by expanding around each centre. Stock prices [1, 2, 3, 0, 2] with a one-day rest after selling: buy 1, sell 2, rest, buy 0, sell 2, total profit 3.

**Words to know:**
- **Interval DP**: DP over ranges i to j.
- **Palindrome**: reads the same both ways.
- **Expand around centre**: grow outward from each middle point.
- **Burst balloons**: choose the order to pop balloons for maximum coins, solved by picking the last one popped in each range.
- **Matrix-chain order**: choosing the best order to multiply matrices.
- **State machine**: a set of states with allowed moves between them.
- **Cooldown**: a forced rest day after selling.

## Interval DP

The state is a range `[i, j]`, and the answer for a range is built from smaller ranges inside it. **Fill in increasing order of length**, or with i descending and j ascending, so the sub-ranges are ready when needed. Typical cost: O(n²) states × O(n) split points = **O(n³)**.

```text
 for len in 1..n:
   for i in 0..n-len:
     j = i + len - 1
     dp[i][j] = combine(dp[i][k], dp[k+1][j]) for k in i..j-1   (or shrink from ends)
```

**Longest palindromic subsequence.** If `s[i] === s[j]`, then `dp[i][j] = dp[i+1][j-1] + 2`. Otherwise it is `max(dp[i+1][j], dp[i][j-1])`. O(n²). It equals LCS(s, reverse(s)).

```js run
function lps(s) {
  const n = s.length; if (!n) return 0;
  const dp = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    dp[i][i] = 1;
    for (let j = i + 1; j < n; j++) dp[i][j] = s[i] === s[j] ? dp[i + 1][j - 1] + 2 : Math.max(dp[i + 1][j], dp[i][j - 1]);
  }
  return dp[0][n - 1];
}
console.log(lps("bbbab"), lps("cbbd"), lps("a"), lps("character"));
```

## Exercise: longest palindromic substring (expand around centre)

There are 2n − 1 centres, each a character or the gap between two characters. Expand while the ends match. That's O(n²) time and O(1) space, simpler than the O(n²)-space table. (Manacher's algorithm does it in O(n).) Return the first longest one found when scanning the centres left to right.

```js exercise id=dsa-longest-palindrome
function longestPalindrome(s) {
  return "";
}
for (const s of ["babad", "cbbd", "a", "forgeeksskeegfor", "abacdfgdcaba"]) console.log(s, longestPalindrome(s));
```

```text expect id=dsa-longest-palindrome
babad bab
cbbd bb
a a
forgeeksskeegfor geeksskeeg
abacdfgdcaba aba
```

```js solution id=dsa-longest-palindrome
function longestPalindrome(s) {
  let start = 0, len = s.length ? 1 : 0;
  const expand = (l, r) => {
    while (l >= 0 && r < s.length && s[l] === s[r]) { l--; r++; }
    if (r - l - 1 > len) { len = r - l - 1; start = l + 1; }
  };
  for (let i = 0; i < s.length; i++) { expand(i, i); expand(i, i + 1); }
  return s.slice(start, start + len);
}
for (const s of ["babad", "cbbd", "a", "forgeeksskeegfor", "abacdfgdcaba"]) console.log(s, longestPalindrome(s));
```

## Exercise: burst balloons

Burst all balloons. Bursting i earns `nums[left] * nums[i] * nums[right]`, where left and right are the current neighbours. The trick is to pick the **last** balloon k to burst in the open interval (i, j). Its neighbours at that moment are i and j themselves, so `dp[i][j] = max over k of dp[i][k] + dp[k][j] + v[i]*v[k]*v[j]`. Pad with 1s at both ends. O(n³).

```js exercise id=dsa-burst-balloons
function maxCoins(nums) {
  return 0;
}
console.log(maxCoins([3, 1, 5, 8]), maxCoins([1, 5]), maxCoins([]), maxCoins([7]));
```

```text expect id=dsa-burst-balloons
167 10 0 7
```

```js solution id=dsa-burst-balloons
function maxCoins(nums) {
  const v = [1, ...nums, 1], n = v.length;
  const dp = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let len = 2; len < n; len++)
    for (let i = 0; i + len < n; i++) {
      const j = i + len;
      for (let k = i + 1; k < j; k++) dp[i][j] = Math.max(dp[i][j], dp[i][k] + dp[k][j] + v[i] * v[k] * v[j]);
    }
  return dp[0][n - 1];
}
console.log(maxCoins([3, 1, 5, 8]), maxCoins([1, 5]), maxCoins([]), maxCoins([7]));
```

## State-machine DP

Some problems are best modelled as a small automaton per day. For stock trading with a cooldown:

```text
          buy                 sell
  [rest] ------> [hold] ------------> [cool]
    ^  \__/        \__/                 |
    |  rest        keep                 |
    +-----------------------------------+  (cooldown ends next day)
```

- `hold = max(hold, rest − price)`
- `cool = hold_prev + price`
- `rest = max(rest, cool_prev)`

O(n) time, O(1) space.

## Exercise: stock with cooldown, and stock with at most 2 transactions

1. `maxProfitCooldown(prices)` uses the machine above.
2. `maxProfitTwo(prices)` uses four states `b1, s1, b2, s2`, updated in order: `b1 = max(b1, −p)`, `s1 = max(s1, b1 + p)`, `b2 = max(b2, s1 − p)`, `s2 = max(s2, b2 + p)`.

```js exercise id=dsa-stock-states
function maxProfitCooldown(prices) { return 0; }
function maxProfitTwo(prices) { return 0; }
console.log(maxProfitCooldown([1, 2, 3, 0, 2]), maxProfitCooldown([1]), maxProfitCooldown([6, 1, 6, 4, 3, 0, 2]));
console.log(maxProfitTwo([3, 3, 5, 0, 0, 3, 1, 4]), maxProfitTwo([1, 2, 3, 4, 5]), maxProfitTwo([7, 6, 4, 3, 1]));
```

```text expect id=dsa-stock-states
3 0 7
6 4 0
```

```js solution id=dsa-stock-states
function maxProfitCooldown(prices) {
  let hold = -Infinity, cool = 0, rest = 0;
  for (const p of prices) {
    const prevCool = cool;
    cool = hold + p;
    hold = Math.max(hold, rest - p);
    rest = Math.max(rest, prevCool);
  }
  return Math.max(cool, rest);
}
function maxProfitTwo(prices) {
  let b1 = -Infinity, s1 = 0, b2 = -Infinity, s2 = 0;
  for (const p of prices) {
    b1 = Math.max(b1, -p);
    s1 = Math.max(s1, b1 + p);
    b2 = Math.max(b2, s1 - p);
    s2 = Math.max(s2, b2 + p);
  }
  return s2;
}
console.log(maxProfitCooldown([1, 2, 3, 0, 2]), maxProfitCooldown([1]), maxProfitCooldown([6, 1, 6, 4, 3, 0, 2]));
console.log(maxProfitTwo([3, 3, 5, 0, 0, 3, 1, 4]), maxProfitTwo([1, 2, 3, 4, 5]), maxProfitTwo([7, 6, 4, 3, 1]));
```

## Interview check

**Q: Why choose the *last* balloon to burst instead of the first?**
> If k is burst first, its neighbours change, and the two sides depend on each other. If k is burst last in (i, j), everything inside (i, k) and (k, j) is already gone, both sides are independent, and k's neighbours are exactly i and j.

**Q: In what order must an interval DP table be filled?**
> By increasing interval length, or with i from n−1 down to 0 and j from i up. Every sub-interval (i+1..j, i..j−1, i..k) must be computed before [i, j].

**Q: What is matrix-chain multiplication?**
> The classic interval DP: `dp[i][j] = min over k of dp[i][k] + dp[k+1][j] + rows[i]·cols[k]·cols[j]`. O(n³). It decides parenthesisation, and the same shape appears in optimal BST construction and SQL join ordering.

**Q: How do you generalise stock trading to k transactions?**
> Keep arrays `buy[t]` and `sell[t]` for t = 1..k, updated per day. O(n·k). If k ≥ n/2, it's effectively unlimited: sum every positive day-to-day difference, O(n).

**Q: Expand-around-centre vs the DP table for palindromic substrings?**
> Both are O(n²) time. Expansion uses O(1) space and has a smaller constant. The DP table uses O(n²) space but answers "is s[i..j] a palindrome?" for all pairs in O(1) afterwards, which is useful for palindrome partitioning.
