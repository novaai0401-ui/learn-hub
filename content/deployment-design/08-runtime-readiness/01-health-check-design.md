---
title: Health check design
description: Startup, liveness and readiness semantics, shallow versus deep checks, and the cascade failure.
minutes: 12
objectives:
  - Match each probe to its action
  - Avoid dependency checks in liveness
  - Compute how many instances a failed dependency removes
---

## Explain it like I'm 10

Health checks are small questions the platform asks your app regularly: "Have you finished starting? Are you still alive? Are you ready for visitors?" Answering them well prevents both dead apps getting traffic and healthy apps being restarted by mistake.

Think of a nurse checking on a patient. "Are you awake yet?" is startup. "Is your heart beating?" is liveness; if not, take action. "Are you ready to see visitors?" is readiness; if not, ask visitors to wait, but do not panic.

Tiny example: the liveness check only asks "is the process responding?" The readiness check also asks "can I reach my database?" If liveness checked the database too, a 30-second database outage would make every app restart at once, which makes things worse: a cascade failure.

Words to know:
- **Probe**: a regular health check by the platform.
- **Startup probe**: waits until the app has finished starting.
- **Liveness probe**: restarts the app if it is stuck.
- **Readiness probe**: removes the app from traffic until ready.
- **Shallow / deep check**: checks only itself / also checks dependencies.
- **Cascade failure**: one failure triggering many others.

Probe syntax is in the Kubernetes track (`03-pods/03-probes`) and Docker's `HEALTHCHECK` in its track. The design points:

| Probe | Failure action | Question |
|---|---|---|
| Startup | Kill after threshold | Has it finished booting? |
| Readiness | Remove from traffic | Can it serve now? |
| Liveness | **Restart** | Is it stuck in a way only a restart fixes? |

**The classic cascade**: liveness checks the database; the database blips; all pods restart at once; startup storms the recovering database; the outage is now much longer. Liveness must check only the process itself.

Readiness with a dependency check is more subtle. If all pods depend on one database, they all go unready and clients get a connection failure instead of a useful 503. Better to include dependencies only if another instance could succeed, and to degrade instead.

Load balancers often **fail open** when all targets are unhealthy (AWS ALB does), showing that designers expect this failure. A Kubernetes Service does not: with no ready pods it has no endpoints.

```js run
const pods = 10;
const afterDbBlip = deepLiveness => deepLiveness ? 0 : pods;
console.log("deep liveness survivors", afterDbBlip(true));
console.log("shallow liveness survivors", afterDbBlip(false));
```

## Probe timing

Time to act is `periodSeconds x failureThreshold`, with defaults of 10 s, 3 failures and a 1 s timeout, so a stuck pod keeps traffic for up to about 30 s. The startup allowance is computed the same way: `failureThreshold: 30` with `periodSeconds: 10` allows 300 s. While the startup probe runs, liveness and readiness are off. Liveness restarts follow the `restartPolicy` with growing backoff (CrashLoopBackOff, capped at 5 minutes), and readiness keeps running for the pod's whole life, so a pod can leave and rejoin traffic.

```yaml
startupProbe:  { httpGet: { path: /healthz, port: 8080 }, periodSeconds: 10, failureThreshold: 30 }
readinessProbe: { httpGet: { path: /ready, port: 8080 }, periodSeconds: 5, failureThreshold: 2 }
livenessProbe: { httpGet: { path: /healthz, port: 8080 }, periodSeconds: 10, failureThreshold: 3, timeoutSeconds: 3 }
```

Readiness also gates rollouts: a version that never turns ready stalls, which is the safety. With an external load balancer the cloud's own health check is a separate loop, so the AWS Load Balancer Controller offers pod readiness gates to hold a rollout until the target is actually healthy.

## Exercise: probe action

```js exercise id=probe
// Given a failing probe, return the action:
// liveness -> "restart", readiness -> "remove-from-lb",
// startup -> "restart" if failures >= threshold, else "wait".
function action(probe, failures, threshold) {
  return ""; // TODO
}
console.log(action("liveness", 3, 3), action("readiness", 3, 3), action("startup", 2, 3), action("startup", 3, 3));
```

```text expect id=probe
restart remove-from-lb wait restart
```

```js solution id=probe
function action(probe, failures, threshold) {
  if (probe === "liveness") return "restart";
  if (probe === "readiness") return "remove-from-lb";
  return failures >= threshold ? "restart" : "wait";
}
console.log(action("liveness", 3, 3), action("readiness", 3, 3), action("startup", 2, 3), action("startup", 3, 3));
```

## Exercise: dependency blast radius

```js exercise id=removed
// pods: { deps: [names checked by readiness] }. When dep fails, pods checking it go unready.
// Return "R/N serving=S", adding " outage" if S is 0.
function removed(pods, dep) {
  return ""; // TODO
}
const mixed = [{ deps: ["db"] }, { deps: ["db", "cache"] }, { deps: ["cache"] }, { deps: [] }];
console.log(removed(mixed, "db"));
console.log(removed([{ deps: ["db"] }, { deps: ["db"] }, { deps: ["db"] }], "db"));
```

```text expect id=removed
2/4 serving=2
3/3 serving=0 outage
```

```js solution id=removed
function removed(pods, dep) {
  const r = pods.filter(p => p.deps.includes(dep)).length, s = pods.length - r;
  return `${r}/${pods.length} serving=${s}${s === 0 ? " outage" : ""}`;
}
const mixed = [{ deps: ["db"] }, { deps: ["db", "cache"] }, { deps: ["cache"] }, { deps: [] }];
console.log(removed(mixed, "db"));
console.log(removed([{ deps: ["db"] }, { deps: ["db"] }, { deps: ["db"] }], "db"));
```

## Interview check

**Q: Should liveness check the database?**
> No. A restart cannot fix the database, and synchronised restarts amplify the failure: every pod reconnects at once, with cold caches, into a database that is trying to recover. Liveness should detect only states a restart cures, such as a deadlock.

**Q: Why have a startup probe?**
> It gives slow starters time without weakening liveness, which begins only after it succeeds.

**Q: Shallow or deep health endpoint?**
> Shallow for liveness; readiness reflects whether this instance can serve; deep checks go to monitoring.

**Q: A pod passes readiness but returns 500s. Why?**
> The endpoint checks too little. Align readiness with real work, and rely on error-rate canary gates too.

**Q: What is a safe liveness timeout?**
> Long enough to survive GC pauses and load spikes, because the default 1 s timeout restarts busy pods exactly when capacity is scarce, which pushes more load onto the rest. Set it from observed endpoint latency under peak load, keep the handler free of I/O, and allow several failures.
