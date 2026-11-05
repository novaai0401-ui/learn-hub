---
title: Load testing with k6
description: Scenarios, thresholds, open versus closed models, and a load simulator.
minutes: 15
objectives:
  - Write a k6 script with stages and thresholds
  - Distinguish load, stress, spike and soak tests
  - Explain open and closed models and coordinated omission
---

## Explain it like I'm 10

k6 is a tool that pretends to be many users at once, to see how your server copes. You write scenarios, set thresholds like "95 percent of requests under half a second", and k6 tells you if they pass.

It is like testing a new school canteen by sending all classes at lunchtime at once. Does the queue stay short? Does the till crash? A closed model keeps a fixed number of pupils going round. An open model sends new pupils at a set rate no matter how slow the queue is, which is closer to real traffic.

Tiny example: 50 virtual users for 2 minutes. 95 percent of requests finish under 250 milliseconds, the threshold is 300, so it passes and k6 exits with success. An average of 200 can hide that some users wait 3 seconds.

Words to know:
- Load test: checking performance under expected traffic.
- k6: a load testing tool scripted in JavaScript.
- Virtual user: a simulated user.
- Scenario: a defined pattern of load.
- Threshold: a pass or fail rule for a metric.
- Open model: new arrivals at a fixed rate.
- Closed model: a fixed number of users looping.
- Percentile: the value under which a given share of results fall.

## Setup

k6 (2.3 at the time of writing) is a Go binary running JavaScript (not Node). Since v0.57 `k6 run script.ts` works directly: it uses esbuild to strip types and does no type checking, so run `tsc --noEmit` with `@types/k6` for safety. Install it with your package manager (`winget install k6`, `brew install k6`) or use the Docker image `grafana/k6`.

```ts
// load.ts
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  scenarios: {
    browse: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "1m", target: 50 },
        { duration: "3m", target: 50 },
        { duration: "1m", target: 0 },
      ],
    },
    checkout: {
      executor: "constant-arrival-rate",
      rate: 20, timeUnit: "1s", duration: "5m",
      preAllocatedVUs: 50, maxVUs: 200,
      exec: "checkout",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: [{ threshold: "p(95)<300", abortOnFail: true, delayAbortEval: "10s" }],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE_URL}/api/products`);
  check(res, { "status 200": (r) => r.status === 200 });
  sleep(1);
}

export function checkout() {
  http.post(`${__ENV.BASE_URL}/api/orders`, JSON.stringify({ sku: "a" }));
}
```

```bash
k6 run -e BASE_URL=https://staging.example.test load.ts
```

A failed threshold gives a non-zero exit, so it can gate a pipeline. A failed `check` alone does not. Only load test systems you own, on staging or with agreement.

Only one object key per metric: the docs warn that a repeated key silently replaces the earlier one.

## Test types

| Type | Shape | Finds |
|---|---|---|
| Smoke | Tiny load | Script and environment work |
| Load | Expected traffic | Meets the SLO |
| Stress | Beyond expected | Breaking point, recovery |
| Spike | Sudden jump | Autoscaling, queues |
| Soak | Hours | Leaks, slow degradation |
| Breakpoint | Rising until failure | Capacity |

## Open and closed models

**Closed** (`ramping-vus`): N users each wait for a response before the next request. If the server slows, the load drops. **Open** (`constant-arrival-rate`): requests arrive at a fixed rate regardless. This matches real traffic better. Closed tests suffer **coordinated omission**: a slow server reduces its own sampled load, so the slowest periods are under-measured.

## Why percentiles

An average hides the tail. A p99 of 3 s means 1 in 100 requests is awful, and a page making 20 calls sees that often: `1 - 0.99^20` is 18%.

## A simulator

Single server, fixed service time. Arrivals outrun capacity and the queue grows. Deterministic time steps, so this is a model, not k6.

```ts run
function simulate(rps: number, serviceMs: number, seconds: number) {
  const gap = 1000 / rps, lat: number[] = [];
  let free = 0;
  for (let i = 0; i < rps * seconds; i++) {
    const arrive = i * gap, start = Math.max(arrive, free);
    free = start + serviceMs;
    lat.push(free - arrive);
  }
  lat.sort((a, b) => a - b);
  const p = (q: number) => lat[Math.ceil(q * lat.length) - 1];
  return { n: lat.length, p50: Math.round(p(0.5)), p95: Math.round(p(0.95)) };
}
console.log(simulate(5, 100, 10));
console.log(simulate(20, 100, 10));
```

At 5 rps the server, with a capacity of 10 rps, keeps up and every request takes 100 ms. At 20 rps, latency climbs without limit, because it is a queue past saturation.

## Exercise: evaluate thresholds

Parse rules such as `p95<300` and `rate<0.01`. Print `PASS` or `FAIL` for each, using the nearest-rank percentile.

```ts exercise id=thresh
const durations = [100, 120, 130, 150, 200, 210, 220, 250, 280, 900];
const failed = 1, total = 200;
const rules = ["p95<300", "p50<250", "rate<0.01"];
// TODO
```

```text expect id=thresh
FAIL
PASS
PASS
```

```ts solution id=thresh
const durations = [100, 120, 130, 150, 200, 210, 220, 250, 280, 900];
const failed = 1, total = 200;
const rules = ["p95<300", "p50<250", "rate<0.01"];
const pct = (q: number) => [...durations].sort((a, b) => a - b)[Math.ceil((q / 100) * durations.length) - 1];
for (const r of rules) {
  const [, metric, limit] = r.match(/(\w+)<([\d.]+)/)!;
  const v = metric === "rate" ? failed / total : pct(Number(metric.slice(1)));
  console.log(v < Number(limit) ? "PASS" : "FAIL");
}
```

## Interview check

**Q: Open versus closed model?**
> A closed model has a fixed number of users, so load falls when the system slows. An open model has a fixed arrival rate, which is what the internet does, and it exposes queueing.

**Q: What is coordinated omission?**
> The load generator waits on a slow system and so sends less, hiding the worst latency. Use arrival-rate executors and measure from the intended send time.

**Q: Why p95 rather than the average?**
> Averages hide the tail, and users with many requests per page hit the tail regularly.

**Q: `check` versus threshold?**
> A check records pass rates and doesn't fail the run. A threshold is the pass or fail criterion and sets the exit code.

**Q: What should you monitor during a load test?**
> The server side too: CPU, memory, connection pools, GC, queue depth and database locks. Also watch the generator, as a saturated generator produces false latency.
