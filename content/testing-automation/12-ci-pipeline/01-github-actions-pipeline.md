---
title: A GitHub Actions test pipeline
description: Stages, caching, a sharded Playwright matrix, and merged reports.
minutes: 14
objectives:
  - Order stages by speed and signal
  - Build a sharded matrix with merged reports
  - Protect the main branch with required checks
---

## Explain it like I'm 10

A CI pipeline runs your checks automatically on every change. This lesson builds one in GitHub Actions: quick checks first, then slower tests, with caching, Playwright tests split across machines, and one merged report. It also shows the same idea on Tekton and Harness.

It is like an assembly line in a toy factory. First, a quick look for missing parts. Then bigger tests run at several stations at once. At the end, one inspector collects all the station reports into one.

Tiny example: lint and type checks take 1 minute, unit tests 3, browser tests on 4 shards 5 each at the same time. Caching npm packages skips re-downloading them. One final "gate" job is the single check that must pass before merging. Jobs form a map where browser tests wait for the build job.

Words to know:
- CI pipeline: automated steps run on every change.
- GitHub Actions: GitHub's built-in CI system.
- Job: a group of steps run on one machine.
- Matrix: running the same job with different settings, like shards.
- Cache: saved files reused across runs.
- DAG: a map of jobs with arrows showing which must finish first.
- Tekton and Harness: other CI and delivery systems.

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
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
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
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}
      - uses: actions/upload-artifact@v7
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
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - uses: actions/download-artifact@v8
        with: { path: all-blob-reports, pattern: blob-report-*, merge-multiple: true }
      - run: npx playwright merge-reports --reporter html ./all-blob-reports
      - uses: actions/upload-artifact@v7
        with:
          name: html-report--attempt-${{ github.run_attempt }}
          path: playwright-report
          retention-days: 14
  gate:
    if: ${{ always() }}
    needs: [unit, e2e]
    runs-on: ubuntu-latest
    steps:
      - run: test "${{ contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled') }}" = "false"
```

Why each detail:

* `fail-fast: false`: one failing shard should not cancel others, or the report is incomplete.
* `if: ${{ !cancelled() }}`: upload reports especially on failure. `always()` would also run after a cancel.
* `concurrency` cancels superseded runs, and saves money. Don't do this for deploy jobs.
* Unique artifact names per shard, since artifacts have been immutable from upload-artifact v4 on.
* The `gate` job is the one required check, so branch protection survives matrix changes. It needs `always()`: a skipped required job otherwise counts as passing.
* Secrets are not exposed to `pull_request` runs from forks; do not use `pull_request_target` to run untrusted code with secrets.

Other caching options: cache `~/.cache/ms-playwright` keyed on the Playwright version, or use the official container `mcr.microsoft.com/playwright:v1.64.1-noble` so browsers are preinstalled. The docs note that a browser cache restore is not much faster than downloading, since system dependencies are still needed.

## The same pipeline on Tekton and Harness

The concepts carry over to Kubernetes-native CI, with different seams. In **Tekton** a `Task` is a list of container steps, a `Pipeline` orders tasks with `runAfter`, and a `PipelineRun` is one execution. Tasks run in separate pods and share files through a `workspace`, so there is no artifact action. A `finally` block plays the part of `!cancelled()`.

```yaml
apiVersion: tekton.dev/v1
kind: Pipeline
metadata: { name: e2e }
spec:
  workspaces: [{ name: source }]
  tasks:
    - name: e2e
      matrix:
        params: [{ name: shard, value: ["1/4", "2/4", "3/4", "4/4"] }]
      taskRef: { name: playwright-run }
      workspaces: [{ name: source, workspace: source }]
  finally:
    - name: merge-report
      taskRef: { name: playwright-merge }
      workspaces: [{ name: source, workspace: source }]
```

On OpenShift, containers run as a random non-root user by default, so an image that writes to its home directory fails: set `HOME` to a writable path. **Harness** models the same with stages, steps and looping strategies (`matrix`, `parallelism`), and adds Test Intelligence for selection. In an interview, name the mapping rather than the syntax: matrix, shared storage, always-run cleanup, one gate.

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
