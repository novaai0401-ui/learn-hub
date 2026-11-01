---
title: Tracing and debugging failures
description: The trace viewer, CI artifacts, UI mode and a debugging order that works.
minutes: 10
objectives:
  - Configure traces, video and screenshots
  - Read a trace to find a root cause
  - Debug failures only seen in CI
---

## The trace

A trace is a zip recording of each action with DOM snapshots before and after, console output, network and source location. It is
the best artifact in end-to-end testing, since a CI failure becomes something you can inspect.

```ts
use: {
  trace: "on-first-retry",        // or "retain-on-failure"
  screenshot: "only-on-failure",
  video: "retain-on-failure",
}
```

| Trace mode | Cost | Catches |
|---|---|---|
| `on` | Largest | Everything |
| `retain-on-failure` | Records all, keeps failures | First-time failures |
| `on-first-retry` | Only reruns | Needs retries enabled, misses the first failure |

```bash
npx playwright show-trace test-results/x/trace.zip
npx playwright test --debug          # Inspector
npx playwright test --ui
```

`trace.playwright.dev` opens a trace locally in your browser without uploading it. Traces can contain tokens and personal data, so
treat CI artifacts as sensitive.

## How to read a failure

1. Read the error and the expected-versus-received call log.
2. Open the trace at the failed step and look at the DOM snapshot. Was the element there? Covered?
3. Step **back** to the first thing that diverged from a passing run. The failure line is rarely the cause.
4. Check the network tab for a 500 or a slow call, and console errors.
5. Compare with a passing trace of the same test.

CI-only failures usually come from fewer CPUs, a slower database, different data, a time zone, a font, or a parallel test. To reproduce
locally: `--workers=1`, then `--repeat-each=50`, and throttle the CPU.

```ts run
// Find the first step at which a failing run diverges from a passing one.
const pass = ["goto /", "fill title", "POST 201", "list 2 items"];
const fail = ["goto /", "fill title", "POST 500", "list 1 item"];
const i = pass.findIndex((s, k) => s !== fail[k]);
console.log(`first divergence at step ${i + 1}: ${fail[i]}`);
```

## Exercise: classify a failure

Write `classify(log)` returning `selector` if the log contains `waiting for`, `backend` if a status of 500 or above appears as `status=NNN`,
`assertion` if it has `Expected`, checking in the order backend, selector, assertion. Print the class for each.

```ts exercise id=triage
const logs = ["waiting for getByRole('button')", "status=503 then waiting for x", "Expected: 2 Received: 1"];
const classify = (log: string) => "unknown"; // TODO
logs.forEach((l) => console.log(classify(l)));
```

```text expect id=triage
selector
backend
assertion
```

```ts solution id=triage
const logs = ["waiting for getByRole('button')", "status=503 then waiting for x", "Expected: 2 Received: 1"];
const classify = (log: string) => {
  const m = log.match(/status=(\d+)/);
  if (m && Number(m[1]) >= 500) return "backend";
  if (log.includes("waiting for")) return "selector";
  if (log.includes("Expected")) return "assertion";
  return "unknown";
};
logs.forEach((l) => console.log(classify(l)));
```

## Interview check

**Q: A test fails only in CI. What do you do?**
> Open the trace first. Compare it with a passing one, find the first divergence, then check resources, data and timing. Reproduce with `--repeat-each` and one worker, or by CPU throttling. Retrying is not a diagnosis.

**Q: `on-first-retry` or `retain-on-failure`?**
> `on-first-retry` is cheaper but needs retries and records the rerun, not the first failure. If a flake is rare, `retain-on-failure` captures it.

**Q: What does a trace contain?**
> Actions, before and after DOM snapshots, network, console, screenshots and source lines.

**Q: Are traces safe to keep?**
> Not by default. They can contain cookies and request bodies, so restrict artifact access and use test accounts.

**Q: How do you debug locally?**
> UI mode for time travel, `--debug` for the Inspector, `page.pause()` for a specific point.
