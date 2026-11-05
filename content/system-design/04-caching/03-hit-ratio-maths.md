---
title: Cache hit-ratio maths
description: Effective latency, origin load and cache sizing from hit ratio, with a Zipf workload simulation.
minutes: 12
objectives:
  - Compute effective latency and backend load from a hit ratio
  - Explain why the last few percent of hit ratio matter most for origin load
  - Estimate cache size for a target hit ratio on a skewed (Zipf) workload
---

## Explain it like I'm 10

Hit ratio is the share of requests the cache can answer by itself. This lesson does the maths of how much a cache speeds things up and how much work it saves the database.

Picture a school snack cupboard and a shop down the road. If 9 out of 10 snack trips are answered by the cupboard, only 1 in 10 needs the shop. Get it to 99 out of 100 and only 1 in 100 needs the shop: the shop sees ten times fewer visits, even though "90 to 99" sounds small.

Tiny example: 1,000 requests per second with a 90% hit ratio send 100 per second to the database. At 99% that drops to 10 per second.

Words to know:
- **Hit ratio**: hits divided by all requests.
- **Effective latency**: the average time a request takes when you mix hits and misses.
- **Backend load**: how many requests still reach the database.
- **Zipf distribution**: a pattern where a few items are very popular and most are rarely used.
- **Working set**: the data that is actually being used right now.
- **p99**: the time that 99 out of 100 requests beat; the slow tail.

## The formulas

- Effective latency = `h × t_cache + (1 - h) × (t_cache + t_backend)` (a miss checks the cache first).
- Backend load = `(1 - h) × QPS`.

Going from 90% to 99% hit ratio cuts backend load **10x** (10% → 1% of traffic). That is why "only 9% better" is the wrong framing.

```js run
const qps = 100_000, tCache = 0.5, tDb = 10; // ms
for (const h of [0.8, 0.9, 0.95, 0.99, 0.999]) {
  const lat = h * tCache + (1 - h) * (tCache + tDb);
  console.log(`hit ${(h * 100).toFixed(1)}%  avg ${lat.toFixed(2)} ms  db qps ${Math.round((1 - h) * qps)}`);
}
```

> Averages hide tails: with a 95% hit ratio, p99 latency is a miss. Tail latency is driven by the backend.

## Skewed workloads

Real access is roughly Zipf: the k-th most popular item gets traffic proportional to `1/k^s` (s ≈ 1). With such skew a small cache captures most requests.

```js run
// Fraction of requests served by caching the top C of N items under Zipf(s).
function zipfHit(N, C, s = 1) {
  let total = 0, top = 0;
  for (let k = 1; k <= N; k++) { const w = 1 / Math.pow(k, s); total += w; if (k <= C) top += w; }
  return top / total;
}
const N = 1_000_000;
for (const pct of [0.1, 1, 5, 20]) {
  const C = N * pct / 100;
  console.log(`cache ${pct}% of items -> ideal hit ratio ${(zipfHit(N, C) * 100).toFixed(1)}%`);
}
```

> Simplified: this is the ideal hit ratio of a cache that always holds the top C items (a perfect LFU on a stable distribution), ignoring churn, TTL expiry and cold starts.

## Exercise: size for a DB budget

The DB can take 2,000 QPS. Traffic is 80,000 QPS. Print the minimum hit ratio needed (as a percentage, 1 decimal), then the smallest cache (in items, from the list) whose ideal Zipf hit ratio over N=100,000 items meets it.

```js exercise id=sd-size-cache
function zipfHit(N, C, s = 1) {
  let total = 0, top = 0;
  for (let k = 1; k <= N; k++) { const w = 1 / Math.pow(k, s); total += w; if (k <= C) top += w; }
  return top / total;
}
const qps = 80_000, dbMax = 2_000, N = 100_000;
const sizes = [1_000, 5_000, 20_000, 50_000, 80_000];
// TODO
const need = 0;
console.log("need", (need * 100).toFixed(1) + "%");
console.log("cache items", sizes[0]);
```

```text expect id=sd-size-cache
need 97.5%
cache items 80000
```

```js solution id=sd-size-cache
function zipfHit(N, C, s = 1) {
  let total = 0, top = 0;
  for (let k = 1; k <= N; k++) { const w = 1 / Math.pow(k, s); total += w; if (k <= C) top += w; }
  return top / total;
}
const qps = 80_000, dbMax = 2_000, N = 100_000;
const sizes = [1_000, 5_000, 20_000, 50_000, 80_000];
const need = 1 - dbMax / qps;
console.log("need", (need * 100).toFixed(1) + "%");
console.log("cache items", sizes.find(c => zipfHit(N, c) >= need));
```

## Interview check

**Q: Hit ratio goes from 95% to 99%. What happens to the database?**
> Miss traffic goes from 5% to 1% of requests, a 5x reduction in DB load, even though the hit ratio moved only 4 points.

**Q: Why can p99 stay bad with a high hit ratio?**
> Any request above the hit ratio percentile is a miss, so p99 equals backend latency whenever the miss rate exceeds 1%. Improve the backend or use stale serving to fix tails.

**Q: How would you estimate cache size?**
> From the access distribution: measure or assume Zipf, compute what fraction of items covers the target hit ratio, multiply by object size plus overhead (Redis has per-key overhead of tens of bytes).

**Q: What causes a cold-cache incident?**
> Deploys or failovers that empty caches, so the DB sees full traffic. Mitigate with warm-up, gradual rollouts, persistent or replicated caches, and load shedding.

**Q: What metric would you alert on for a cache?**
> Hit ratio per keyspace, eviction rate, memory usage, latency and backend QPS. A falling hit ratio with rising evictions means the cache is too small or the key design changed.
