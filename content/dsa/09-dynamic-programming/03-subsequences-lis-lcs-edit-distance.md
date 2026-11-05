---
title: "Sequence DP: LIS, LCS and edit distance"
description: Longest increasing subsequence in O(n²) and O(n log n) patience sorting, longest common subsequence, and Levenshtein edit distance with reconstruction.
minutes: 17
objectives:
  - Solve LIS in O(n²) DP and O(n log n) with tails and binary search
  - Build the LCS table and recover the subsequence
  - Compute edit distance and explain its three transitions
---

## Explain it like I'm 10

These DP problems compare sequences. Longest increasing subsequence finds the longest rising run, allowing gaps. Longest common subsequence finds the longest shared run of two strings. Edit distance counts the fewest changes to turn one word into another.

**Picture it:** LIS: from a line of children of mixed heights, pick as many as possible, keeping their order, so each is taller than the last. Edit distance: the fewest single-letter changes (insert, delete or replace) to turn "cat" into "cut".

**Tiny example:** LIS of [3, 1, 4, 2, 5] has length 3, for example 1, 4, 5 or 1, 2, 5. LCS of "abcde" and "ace" is "ace", length 3. Edit distance from "cat" to "cut" is 1: replace a with u.

A faster LIS method keeps piles like the card game patience and uses binary search, giving n log n.

**Words to know:**
- **Subsequence**: items in order, gaps allowed.
- **LIS**: longest increasing subsequence.
- **LCS**: longest common subsequence.
- **Edit distance / Levenshtein**: minimum inserts, deletes and replaces.
- **Patience sorting**: the pile trick for fast LIS.
- **Reconstruction**: tracing back through the table to get the actual answer.

## Longest increasing subsequence

**O(n²) DP.** `dp[i]` is the length of the LIS ending at i, so `dp[i] = 1 + max(dp[j])` over j < i with a[j] < a[i].

**O(n log n) patience sorting.** Keep `tails[k]`, the smallest possible tail of an increasing subsequence of length k + 1. For each x, binary search the first tail ≥ x and replace it, or append if there is none. `tails` stays sorted, and its length is the LIS length. The array itself is **not** necessarily a real subsequence.

```text
 a = 10 9 2 5 3 7 101 18
 x=10 [10]  x=9 [9]  x=2 [2]  x=5 [2,5]  x=3 [2,3]  x=7 [2,3,7]  x=101 [2,3,7,101]  x=18 [2,3,7,18]
 LIS length 4
```

```js run
function lisLen(a) {
  const tails = [];
  for (const x of a) {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (tails[m] < x) lo = m + 1; else hi = m; }
    tails[lo] = x;
  }
  return tails.length;
}
console.log(lisLen([10, 9, 2, 5, 3, 7, 101, 18]), lisLen([0, 1, 0, 3, 2, 3]), lisLen([7, 7, 7]), lisLen([]));
```

Front-end tie-in: Vue 3's keyed-children diff computes an LIS of the new positions to minimise DOM moves (module 11).

## Exercise: LIS with the actual sequence

Return the LIS itself using the O(n²) DP with a `prev` pointer array. Take the first index achieving the max length, and on ties keep the earliest j. Then backtrack.

```js exercise id=dsa-lis-sequence
function lis(a) {
  return [];
}
console.log(JSON.stringify(lis([10, 9, 2, 5, 3, 7, 101, 18])));
console.log(JSON.stringify(lis([0, 1, 0, 3, 2, 3])));
console.log(JSON.stringify(lis([5, 4, 3])));
console.log(JSON.stringify(lis([])));
```

```text expect id=dsa-lis-sequence
[2,5,7,101]
[0,1,2,3]
[5]
[]
```

```js solution id=dsa-lis-sequence
function lis(a) {
  if (!a.length) return [];
  const dp = new Array(a.length).fill(1), prev = new Array(a.length).fill(-1);
  let best = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < i; j++) if (a[j] < a[i] && dp[j] + 1 > dp[i]) { dp[i] = dp[j] + 1; prev[i] = j; }
    if (dp[i] > dp[best]) best = i;
  }
  const out = [];
  for (let i = best; i !== -1; i = prev[i]) out.push(a[i]);
  return out.reverse();
}
console.log(JSON.stringify(lis([10, 9, 2, 5, 3, 7, 101, 18])));
console.log(JSON.stringify(lis([0, 1, 0, 3, 2, 3])));
console.log(JSON.stringify(lis([5, 4, 3])));
console.log(JSON.stringify(lis([])));
```

## Longest common subsequence

`dp[i][j]` is the LCS of `a[0..i)` and `b[0..j)`.

- If `a[i-1] === b[j-1]`: `dp[i][j] = dp[i-1][j-1] + 1`.
- Otherwise: `dp[i][j] = max(dp[i-1][j], dp[i][j-1])`.

O(m·n) time and space. The length alone needs only O(min(m, n)) space with two rows. `diff` tools build on LCS; Myers' algorithm, used by git diff, is O((m+n)·D).

## Exercise: LCS length and string

Return `[length, oneLCS]`. When backtracking on a tie, prefer moving up (`i--`).

```js exercise id=dsa-lcs
function lcs(a, b) {
  return [0, ""];
}
console.log(JSON.stringify(lcs("abcde", "ace")));
console.log(JSON.stringify(lcs("abc", "def")));
console.log(JSON.stringify(lcs("AGGTAB", "GXTXAYB")));
console.log(JSON.stringify(lcs("", "x")));
```

```text expect id=dsa-lcs
[3,"ace"]
[0,""]
[4,"GTAB"]
[0,""]
```

```js solution id=dsa-lcs
function lcs(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  let i = m, j = n, s = "";
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) { s = a[i - 1] + s; i--; j--; }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return [dp[m][n], s];
}
console.log(JSON.stringify(lcs("abcde", "ace")));
console.log(JSON.stringify(lcs("abc", "def")));
console.log(JSON.stringify(lcs("AGGTAB", "GXTXAYB")));
console.log(JSON.stringify(lcs("", "x")));
```

## Edit distance (Levenshtein)

`dp[i][j]` is the minimum number of operations to turn `a[0..i)` into `b[0..j)`.

- Base cases: `dp[i][0] = i` (delete everything) and `dp[0][j] = j` (insert everything).
- If the characters match: `dp[i-1][j-1]`.
- Otherwise: `1 + min(dp[i-1][j]` (delete), `dp[i][j-1]` (insert), `dp[i-1][j-1]` (replace)`)`.

O(m·n) time. Uses include spell-check suggestions, fuzzy search (fuse.js uses Bitap), and DNA alignment.

## Exercise: edit distance with O(n) space

Use two rows (or one row plus a saved diagonal).

```js exercise id=dsa-edit-distance
function minDistance(a, b) {
  return 0;
}
for (const [a, b] of [["horse", "ros"], ["intention", "execution"], ["", "abc"], ["same", "same"], ["kitten", "sitting"]]) console.log(a || '""', b, minDistance(a, b));
```

```text expect id=dsa-edit-distance
horse ros 3
intention execution 5
"" abc 3
same same 0
kitten sitting 3
```

```js solution id=dsa-edit-distance
function minDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    prev = cur;
  }
  return prev[b.length];
}
for (const [a, b] of [["horse", "ros"], ["intention", "execution"], ["", "abc"], ["same", "same"], ["kitten", "sitting"]]) console.log(a || '""', b, minDistance(a, b));
```

## Interview check

**Q: Why is the patience-sorting `tails` array not the LIS itself?**
> Replacing a tail rewrites history. `tails` holds the best tail *per length* from different candidate subsequences. To recover a real LIS, store for each element the index of its predecessor (the tail before its insertion point) and backtrack.

**Q: LIS: strictly increasing vs non-decreasing in the O(n log n) version?**
> For strictly increasing, find the first tail ≥ x (lower_bound). For non-decreasing, find the first tail > x (upper_bound).

**Q: Relationship between LCS and edit distance?**
> With only insertions and deletions allowed (no replace), the edit distance is m + n − 2·LCS. Levenshtein adds replacement as a single operation, so it is ≤ that.

**Q: How would you make a fuzzy autocomplete fast with edit distance?**
> Don't compute it against the whole dictionary. Prune with a trie DFS that carries one DP row per node and abandons a branch once the row minimum exceeds the threshold. Or use a BK-tree, or n-gram candidate filtering, then compute the exact distance on the survivors.

**Q: What is the complexity of edit distance, and can it be beaten?**
> O(m·n). Under the Strong Exponential Time Hypothesis, no strongly subquadratic algorithm exists (Backurs and Indyk, 2015). Bounded versions (distance ≤ k) run in O(k·n) with a diagonal band.
