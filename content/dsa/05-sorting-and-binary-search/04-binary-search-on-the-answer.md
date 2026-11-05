---
title: Binary search on the answer
description: Turning minimise-the-maximum problems into a feasibility check, with Koko's bananas, ship capacity, split array and integer square root.
minutes: 14
objectives:
  - Recognise answer-space binary search from problem wording
  - Write a greedy feasibility check and prove its monotonicity
  - State complexity as O(n log range)
---

## Explain it like I'm 10

Sometimes you binary search not on a list, but on the answer itself. If you can quickly check "is this answer good enough?", you can halve the range of possible answers.

**Picture it:** a monkey must eat all banana piles within 8 hours, eating at a fixed speed. Too slow, she fails; faster always still works. So you guess a speed, check if it works in time, then try slower or faster. You do not try every speed.

**Tiny example:** piles [3, 6, 7, 11], 8 hours. Speed 4: hours are 1, 2, 2, 3, total 8, which works. Speed 3: 1, 2, 3, 4 is 10 hours, too slow. So the slowest working speed is 4.

The key is that "works" flips from no to yes only once as the answer grows, which is called monotonic.

**Words to know:**
- **Search space**: the range of possible answers.
- **Feasibility check**: a function saying whether an answer works.
- **Monotonic**: once true, stays true as the value grows.
- **Minimise the maximum**: find the smallest possible largest part.
- **Greedy check**: a simple pass, like filling each day as much as allowed.
- **Integer square root**: the largest whole number whose square is at most n.

## The pattern

When the question asks for the **minimum x such that feasible(x)**, and feasibility is monotonic (if x works, every larger x works too), binary search over x instead of over array indices.

Signals in the wording: "minimum speed", "least capacity", "minimise the largest sum", "maximise the minimum distance", "within D days".

```text
 x:         1   2   3   4   5   6   7 ...
 feasible:  F   F   F   T   T   T   T      -> answer 4
 cost: O(log(range)) checks x O(check)
```

```js run
// integer sqrt: largest x with x*x <= n  (equivalently: first x with x*x > n, minus 1)
function isqrt(n) {
  let lo = 0, hi = n + 1;                 // answer in [0, n]
  while (lo < hi) { const m = Math.floor((lo + hi) / 2); if (m * m > n) hi = m; else lo = m + 1; }
  return lo - 1;
}
console.log([0, 1, 8, 9, 15, 16, 2147395599].map(isqrt).join(","));
```

## Exercise: Koko eating bananas

Each hour Koko picks one pile and eats up to k bananas from it. Find the minimum k that finishes all piles within h hours. Hours at speed k = Σ ceil(p/k). The search runs over `[1, max(piles)]`. O(n log max).

```js exercise id=dsa-koko
function minEatingSpeed(piles, h) {
  return 0;
}
console.log(minEatingSpeed([3, 6, 7, 11], 8));
console.log(minEatingSpeed([30, 11, 23, 4, 20], 5));
console.log(minEatingSpeed([30, 11, 23, 4, 20], 6));
console.log(minEatingSpeed([1000000000], 2));
```

```text expect id=dsa-koko
4
30
23
500000000
```

```js solution id=dsa-koko
function minEatingSpeed(piles, h) {
  const hours = (k) => piles.reduce((s, p) => s + Math.ceil(p / k), 0);
  let lo = 1, hi = Math.max(...piles);
  while (lo < hi) {
    const m = Math.floor((lo + hi) / 2);
    if (hours(m) <= h) hi = m; else lo = m + 1;
  }
  return lo;
}
console.log(minEatingSpeed([3, 6, 7, 11], 8));
console.log(minEatingSpeed([30, 11, 23, 4, 20], 5));
console.log(minEatingSpeed([30, 11, 23, 4, 20], 6));
console.log(minEatingSpeed([1000000000], 2));
```

## Exercise: split array largest sum (ship within D days)

Split the array into at most m contiguous parts so as to minimise the largest part's sum. Feasibility for a cap is a greedy check: fill each part until adding the next element would exceed the cap. The range is `[max(a), sum(a)]`.

```js exercise id=dsa-split-array
function splitArray(a, m) {
  return 0;
}
console.log(splitArray([7, 2, 5, 10, 8], 2));
console.log(splitArray([1, 2, 3, 4, 5], 2));
console.log(splitArray([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5));
console.log(splitArray([1, 4, 4], 3));
```

```text expect id=dsa-split-array
18
9
15
4
```

```js solution id=dsa-split-array
function splitArray(a, m) {
  const parts = (cap) => {
    let count = 1, cur = 0;
    for (const x of a) { if (cur + x > cap) { count++; cur = 0; } cur += x; }
    return count;
  };
  let lo = Math.max(...a), hi = a.reduce((s, x) => s + x, 0);
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (parts(mid) <= m) hi = mid; else lo = mid + 1;
  }
  return lo;
}
console.log(splitArray([7, 2, 5, 10, 8], 2));
console.log(splitArray([1, 2, 3, 4, 5], 2));
console.log(splitArray([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5));
console.log(splitArray([1, 4, 4], 3));
```

## Why the greedy check is correct

For a fixed cap, packing each part as full as possible never uses more parts than any other valid split. That follows from an exchange argument: moving a boundary later never hurts. And the part count is non-increasing as the cap grows, which is the monotonicity binary search needs.

## Interview check

**Q: How do you spot binary search on the answer?**
> The question asks you to optimise a single number, and checking a candidate value is easy (often greedy, O(n)) while constructing the optimum directly is hard. Typical wording is "minimise the max" or "maximise the min".

**Q: What is the complexity of Koko's bananas?**
> O(n · log M), where M = max(piles). That's log M feasibility checks, each O(n).

**Q: How do you pick the search bounds?**
> The smallest value that could possibly work and the largest value that surely works. For split-array that's `max(a)` (a single element can't be split) and `sum(a)` (one part). Bounds that are too narrow give wrong answers. Bounds that are too wide only cost a few iterations.

**Q: Binary search over real numbers?**
> Iterate a fixed number of times (say 100) or until `hi − lo < ε`, since there is no `+1` step. Each iteration halves the error, so 60 to 100 iterations exhaust double precision.

**Q: Maximise the minimum distance between k cows placed in stalls?**
> Sort the stalls and binary search the distance d. Feasible(d) greedily places a cow at the first stall and each next cow at the first stall ≥ last + d, then checks that the count is ≥ k. O(n log n + n log range).
