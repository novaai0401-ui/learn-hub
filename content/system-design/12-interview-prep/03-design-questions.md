---
title: Design questions - full prompts with outlines
description: Timed practice prompts with outline answers - ticket booking, web crawler, task scheduler and metrics platform (each linked to its full case study), e-commerce front-end and a micro-frontend platform.
minutes: 20
objectives:
  - Practise end-to-end design rounds against a scoring rubric
  - Reuse building blocks from the track in new prompts
  - Present trade-offs and evolution paths in the last minutes
---

## Explain it like I'm 10

This lesson gives full practice prompts, like "design a ticket booking site", with outline answers to compare against after you try one yourself under a 45-minute timer. It ends with a scoring checklist.

Think of practising for a piano exam. You play the whole piece with a timer, then compare with the teacher's notes, then score yourself on the marking sheet: did you keep tempo, hit the hard bar, finish on time? The goal is noticing your weakest part so you practise that next.

Tiny example: the rubric has six items, and deep dives are worth the most (25 of 100 points). You give yourself 0 to 4 on each. If you score 2 out of 4 on both estimates and deep dives, deep dives lose you more points, so they are the thing to practise next.

Words to know:
- **Prompt**: the design question the interviewer gives you.
- **Outline answer**: the key points a strong answer covers.
- **Crux**: the hardest, most important problem in a design.
- **Rubric**: a list of weighted items used to score an answer.
- **Weighted score**: a total where some items count more than others.
- **Micro-frontend platform**: many teams shipping separate parts of one website.

## How to practise

Set a 45-minute timer, follow the eight steps (module 01), then compare with the outline. Score yourself with the rubric at the end.

## 1. Ticket booking (Ticketmaster)

Full case study: [ticket booking](/learn/system-design/11-case-studies/08-ticket-booking). Practise from the outline first, then compare.

- **Crux:** no double-booking of seats under a flash-sale spike (1M users for 50k seats).
- Seat hold with expiry: `UPDATE seats SET held_by=:u, hold_until=now()+10min WHERE id=:s AND (held_by IS NULL OR hold_until < now())` (conditional write); payment confirms within the hold.
- Virtual waiting room (queue tokens at the edge) to admit users at a rate the system can handle.
- Read path (seat map) cached and eventually consistent; write path strongly consistent per event (shard by event id).
- Idempotent payment with the hold id; expired holds released by TTL sweep.

## 2. Web crawler

Full case study: [web crawler](/learn/system-design/11-case-studies/09-web-crawler).

- Frontier: priority queues per host with politeness (robots.txt, per-host rate limits); URL dedupe with a bloom filter + exact store.
- Fetchers distributed by host hash (consistent hashing) so politeness is local; DNS cache.
- Content dedupe by hash/simhash; parse, extract links, normalise URLs; store raw pages in object storage.
- Recrawl scheduling by change frequency; traps (infinite calendars) limited by depth and URL patterns.

## 3. Distributed task scheduler (cron at scale)

Full case studies: [task scheduler](/learn/system-design/11-case-studies/10-distributed-task-scheduler) and [job queue](/learn/system-design/11-case-studies/11-job-queue).

- Jobs table with `next_run_at`; workers claim due jobs with `SELECT ... FOR UPDATE SKIP LOCKED` or a lease (fencing token).
- At-least-once execution; jobs must be idempotent; record runs; retries with backoff; DLQ.
- Partition the time wheel by job id for scale; leader-elected dispatcher or sharded dispatchers.

## 4. Metrics / monitoring platform

Full case study: [metrics and monitoring platform](/learn/system-design/11-case-studies/12-metrics-monitoring-platform).

- Agents push or Prometheus-style pull; optional Kafka buffer at ingestion; time-series storage with compression (delta-of-delta, Gorilla), downsampling and retention tiers.
- Cardinality limits per tenant; query layer with caching; alert evaluation separate from dashboards.

## 5. E-commerce front-end (product listing → checkout)

- RADIO: PLP via ISR + client filters in URL params; PDP via ISR with live price/stock fetched client-side; cart in server state with optimistic updates; checkout SSR, no third-party scripts, strict CSP.
- Performance budgets per route, image CDN, prefetch PDP on hover/viewport; a11y for filters and forms; analytics batched with `sendBeacon`.

## 6. Micro-frontend platform for 12 teams

- Shell (routing, auth, layout, design system tokens) + domain MFEs loaded via Module Federation or server composition.
- Contracts: route ownership, events, shared singletons (React, design system) with version policy.
- Independent CI/CD per MFE (Tekton/Harness pipelines), deploy to CDN with immutable versions, a manifest service mapping remote → version (enables instant rollback and canaries).
- Observability per MFE (RUM tagged by remote), error boundaries, performance budgets enforced per remote.

```js run
// Ticket booking: simulate a flash sale with conditional holds; no seat may be double-held.
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const r = rng(99);
const seats = Array.from({ length: 100 }, () => ({ heldBy: null, holdUntil: 0 }));
function hold(seat, user, now) {
  const s = seats[seat];
  if (s.heldBy === null || s.holdUntil < now) { s.heldBy = user; s.holdUntil = now + 600; return true; }
  return false;
}
let ok = 0, rejected = 0;
for (let u = 0; u < 1000; u++) { if (hold(Math.floor(r() * 100), "u" + u, 0)) ok++; else rejected++; }
const held = seats.filter(s => s.heldBy).length;
console.log({ successfulHolds: ok, rejected, seatsHeld: held, doubleBooked: ok - held });
```

## Exercise: score a design round

Score a self-review against the rubric: each item is weighted; print the weighted score out of 100 (integer) and the weakest item (lowest score × weight among items scored below 3).

```js exercise id=sd-rubric
const rubric = [
  { item: "requirements and scope", weight: 15 },
  { item: "estimates", weight: 10 },
  { item: "API and data model", weight: 15 },
  { item: "high-level design", weight: 20 },
  { item: "deep dives", weight: 25 },
  { item: "trade-offs and evolution", weight: 15 },
];
const scores = [4, 2, 3, 4, 2, 3]; // 0-4 self scores
// TODO
console.log("score", 0);
console.log("work on", "?");
```

```text expect id=sd-rubric
score 75
work on deep dives
```

```js solution id=sd-rubric
const rubric = [
  { item: "requirements and scope", weight: 15 },
  { item: "estimates", weight: 10 },
  { item: "API and data model", weight: 15 },
  { item: "high-level design", weight: 20 },
  { item: "deep dives", weight: 25 },
  { item: "trade-offs and evolution", weight: 15 },
];
const scores = [4, 2, 3, 4, 2, 3];
const total = rubric.reduce((s, r, i) => s + r.weight * scores[i] / 4, 0);
console.log("score", Math.round(total));
const weak = rubric.map((r, i) => ({ ...r, s: scores[i] }))
  .filter(r => r.s < 3)
  .sort((a, b) => (a.s - 4) * a.weight - (b.s - 4) * b.weight)[0];
console.log("work on", weak.item);
```

## Interview check

**Q: Ticket booking: how do you prevent double booking under a spike?**
> Conditional writes on seat rows (or a lock/lease per seat) with hold expiry, a virtual waiting room to cap concurrency, sharding by event, and idempotent payment tied to the hold.

**Q: Crawler: how do you stay polite and avoid duplicates?**
> Per-host queues and rate limits honouring robots.txt, assign hosts to fetchers by consistent hashing, URL normalisation plus bloom-filter dedupe, and content hashing for duplicate pages.

**Q: Distributed cron: how do you avoid running a job twice?**
> You cannot fully: design for at-least-once with idempotent jobs, claim with leases and fencing tokens or `SKIP LOCKED`, and record run ids so duplicates are detected.

**Q: Micro-frontend platform: how do you roll back one team's release instantly?**
> Serve remotes from immutable versioned CDN paths and resolve them through a runtime manifest; rolling back is a manifest change, with no shell redeploy.

**Q: What do you say in the last two minutes of any design?**
> Recap the key decisions and their trade-offs, name the biggest risk/bottleneck and how you'd monitor it, and describe the next evolution (sharding, multi-region, caching layer) when scale grows 10x.
