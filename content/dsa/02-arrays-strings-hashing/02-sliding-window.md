---
title: Sliding window
description: Fixed and variable windows, the expand/shrink template, longest substring without repeats and minimum window substring.
minutes: 15
objectives:
  - Apply the fixed-size window to running aggregates
  - Use the variable window template with a validity invariant
  - Explain why the variable window is O(n) despite nested loops
---

## Explain it like I'm 10

A sliding window looks at a stretch of neighbouring items, then slides along, adding one item on the right and dropping one on the left, instead of starting over each time.

**Picture it:** looking at a long train through a window that shows three carriages. As the train moves, one carriage appears on the right and one disappears on the left. You keep a running count of passengers by adding the new carriage and subtracting the old one.

**Tiny example:** numbers [2, 1, 5, 1, 3], window size 3. First sum 2+1+5 = 8. Slide: minus 2, plus 1 gives 7. Slide: minus 1, plus 3 gives 9. Biggest is 9, with only a few additions.

A variable window grows on the right until a rule breaks, then shrinks on the left until it is fine again, like finding the longest stretch of letters with no repeats.

**Words to know:**
- **Window**: a contiguous range of items between two indexes.
- **Fixed window**: always the same length.
- **Variable window**: grows and shrinks to keep a condition true.
- **Expand / shrink**: move the right edge out / the left edge in.
- **Substring**: a contiguous piece of a string.
- **Frequency map**: a count of each character inside the window.

## When to reach for it

Use a sliding window for a **contiguous** subarray or substring with a condition such as "at most k distinct", "no repeats", or "sum ≥ target", where **growing the window makes it less valid and shrinking makes it more valid** (monotonic validity). If negative numbers break that monotonicity (sum ≥ target with negatives), switch to prefix sums.

## Fixed size

Maintain an aggregate. Add the element entering and remove the element leaving.

```js run
function maxSumK(a, k) {
  let sum = 0;
  for (let i = 0; i < k; i++) sum += a[i];
  let best = sum;
  for (let i = k; i < a.length; i++) { sum += a[i] - a[i - k]; best = Math.max(best, sum); }
  return best;
}
console.log(maxSumK([2, 1, 5, 1, 3, 2], 3)); // 9 (5+1+3)
```

## Variable size: the template

```text
 left = 0
 for right in 0..n-1:
     add a[right] to window state
     while window is invalid:
         remove a[left] from state; left++
     record answer using window [left, right]
```

Each index enters once and leaves at most once, so the work is O(n) total even though there is a `while` inside the `for`. This amortized argument is what interviewers ask for.

```js run
// smallest length subarray with sum >= target (positives only)
function minSubLen(target, a) {
  let left = 0, sum = 0, best = Infinity;
  for (let right = 0; right < a.length; right++) {
    sum += a[right];
    while (sum >= target) { best = Math.min(best, right - left + 1); sum -= a[left++]; }
  }
  return best === Infinity ? 0 : best;
}
console.log(minSubLen(7, [2, 3, 1, 2, 4, 3]), minSubLen(100, [1, 2]));
```

## Exercise: longest substring without repeating characters

Store each character's last index in a Map, and jump `left` past the previous occurrence. O(n) time, and O(min(n, alphabet)) space.

```js exercise id=dsa-longest-unique
function lengthOfLongestSubstring(s) {
  return 0;
}
for (const s of ["abcabcbb", "bbbbb", "pwwkew", "", "abba", "dvdf"]) console.log(JSON.stringify(s), lengthOfLongestSubstring(s));
```

```text expect id=dsa-longest-unique
"abcabcbb" 3
"bbbbb" 1
"pwwkew" 3
"" 0
"abba" 2
"dvdf" 3
```

```js solution id=dsa-longest-unique
function lengthOfLongestSubstring(s) {
  const last = new Map();
  let left = 0, best = 0;
  for (let right = 0; right < s.length; right++) {
    const c = s[right];
    if (last.has(c) && last.get(c) >= left) left = last.get(c) + 1;
    last.set(c, right);
    best = Math.max(best, right - left + 1);
  }
  return best;
}
for (const s of ["abcabcbb", "bbbbb", "pwwkew", "", "abba", "dvdf"]) console.log(JSON.stringify(s), lengthOfLongestSubstring(s));
```

The `abba` case is the classic bug. Without the `>= left` check, `left` jumps **backwards** when the second `a` is seen.

## Exercise: minimum window substring

Return the shortest substring of `s` containing every character of `t`, with multiplicity, or `""` if none exists. Keep a `need` count map and a `missing` counter. Expand until `missing === 0`, then shrink while still valid. O(|s| + |t|) time.

```js exercise id=dsa-min-window
function minWindow(s, t) {
  return "";
}
console.log(minWindow("ADOBECODEBANC", "ABC"));
console.log(minWindow("a", "a"));
console.log(JSON.stringify(minWindow("a", "aa")));
console.log(minWindow("aaflslflsldkalskaaa", "aaa"));
```

```text expect id=dsa-min-window
BANC
a
""
aaa
```

```js solution id=dsa-min-window
function minWindow(s, t) {
  const need = new Map();
  for (const c of t) need.set(c, (need.get(c) || 0) + 1);
  let missing = t.length, left = 0, bestL = 0, bestLen = Infinity;
  for (let right = 0; right < s.length; right++) {
    const c = s[right];
    if (need.has(c)) { if (need.get(c) > 0) missing--; need.set(c, need.get(c) - 1); }
    while (missing === 0) {
      if (right - left + 1 < bestLen) { bestLen = right - left + 1; bestL = left; }
      const d = s[left++];
      if (need.has(d)) { need.set(d, need.get(d) + 1); if (need.get(d) > 0) missing++; }
    }
  }
  return bestLen === Infinity ? "" : s.slice(bestL, bestL + bestLen);
}
console.log(minWindow("ADOBECODEBANC", "ABC"));
console.log(minWindow("a", "a"));
console.log(JSON.stringify(minWindow("a", "aa")));
console.log(minWindow("aaflslflsldkalskaaa", "aaa"));
```

## Interview check

**Q: Why is the nested-loop sliding window O(n)?**
> `left` and `right` each move forward at most n times and never backwards. The inner loop's total iterations across the whole run are bounded by n, so the work is O(2n) = O(n).

**Q: Max sum subarray of length ≥ 1 with negatives: sliding window?**
> No. Validity is not monotonic. Use Kadane's algorithm (O(n), extend the run or restart at the current element), or prefix sums with a running minimum.

**Q: Longest substring with at most k distinct characters?**
> A variable window with a count Map. While `map.size > k`, decrement `a[left]`, delete it at zero, and move left. O(n) time, O(k) space.

**Q: Fixed window of size k, find the maximum in each window. Can a window sum trick work?**
> No, because max is not invertible: you can't "subtract" the element that leaves. Use a monotonic deque (module 03) for O(n), or a heap for O(n log k).

**Q: Common bugs in window code?**
> Moving `left` backwards (the `abba` case), off-by-one window length (`right - left + 1`), forgetting to record the answer before shrinking for "minimum" problems, and not handling an empty answer.
