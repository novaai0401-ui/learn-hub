---
title: Autoscaling and deployment interaction
description: The HPA formula, why scaling lags, and how autoscaling interacts with rollouts and PDBs.
minutes: 12
objectives:
  - Apply the HPA formula with tolerance
  - Choose a scaling signal
  - Explain how autoscaling and rollouts interact
---

## Explain it like I'm 10

Autoscaling automatically adds or removes copies of your app based on load, such as CPU use. This lesson covers the formula behind it, why it always reacts a little late, and how it interacts with deployments and disruption limits.

Think of a café that opens more tills when the queue grows. The manager checks the queue every few minutes, decides how many tills are needed, and it takes time for staff to arrive and set up. So during a sudden rush, the queue grows before help arrives.

Tiny example: 4 copies at 90 percent CPU, target 60 percent. Desired = 4 times 90 divided by 60 = 6 copies. New copies take 40 seconds to start, so there is a lag. During a rolling update, the autoscaler and the rollout both change counts at once; the rollout's own maxUnavailable limits how many copies go down, while a disruption budget only limits evictions such as node drains, not the rollout.

Words to know:
- **Autoscaling**: changing capacity automatically.
- **HPA**: Kubernetes' Horizontal Pod Autoscaler, which changes copy count.
- **Target utilisation**: the level the autoscaler aims for.
- **Scaling lag**: delay between load rising and capacity arriving.
- **PDB (PodDisruptionBudget)**: a limit on how many copies may be down voluntarily.
- **Headroom**: spare capacity to absorb spikes.

HPA, VPA, KEDA and Karpenter details are in the Kubernetes track's module 8. The formula:

```text
desired = ceil(current * currentMetric / targetMetric)
```

with no action when the ratio is within a tolerance (10% by default).

Design issues:

- **Lag.** Metrics, scheduling and startup add minutes. Keep headroom, or scale predictively before a known peak. Fast startup is an availability feature.
- **Signal.** CPU is poor for I/O-bound services. Prefer RPS, concurrency or queue lag.
- **New pods in rollouts.** The HPA counts all the Deployment's pods, and percentage surge is computed from the current `replicas`, so a scale event during a rollout changes the bounds. Pods that are not ready, or have no metrics yet, are handled conservatively: they count as 0% on scale-up, which damps reaction during a rollout. A canary with too few pods can skew per-pod metrics.
- **Don't set `replicas` in GitOps** alongside an HPA, otherwise they fight.
- **PodDisruptionBudget** protects against evictions through the Eviction API, such as node drains. It does not limit crashes, and **a rolling update ignores it**: `maxUnavailable` governs rollouts.
- **Stabilisation.** Scale-down uses a 300 s window by default: the HPA acts on the highest recommendation in that window, which prevents flapping. Scale-up has no window by default.
- **Rounding.** `maxSurge` percentages round up and `maxUnavailable` rounds down, so 25%/25% of 10 means 3 surge and 2 unavailable.
- **Scale-down** kills pods, so graceful shutdown matters daily, not only at deploys.

```js run
const hpa = (cur, m, t) => Math.ceil(cur * m / t);
console.log(hpa(4, 90, 60));
```

## Exercise: HPA with tolerance

```js exercise id=hpa
function desired(current, metric, target, tolerance = 0.1) {
  return 0; // TODO
}
console.log(desired(4, 90, 60));
console.log(desired(4, 63, 60));
console.log(desired(10, 30, 60));
```

```text expect id=hpa
6
4
5
```

```js solution id=hpa
function desired(current, metric, target, tolerance = 0.1) {
  const ratio = metric / target;
  if (Math.abs(ratio - 1) <= tolerance) return current;
  return Math.ceil(current * ratio);
}
console.log(desired(4, 90, 60));
console.log(desired(4, 63, 60));
console.log(desired(10, 30, 60));
```

## Exercise: scale-down stabilisation

```js exercise id=stab
// recs is one recommendation per interval. The effective value is the max of the last w recs.
// Simplified: it models scale-down only.
function stabilise(recs, w) {
  return []; // TODO
}
console.log(stabilise([10, 4, 4, 4, 4, 4, 4], 5).join(" "));
```

```text expect id=stab
10 10 10 10 10 4 4
```

```js solution id=stab
function stabilise(recs, w) {
  return recs.map((_, i) => Math.max(...recs.slice(Math.max(0, i - w + 1), i + 1)));
}
console.log(stabilise([10, 4, 4, 4, 4, 4, 4], 5).join(" "));
```

## Exercise: connection budget in a rollout

```js exercise id=conn
// Peak pods = maxReplicas + ceil(maxReplicas * surgePct). Return "<connections> ok" or "<connections> over".
function conn(maxReplicas, surgePct, pool, dbMax) {
  return ""; // TODO
}
console.log(conn(20, 0.25, 10, 250));
console.log(conn(20, 0.25, 12, 250));
```

```text expect id=conn
250 ok
300 over
```

```js solution id=conn
function conn(maxReplicas, surgePct, pool, dbMax) {
  const c = (maxReplicas + Math.ceil(maxReplicas * surgePct)) * pool;
  return `${c} ${c <= dbMax ? "ok" : "over"}`;
}
console.log(conn(20, 0.25, 10, 250));
console.log(conn(20, 0.25, 12, 250));
```

## Interview check

**Q: Why not autoscale on CPU for Node services?**
> CPU may stay low while the event loop or connection pool saturates. Use concurrency, latency or queue depth.

**Q: Traffic spikes in 30 seconds but pods take 3 minutes. What do you do?**
> Keep headroom, schedule scale-up for known events, cut startup time, and shed load at the edge.

**Q: HPA and VPA on the same metric?**
> They conflict on CPU or memory. Use custom metrics for HPA, or VPA in recommendation mode.

**Q: What does a PDB protect against?**
> Voluntary evictions, such as node drains during upgrades. It does not cover crashes, and it does not throttle a Deployment's rolling update. `minAvailable` equal to the replica count blocks all drains, which stalls node upgrades.

**Q: What about database limits?**
> Scaling pods multiplies connections: `(maxReplicas + surge) x pool` must fit under the database limit, or the autoscaler and rollout cause the outage. Cap max replicas or use a pooler such as PgBouncer, and scale on the real bottleneck.
