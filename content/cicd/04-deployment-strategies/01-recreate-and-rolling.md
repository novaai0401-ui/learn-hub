---
title: Recreate and rolling updates
description: Kubernetes Deployment strategies, maxSurge and maxUnavailable maths, readiness gating, version skew and when rolling is not enough.
minutes: 14
objectives:
  - Compute pod counts during a rolling update from maxSurge and maxUnavailable
  - Explain how readiness probes and minReadySeconds gate progress
  - Identify the version-skew risks of rolling updates
---

## Explain it like I'm 10

There are two basic ways Kubernetes replaces an old app version with a new one. Recreate stops all old copies, then starts new ones: simple but with downtime. Rolling replaces a few copies at a time, so the app stays up.

Think of a café changing its menu. Recreate: close for an hour, change everything, reopen. Rolling: swap the menu at one table at a time while customers keep eating. During rolling, some tables have the old menu and some the new, so both menus must make sense to the kitchen.

Tiny example: 4 copies, maxSurge 1, maxUnavailable 0. Kubernetes adds 1 new copy (5 total), waits until it passes its readiness check, removes 1 old copy, and repeats. You never have fewer than 4 ready copies.

Words to know:
- **Recreate**: stop everything old, then start new; brief downtime.
- **RollingUpdate**: gradual replacement, the Kubernetes default.
- **maxSurge**: extra copies allowed during the update.
- **maxUnavailable**: copies allowed to be not ready during the update.
- **Readiness gating**: only counting a new copy once it is ready.
- **Version skew**: old and new versions running at the same time.

## Strategies at a glance

| Strategy | Mechanism | Downtime | Extra capacity | Rollback speed | Two versions live? |
|---|---|---|---|---|---|
| Recreate | Kill all old, start all new | Yes | None | Slow (redeploy) | No |
| Rolling | Replace pods in batches | No | `maxSurge` | Medium (roll back the same way) | Yes, during rollout |
| Blue/green | Full new stack, switch traffic | No | 100% | Instant (switch back) | Briefly |
| Canary | Small % on new, analyse, expand | No | Small | Fast (route away) | Yes, deliberately |

Recreate is valid when two versions **cannot** coexist (an exclusive lock on a resource, an incompatible schema with no expand/contract possible) or capacity is too scarce (large GPU workloads).

## Kubernetes rolling update

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: shop-web }
spec:
  replicas: 10
  minReadySeconds: 10
  progressDeadlineSeconds: 600
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 25%        # default 25%, rounded UP
      maxUnavailable: 25%  # default 25%, rounded DOWN
  template:
    spec:
      containers:
        - name: web
          image: registry.example.com/shop/web@sha256:9f2c...
          readinessProbe:
            httpGet: { path: /api/health/ready, port: 3000 }
            periodSeconds: 5
```

Rules: with `replicas = R`, total pods never exceed `R + ceil(R * surge%)` and available pods never drop below `R - floor(R * unavailable%)`. Both cannot be 0. A pod counts as available only after it is Ready for `minReadySeconds`. If progress stalls beyond `progressDeadlineSeconds`, the Deployment reports `Progressing=False` (reason `ProgressDeadlineExceeded`); Kubernetes does **not** roll back automatically - your pipeline (Harness, Argo Rollouts) must.

```bash
kubectl rollout status deployment/shop-web --timeout=10m
kubectl rollout undo deployment/shop-web
```

```text
Sample output
Waiting for deployment "shop-web" rollout to finish: 5 out of 10 new replicas have been updated...
Waiting for deployment "shop-web" rollout to finish: 3 old replicas are pending termination...
deployment "shop-web" successfully rolled out
```

```js run
function bounds(replicas, surge, unavail) {
  const pct = (v, round) => typeof v === "string" ? round(replicas * parseInt(v) / 100) : v;
  let maxSurge = pct(surge, Math.ceil), maxUnavailable = pct(unavail, Math.floor);
  if (maxSurge === 0 && maxUnavailable === 0) maxUnavailable = 1; // API validation rejects 0/0; this keeps the demo going
  return { maxTotal: replicas + maxSurge, minAvailable: replicas - maxUnavailable };
}
console.log(bounds(10, "25%", "25%"));
console.log(bounds(3, "25%", "25%"));
console.log(bounds(4, 1, 0));
```

Note the `3 replicas` case: 25% of 3 rounds surge up to 1 and unavailable down to 0, so the rollout is strictly surge-one-then-remove-one.

## Version skew

During a rolling update both versions serve traffic. For a Next.js app this means a browser holding HTML from v1 can request a JS chunk that only v1 pods serve, or call an API route whose shape v2 changed. Mitigations: keep old static assets available (upload `_next/static` to a CDN/bucket that keeps previous builds, since hashed filenames do not collide), set Next.js `deploymentId` / skew protection where the platform supports it, and make APIs backward compatible across one version.

## Exercise: simulate rollout steps

Simulate a rollout where every step the controller (1) scales up new pods as far as `maxTotal` allows, then (2) all new pods become ready, then (3) scales down old pods as far as `minAvailable` allows. Print one line per step: `step N: old=X new=Y` after step (3), until old=0 and new=replicas. Assume new pods become ready instantly in phase 2. Use integer `maxSurge` and `maxUnavailable`.

```js exercise id=rollout-steps
function simulate(replicas, maxSurge, maxUnavailable) {
  // TODO
}
simulate(4, 1, 1);
console.log("--");
simulate(5, 2, 0);
```

```text expect id=rollout-steps
step 1: old=2 new=1
step 2: old=0 new=3
step 3: old=0 new=4
--
step 1: old=3 new=2
step 2: old=1 new=4
step 3: old=0 new=5
```

```js solution id=rollout-steps
function simulate(replicas, maxSurge, maxUnavailable) {
  let old = replicas, nu = 0, step = 0;
  const maxTotal = replicas + maxSurge, minAvailable = replicas - maxUnavailable;
  while (old > 0 || nu < replicas) {
    step++;
    nu = Math.min(replicas, nu + (maxTotal - old - nu));
    const available = old + nu;
    const canRemove = Math.min(old, available - minAvailable);
    old -= canRemove;
    console.log(`step ${step}: old=${old} new=${nu}`);
  }
}
simulate(4, 1, 1);
console.log("--");
simulate(5, 2, 0);
```

Simplification: the real controller acts on events continuously and pods become ready at different times; the bounds are the same.

## Interview check

**Q: Replicas 10, maxSurge 25%, maxUnavailable 25%. Bounds?**
> Surge rounds up to 3 so at most 13 pods; unavailable rounds down to 2 so at least 8 available.

**Q: Does Kubernetes roll back a failed rolling update automatically?**
> No. It marks the Deployment `ProgressDeadlineExceeded` and stops. Rollback is done by the pipeline, an operator like Argo Rollouts, or `kubectl rollout undo`.

**Q: What makes a rolling update unsafe for users even though no pod errored?**
> Version skew: users with old HTML requesting removed assets, or old and new pods disagreeing on API or session format, and a schema change that one version cannot handle.

**Q: Why is a readiness probe critical for rolling updates?**
> The controller only counts Ready pods as available. Without a real readiness check, it removes old pods while new ones cannot yet serve, causing errors.

**Q: When would you pick Recreate?**
> When versions cannot run side by side (singleton consumers with exclusive locks, incompatible migrations) or capacity cannot surge, and a short outage is acceptable.
