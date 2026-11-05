---
title: "Backtracking: subsets, permutations, combinations"
description: The choose/explore/unchoose template, handling duplicates, and counting the output-sensitive complexity.
minutes: 15
objectives:
  - Apply the choose, explore, unchoose template
  - Generate subsets, permutations and combinations with and without duplicates
  - State complexity in terms of output size (n·2ⁿ, n·n!)
---

## Explain it like I'm 10

Backtracking is a way to list every possibility by making one choice, exploring everything that follows, then undoing that choice and trying the next.

**Picture it:** getting dressed with 2 hats and 2 scarves. Pick hat 1, then try scarf 1, write it down, take the scarf off, try scarf 2, write it down, take it off. Then take hat 1 off and try hat 2. Choose, explore, unchoose.

**Tiny example:** subsets of [1, 2]: [], [1], [2], [1, 2], which is 4, or 2 to the power 2. Orderings of [1, 2, 3]: 6, which is 3 times 2 times 1. If the list has a repeated number like [1, 1, 2], you sort it and skip a repeat at the same decision level so you do not list the same thing twice.

**Words to know:**
- **Backtracking**: trying options and undoing them to try others.
- **Subset**: any selection of items, order ignored.
- **Permutation**: an ordering of items.
- **Combination**: a selection of exactly k items, order ignored.
- **n choose k**: the number of ways to pick k from n.
- **Output-sensitive complexity**: cost that depends on how many answers there are.

## The template

Backtracking is DFS over a **decision tree**. At each node you make a choice, recurse, then undo the choice so that sibling branches start from a clean state.

```text
 function backtrack(state):
     if state is a complete answer: record a COPY; return
     for choice in candidates(state):
         if not valid(choice): continue      <- pruning
         apply(choice)
         backtrack(state)
         undo(choice)
```

The bug everyone makes is pushing `path` instead of `[...path]`. Every recorded answer then aliases the same array, which ends up empty.

```js run
function subsets(nums) {
  const out = [], path = [];
  (function dfs(i) {
    if (i === nums.length) { out.push([...path]); return; }
    dfs(i + 1);                 // exclude nums[i]
    path.push(nums[i]); dfs(i + 1); path.pop(); // include it
  })(0);
  return out;
}
console.log(JSON.stringify(subsets([1, 2, 3])));
```

**Complexity.** There are 2ⁿ subsets, and each copy costs O(n), so O(n·2ⁿ) time. The recursion depth is O(n), besides the output.

## Duplicates

With duplicate input values (`[1, 2, 2]`), **sort first**. Then, at the same recursion level, skip a candidate equal to the previous candidate: `if (j > start && a[j] === a[j-1]) continue`. The same rule de-duplicates permutations when combined with a `used[]` array: skip when `a[j] === a[j-1] && !used[j-1]`.

## Exercise: permutations

Return all permutations of distinct numbers, in the order produced by trying the candidates left to right. Use a `used` boolean array. O(n·n!) time.

```js exercise id=dsa-permutations
function permute(nums) {
  return [];
}
console.log(JSON.stringify(permute([1, 2, 3])));
console.log(JSON.stringify(permute([0, 1])));
console.log(permute([1, 2, 3, 4, 5]).length);
```

```text expect id=dsa-permutations
[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]
[[0,1],[1,0]]
120
```

```js solution id=dsa-permutations
function permute(nums) {
  const out = [], path = [], used = new Array(nums.length).fill(false);
  (function dfs() {
    if (path.length === nums.length) { out.push([...path]); return; }
    for (let i = 0; i < nums.length; i++) {
      if (used[i]) continue;
      used[i] = true; path.push(nums[i]);
      dfs();
      path.pop(); used[i] = false;
    }
  })();
  return out;
}
console.log(JSON.stringify(permute([1, 2, 3])));
console.log(JSON.stringify(permute([0, 1])));
console.log(permute([1, 2, 3, 4, 5]).length);
```

## Exercise: subsets with duplicates

Return the unique subsets of `nums`, which may contain duplicates. Sort first, use the start-index form (record at every node), and skip equal siblings.

```js exercise id=dsa-subsets-dup
function subsetsWithDup(nums) {
  return [];
}
console.log(JSON.stringify(subsetsWithDup([1, 2, 2])));
console.log(JSON.stringify(subsetsWithDup([0])));
console.log(subsetsWithDup([4, 4, 4, 1, 4]).length);
```

```text expect id=dsa-subsets-dup
[[],[1],[1,2],[1,2,2],[2],[2,2]]
[[],[0]]
10
```

```js solution id=dsa-subsets-dup
function subsetsWithDup(nums) {
  const a = [...nums].sort((x, y) => x - y), out = [], path = [];
  (function dfs(start) {
    out.push([...path]);
    for (let j = start; j < a.length; j++) {
      if (j > start && a[j] === a[j - 1]) continue;
      path.push(a[j]); dfs(j + 1); path.pop();
    }
  })(0);
  return out;
}
console.log(JSON.stringify(subsetsWithDup([1, 2, 2])));
console.log(JSON.stringify(subsetsWithDup([0])));
console.log(subsetsWithDup([4, 4, 4, 1, 4]).length);
```

## Exercise: combinations n choose k

Return all k-sized combinations of 1..n in lexicographic order. Prune: stop the loop when there aren't enough numbers left (`j <= n - (k - path.length) + 1`).

```js exercise id=dsa-combinations
function combine(n, k) {
  return [];
}
console.log(JSON.stringify(combine(4, 2)));
console.log(JSON.stringify(combine(3, 3)));
console.log(combine(10, 3).length);
```

```text expect id=dsa-combinations
[[1,2],[1,3],[1,4],[2,3],[2,4],[3,4]]
[[1,2,3]]
120
```

```js solution id=dsa-combinations
function combine(n, k) {
  const out = [], path = [];
  (function dfs(start) {
    if (path.length === k) { out.push([...path]); return; }
    for (let j = start; j <= n - (k - path.length) + 1; j++) {
      path.push(j); dfs(j + 1); path.pop();
    }
  })(1);
  return out;
}
console.log(JSON.stringify(combine(4, 2)));
console.log(JSON.stringify(combine(3, 3)));
console.log(combine(10, 3).length);
```

## Interview check

**Q: Why push a copy of `path`?**
> `path` is one mutable array shared by every branch. Pushing the reference stores the same array repeatedly, and after all the pops it is empty. Copy with `[...path]` or `path.slice()`.

**Q: Complexity of generating permutations?**
> n! leaves, each copied in O(n), so O(n·n!) time. The recursion stack and `used` array take O(n) besides the output. Output size bounds the time from below, so you cannot do better.

**Q: How do you de-duplicate permutations of `[1, 1, 2]`?**
> Sort, then skip index j if `a[j] === a[j-1]` and `used[j-1]` is false. That means the identical earlier value was not chosen at this level, so choosing j would just repeat that branch.

**Q: Subsets via bitmask instead of recursion?**
> For mask from 0 to 2ⁿ − 1, include `nums[i]` when `mask & (1 << i)` is set. It is iterative and simple, but limited to n ≤ 30 with 32-bit JavaScript bitwise operators. Use `BigInt` or arithmetic beyond that.

**Q: What does pruning buy you?**
> It cuts subtrees that cannot lead to valid answers (a remaining sum below 0, not enough items left). Worst-case big-O often stays exponential, but real running time drops by orders of magnitude.
