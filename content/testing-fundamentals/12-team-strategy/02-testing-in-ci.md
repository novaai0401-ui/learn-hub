---
title: Testing in CI
description: Stages, fail fast, parallel shards, test selection, gates and caching.
minutes: 11
objectives:
  - Order a pipeline
  - Shard tests by duration
  - Use test impact analysis
---

## Explain it like I'm 10

CI, continuous integration, runs your tests automatically on every change. A good pipeline runs fast checks first and stops early on failure, splits slow tests across machines, runs only tests affected by the change, and blocks merges when key checks fail.

It is like an airport security line. Quick checks first, like your ticket. If you have no ticket, you do not go further. Several lanes run at once to save time. And a strict gate at the end stops anyone without clearance.

Tiny example: lint takes 1 minute, unit tests 3, browser tests 20. Running lint first means a typo fails in 1 minute, not 24. Splitting browser tests across 4 machines makes them about 5 minutes. A change to the cart file runs only cart-related tests.

Words to know:
- CI: continuous integration, automatic checks on every change.
- Pipeline: steps that run in a set order.
- Fail fast: run quick checks first and stop early.
- Sharding: splitting tests across several machines.
- Test selection: running only tests affected by a change.
- Gate: a check that must pass before merging.
- Caching: reusing earlier work to save time.

## Pipeline

```text
pre-commit:  format, lint, staged tests         seconds
PR:          types, unit, integration, contract  < 10 min
merge:       e2e smoke, security scan            < 20 min
deploy:      smoke in staging, canary            minutes
nightly:     full e2e, mutation, load
```

Cheapest and most likely failure first. Keep PR feedback short: past about ten minutes, people context-switch. A broken main is a stop-the-line event.

```yaml
# GitHub Actions: shard with Vitest
jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix: { shard: [1, 2, 3, 4] }
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx vitest run --shard=${{ matrix.shard }}/4 --reporter=blob
      - uses: actions/upload-artifact@v4
        with: { name: "blob-${{ matrix.shard }}", path: .vitest/, include-hidden-files: true }
  # a final job downloads every artifact into .vitest/ and runs: npx vitest run --merge-reports
```

## Sharding

Vitest's `--shard` splits test *files* into equal counts, not test cases and not by duration, so jobs can be uneven; the blob reporter and `--merge-reports` rebuild one report. Where your CI supports it, split by recorded duration, greedy, longest first.

```typescript run
function shard(tests: [string, number][], n: number) {
  const bins = Array.from({ length: n }, () => ({ total: 0, names: [] as string[] }));
  for (const [name, t] of [...tests].sort((a, b) => b[1] - a[1])) {
    const b = bins.reduce((m, x) => (x.total < m.total ? x : m));
    b.total += t; b.names.push(name);
  }
  return bins;
}
for (const b of shard([["e2e", 90], ["api", 60], ["db", 50], ["ui", 30], ["unit", 10]], 2))
  console.log(b.total, b.names.join(","));
```

## Selection

**Test impact analysis**: map tests to code and run only those affected (Vitest `--changed`, Nx affected, Bazel). Run the full suite on merge or nightly as a safety net, since dynamic dependencies can fool it.

## Gates

Lint, types, tests, diff coverage, security, contract verification (`can-i-deploy` in Pact). Too many soft gates get ignored: each gate must block or be removed. Upload JUnit XML and traces so failures are diagnosable, and keep tests in the same repo as the code.

## Exercise: fail-fast order

Sort stages by failure probability over cost, descending.

```typescript exercise id=ci
const stages = [{ n: "e2e", p: 0.1, c: 600 }, { n: "lint", p: 0.2, c: 20 }, { n: "unit", p: 0.15, c: 60 }];
console.log("TODO");
```

```text expect id=ci
lint unit e2e
```

```typescript solution id=ci
const stages = [{ n: "e2e", p: 0.1, c: 600 }, { n: "lint", p: 0.2, c: 20 }, { n: "unit", p: 0.15, c: 60 }];
console.log([...stages].sort((a, b) => b.p / b.c - a.p / a.c).map((s) => s.n).join(" "));
```

## Exercise: affected tests

Given a dependency map, print tests affected by a changed file, transitively.

```typescript exercise id=tia
const deps: Record<string, string[]> = { "a.test": ["a"], "b.test": ["b"], a: ["util"], b: [], util: [] };
function affected(changed: string): string[] {
  return []; // TODO
}
console.log(affected("util").join(","));
```

```text expect id=tia
a.test
```

```typescript solution id=tia
const deps: Record<string, string[]> = { "a.test": ["a"], "b.test": ["b"], a: ["util"], b: [], util: [] };
function reaches(f: string, target: string): boolean {
  return f === target || deps[f].some((d) => reaches(d, target));
}
function affected(changed: string): string[] {
  return Object.keys(deps).filter((f) => f.endsWith(".test") && reaches(f, changed));
}
console.log(affected("util").join(","));
```

## Interview check

**Q: How do you speed up a 60-minute suite?**
> Profile, parallelise by duration, cache, select impacted tests, move slow checks down or to nightly.

**Q: What runs on a pull request?**
> Fast deterministic checks: types, lint, unit, integration, contracts.

**Q: What is test impact analysis?**
> Running only tests dependent on the change, with a full run later for safety.

**Q: Why are soft gates bad?**
> A warning nobody acts on trains the team to ignore signals.

**Q: Main is red. Now what?**
> Stop the line: revert or fix first, because all other work builds upon a broken base.
