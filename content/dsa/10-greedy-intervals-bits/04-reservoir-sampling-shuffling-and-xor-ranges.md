---
title: Reservoir sampling, shuffling and XOR range tricks
description: Uniform sampling from a stream of unknown length, the Fisher-Yates shuffle and its classic bias bug, testing randomised code deterministically, and O(1) XOR of a range with prefix XOR queries.
minutes: 15
objectives:
  - Implement reservoir sampling (Algorithm R) and prove each item is kept with probability k/n
  - Implement an unbiased Fisher-Yates shuffle and explain why sort-with-random is biased
  - Use the n mod 4 XOR formula and prefix XOR for range queries
---

## Explain it like I'm 10

This lesson has three tricks: picking a fair random item from a stream when you do not know how long it is, shuffling a list fairly, and getting the XOR of any range instantly.

**Picture it:** reservoir sampling: sweets come down a slide one at a time and you can hold only one. Keep the first. When the 2nd comes, swap with chance 1 in 2; the 3rd, chance 1 in 3. In the end every sweet had an equal chance. Fair shuffle: from the end of a deck, swap each card with a random card at or before it.

**Tiny example:** a stream of 3 items. Item 3 is kept with chance 1/3. Item 1 survives with 1 times 1/2 times 2/3 = 1/3. Fair. A common bug is swapping each card with any card in the whole deck, which favours some orders.

For XOR ranges, store running XORs; the XOR from i to j is prefix j+1 XOR prefix i.

**Words to know:**
- **Reservoir sampling**: uniform random sampling from a stream.
- **Uniform**: every option equally likely.
- **Fisher-Yates shuffle**: the correct way to shuffle in place.
- **Injected random source**: passing in the random function so tests are repeatable.
- **Prefix XOR**: a running XOR from the start.
- **Bias**: some outcomes appearing more often than they should.

## Reservoir sampling

**Problem**: pick k items uniformly at random from a stream whose length n you don't know in advance, in one pass and O(k) memory. Examples include sampling log lines, a random node from a linked list, or a random row from a huge file.

**Algorithm R**: keep the first k items. For the i-th item (1-based, i > k), draw j uniformly from 0..i−1. If j < k, replace `res[j]` with the item.

**Proof sketch** (induction): after i items, each one is in the reservoir with probability k/i. The new item enters with probability k/i. An old item survives step i if the new one does not land on its slot: `1 − (k/i)·(1/k) = (i − 1)/i`. So its probability becomes `k/(i − 1) · (i − 1)/i = k/i`.

To test randomised code deterministically, **inject** the random source. In tests use a scripted sequence or a seeded PRNG. In production use `Math.random`, or `crypto.getRandomValues` when unpredictability matters.

```js run
function mulberry32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pickOne(stream, rand) {           // k = 1: keep the i-th item with probability 1/i
  let chosen, i = 0;
  for (const x of stream) { i++; if (Math.floor(rand() * i) === 0) chosen = x; }
  return chosen;
}
const rand = mulberry32(2024), counts = [0, 0, 0, 0, 0];
for (let t = 0; t < 50000; t++) counts[pickOne([0, 1, 2, 3, 4], rand)]++;
console.log(counts.map((c) => (c / 50000).toFixed(2)).join(" "));
```

## Exercise: reservoir sampling with an injected random source

`reservoir(stream, k, rand)` implements Algorithm R. `stream` is any iterable, which may be shorter than k. The tests use a scripted `rand` so you can check the result by hand, plus a seeded uniformity check.

```js exercise id=dsa-reservoir
function mulberry32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const scripted = (vals) => { let i = 0; return () => vals[i++]; };
function reservoir(stream, k, rand) {
  return [];
}
console.log(JSON.stringify(reservoir([10, 20, 30, 40, 50, 60], 2, scripted([0.5, 0.9, 0.1, 0.4]))));
console.log(JSON.stringify(reservoir([1, 2], 3, scripted([]))), JSON.stringify(reservoir([7, 8, 9], 1, scripted([0.6, 0.2]))));
function* naturals(n) { for (let i = 0; i < n; i++) yield i; }
const rnd = mulberry32(99), hits = new Array(10).fill(0), trials = 20000;
for (let t = 0; t < trials; t++) for (const x of reservoir(naturals(10), 3, rnd)) hits[x]++;
console.log(hits.every((h) => Math.abs(h / trials - 0.3) < 0.02));
```

```text expect id=dsa-reservoir
[50,30]
[1,2] [9]
true
```

```js solution id=dsa-reservoir
function mulberry32(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const scripted = (vals) => { let i = 0; return () => vals[i++]; };
function reservoir(stream, k, rand) {
  const res = [];
  let i = 0;
  for (const x of stream) {
    i++;
    if (i <= k) res.push(x);
    else { const j = Math.floor(rand() * i); if (j < k) res[j] = x; }
  }
  return res;
}
console.log(JSON.stringify(reservoir([10, 20, 30, 40, 50, 60], 2, scripted([0.5, 0.9, 0.1, 0.4]))));
console.log(JSON.stringify(reservoir([1, 2], 3, scripted([]))), JSON.stringify(reservoir([7, 8, 9], 1, scripted([0.6, 0.2]))));
function* naturals(n) { for (let i = 0; i < n; i++) yield i; }
const rnd = mulberry32(99), hits = new Array(10).fill(0), trials = 20000;
for (let t = 0; t < trials; t++) for (const x of reservoir(naturals(10), 3, rnd)) hits[x]++;
console.log(hits.every((h) => Math.abs(h / trials - 0.3) < 0.02));
```

Trace of the first test: items 10 and 20 fill the reservoir. Item 3 (30) draws `floor(0.5·3) = 1`, so it replaces slot 1. Item 4 draws `floor(0.9·4) = 3`, which is not below 2, so it is skipped. Item 5 draws 0 and replaces slot 0. Item 6 draws `floor(0.4·6) = 2` and is skipped.

## Fisher-Yates shuffle

For i from n − 1 down to 1, pick j uniformly from 0..i and swap `a[i]` with `a[j]`. Each of the n! orders has probability exactly `1/n · 1/(n−1) · … = 1/n!`. O(n) time, in place.

Two classic bugs:

- **Picking j from 0..n−1 every time** gives nⁿ equally likely swap sequences. nⁿ is not divisible by n! for n ≥ 3, so some orders must be more likely.
- **`arr.sort(() => Math.random() - 0.5)`** is biased and engine-dependent, because the comparator is inconsistent and sort algorithms compare unevenly. It is also O(n log n).

## Exercise: Fisher-Yates with a scripted random source

`shuffle(a, rand)` shuffles a copy in place and returns it. Then `naiveShuffle` (j from 0..n−1) is compared with it by counting how often each of the 6 orders of `[1,2,3]` appears over every possible sequence of choices. Fisher-Yates has 3·2 = 6 equally likely sequences, and the naive version has 3³ = 27.

```js exercise id=dsa-fisher-yates
function shuffle(a, rand) {
  return [...a];
}
const scripted = (vals) => { let i = 0; return () => vals[i++]; };
console.log(JSON.stringify(shuffle([1, 2, 3, 4], scripted([0.0, 0.5, 0.99]))));
console.log(JSON.stringify(shuffle([1, 2, 3, 4], scripted([0.99, 0.99, 0.99]))));
// Enumerate every choice sequence: feed values (j + 0.5) / range so floor(rand * range) === j.
function distribution(fn, ranges) {
  const counts = new Map();
  const total = ranges.reduce((p, r) => p * r, 1);
  for (let code = 0; code < total; code++) {
    let c = code; const vals = [];
    for (const r of ranges) { vals.push(((c % r) + 0.5) / r); c = Math.floor(c / r); }
    const key = fn([1, 2, 3], scripted(vals)).join("");
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].sort().map(([k, v]) => `${k}:${v}`).join(" ");
}
function naiveShuffle(a, rand) {
  const b = [...a];
  for (let i = b.length - 1; i >= 0; i--) { const j = Math.floor(rand() * b.length); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
console.log("fisher-yates", distribution(shuffle, [3, 2]));
console.log("naive       ", distribution(naiveShuffle, [3, 3, 3]));
```

```text expect id=dsa-fisher-yates
[4,3,2,1]
[1,2,3,4]
fisher-yates 123:1 132:1 213:1 231:1 312:1 321:1
naive        123:4 132:5 213:5 231:4 312:5 321:4
```

```js solution id=dsa-fisher-yates
function shuffle(a, rand) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
const scripted = (vals) => { let i = 0; return () => vals[i++]; };
console.log(JSON.stringify(shuffle([1, 2, 3, 4], scripted([0.0, 0.5, 0.99]))));
console.log(JSON.stringify(shuffle([1, 2, 3, 4], scripted([0.99, 0.99, 0.99]))));
function distribution(fn, ranges) {
  const counts = new Map();
  const total = ranges.reduce((p, r) => p * r, 1);
  for (let code = 0; code < total; code++) {
    let c = code; const vals = [];
    for (const r of ranges) { vals.push(((c % r) + 0.5) / r); c = Math.floor(c / r); }
    const key = fn([1, 2, 3], scripted(vals)).join("");
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].sort().map(([k, v]) => `${k}:${v}`).join(" ");
}
function naiveShuffle(a, rand) {
  const b = [...a];
  for (let i = b.length - 1; i >= 0; i--) { const j = Math.floor(rand() * b.length); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
console.log("fisher-yates", distribution(shuffle, [3, 2]));
console.log("naive       ", distribution(naiveShuffle, [3, 3, 3]));
```

The naive shuffle's 27 sequences cannot split evenly over 6 orders, so three orders get 5 and three get 4. That is a measurable bias, which is why "pick from the whole array every time" is wrong.

## XOR range tricks

Module 10 lesson 3 covered `a ^ a = 0` for the single-number family. Two more tricks come up often:

**XOR of 0..n in O(1)**. The running XOR repeats with period 4:

| n mod 4 | 0 | 1 | 2 | 3 |
|---|---|---|---|---|
| 0 ^ 1 ^ … ^ n | n | 1 | n + 1 | 0 |

So the XOR of a..b is `f(b) ^ f(a − 1)`. This works because XOR is its own inverse, the same reason prefix sums work for addition.

**Prefix XOR** answers "XOR of a[l..r]" in O(1) after O(n) setup: `P[r + 1] ^ P[l]`. Combine it with a hash map, as in subarray-sum-equals-k, to count subarrays whose XOR equals k.

```js run
const f = (n) => [n, 1, n + 1, 0][n & 3];
console.log([0, 1, 2, 3, 4, 5, 6, 7].map(f).join(","), "xor 3..9 =", f(9) ^ f(2));
let x = 0; for (let i = 3; i <= 9; i++) x ^= i;
console.log("brute 3..9 =", x);
```

## Exercise: XOR queries

1. `xorRange(a, b)` returns `a ^ (a+1) ^ … ^ b` in O(1), for 0 ≤ a ≤ b.
2. `xorQueries(arr, queries)` answers each `[l, r]` with prefix XOR.
3. `countXorK(arr, k)` counts the subarrays whose XOR is k, using prefix XOR and a Map seeded with `{0: 1}`.

```js exercise id=dsa-xor-ranges
function xorRange(a, b) { return 0; }
function xorQueries(arr, queries) { return []; }
function countXorK(arr, k) { return 0; }
console.log(xorRange(3, 9), xorRange(0, 0), xorRange(5, 5), xorRange(1, 4), xorRange(0, 1000000));
console.log(JSON.stringify(xorQueries([1, 3, 4, 8], [[0, 1], [1, 2], [0, 3], [3, 3]])));
console.log(countXorK([4, 2, 2, 6, 4], 6), countXorK([5, 6, 7, 8, 9], 5), countXorK([1, 1, 1], 0));
```

```text expect id=dsa-xor-ranges
2 0 5 4 1000000
[2,7,14,8]
4 2 2
```

```js solution id=dsa-xor-ranges
const f = (n) => [n, 1, n + 1, 0][n & 3];
function xorRange(a, b) { return f(b) ^ (a === 0 ? 0 : f(a - 1)); }
function xorQueries(arr, queries) {
  const P = [0];
  for (const x of arr) P.push(P[P.length - 1] ^ x);
  return queries.map(([l, r]) => P[r + 1] ^ P[l]);
}
function countXorK(arr, k) {
  const seen = new Map([[0, 1]]);
  let p = 0, count = 0;
  for (const x of arr) {
    p ^= x;
    count += seen.get(p ^ k) || 0;
    seen.set(p, (seen.get(p) || 0) + 1);
  }
  return count;
}
console.log(xorRange(3, 9), xorRange(0, 0), xorRange(5, 5), xorRange(1, 4), xorRange(0, 1000000));
console.log(JSON.stringify(xorQueries([1, 3, 4, 8], [[0, 1], [1, 2], [0, 3], [3, 3]])));
console.log(countXorK([4, 2, 2, 6, 4], 6), countXorK([5, 6, 7, 8, 9], 5), countXorK([1, 1, 1], 0));
```

## Interview check

**Q: Prove that reservoir sampling with k = 1 is uniform.**
> Item i is chosen when it arrives with probability 1/i and must then survive every later step j, each with probability (j − 1)/j. The product 1/i · i/(i+1) · … · (n−1)/n telescopes to 1/n, the same for every i.

**Q: How do you sample k items from a stream across many machines?**
> Give every item a random key and keep the k items with the **smallest** keys, using a size-k max-heap per machine. Merge the per-machine heaps and keep the global k smallest. That is equivalent to a uniform sample, and it extends to weighted sampling with keys `u^(1/w)` (Efraimidis-Spirakis).

**Q: Why is `sort(() => Math.random() - 0.5)` a bad shuffle?**
> The comparator is inconsistent, so the result depends on the engine's sort algorithm, and the comparisons are not symmetric across positions. In practice some orders are much more likely than others. It is also O(n log n) where Fisher-Yates is O(n) and provably uniform.

**Q: How do you unit-test code that uses randomness?**
> Inject the random source. In unit tests, script exact values to check specific branches, or use a seeded PRNG and assert on statistical properties with a wide tolerance. Never assert on raw `Math.random` output. The same idea as the fake clock in module 11.

**Q: Why does `f(n) = [n, 1, n + 1, 0][n % 4]` give the XOR of 0..n?**
> Every block 4m, 4m+1, 4m+2, 4m+3 XORs to 0, because the pairs (4m, 4m+1) and (4m+2, 4m+3) each XOR to 1. So only the partial last block matters: n alone, then n ^ (n−1)... which gives n, 1, n + 1 and 0 for the four remainders.
