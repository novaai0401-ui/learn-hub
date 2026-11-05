---
title: Scenario and debugging questions
description: Production incident scenarios interviewers use to test judgement - latency spikes, retry storms, hot shards, replication lag, cache failures - with a structured diagnosis method.
minutes: 16
objectives:
  - Diagnose incidents with a hypothesis-driven method using metrics, traces and logs
  - Recognise classic failure patterns from their symptoms
  - Propose immediate mitigation and long-term fixes separately
---

## Explain it like I'm 10

In scenario questions, the interviewer describes a problem in a running system, like "the site got slow after a deploy", and asks what you would do. They want to see calm, step-by-step thinking: first stop the damage, then find the cause.

Think of a leaking tap at home. First you turn off the water (mitigate), then you work out which washer is broken (investigate), and later you buy better taps so it does not happen again (prevent). Calling a plumber who takes the sink apart while the kitchen floods is the wrong order.

Tiny example: a struggling service fails every call. Three layers each try 4 times, so one user click becomes 4 x 4 x 4 = 64 calls on the poor service, making the outage worse. Retrying at only one layer fixes this.

Words to know:
- **Incident**: an unplanned outage or slowdown.
- **Mitigation**: a quick action that reduces harm, like rolling back.
- **Root cause**: the underlying reason the problem happened.
- **p50 / p99**: the typical time / the slow-tail time that 99% of requests beat.
- **Cascading failure**: one failing part dragging down the parts that call it.
- **Retry storm**: layered retries multiplying load on a failing service.
- **Span**: one timed step inside a trace of a request.
- **Consumer lag**: how far a message reader is behind.

## A method for "the system is slow / down"

```text
1 Scope       which users, endpoints, regions? since when? what changed (deploy, config, traffic)?
2 Golden      latency, traffic, errors, saturation per tier (RED/USE)
3 Localise    traces: which span grew? dependency dashboards
4 Hypothesise one cause at a time; confirm with data
5 Mitigate    rollback, shed load, fail over, scale, disable feature flag
6 Fix + learn root cause, blameless postmortem, action items, SLO impact
```

Mitigate first, investigate second: rolling back the last change is often the fastest fix.

## Scenarios

**1. p99 latency doubled after a deploy, p50 unchanged.** Suspect a slow path hit by a minority: new N+1 query, cache key change lowering hit ratio, GC pauses from larger allocations, a new synchronous dependency. Roll back; compare traces before/after.

**2. A downstream returns errors; your service's threads are exhausted and it goes down too.** Cascading failure: missing timeouts, unbounded retries, no bulkhead. Mitigate with circuit breaker and shedding; fix with timeouts, retry budgets, separate pools.

**3. Database CPU 100% at the top of every hour.** Synchronized cron jobs or cache entries expiring together (same TTL set at deploy). Add jitter, spread jobs, single-flight loads.

**4. One Kafka partition's lag keeps growing while others are fine.** Hot key on that partition or a poison message retried in place. Check key distribution and the consumer's error logs; salt keys or DLQ the message.

**5. Users see their own update disappear and reappear.** Read-your-writes broken by replica lag or multiple cache layers. Route post-write reads to primary or wait for LSN; check cache invalidation order.

**6. After a region failover, error rate stays high.** Cold caches, insufficient capacity in the surviving region, DNS TTLs ignored by clients, dependencies still pinned to the dead region. Shed load, warm caches gradually, pre-scale.

**7. Memory grows steadily on WebSocket gateways until OOM.** Connection leak (not cleaning up on close), unbounded per-connection buffers for slow consumers. Apply backpressure: bounded send queues, drop slow clients.

**8. Front-end: INP regressed from 150 ms to 450 ms.** Long tasks from a new third-party script or heavier hydration; check the Performance panel and long-animation-frame data; defer third parties, split components, yield.

```js run
// Retry storm amplification: each layer retries `r` times on failure; failure rate p at the bottom.
function attempts(layers, retries, p) {
  // expected calls to the bottom service per user request (all attempts fail independently with prob p)
  let calls = 1;
  for (let i = 0; i < layers; i++) {
    let expected = 0;
    for (let k = 0; k <= retries; k++) expected += Math.pow(p, k); // attempt k+1 happens if first k failed
    calls *= expected;
  }
  return calls;
}
for (const p of [0.01, 0.5, 1]) console.log(`failure ${p * 100}%: 3 layers x 3 retries -> ${attempts(3, 3, p).toFixed(1)} calls per request`);
```

At 100% failure, three layers each making 4 attempts turn one request into 64 calls on the struggling service: the outage feeds itself.

## Exercise: find the regressed span

Given span durations (ms) for the same endpoint before and after a deploy, print the span with the largest absolute increase in p99 and its delta. Compute p99 as the value at index `ceil(0.99 × n) - 1` of the sorted list.

```js exercise id=sd-regressed-span
const before = { db: [5, 6, 7, 8, 40], cache: [1, 1, 1, 2, 3], auth: [3, 3, 4, 4, 5] };
const after = { db: [5, 6, 7, 9, 45], cache: [1, 2, 30, 60, 90], auth: [3, 4, 4, 5, 6] };
const p99 = xs => { const s = [...xs].sort((a, b) => a - b); return s[Math.ceil(0.99 * s.length) - 1]; };
// TODO
console.log("?");
```

```text expect id=sd-regressed-span
cache +87ms
```

```js solution id=sd-regressed-span
const before = { db: [5, 6, 7, 8, 40], cache: [1, 1, 1, 2, 3], auth: [3, 3, 4, 4, 5] };
const after = { db: [5, 6, 7, 9, 45], cache: [1, 2, 30, 60, 90], auth: [3, 4, 4, 5, 6] };
const p99 = xs => { const s = [...xs].sort((a, b) => a - b); return s[Math.ceil(0.99 * s.length) - 1]; };
const deltas = Object.keys(before).map(k => [k, p99(after[k]) - p99(before[k])]).sort((a, b) => b[1] - a[1]);
console.log(deltas[0][0], "+" + deltas[0][1] + "ms");
```

## Interview check

**Q: Error rate spikes right after a deploy. First action?**
> Roll back (or disable the flag) to restore service, then investigate with the diff, traces and logs. Restoring service beats diagnosing in production.

**Q: How do you recognise a cascading failure?**
> Errors and latency spread upstream from one dependency, thread/connection pools saturate, retries rise. Break the chain with timeouts, circuit breakers, bulkheads and load shedding.

**Q: A single tenant makes the shared database slow for everyone. Short and long term?**
> Short: rate-limit or throttle that tenant, kill runaway queries. Long: per-tenant quotas, query limits, move big tenants to their own shard/cell.

**Q: Cache cluster restarted and the DB fell over. What would have prevented it?**
> Replicated cache (promote replicas instead of cold start), gradual warm-up, request coalescing, DB connection limits and load shedding so the DB degrades rather than collapses.

**Q: What makes a good postmortem?**
> Blameless timeline, impact in SLO terms, contributing factors (not one "root cause"), what went well, and owned, dated action items that prevent the class of failure.
