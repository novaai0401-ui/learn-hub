---
title: Flake detection, quarantine and retries
description: Measure flakiness, quarantine with a process, and root-cause the classes.
minutes: 13
objectives:
  - Detect flakes statistically
  - Run a quarantine process with ownership
  - Explain why retries alone do harm
---

## Explain it like I'm 10

A flaky test passes and fails at random on the same code. Flakes waste time and teach people to ignore failures. This lesson covers measuring flakiness, when retries help or hide problems, quarantining with a clear process, and the usual root causes.

It is like a doorbell that sometimes rings by itself. You note how often it happens, put a "being fixed" sign on it so people do not panic, and find out whether it is the wiring, the weather or a loose button.

Tiny example: a test ran 50 times on the same commit and failed 5, a 10 percent flake rate. It goes into quarantine with an owner and a deadline. A retry that passes is recorded as a flake, not quietly counted as a pass.

Words to know:
- Flaky test: a test with random pass or fail on unchanged code.
- Flake rate: how often it flips.
- Retry: re-running a failed test.
- Quarantine: moving a flaky test aside while it is fixed.
- Root cause: the real reason, like timing or shared data.
- Owner: the person responsible for fixing it.

## What a flake costs

A flaky test passes and fails on the same code. If each of 200 tests independently fails 0.5% of the time, the chance of a green run is `0.995^200`, about 37%. People start rerunning without looking, and then a true failure is ignored too.

## Detection

* Retry-pass within a run: Playwright marks it **flaky**.
* Same commit with different results across runs.
* Scheduled repeats: `npx playwright test --repeat-each=50 --workers=4` on new or changed tests before merge.
* Store results (JUnit XML) in a database and compute a per-test flake rate.

## Retries

Retries are a **diagnostic and a safety net**, not a cure. Keep them low (`retries: 2` in CI, 0 locally), and report them. They can also hide real race conditions that affect users. `failOnFlakyTests: true` in Playwright makes a retried pass fail the run, useful where you want to enforce it.

## Quarantine

1. Detection opens a ticket with an owner and a deadline.
2. Tag the test so it still runs, but does not block:

```ts
test("checkout @quarantine", async ({ page }) => { /* ... */ });
```

```bash
npx playwright test --grep-invert @quarantine   # blocking job
npx playwright test --grep @quarantine          # non-blocking job, continue-on-error: true
```

3. Fix, verify with `--repeat-each`, and remove the tag. Past the deadline: delete it, or accept the coverage gap explicitly.

Quarantine without an owner and a limit is deletion with extra steps. Track the count on a dashboard.

## Root-cause classes

| Class | Typical signature | Fix |
|---|---|---|
| Timing | Passes with a longer wait | Wait on conditions |
| Isolation | Fails after a specific test | Unique data, reset state |
| Environment | CI only | Pin, allocate resources |
| App race | Double click, hydration | Fix the product |
| Test data | Fails on dates or as a month ends | Fake clock, generated data |

```ts run
const pGreen = (p: number, n: number) => (1 - p) ** n;
console.log(pGreen(0.005, 200).toFixed(3));
// With one retry a test fails only if it fails twice.
const pRetry = (p: number, n: number) => (1 - p * p) ** n;
console.log(pRetry(0.005, 200).toFixed(3));
// How many repeats give a 95% chance to see a 2% flake at least once?
console.log(Math.ceil(Math.log(0.05) / Math.log(1 - 0.02)));
```

## Exercise: find the flakes

From run records, a test is flaky if it had both pass and fail on the same commit. Print the sorted flaky test names, then the flake rate for `checkout` as failed/total over runs on commits where it was flaky.

```ts exercise id=flakes
const runs = [
  { sha: "a", test: "checkout", ok: true }, { sha: "a", test: "checkout", ok: false },
  { sha: "a", test: "login", ok: true }, { sha: "b", test: "login", ok: false },
  { sha: "c", test: "cart", ok: false }, { sha: "c", test: "cart", ok: true }, { sha: "c", test: "cart", ok: true },
  { sha: "b", test: "checkout", ok: true }, { sha: "b", test: "checkout", ok: false }, { sha: "b", test: "checkout", ok: true },
];
// TODO
```

```text expect id=flakes
cart
checkout
2/5
```

```ts solution id=flakes
const runs = [
  { sha: "a", test: "checkout", ok: true }, { sha: "a", test: "checkout", ok: false },
  { sha: "a", test: "login", ok: true }, { sha: "b", test: "login", ok: false },
  { sha: "c", test: "cart", ok: false }, { sha: "c", test: "cart", ok: true }, { sha: "c", test: "cart", ok: true },
  { sha: "b", test: "checkout", ok: true }, { sha: "b", test: "checkout", ok: false }, { sha: "b", test: "checkout", ok: true },
];
const groups = new Map<string, boolean[]>();
for (const r of runs) {
  const k = `${r.test}|${r.sha}`;
  groups.set(k, [...(groups.get(k) ?? []), r.ok]);
}
const mixed = [...groups].filter(([, v]) => v.includes(true) && v.includes(false));
const flaky = [...new Set(mixed.map(([k]) => k.split("|")[0]))].sort();
flaky.forEach((t) => console.log(t));
const ck = mixed.filter(([k]) => k.startsWith("checkout|")).flatMap(([, v]) => v);
console.log(`${ck.filter((x) => !x).length}/${ck.length}`);
```

Note that `login` is not flaky: it passed on one commit and failed on another, which is a real regression.

## Interview check

**Q: Should you enable retries?**
> Yes, a small number in CI, with flakes reported and tracked. Without that reporting, retries hide both test and product bugs.

**Q: How do you measure flakiness?**
> Different results on the same commit, stored per test, as a rate over a window. Bug-free commits and repeat-each runs give a clean signal.

**Q: What is your quarantine policy?**
> Automatically detected, owner assigned, still running without blocking, deadline set, count capped. Critical journeys are not quarantined without a compensating check.

**Q: A team says "just rerun". What do you do?**
> Show the cost in lost time and ignored failures, add measurement, fix the top offenders, and agree a budget.

**Q: Can a flake be a real bug?**
> Often. Race conditions in the product show up as flaky tests, so root-cause before you decide that it is test-only.
