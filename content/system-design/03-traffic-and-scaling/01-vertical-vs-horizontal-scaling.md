---
title: Vertical vs horizontal scaling
description: Scale up vs scale out, statelessness, where state goes, Amdahl's law and autoscaling on Kubernetes.
minutes: 12
objectives:
  - Compare vertical and horizontal scaling and their limits
  - Make a service stateless by moving session and files out of the process
  - Explain why adding nodes gives diminishing returns (Amdahl, coordination)
---

## Explain it like I'm 10

When an app gets more users than one computer can handle, you have two choices: buy a bigger computer, or add more computers. This lesson is about when each makes sense and what you must change to make "more computers" work.

Think of a lemonade stand. Vertical scaling is giving your one helper a giant jug and faster hands. Horizontal scaling is hiring five more helpers with their own tables. Five helpers only work if any of them can serve any customer, so the recipe and the money box cannot live in one helper's pocket.

Tiny example: one server handles 100 requests per second. Four identical servers can handle about 400, but only if a user's login does not live only on server 1. If half the work must happen in one place, even a huge team never gets more than twice as fast.

Words to know:
- **Vertical scaling**: making one machine bigger (more CPU, memory).
- **Horizontal scaling**: adding more machines that share the work.
- **Stateless service**: a server that keeps nothing about you between requests, so any copy can answer.
- **Session**: the remembered facts about a logged-in user.
- **Sticky session**: always sending one user to the same server.
- **Amdahl's law**: the part of a job that cannot be shared limits how much extra helpers can speed it up.
- **Autoscaling**: adding or removing servers automatically based on load.

## Scale up vs scale out

| | Vertical (bigger box) | Horizontal (more boxes) |
|---|---|---|
| Effort | none in code | needs stateless design, LB, partitioning |
| Ceiling | largest instance; price grows super-linearly | effectively high, but coordination costs grow |
| Failure | single point of failure | redundancy for free |
| Typical | databases first, caches | web/app tiers, stateless workers |

A good default: scale stateless tiers horizontally, scale databases vertically as long as you can (plus read replicas), shard only when forced.

## Stateless services

A service is horizontally scalable when any replica can serve any request. Move state out:

- Sessions → signed cookie / JWT, or a shared store (Redis).
- Uploaded files → object storage (S3), not local disk.
- In-memory caches → fine, but treat as optional (each replica warms separately).
- Scheduled jobs → a leader-elected or queue-driven worker, not "every replica runs cron".

Sticky sessions are a crutch: they unbalance load and lose sessions on node death.

## Diminishing returns

**Amdahl's law:** speedup with N workers = 1 / (s + (1 - s)/N) where `s` is the serial fraction. The **Universal Scalability Law** adds a coherency (crosstalk) term so throughput can actually go **down** after a point (lock contention, cache invalidation chatter).

```js run
const amdahl = (s, n) => 1 / (s + (1 - s) / n);
// USL: C(n) = n / (1 + a(n-1) + b n (n-1)); a = contention, b = coherency
const usl = (a, b, n) => n / (1 + a * (n - 1) + b * n * (n - 1));
for (const n of [1, 4, 16, 64, 256]) {
  console.log(`n=${String(n).padStart(3)} amdahl(5% serial)=${amdahl(0.05, n).toFixed(1)}x  usl=${usl(0.05, 0.001, n).toFixed(1)}x`);
}
```

## Autoscaling on Kubernetes

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: api }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: api }
  minReplicas: 3
  maxReplicas: 50
  metrics:
    - type: Resource
      resource: { name: cpu, target: { type: Utilization, averageUtilization: 60 } }
```

HPA computes `desired = ceil(current × currentMetric / target)`. Scale-up takes time (pod start, JIT warm-up), so keep headroom and scale on a leading signal (queue depth, RPS) where possible.

## Exercise: HPA desired replicas

Implement the HPA formula with a 10% tolerance (no change if `|ratio - 1| <= 0.1`) and clamp to min/max. Print desired replicas for each sample.

```js exercise id=sd-hpa
function desired(current, metric, target, min, max) {
  // TODO
  return current;
}
const samples = [[4, 90, 60], [4, 63, 60], [10, 20, 60], [40, 120, 60]];
for (const [c, m, t] of samples) console.log(c, m, "->", desired(c, m, t, 3, 50));
```

```text expect id=sd-hpa
4 90 -> 6
4 63 -> 4
10 20 -> 4
40 120 -> 50
```

```js solution id=sd-hpa
function desired(current, metric, target, min, max) {
  const ratio = metric / target;
  if (Math.abs(ratio - 1) <= 0.1) return current;
  return Math.min(max, Math.max(min, Math.ceil(current * ratio)));
}
const samples = [[4, 90, 60], [4, 63, 60], [10, 20, 60], [40, 120, 60]];
for (const [c, m, t] of samples) console.log(c, m, "->", desired(c, m, t, 3, 50));
```

## Interview check

**Q: When do you scale vertically?**
> When the component is hard to distribute (a relational primary), when you are below the largest cost-effective instance, or as a quick fix while you design horizontal scaling.

**Q: What makes a service stateless?**
> No request depends on data held only in that process: sessions, files, locks and jobs live in shared stores, so any replica can serve any request and replicas can be killed at will.

**Q: Why does adding servers sometimes reduce throughput?**
> Coordination costs: lock contention, cache coherency traffic, more connections to the database. The USL models this with a coherency term that grows with n².

**Q: What is wrong with sticky sessions?**
> Uneven load, session loss on node failure, and harder deploys. Use them only for connection-oriented protocols or as a transitional crutch.

**Q: Why might CPU-based autoscaling lag a traffic spike?**
> Metrics are scraped periodically, pods take time to start and warm up, and HPA has stabilisation windows. Scale on queue depth or RPS, keep headroom, or pre-scale for known events.
