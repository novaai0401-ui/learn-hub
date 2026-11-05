---
title: ReplicaSets, Deployments and rolling-update maths
description: How a Deployment manages ReplicaSets, the exact maxSurge/maxUnavailable rounding rules, minReadySeconds and progressDeadlineSeconds, and a step-by-step rollout simulator.
minutes: 16
objectives:
  - Explain the Deployment -> ReplicaSet -> Pod hierarchy and pod-template-hash
  - Compute surge and unavailability bounds from percentages with correct rounding
  - Simulate a rolling update step by step
  - Explain why a rollout stalls and how progressDeadlineSeconds reports it
---

## Explain it like I'm 10

A Deployment is how you usually run a stateless app. It manages ReplicaSets, each holding one version of your Pods, and moves from the old one to the new one gradually during an update.

Think of replacing the chairs in a classroom while lessons continue. maxSurge says how many extra chairs you may bring in at once. maxUnavailable says how many seats may be empty at once. You bring a new chair, check it is sturdy (ready), remove an old one, and repeat.

Tiny example: 10 replicas with maxSurge 25 percent and maxUnavailable 25 percent. Surge rounds up to 3 and unavailable rounds down to 2, so you can have up to 13 Pods and must keep at least 8 ready. minReadySeconds 10 means a new Pod must stay ready for 10 seconds before it counts. If the rollout makes no progress for progressDeadlineSeconds, it is marked as failed.

Words to know:
- **Deployment**: manages a stateless app and its updates.
- **ReplicaSet**: keeps a set number of identical Pods.
- **Rolling update**: replacing Pods gradually.
- **maxSurge / maxUnavailable**: extra Pods allowed / unavailable Pods allowed.
- **minReadySeconds**: how long a Pod must be ready to count as available.
- **progressDeadlineSeconds**: how long before a stuck rollout is reported.

## The hierarchy

```text
Deployment web  (spec.template, strategy, revisionHistoryLimit: 10)
  |-- ReplicaSet web-7d9f8c6b5   (pod-template-hash=7d9f8c6b5, image 1.4.1)  replicas 0 (kept for rollback)
  |-- ReplicaSet web-5c6b8f9d4   (pod-template-hash=5c6b8f9d4, image 1.4.2)  replicas 3
        |-- web-5c6b8f9d4-abcde ... Pods
```

Any change to `spec.template` (image, env, annotations on the template) gives a new template hash, so a **new
ReplicaSet**. The Deployment controller scales the new one up and the old one down. Changing `replicas` alone does
**not** create a new ReplicaSet.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: web }
spec:
  replicas: 10
  minReadySeconds: 5               # must stay Ready this long to count as Available
  progressDeadlineSeconds: 600     # then condition Progressing=False, reason ProgressDeadlineExceeded
  revisionHistoryLimit: 10
  strategy:
    type: RollingUpdate            # or Recreate (kill all, then create: downtime, but never two versions)
    rollingUpdate:
      maxSurge: 25%                # default
      maxUnavailable: 25%          # default
  selector: { matchLabels: { app: web } }
  template:
    metadata: { labels: { app: web } }
    spec:
      containers: [{ name: web, image: registry.example.com/web:1.4.2 }]
```

## The maths

* `maxSurge` as a percentage **rounds up**. `maxUnavailable` **rounds down**. Both cannot be 0.
* During the rollout: **total Pods <= replicas + maxSurge** and **available Pods >= replicas - maxUnavailable**.

| replicas | maxSurge | maxUnavailable | max total | min available |
|---|---|---|---|---|
| 10 | 25% -> ceil(2.5)=3 | 25% -> floor(2.5)=2 | 13 | 8 |
| 3 | 25% -> 1 | 25% -> 0 | 4 | 3 (one at a time, never below 3) |
| 4 | 0 | 1 | 4 | 3 (no extra capacity needed) |
| 1 | 25% -> 1 | 25% -> 0 | 2 | 1 |

`maxSurge: 1, maxUnavailable: 0` is the safe choice for small services: never below capacity. It costs one extra Pod
of headroom, and the rollout fails to progress if the cluster cannot fit that Pod.

## Simulation: rollout steps

Each tick: the controller scales the new ReplicaSet up as far as the surge allows, then scales old Pods down as far as
availability allows. New Pods take one tick to become available. **Simplifications:** one tick is "pods become ready",
no `minReadySeconds`, and every new Pod becomes ready.

```js run
function bounds(replicas, surge, unavail) {
  const pct = (v, round) => typeof v === "string" ? round(replicas * parseInt(v) / 100) : v;
  const s = pct(surge, Math.ceil), u = pct(unavail, Math.floor);
  if (s === 0 && u === 0) throw new Error("maxSurge and maxUnavailable cannot both be 0");
  return { maxTotal: replicas + s, minAvail: replicas - u };
}

function rollout(replicas, surge, unavail) {
  const { maxTotal, minAvail } = bounds(replicas, surge, unavail);
  let oldR = replicas, newReady = 0, newPending = 0, tick = 0;
  console.log(`maxTotal=${maxTotal} minAvailable=${minAvail}`);
  while (newReady < replicas || oldR > 0) {
    newReady += newPending; newPending = 0;                   // last tick's new Pods are now Ready
    const up = Math.min(maxTotal - (oldR + newReady), replicas - newReady);
    newPending = Math.max(0, up);
    const down = Math.min(oldR, (oldR + newReady) - minAvail); // only Ready Pods count as available
    oldR -= Math.max(0, down);
    console.log(`t${tick++}: old=${oldR} newReady=${newReady} newStarting=${newPending} total=${oldR + newReady + newPending}`);
  }
}
rollout(10, "25%", "25%");
```

## Why rollouts stall

* New Pods never become Ready (bad probe, crash, bad config). With `maxUnavailable: 0` old Pods are never removed, so
  you are safe but stuck. `kubectl rollout status` waits, and after `progressDeadlineSeconds` the condition says
  `ProgressDeadlineExceeded`. Kubernetes does **not** roll back automatically. Argo Rollouts or your pipeline must.
* Surge Pods cannot be scheduled (no capacity, quota exceeded): stuck `Pending`.
* A PodDisruptionBudget does **not** block Deployment rollouts. PDBs only guard *evictions* (drain). A rollout respects
  its own `maxUnavailable`.

## Exercise: compute the bounds

Implement `bounds(replicas, maxSurge, maxUnavailable)` returning `[maxTotal, minAvailable]`. Values may be integers
or percentage strings. Throw `"invalid: both zero"` when both resolve to 0.

```js exercise id=rolling-bounds
function bounds(replicas, maxSurge, maxUnavailable) {
  // TODO
  return [0, 0];
}
console.log(bounds(10, "25%", "25%"));
console.log(bounds(3, "25%", "25%"));
console.log(bounds(5, "50%", 0));
console.log(bounds(7, 0, "30%"));
try { console.log(bounds(2, "10%", "10%")); } catch (e) { console.log(e.message); }
```

```text expect id=rolling-bounds
[
  13,
  8
]
[
  4,
  3
]
[
  8,
  5
]
[
  7,
  5
]
[
  3,
  2
]
```

```js solution id=rolling-bounds
function bounds(replicas, maxSurge, maxUnavailable) {
  const res = (v, round) => typeof v === "string" ? round(replicas * parseInt(v, 10) / 100) : v;
  const s = res(maxSurge, Math.ceil), u = res(maxUnavailable, Math.floor);
  if (s === 0 && u === 0) throw new Error("invalid: both zero");
  return [replicas + s, replicas - u];
}
console.log(bounds(10, "25%", "25%"));
console.log(bounds(3, "25%", "25%"));
console.log(bounds(5, "50%", 0));
console.log(bounds(7, 0, "30%"));
try { console.log(bounds(2, "10%", "10%")); } catch (e) { console.log(e.message); }
```

Note the last case: `10%` of 2 surges to `ceil(0.2) = 1`, so it is **not** both zero. Rounding up on surge protects
you here.

## Interview check

**Q: 10 replicas, default strategy. What are the Pod-count bounds during the rollout?**
> maxSurge 25% rounds up to 3 and maxUnavailable 25% rounds down to 2. So at most 13 Pods exist, and at least 8 are available.

**Q: What makes a Deployment create a new ReplicaSet?**
> Any change to the Pod template, which changes `pod-template-hash`. Scaling `replicas` does not. That is why config changes from a ConfigMap do not roll Pods unless you put a checksum annotation in the template.

**Q: Does Kubernetes roll back a failed rollout automatically?**
> No. It marks `Progressing=False` with reason `ProgressDeadlineExceeded` after `progressDeadlineSeconds`. Rollback is `kubectl rollout undo`, or automated by Argo Rollouts, Flagger or your CD pipeline (Harness, for example).

**Q: When would you choose Recreate?**
> When two versions must never run together: an incompatible schema migration, a singleton that holds a lock, or a ReadWriteOnce volume that only one Pod can mount. You accept downtime.

**Q: What does `minReadySeconds` protect against?**
> Pods that pass readiness and then crash seconds later. A new Pod must stay Ready for that long before it counts as available and before the rollout removes more old Pods.
