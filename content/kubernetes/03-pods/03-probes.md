---
title: Liveness, readiness and startup probes
description: What each probe does, the four probe mechanisms, the timing parameters, classic misconfigurations, and a probe-failure timeline simulator.
minutes: 15
objectives:
  - State exactly what kubelet does when each probe fails
  - Tune initialDelaySeconds, periodSeconds, timeoutSeconds, failureThreshold, successThreshold
  - Avoid liveness probes that cause cascading restarts
  - Simulate a probe timeline and predict restarts and readiness changes
---

## Explain it like I'm 10

Probes are health checks Kubernetes runs on your containers. Each type has a different consequence: one restarts the container, one takes it out of traffic, and one gives a slow starter time before the others begin.

Think of a nurse with a new patient. "Has the patient woken up yet?" (startup probe): while the answer is no, nobody else checks. "Is the patient alive?" (liveness): if no, emergency action, which here means a restart. "Can the patient see visitors?" (readiness): if no, visitors are asked to wait, but nothing drastic happens.

Tiny example: readiness checks /ready every 5 seconds; after 3 failures the Pod is removed from the Service, and it rejoins when it passes again. Liveness checks /live every 10 seconds with failureThreshold 3, so a stuck app is restarted after about 30 seconds. Making liveness depend on the database is a classic mistake: a database blip restarts everything.

Words to know:
- **Startup probe**: holds off other probes until the app has started.
- **Liveness probe**: restarts the container on failure.
- **Readiness probe**: removes the Pod from Service endpoints on failure.
- **Mechanisms**: HTTP GET, TCP socket, exec command and gRPC.
- **periodSeconds / failureThreshold**: how often / how many failures in a row.
- **initialDelaySeconds / timeoutSeconds**: wait before first check / how long each check may take.

## Three probes, three different consequences

| Probe | On failure | Use it for |
|---|---|---|
| **startupProbe** | After `failureThreshold` failures the container is **killed** (restart policy applies). While it runs, liveness and readiness are **disabled** | Slow starters (JVM warm-up, migrations) so liveness does not kill them |
| **livenessProbe** | After `failureThreshold` consecutive failures, kubelet **restarts the container** | Detecting a wedged process (deadlock) that cannot recover by itself |
| **readinessProbe** | Pod condition `Ready=False`, so it is **removed from Service endpoints**. No restart | "Can I take traffic right now?" (warming up, overloaded, draining) |

Mechanisms: `httpGet` (2xx/3xx = success), `tcpSocket`, `exec` (exit 0), `grpc` (GA 1.27).

```yaml
containers:
  - name: api
    image: registry.example.com/api:2.3.0
    ports: [{ containerPort: 8080 }]
    startupProbe:
      httpGet: { path: /actuator/health/liveness, port: 8080 }
      periodSeconds: 5
      failureThreshold: 24          # up to 120 s to start
    livenessProbe:
      httpGet: { path: /actuator/health/liveness, port: 8080 }
      periodSeconds: 10
      timeoutSeconds: 2
      failureThreshold: 3           # ~30 s of failures -> restart
    readinessProbe:
      httpGet: { path: /actuator/health/readiness, port: 8080 }
      periodSeconds: 5
      failureThreshold: 2
      successThreshold: 1
```

Defaults: `periodSeconds: 10`, `timeoutSeconds: 1`, `failureThreshold: 3`, `successThreshold: 1` (it must be 1 for
liveness and startup), `initialDelaySeconds: 0`.

## The rules seniors are expected to know

1. **Liveness must not check dependencies.** If liveness calls the database and the database blips, *every* replica
   restarts at once, a self-inflicted outage. Liveness asks "is this process alive?". Readiness may consider
   dependencies, carefully.
2. **Prefer a startupProbe over a long `initialDelaySeconds`.** The startup probe ends as soon as the app is up.
   A big initial delay also delays detection after every restart.
3. **Readiness gates rollouts.** A Deployment counts a new Pod as available only when it is Ready (plus
   `minReadySeconds`). A wrong readiness probe therefore either stalls rollouts or lets broken Pods take traffic.
4. **Timeouts:** `timeoutSeconds: 1` with a GC-pausing JVM gives flaky probes. Size it.
5. Spring Boot exposes `/actuator/health/liveness` and `/readiness` automatically on Kubernetes (2.3+). For a Next.js
   server, add a cheap `/api/healthz` route that does not render pages.

## Simulation: probe timeline

**Simplifications:** probes run exactly on period boundaries, a restart is instant, and the app resets its own
health on restart (here, the scripted results simply continue).

```js run
function timeline({ period, failureThreshold }, results) {
  let fails = 0, restarts = 0; const log = [];
  results.forEach((ok, i) => {
    const t = i * period;
    if (ok) { fails = 0; log.push(`t=${t}s ok`); return; }
    fails++;
    log.push(`t=${t}s FAIL (${fails}/${failureThreshold})`);
    if (fails === failureThreshold) { restarts++; fails = 0; log.push(`t=${t}s -> liveness: restart container (#${restarts})`); }
  });
  return log;
}
timeline({ period: 10, failureThreshold: 3 }, [true, false, false, true, false, false, false, true])
  .forEach(l => console.log(l));
```

## Exercise: readiness, not liveness

Write `readiness(cfg, results)` for a readinessProbe that has `failureThreshold` **and** `successThreshold`.
The Pod starts not-ready. It becomes ready after `successThreshold` consecutive successes and becomes not-ready after
`failureThreshold` consecutive failures. Return the times (`t=..s`) at which readiness *changes*, as
`t=Xs Ready` / `t=Xs NotReady`.

```js exercise id=readiness-timeline
function readiness({ period, failureThreshold, successThreshold }, results) {
  const changes = [];
  // TODO
  return changes;
}
const r = [true, true, false, true, false, false, true, true, true];
console.log(readiness({ period: 5, failureThreshold: 2, successThreshold: 2 }, r).join("\n"));
```

```text expect id=readiness-timeline
t=5s Ready
t=25s NotReady
t=35s Ready
```

```js solution id=readiness-timeline
function readiness({ period, failureThreshold, successThreshold }, results) {
  const changes = [];
  let ready = false, ok = 0, bad = 0;
  results.forEach((pass, i) => {
    if (pass) { ok++; bad = 0; } else { bad++; ok = 0; }
    if (!ready && ok >= successThreshold) { ready = true; changes.push(`t=${i * period}s Ready`); }
    if (ready && bad >= failureThreshold) { ready = false; changes.push(`t=${i * period}s NotReady`); }
  });
  return changes;
}
const r = [true, true, false, true, false, false, true, true, true];
console.log(readiness({ period: 5, failureThreshold: 2, successThreshold: 2 }, r).join("\n"));
```

A Pod that should restart after about 30 seconds of failures needs `periodSeconds x failureThreshold` of about 30.

## Interview check

**Q: Readiness fails. Does the container restart?**
> No. The Pod is marked NotReady and removed from Service endpoints. Only liveness and startup failures restart a container.

**Q: Why is checking the database in a liveness probe dangerous?**
> A shared dependency failure makes every replica fail liveness at the same moment. They all restart together, which turns a dependency blip into a full outage, and the restarts can storm the database. Keep liveness to the process itself.

**Q: Startup probe vs `initialDelaySeconds`?**
> The startup probe disables liveness and readiness until the app first passes. It adapts to the actual start time, up to `failureThreshold x period`. `initialDelaySeconds` is a fixed guess that is too short on a slow day and wastes time on a fast one.

**Q: How long until a hung container is restarted with period 10, timeout 2, failureThreshold 3?**
> Roughly 20 to 30 seconds after the first failed probe: three consecutive failures, ten seconds apart, each taking up to 2 seconds to time out. Detection starts at the first probe after the hang.

**Q: A rollout is stuck with new Pods Running but 0/1 Ready. What do you check?**
> `kubectl describe pod` for readiness probe events (wrong path or port, timeout too low). Check `kubectl logs`, and confirm the app binds on `0.0.0.0` and not on `localhost`. The Deployment will wait up to `progressDeadlineSeconds` (default 600) and then report `ProgressDeadlineExceeded`.
