---
title: Flaky tests and their causes
description: Taxonomy, cost, quarantine policy and fixing root causes.
minutes: 12
objectives:
  - Classify flake causes
  - Run a quarantine policy
  - Replace sleeps with conditions
---

## Explain it like I'm 10

A flaky test passes sometimes and fails other times without any code change. Flaky tests waste time and teach people to ignore failures. Causes include timing, test order, shared data, randomness and outside services. You quarantine them briefly and fix the real cause.

It is like a doorbell that sometimes rings when nobody is there. Soon everyone ignores it, and then they miss a real visitor.

Tiny example: test A adds a user called Sam. Test B checks there are no users. Run B first and it passes; run A first and B fails. That is order dependence. The fix is giving each test its own clean data.

Words to know:
- Flaky test: a test with random pass or fail results on the same code.
- Order dependence: a test result that depends on which tests ran before.
- Shared state: data used by several tests at once.
- Race condition: a bug that depends on timing.
- Quarantine: moving a flaky test aside so it does not block others, while it is fixed.
- Root cause: the real underlying reason for a problem.

## What and why it matters

A **flaky test** passes and fails on the same code. The real cost is social: engineers learn to rerun, then learn to ignore red, and a true failure ships. Micco's 2016 Testing Blog post reported about 1.5% of all test runs giving a flaky result and about 84% of pass-to-fail transitions involving a flaky test. The companion figure of almost 16% of tests showing some flakiness is widely quoted, with varying test totals, so cite it loosely. Treat such numbers as context, not a benchmark.

## Causes

| Cause | Example | Fix |
|---|---|---|
| Timing, async | `sleep(1000)` then assert | Await a condition |
| Order dependence | Test relies on state of another | Reset; randomise order to expose it |
| Shared state | Static, singleton, shared DB row | Per-test data |
| Time | Fails at midnight or month end | Injected clock |
| Randomness | Unseeded data | Seed and log |
| Concurrency | Real races | Fix code; this may be a true bug |
| Environment | Different CPU, TZ, locale | Hermetic env, pin versions |
| Network | Calling a real third party | Stub at boundary |
| Resource | Port clash, leaks | Dynamic ports, cleanup |
| Hash/set order | Assert list from a set | Sort or compare sets |
| UI | Animation, selector | Web-first assertions, stable roles |

```typescript run
// Timed wait versus condition wait, on a virtual clock.
function appearsAt(t: number) { return (now: number) => now >= t; }
const sleepTest = (latency: number) => appearsAt(latency)(100);    // fixed 100ms sleep
function waitFor(cond: (n: number) => boolean, timeout = 5000) {
  for (let now = 0; now <= timeout; now += 50) if (cond(now)) return { ok: true, waited: now };
  return { ok: false, waited: timeout };
}
for (const l of [40, 90, 300]) console.log(`latency ${l}: sleep=${sleepTest(l)} waitFor=${JSON.stringify(waitFor(appearsAt(l)))}`);
```

The fixed sleep is simultaneously too slow for fast runs and too short for slow ones. Polling finishes as soon as ready, and has an upper bound. Playwright auto-waits with web-first assertions (`await expect(locator).toBeVisible()`).

## Policy

1. Detect automatically (next lesson).
2. **Quarantine**: move it out of the blocking path but keep running it, with a ticket and owner.
3. Set an SLA: fix in N days or delete. A quarantine with no limit is a graveyard.
4. Retries: useful for reporting, but a test passing only on retry must be recorded as flaky, not as green.
5. Fix the root cause, sometimes a real product race.

Reproduce under stress: repeat hundreds of times, with CPU limited, random order (`vitest --sequence.shuffle.tests`, `pytest-randomly`), `vitest --repeats`, `--repeat-each` in Playwright.

## Exercise: order dependence

Find which test depends on another by running the order both ways.

```typescript exercise id=order
function runOrder(names: string[]): string {
  let cache = 0;
  const tests: Record<string, () => boolean> = {
    write: () => { cache = 1; return true; },
    read: () => cache === 1,
  };
  return names.map((n) => (tests[n]() ? "pass" : "fail")).join(" ");
}
console.log("TODO a"); // run write, read
console.log("TODO b"); // run read, write
```

```text expect id=order
pass pass
fail pass
```

```typescript solution id=order
function runOrder(names: string[]): string {
  let cache = 0;
  const tests: Record<string, () => boolean> = {
    write: () => { cache = 1; return true; },
    read: () => cache === 1,
  };
  return names.map((n) => (tests[n]() ? "pass" : "fail")).join(" ");
}
console.log(runOrder(["write", "read"]));
console.log(runOrder(["read", "write"]));
```

## Interview check

**Q: How do you handle a flaky test?**
> Reproduce under stress, quarantine with owner and deadline, fix the cause, and return it. I do not add blind retries or sleeps.

**Q: Why are retries dangerous?**
> They hide real races and normalise red. Keep them only as data, marking pass-on-retry as flaky.

**Q: What are the top causes?**
> Async timing, shared state, order dependence, time, environment, network.

**Q: How do you find order dependence?**
> Randomise order with a logged seed, then bisect.

**Q: The suite is unreliable as a whole. What then?**
> Treat it as a project: measure per-test flake rate, fix the top offenders, enforce hermetic rules, and block new flakes.
