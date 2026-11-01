---
title: A GitHub Actions test pipeline
description: Stages, caching, a sharded Playwright matrix, and merged reports.
minutes: 14
objectives:
  - Order stages by speed and signal
  - Build a sharded matrix with merged reports
  - Protect the main branch with required checks
---

## Order

Fail fast and cheap: lint and types, then unit, then build, then integration, then E2E shards, then deploy to staging and smoke, then nightly heavy jobs (full browsers, load, mutation).

## The pipeline

A runnable copy lives at `workbench/testing-lab/.github-example/workflows/ci.yml`.

```yaml
name: ci
on:
  pull_request:
  push: { branches: [main] }
concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true
jobs:
  unit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npm run typecheck
      - run: npm run test:coverage
  e2e:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        shardIndex: [1, 2, 3, 4]
        shardTotal: [4]
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: blob-report-${{ matrix.shardIndex }}
          path: blob-report
          retention-days: 1
  report:
    if: ${{ !cancelled() }}
    needs: [e2e]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - uses: actions/download-artifact@v5
        with: { path: all-blob-reports, pattern: blob-report-*, merge-multiple: true }
      - run: npx playwright merge-reports --reporter html ./all-blob-reports
      - uses: actions/upload-artifact@v4
        with:
          name: html-report--attempt-${{ github.run_attempt }}
          path: playwright-report
          retention-days: 14
```

Why each detail:

* `fail-fast: false`: one failing shard should not cancel others, or the report is incomplete.
* `if: ${{ !cancelled() }}`: upload reports especially on failure. `always()` would also run after a cancel.
* `concurrency` cancels superseded runs, and saves money. Don't do this for deploy jobs.
* Unique artifact names per shard, since v4 artifacts are immutable.
* A gate job with `needs` across all jobs gives one stable required check, even though the matrix changes.
* Secrets are not exposed to `pull_request` runs from forks; do not use `pull_request_target` to run untrusted code with secrets.

Other caching options: cache `~/.cache/ms-playwright` keyed on the Playwright version, or use the official container `mcr.microsoft.com/playwright:v1.64.1-noble` so browsers are preinstalled. The docs note that a browser cache restore is not much faster than downloading, since system dependencies are still needed.

```ts run
// The expand step of a matrix.
const matrix = { shardIndex: [1, 2], browser: ["chromium", "webkit"] };
const jobs = matrix.shardIndex.flatMap((s) => matrix.browser.map((b) => `${b}-${s}`));
console.log(jobs);
```

## Exercise: order the DAG

Given jobs and `needs`, print a valid run order in stages: all jobs whose needs are done run together, sorted by name, one stage per line, comma-separated.

```ts exercise id=dag
const jobs: Record<string, string[]> = { lint: [], unit: [], build: ["lint", "unit"], e2e: ["build"], report: ["e2e"] };
// TODO
```

```text expect id=dag
lint,unit
build
e2e
report
```

```ts solution id=dag
const jobs: Record<string, string[]> = { lint: [], unit: [], build: ["lint", "unit"], e2e: ["build"], report: ["e2e"] };
const done = new Set<string>();
while (done.size < Object.keys(jobs).length) {
  const stage = Object.keys(jobs).filter((j) => !done.has(j) && jobs[j].every((n) => done.has(n))).sort();
  console.log(stage.join(","));
  stage.forEach((j) => done.add(j));
}
```

## Interview check

**Q: Design a test pipeline for a PR.**
> Cheap checks first, then unit, then build, then a sharded E2E subset. Keep the PR under about 10 minutes, and run full browsers and heavy jobs nightly. Upload reports on failure, and have one required gate job.

**Q: Why `fail-fast: false`?**
> A complete picture across shards, and all blob reports for merging.

**Q: `always()` versus `!cancelled()`?**
> `always()` runs even when the workflow is cancelled. `!cancelled()` skips then, so it doesn't delay cancels.

**Q: Why not `pull_request_target` for tests?**
> It runs with secrets in the base context. Checking out fork code in it allows secret theft.

**Q: How do you speed up a slow pipeline?**
> Measure first. Then caching, sharding, affected-only runs, moving tests down a level, and removing duplicates.
