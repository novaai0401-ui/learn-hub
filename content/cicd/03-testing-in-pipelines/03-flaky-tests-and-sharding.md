---
title: Flaky tests, quarantine and sharding
description: Detecting flakiness from rerun history, quarantine policy, and splitting suites across parallel workers by historical duration.
minutes: 13
objectives:
  - Detect flaky tests from pipeline history
  - Define a quarantine policy that does not rot
  - Balance test shards by duration with a greedy algorithm
---

## Explain it like I'm 10

A flaky test sometimes passes and sometimes fails with no code change, which makes people stop trusting the pipeline. Sharding splits a big test suite across several machines so it finishes faster.

Flaky: like a doorbell that rings only some of the time. After a while nobody believes it, and when a real visitor comes, nobody answers. You either fix it or take it off the door until it is fixed (quarantine).

Sharding: like four friends each marking a quarter of a pile of homework. To finish together, you split by how long each piece takes, not just by count.

Tiny example: test "checkout timer" failed 6 times in the last 100 runs and then passed on rerun each time: flaky. It is quarantined: it still runs but no longer blocks merges, and a ticket is opened. The suite of 400 tests takes 20 minutes; split into 4 shards by past durations, each takes about 5.

Words to know:
- **Flaky test**: non-deterministic pass or fail.
- **Rerun history**: records of tests failing then passing on retry.
- **Quarantine**: temporarily stop a flaky test from blocking.
- **Sharding**: splitting tests across parallel workers.
- **Duration-based splitting**: balancing shards by how long tests took before.

## What flaky means

A flaky test passes and fails on the **same code**. Causes, roughly by frequency in front-end and service suites:

- Async timing: waiting for fixed sleeps instead of conditions (Playwright auto-waiting locators help; `waitForTimeout` is a smell).
- Shared state: test order dependence, leaked mocks, shared database rows, global singletons.
- Environment: network calls to real services, time zones, locale, clock at midnight, port collisions.
- Resource pressure on CI runners: CPU throttling makes timeouts fire.

Flakiness destroys trust: once people "just rerun", real failures get rerun too.

## Detection and quarantine

Signal: the same test on the **same commit** has both pass and fail outcomes (often a fail followed by a pass on retry). Playwright reports these as `flaky` when `retries > 0`; many CI systems and test analytics tools track them.

Policy that works:

1. Auto-detect flaky tests from history.
2. Quarantine: still run them, but do not block merges; file a ticket with an owner (CODEOWNERS).
3. Expiry: quarantined tests older than N days are either fixed or deleted. Otherwise quarantine becomes a graveyard.

```js run
const runs = [
  { sha: "a1", test: "cart adds item", ok: false }, { sha: "a1", test: "cart adds item", ok: true },
  { sha: "a1", test: "login", ok: true },
  { sha: "b2", test: "cart adds item", ok: true },
  { sha: "b2", test: "checkout total", ok: false }, { sha: "b2", test: "checkout total", ok: false },
  { sha: "c3", test: "login", ok: false }, { sha: "c3", test: "login", ok: true },
];
const bySha = {};
for (const r of runs) ((bySha[`${r.test}@${r.sha}`] ??= new Set()).add(r.ok));
const flakyCommits = {};
for (const [k, set] of Object.entries(bySha)) if (set.size === 2) { const t = k.split("@")[0]; flakyCommits[t] = (flakyCommits[t] || 0) + 1; }
console.log(flakyCommits);
// "checkout total" failed consistently on b2: that is a real failure, not flakiness.
```

## Sharding

Split a suite across N parallel workers. Playwright supports `--shard=1/4`; Jest has `--shard=1/4` (since Jest 28); CI systems pass the index (Harness CI has Test Intelligence plus a `parallelism` looping strategy exposing `<+strategy.iteration>` and `<+strategy.iterations>` for the split; GitHub Actions uses a matrix). Naive sharding by file count ignores durations; **duration-based** sharding uses historical timing and the greedy "longest processing time first" heuristic: sort tests by duration descending, assign each to the currently least-loaded shard. It is within 4/3 of optimal.

## Exercise: LPT sharding

Implement `shard(tests, n)` returning an array of `{ files, total }` per shard. Sort by duration descending (ties by name ascending), assign each to the shard with the lowest total (ties: lowest index). Keep files in assignment order.

```js exercise id=lpt-shard
function shard(tests, n) {
  // TODO
  return [];
}
const tests = { "cart.spec": 120, "checkout.spec": 300, "login.spec": 40, "search.spec": 180, "profile.spec": 60, "admin.spec": 240 };
console.log(shard(tests, 3));
```

```text expect id=lpt-shard
[
  {
    "files": [
      "checkout.spec",
      "login.spec"
    ],
    "total": 340
  },
  {
    "files": [
      "admin.spec",
      "profile.spec"
    ],
    "total": 300
  },
  {
    "files": [
      "search.spec",
      "cart.spec"
    ],
    "total": 300
  }
]
```

```js solution id=lpt-shard
function shard(tests, n) {
  const shards = Array.from({ length: n }, () => ({ files: [], total: 0 }));
  const sorted = Object.entries(tests).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  for (const [file, d] of sorted) {
    let best = 0;
    for (let i = 1; i < n; i++) if (shards[i].total < shards[best].total) best = i;
    shards[best].files.push(file);
    shards[best].total += d;
  }
  return shards;
}
const tests = { "cart.spec": 120, "checkout.spec": 300, "login.spec": 40, "search.spec": 180, "profile.spec": 60, "admin.spec": 240 };
console.log(shard(tests, 3));
```

## Interview check

**Q: How do you tell a flaky test from a real failure?**
> Same commit, different outcomes means flaky. Consistent failure on a commit that passed before means a regression. Keep per-commit history to tell them apart.

**Q: Your team reruns failed pipelines until green. What do you do?**
> Measure flakiness, quarantine known-flaky tests with owners and an expiry, fix root causes (waiting on conditions, isolation, hermetic data), and stop blanket retries so real failures surface.

**Q: How should tests be split across parallel runners?**
> By historical duration with a greedy longest-first assignment, not by file count. Rebalance as timings change; Playwright and Jest support `--shard`.

**Q: Are retries ever acceptable for tests?**
> As a detection mechanism (retry once, report as flaky, still alert) yes; as a silent way to make the pipeline green, no.

**Q: Common causes of flaky Playwright tests?**
> Fixed timeouts instead of auto-waiting assertions, test data shared between parallel workers, dependence on real backends, animations, and time-sensitive logic.
