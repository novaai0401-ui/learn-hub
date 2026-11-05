---
title: Back-of-envelope estimation
description: Latency numbers, powers of two and a runnable capacity calculator for QPS, storage, bandwidth and server counts.
minutes: 15
objectives:
  - Convert DAU and actions into average and peak QPS
  - Estimate storage, bandwidth and cache size with clear assumptions
  - Use latency orders of magnitude to reject designs quickly
---

## Explain it like I'm 10

Back-of-envelope estimation means doing quick, rough maths to learn how big a system must be. You are not after the exact answer; you want to know whether you need one computer or a thousand, before choosing a design.

Think of planning a class trip. Thirty kids, two sandwiches each, so about sixty sandwiches. You do not need to know who likes cheese yet; the rough number tells you whether one lunchbox is enough or you need a whole van.

Tiny example: a day has about 100,000 seconds. If 1,000,000 people each do 10 things a day, that is 10,000,000 actions, or about 100 per second on average. Busy hours might be twice that, so plan for roughly 200 per second.

Words to know:
- **QPS**: queries per second, how many requests arrive each second.
- **DAU**: daily active users, how many different people use the app in a day.
- **Peak factor**: how much busier the busiest moment is than the average.
- **Replication factor**: how many copies of each piece of data you keep.
- **Bandwidth**: how much data flows per second.
- **Order of magnitude**: a rough size measured in powers of ten (10, 100, 1,000).
- **Latency numbers**: rough times for basic operations, like reading memory versus crossing an ocean.

## Numbers to carry in your head

| Quantity | Approximation |
|---|---|
| Seconds per day | 86,400 ≈ **10^5** |
| 1 M requests/day | ≈ 12 QPS |
| 2^10 / 2^20 / 2^30 / 2^40 | KB / MB / GB / TB (≈10^3, 10^6, 10^9, 10^12) |
| L1 cache reference | ~1 ns |
| Main memory reference | ~100 ns |
| Read 1 MB sequentially from memory | ~10 µs (order of magnitude) |
| SSD random read | ~16-100 µs |
| Round trip within a datacenter | ~0.5 ms |
| Round trip across continents (e.g. US to EU) | ~70-150 ms |

These are orders of magnitude (from the well-known "latency numbers every programmer should know", updated for modern hardware); what matters is the ratio. Memory is ~1000x faster than a datacenter round trip, which is why a cache in the same process beats a remote cache, and why chatty cross-region calls kill latency.

## The recipe

1. Avg QPS = DAU × actions per user per day / 86,400.
2. Peak QPS = avg × peak factor (2-3x for consumer apps; more for events).
3. Storage/day = writes/day × size per record (+ replication factor, + indexes ~ 1.3x).
4. Bandwidth = QPS × response size.
5. Servers = peak QPS / per-server QPS (measured, not guessed), plus headroom (N+2 or 30%).
6. Cache size: hot 20% of daily read set (Pareto) as a first guess.

```js run
// Capacity calculator. All inputs are assumptions you state out loud.
function estimate({ dau, readsPerUser, writesPerUser, recordBytes, respBytes, peak, years, replicas, perServerQps }) {
  const day = 86_400;
  const writeQps = (dau * writesPerUser) / day;
  const readQps = (dau * readsPerUser) / day;
  const peakQps = (readQps + writeQps) * peak;
  const storageBytes = dau * writesPerUser * recordBytes * 365 * years * replicas;
  const egressBps = readQps * peak * respBytes;
  const servers = Math.ceil(peakQps / perServerQps * 1.3); // 30% headroom
  const human = b => {
    const u = ["B", "KB", "MB", "GB", "TB", "PB"]; let i = 0;
    while (b >= 1000 && i < u.length - 1) { b /= 1000; i++; }
    return b.toFixed(1) + " " + u[i];
  };
  return {
    readQps: Math.round(readQps), writeQps: Math.round(writeQps), peakQps: Math.round(peakQps),
    storage: human(storageBytes), peakEgressPerSec: human(egressBps), servers,
  };
}
console.log(estimate({
  dau: 100e6, readsPerUser: 50, writesPerUser: 2, recordBytes: 500,
  respBytes: 20_000, peak: 3, years: 5, replicas: 3, perServerQps: 2000,
}));
```

> Use decimal units (1 KB = 1000 B) for estimates: it keeps mental maths easy and the 2.4% error is irrelevant.

## Reading the result

- ~58k read QPS vs ~2.3k write QPS: a 25:1 read-heavy system, so caching and read replicas dominate the design.
- 548 TB over 5 years with RF 3: needs sharding, not a single node.
- ~3.5 GB/s peak egress: that is CDN territory if payloads are media.

## Exercise: a URL shortener estimate

100M new short URLs per month, 100:1 read:write, 500 bytes per record, 10 years retention, replication factor 3, peak factor 2. Print write QPS (rounded), peak read QPS (rounded) and total storage in TB (1 decimal, decimal units). Use 30-day months.

```js exercise id=sd-shortener-est
const writesPerMonth = 100e6;
const secondsPerMonth = 30 * 86_400;
// TODO
const writeQps = 0, peakReadQps = 0, storageTB = 0;
console.log("write qps", Math.round(writeQps));
console.log("peak read qps", Math.round(peakReadQps));
console.log("storage TB", storageTB.toFixed(1));
```

```text expect id=sd-shortener-est
write qps 39
peak read qps 7716
storage TB 18.0
```

```js solution id=sd-shortener-est
const writesPerMonth = 100e6;
const secondsPerMonth = 30 * 86_400;
const writeQps = writesPerMonth / secondsPerMonth;
const peakReadQps = writeQps * 100 * 2;
const storageTB = writesPerMonth * 12 * 10 * 500 * 3 / 1e12;
console.log("write qps", Math.round(writeQps));
console.log("peak read qps", Math.round(peakReadQps));
console.log("storage TB", storageTB.toFixed(1));
```

## Exercise: how many characters for the short code?

With base62 codes, find the smallest length `n` such that 62^n covers 10 years of 100M URLs/month with at least 10x headroom. Print `n` and the capacity in billions (rounded to an integer).

```js exercise id=sd-base62-len
const needed = 100e6 * 12 * 10 * 10;
let n = 1;
// TODO grow n
console.log(n, Math.round(Math.pow(62, n) / 1e9) + "B");
```

```text expect id=sd-base62-len
7 3522B
```

```js solution id=sd-base62-len
const needed = 100e6 * 12 * 10 * 10;
let n = 1;
while (Math.pow(62, n) < needed) n++;
console.log(n, Math.round(Math.pow(62, n) / 1e9) + "B");
```

## Interview check

**Q: How do you go from DAU to QPS quickly?**
> Actions per day ÷ 10^5 seconds. 100M DAU × 10 actions = 10^9/day ≈ 10k QPS average; multiply by a peak factor of 2-3.

**Q: Why do estimates matter if they are rough?**
> They decide architecture: whether data fits on one node, whether you need a cache, CDN or sharding, and whether a design is 10x over budget. Being within an order of magnitude is the goal.

**Q: How would you size a cache?**
> Estimate the daily read working set, take the hot fraction (e.g. 20%) times object size, then validate with a hit-ratio target. Measure in production and adjust; memory cost vs DB load is the trade-off.

**Q: What is a common estimation mistake?**
> Forgetting replication factor, indexes and peak load, or estimating per-server throughput instead of measuring it with a load test.

**Q: A design calls a service in another region on every request. Is that OK?**
> Usually not: a cross-continent round trip is ~100 ms, which can blow a 200 ms p99 budget by itself. Replicate the data locally, cache, or make the call asynchronous.
