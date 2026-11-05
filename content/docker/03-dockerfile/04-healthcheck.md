---
title: HEALTHCHECK and health states
description: How Docker evaluates a HEALTHCHECK, the starting/healthy/unhealthy state machine, its options, and how it relates to Kubernetes probes.
minutes: 12
objectives:
  - Write a HEALTHCHECK that works in slim and distroless images
  - Compute health state transitions from interval, timeout, retries and start-period
  - Explain why Kubernetes ignores HEALTHCHECK
---

## Explain it like I'm 10

A HEALTHCHECK lets Docker regularly test whether the app inside a container is actually working, not just running. The container is marked starting, healthy or unhealthy.

Think of a school nurse checking on a child every 30 seconds. "Are you OK?" If the child answers three times in a row with "no", the nurse marks them unwell. Right after arriving, the child gets a little grace time before checks count.

Tiny example: HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD curl -f http://localhost:3000/health. The container shows "starting" at first, "healthy" after a pass, and "unhealthy" after 3 failures in a row. Docker itself does not restart an unhealthy container; Kubernetes ignores HEALTHCHECK and uses its own probes.

**Words to know**
- **HEALTHCHECK**: a Dockerfile instruction defining a health test.
- **interval**: time between checks.
- **timeout**: how long one check may take.
- **retries**: failures in a row needed to become unhealthy.
- **start-period**: grace time after start where failures do not count.
- **State machine**: a set of states and rules for moving between them.
- **Kubernetes probes**: liveness, readiness and startup checks defined in Kubernetes.

## Syntax and defaults

```dockerfile
HEALTHCHECK --interval=30s --timeout=30s --start-period=0s --start-interval=5s --retries=3 \
  CMD curl -fsS http://localhost:3000/api/health || exit 1
```

| Option | Default | Meaning |
|---|---|---|
| `--interval` | 30s | Time between checks |
| `--timeout` | 30s | A check taking longer counts as a failure |
| `--start-period` | 0s | Failures during this window do not count towards retries (a success ends it) |
| `--start-interval` | 5s | Check interval during the start period (Engine 25.0+) |
| `--retries` | 3 | Consecutive failures to become `unhealthy` |

Exit code 0 = healthy, 1 = unhealthy (2 is reserved). `HEALTHCHECK NONE` disables an inherited check.

States: `starting` -> `healthy` on the first success; `unhealthy` after `retries` consecutive failures; back to
`healthy` on any success.

**What Docker does with it:** shows it in `docker ps`, exposes it to `docker inspect`, and Compose
`depends_on: condition: service_healthy` waits on it. **Plain Docker does not restart unhealthy containers** (Swarm
does). Kubernetes and OpenShift **ignore** HEALTHCHECK; use liveness, readiness and startup probes.

**No curl in the image?** Slim and distroless images often lack curl/wget. Use the runtime itself:

```dockerfile
HEALTHCHECK CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
```

Node 18+ has global `fetch`. For Spring Boot, `/actuator/health` with a small JDK `HttpClient`-based checker, or
rely on orchestrator probes.

Keep the check cheap and **local** (process can serve), not "is the database up": a DB blip would mark every
replica unhealthy at once.

## Simulation: health state machine

```js setup
function healthTimeline(results, { interval = 30, startPeriod = 0, startInterval = 5, retries = 3 }) {
  // results: array of booleans, one per check in order. Returns [time, status] after each check.
  let t = 0, status = "starting", fails = 0, inStart = startPeriod > 0;
  const out = [];
  for (const ok of results) {
    t += inStart ? startInterval : interval;
    if (inStart && t > startPeriod) inStart = false;
    if (ok) { status = "healthy"; fails = 0; inStart = false; }
    else if (!inStart) { fails++; if (fails >= retries) status = "unhealthy"; }
    out.push(`${t}s ${ok ? "pass" : "fail"} -> ${status}`);
  }
  return out;
}
```

```js run
healthTimeline([false, false, false, true, false, false, false], { interval: 10, startPeriod: 15, startInterval: 5, retries: 3 })
  .forEach((l) => console.log(l));
```

Simplified: ignores timeouts and the time a check itself takes; the start period here is measured from the first
scheduled check.

## Exercise: when does it go unhealthy?

With no start period, interval 10s and retries 3, print the time (in seconds) of the check at which the container
first becomes `unhealthy` for this result series, using `healthTimeline`. Print `never` if it never does.

```js exercise id=unhealthy-at
const results = [true, false, false, true, false, false, false, true];
// TODO
console.log("never");
```

```text expect id=unhealthy-at
70s
```

```js solution id=unhealthy-at
const results = [true, false, false, true, false, false, false, true];
const line = healthTimeline(results, { interval: 10, retries: 3 }).find((l) => l.endsWith("unhealthy"));
console.log(line ? line.split(" ")[0] : "never");
```

## Interview check

**Q: Does Docker restart an unhealthy container?**
> No. Standalone Docker only reports the status; restart policies react to the process exiting. Swarm services replace
> unhealthy tasks, and Compose can gate start order on it. Use an orchestrator or an `autoheal` sidecar.

**Q: Why is HEALTHCHECK irrelevant on Kubernetes?**
> The kubelet ignores the image's HEALTHCHECK and uses pod probes: liveness (restart), readiness (remove from Service
> endpoints) and startup (hold off other probes for slow starters). Define those in the manifest.

**Q: What should a health endpoint check?**
> That this process can serve: event loop responsive, server listening. Not downstream dependencies for liveness, or a
> shared outage restarts every replica. Readiness may include critical dependencies with care.

**Q: How do you healthcheck a distroless image?**
> Use exec form with the runtime already present (`node -e` with fetch, a tiny static binary copied in), or rely on
> orchestrator HTTP probes which need nothing in the image.

**Q: What is start-period for?**
> Slow-starting apps (JVM warm-up, migrations) fail early checks; failures during the start period do not count toward
> retries, so the container is not marked unhealthy before it could possibly be ready.
