---
title: Approaching a coding interview
description: A repeatable five-step method (clarify, brute force, optimise, code, test), a constraint-to-complexity table, pattern triggers, and writing your own test harness.
minutes: 15
objectives:
  - Run the clarify, brute force, optimise, code, test loop out loud
  - Map input constraints to target complexities and pattern triggers
  - Test with a quick harness comparing an optimised solution to a brute-force oracle
---

## Explain it like I'm 10

A coding interview goes better with a routine: clarify, start simple, improve, code, then test. This lesson gives that routine plus quick clues for which pattern a problem needs.

**Picture it:** building flat-pack furniture. Read what it should look like and check the parts first. Get a wobbly version standing. Then tighten it up. Then sit on it to test. Skipping the first step is how you end up with a shelf upside down.

**Tiny example:** "up to 100,000 numbers" means you need about n log n or better; n squared would be 10 billion steps. "Sorted array" hints binary search or two pointers. "All combinations" hints backtracking.

Testing against an oracle means comparing your fast answer with a slow but obviously correct one on many random inputs.

**Words to know:**
- **Clarify**: ask about inputs, sizes and edge cases.
- **Brute force**: simple, correct, slow solution.
- **Optimise**: improve time or space using a pattern.
- **Constraint**: a stated limit, like input size.
- **Pattern trigger**: a clue in the problem pointing to a technique.
- **Oracle**: a trusted reference implementation used in testing.
- **Test harness**: code that runs many test cases automatically.

## The five steps (about 45 minutes)

```text
 1. Clarify     (3-5 min)  inputs, sizes, edge cases, output format; restate the problem
 2. Brute force (2-3 min)  say it and its cost; don't code it unless asked
 3. Optimise    (5-10 min) name the bottleneck, pick a pattern, state target Big-O
 4. Code        (15-20)    clean names, helper functions, narrate decisions
 5. Test        (5 min)    walk a normal case, then edge cases; fix bugs calmly
 +  Trade-offs             memory vs time, streaming, concurrency, production concerns
```

### Clarifying questions worth asking

- How big is n? Can values be negative, zero, duplicated or huge (overflow, BigInt)?
- Is the input sorted? May I mutate it?
- What is returned for an empty input, or when there's no answer (−1, `null`, `[]`)?
- With multiple valid answers, does any one do, or is a particular order required?
- Streaming, or all in memory? How many queries compared to updates?

### Constraint to complexity

| n up to | Target | Typical tools |
|---|---|---|
| 10–12 | O(n!) | permutations |
| 20–25 | O(2ⁿ) | subsets, bitmask DP |
| 500 | O(n³) | interval DP, Floyd-Warshall |
| 5·10³ | O(n²) | 2D DP, all pairs |
| 10⁵–10⁶ | O(n log n) | sort, heap, binary search |
| 10⁸+ or a stream | O(n) or O(log n) | two pointers, hashing, math |

### Pattern triggers

| Wording | Try |
|---|---|
| sorted array, pair or triplet | two pointers, binary search |
| contiguous subarray or substring with a constraint | sliding window; prefix sum + map if there are negatives |
| next greater or smaller | monotonic stack |
| top k, k-th, median of a stream | heap (or quickselect) |
| prefixes, autocomplete | trie |
| shortest steps, unweighted | BFS |
| dependencies, order | topological sort |
| connectivity with dynamic edges | union-find |
| minimise the max, feasible(x) | binary search on the answer |
| count ways, or min/max over choices with overlap | DP |
| all combinations | backtracking |

## Testing against an oracle

The strongest testing habit is to compare the optimised solution with a brute force on many small random inputs. Seed the randomness so the run is reproducible.

```js run
function mulberry32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rand = mulberry32(42);
const brute = (a) => { let best = -Infinity; for (let i = 0; i < a.length; i++) { let s = 0; for (let j = i; j < a.length; j++) { s += a[j]; best = Math.max(best, s); } } return best; };
const kadane = (a) => { let cur = -Infinity, best = -Infinity; for (const x of a) { cur = Math.max(x, cur + x); best = Math.max(best, cur); } return best; };
let mismatches = 0;
for (let t = 0; t < 500; t++) {
  const a = Array.from({ length: 1 + Math.floor(rand() * 8) }, () => Math.floor(rand() * 21) - 10);
  if (brute(a) !== kadane(a)) mismatches++;
}
console.log("500 random tests, mismatches:", mismatches);
```

## Exercise: find the bug with an oracle

`fastMaxProfit` is meant to be best-time-to-buy-and-sell (one transaction). It has a bug. Write `brute` (try all i < j, with a minimum of 0), run a seeded random comparison, print the **first** failing input and both results, then fix the function and print the mismatch count again.

```js exercise id=dsa-oracle-testing
function mulberry32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fastMaxProfit(p) {           // buggy
  let lo = p[0], best = 0;
  for (let i = 1; i < p.length; i++) { best = Math.max(best, p[i] - lo); if (p[i] < lo) lo = p[i]; }
  return Math.max(...p) - Math.min(...p) > best ? Math.max(...p) - Math.min(...p) : best;
}
function brute(p) { return 0; }
function fixedMaxProfit(p) { return 0; }
function compare(fn) {
  const rand = mulberry32(7);
  let first = null, mismatches = 0;
  for (let t = 0; t < 300; t++) {
    const p = Array.from({ length: 2 + Math.floor(rand() * 5) }, () => Math.floor(rand() * 10));
    if (fn(p) !== brute(p)) { mismatches++; if (!first) first = p; }
  }
  return { first, mismatches };
}
const r = compare(fastMaxProfit);
console.log("buggy mismatches > 0:", r.mismatches > 0, "first:", JSON.stringify(r.first), r.first && fastMaxProfit(r.first), r.first && brute(r.first));
console.log("fixed mismatches:", compare(fixedMaxProfit).mismatches);
```

```text expect id=dsa-oracle-testing
buggy mismatches > 0: true first: [2,8,1,1,1,2] 7 6
fixed mismatches: 0
```

```js solution id=dsa-oracle-testing
function mulberry32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fastMaxProfit(p) {           // buggy: ignores that buy must precede sell
  let lo = p[0], best = 0;
  for (let i = 1; i < p.length; i++) { best = Math.max(best, p[i] - lo); if (p[i] < lo) lo = p[i]; }
  return Math.max(...p) - Math.min(...p) > best ? Math.max(...p) - Math.min(...p) : best;
}
function brute(p) {
  let best = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) best = Math.max(best, p[j] - p[i]);
  return best;
}
function fixedMaxProfit(p) {
  let lo = Infinity, best = 0;
  for (const x of p) { lo = Math.min(lo, x); best = Math.max(best, x - lo); }
  return best;
}
function compare(fn) {
  const rand = mulberry32(7);
  let first = null, mismatches = 0;
  for (let t = 0; t < 300; t++) {
    const p = Array.from({ length: 2 + Math.floor(rand() * 5) }, () => Math.floor(rand() * 10));
    if (fn(p) !== brute(p)) { mismatches++; if (!first) first = p; }
  }
  return { first, mismatches };
}
const r = compare(fastMaxProfit);
console.log("buggy mismatches > 0:", r.mismatches > 0, "first:", JSON.stringify(r.first), r.first && fastMaxProfit(r.first), r.first && brute(r.first));
console.log("fixed mismatches:", compare(fixedMaxProfit).mismatches);
```

## Talking through trade-offs (what seniors add)

- **Memory vs time.** "A hash map gives O(n) time but O(n) memory. With 10⁹ items I'd sort externally, or use a Bloom filter with false positives."
- **Readability.** "The O(n) bit trick is clever. For maintainers I'd keep the O(n log n) version unless this is hot code."
- **Production.** Input validation, overflow (`Number.MAX_SAFE_INTEGER`), recursion depth, how it scales to a stream, concurrency, and how you'd monitor it.
- **Testing.** Name the cases before running them: empty, one element, all equal, sorted, reverse sorted, negatives, maximum size.

## Interview check

**Q: You are stuck. What do you do?**
> Say so and work in the open. Shrink the example, solve it by hand, and look at what you computed repeatedly (that usually reveals a hash map, a DP or a heap). Try the pattern table, or ask whether a hint about the constraints is available. Silence is the worst option.

**Q: Should you code the brute force first?**
> Usually, state it with its complexity and move on to optimising. Code it first if the optimisation isn't clear after a few minutes: a working O(n²) beats an unfinished O(n). It also becomes your test oracle.

**Q: How do you test without running code?**
> Trace a small input line by line, tracking the variables in a table. Then cover the edge cases: empty, size 1, duplicates, negative values, and the boundaries of loops (first and last iteration). Point out the invariant each loop maintains.

**Q: How do you choose between two correct solutions?**
> Compare time, space and simplicity under the stated constraints, and ask about the workload (read-heavy? streaming? memory-bound?). Pick one, say why, and mention when the other would win.

**Q: What makes a senior candidate stand out in a coding round?**
> They clarify before coding, name the pattern and the complexity up front, write clean modular code without prompting, test proactively, and connect the solution to real systems (caching, pagination, rate limits, data volume). They also handle hints gracefully.
