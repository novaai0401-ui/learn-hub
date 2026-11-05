---
title: Non-functional testing
description: Load test types and percentiles, security scanning, and accessibility testing a senior must be able to plan.
minutes: 12
objectives:
  - Choose the right load test type
  - Read percentiles and spot coordinated omission
  - Layer security and accessibility checks
---

## Explain it like I'm 10

Non-functional tests check how well software works, not just whether it works. This lesson covers speed under load, security scanning, and accessibility, which means people with disabilities can use it.

It is like testing a school bus. It is not enough that it drives. Can it carry 50 children at once? Does it lock properly? Can a child in a wheelchair get on?

Tiny example: 100 requests take between 1 and 9 seconds. The average is 2 seconds, which sounds fine, but the slowest 5 percent take 8 seconds or more. Percentiles, like p95, show what unlucky users feel, which an average hides.

Words to know:
- Load test: testing at the expected number of users.
- Stress test: pushing past normal limits to find the breaking point.
- Soak test: running a normal load for a long time to find slow leaks.
- Percentile: the value under which a given share of results fall; p95 means 95 percent.
- Security scanning: automatic checks for known weaknesses.
- Accessibility: making software usable by people with disabilities.
- Nearest-rank: a simple way to pick a percentile from sorted values.

## Performance test types

Grafana k6's guide names six, a useful shared vocabulary:

| Type | Load | Question |
|---|---|---|
| Smoke | Minimal | Do the script and system work at all? |
| Average-load | Typical production | Do we meet targets on a normal day? |
| Stress | Above average | How do we degrade at the limits? |
| Soak | Steady, for hours | Leaks, pool exhaustion, slow drift? |
| Spike | Sudden, short surge | Do we survive and recover? |
| Breakpoint | Rising until failure | What is the maximum capacity? |

## Measure percentiles, not averages

Averages hide tails. A page making 10 calls is hit by a p99 call far more often than 1% of the time: `1 - 0.99^10` is about 9.6% of page loads. State a target such as "p95 under 300 ms at 500 requests per second, under 0.1% errors", and fail the run on it with k6 thresholds.

```javascript
// k6 script options
export const options = {
  stages: [{ duration: "2m", target: 100 }, { duration: "5m", target: 100 }, { duration: "1m", target: 0 }],
  thresholds: { http_req_duration: ["p(95)<300"], http_req_failed: ["rate<0.001"] },
};
```

**Coordinated omission**, named by Gil Tene, is the classic measurement trap: a closed-loop tool waits for each response before sending the next, so during a stall it stops sending and under-records what real users would have felt. Prefer an open model with a fixed arrival rate (k6's `constant-arrival-rate` executor).

```typescript run
// One 1000 ms stall. Closed loop records one slow sample; open arrivals record everyone queued behind it.
const pct = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.ceil((p / 100) * xs.length) - 1];
const closed = [...Array(99).fill(10), 1000];
const open = [...Array(99).fill(10)];
for (let wait = 1000; wait > 0; wait -= 10) open.push(wait); // arrivals every 10 ms during the stall
console.log("closed p50", pct(closed, 50), "p99", pct(closed, 99));
console.log("open   p50", pct(open, 50), "p99", pct(open, 99));
```

The stall is the same in both, yet the closed-loop p99 stays at 10 ms. Open arrivals reveal it.

Results transfer only from a production-like environment with realistic data volume. Otherwise use them to compare builds, not to state capacity.

## Security in the pipeline

| Check | When | Finds |
|---|---|---|
| SAST | PR | Unsafe code patterns |
| Dependency scan (SCA) | PR, scheduled | Known vulnerable packages |
| Secret scan | Pre-commit, PR | Committed credentials |
| DAST | Against a running app | Runtime flaws, such as bad headers |
| Penetration test | Periodic, human | Chained, logic and authorisation flaws |

Scanners are poor at authorisation logic. Write ordinary tests for it: user A must get 403 on user B's order.

## Accessibility

Automated rules (axe-core) catch only a portion of WCAG issues, so they are a floor. Add keyboard-only walks and screen reader passes on key journeys. Querying by role in component tests also exercises the accessibility tree.

## Exercise: nearest-rank percentile

Sort, then take the value at rank `ceil(p/100 * n)`, counting from 1.

```typescript exercise id=pctl
const samples = [120, 80, 95, 300, 110, 90, 100, 85, 105, 2000];
function pct(xs: number[], p: number): number {
  return 0; // TODO
}
console.log(pct(samples, 50), pct(samples, 90), pct(samples, 100));
```

```text expect id=pctl
100 300 2000
```

```typescript solution id=pctl
const samples = [120, 80, 95, 300, 110, 90, 100, 85, 105, 2000];
function pct(xs: number[], p: number): number {
  return [...xs].sort((a, b) => a - b)[Math.ceil((p / 100) * xs.length) - 1];
}
console.log(pct(samples, 50), pct(samples, 90), pct(samples, 100));
```

## Interview check

**Q: Load versus stress versus soak versus spike?**
> Load checks expected traffic. Stress goes beyond it to see degradation. Soak holds it for hours to find leaks. Spike applies a sudden surge.

**Q: Why not report average latency?**
> Tails hit real users, especially on pages making many calls. Use p95 and p99 with a throughput and error target.

**Q: What is coordinated omission?**
> A closed-loop generator slows down when the system stalls, so it under-samples the worst moments. Use an open arrival-rate model.

**Q: Where do performance tests run in the pipeline?**
> A short check on merge against a baseline, with full load and soak runs nightly or before release.

**Q: Is axe enough for accessibility?**
> No. It catches a portion of issues. Keyboard and screen reader passes are still needed.
