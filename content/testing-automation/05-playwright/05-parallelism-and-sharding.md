---
title: Parallelism, workers and sharding
description: Workers versus shards, isolation rules, and a balanced shard simulator.
minutes: 12
objectives:
  - Explain workers, fullyParallel and serial mode
  - Shard across machines and merge reports
  - Balance shards by duration
---

## Explain it like I'm 10

Big test suites are slow, so Playwright runs tests at the same time. Workers are separate processes on one machine. Shards split the suite across several machines. Tests must not share data, or they will clash.

It is like marking a big pile of exams. Workers are several teachers at one table. Shards are several tables in different rooms, each with its own pile. If two teachers grab the same exam, chaos.

Tiny example: 100 tests of 6 seconds each take 10 minutes on one worker. With 4 workers, about 2.5 minutes. With 2 shards of 4 workers each, about 75 seconds plus each machine's start-up time. Playwright splits shards by test count, not duration, so one shard can still get all the slow tests.

Words to know:
- Parallelism: running several tests at the same time.
- Worker: a separate process that runs tests.
- Shard: one slice of the suite run on its own machine.
- Isolation: tests not sharing state.
- Balanced: work split evenly so no shard waits on another.
- CPU core: a unit of a processor that can run work in parallel.

## Workers

Each **worker** is an OS process with its own browser. By default, files run in parallel and tests within a file run in order.
`fullyParallel: true` parallelises tests too. A failing test discards its worker, and a new one starts, which guarantees a clean
environment for later tests.

```ts
test.describe.configure({ mode: "parallel" });
test.describe.configure({ mode: "serial" }); // the docs discourage this: one failure skips the rest
```

`testInfo.parallelIndex` runs from 0 to workers-1, and is stable across worker restarts, so it suits a per-worker database. `workerIndex` is unique and grows.

```ts
// inside a fixture or test: test.info() has no meaning at module level
const db = `test_${test.info().parallelIndex}`;
```

## Sharding

Workers scale on one machine. **Shards** scale across machines:

```bash
npx playwright test --shard=2/4
```

With `fullyParallel`, tests are distributed individually, giving the most even split. Without it, whole files are, so keep files small. Each shard
writes a blob report, and a later job merges them:

```bash
npx playwright merge-reports --reporter html ./all-blob-reports
```

Module 12 has the complete GitHub Actions matrix.

Built-in sharding balances by count, not by duration. A shard with slow tests stays slow, and the job takes as long as the slowest shard.
Duration-based balancing uses a greedy algorithm: sort longest first, then give each test to the least loaded shard (LPT scheduling).

```ts run
function byCount(tests: number[], shards: number) {
  const load = new Array(shards).fill(0);
  tests.forEach((t, i) => (load[i % shards] += t));
  return Math.max(...load);
}
function byDuration(tests: number[], shards: number) {
  const load = new Array(shards).fill(0);
  for (const t of [...tests].sort((a, b) => b - a)) load[load.indexOf(Math.min(...load))] += t;
  return Math.max(...load);
}
const tests = [60, 55, 50, 5, 5, 5, 5, 5, 5];
console.log(byCount(tests, 3));
console.log(byDuration(tests, 3));
```

Round-robin puts 60, 5, 5 and 55, 5, 5 and 50, 5, 5, so the max is 70. Greedy gives 65, 65, 65 in the best case for this data.

## Exercise: how many workers?

Compute CI wall time as `ceil(totalSeconds / (shards * workers)) + startup`, for 1800 s total, 2 workers each and a 60 s startup. Print the wall time
for 1, 2 and 4 shards, then the runner-minutes (`shards * wall / 60`, rounded up).

```ts exercise id=wall
const total = 1800, workers = 2, startup = 60;
for (const shards of [1, 2, 4]) {
  // TODO print: shards wall runnerMinutes
}
```

```text expect id=wall
1 960 16
2 510 17
4 285 19
```

```ts solution id=wall
const total = 1800, workers = 2, startup = 60;
for (const shards of [1, 2, 4]) {
  const wall = Math.ceil(total / (shards * workers)) + startup;
  console.log(shards, wall, Math.ceil((shards * wall) / 60));
}
```

More shards buy wall-clock time at the cost of more runner minutes, since each one pays the startup.

## Interview check

**Q: Worker versus shard?**
> A worker is a process on one machine, a shard is a slice of the suite on another machine. Use both: shards × workers is the real parallelism.

**Q: What breaks when you turn on `fullyParallel`?**
> Tests that share server-side state, such as one account or a fixed record. Fix with unique data per test, or per-worker accounts and databases.

**Q: Why are serial tests discouraged?**
> They depend on each other, so one failure cascades and retries restart the whole group. Isolated tests can be run and retried alone.

**Q: What happens to a worker after a failure?**
> It is discarded, and a new one starts for remaining tests, so a failure cannot corrupt later tests.

**Q: How would you balance shards by duration?**
> Save per-test timings from previous runs, then assign longest-first to the least-loaded shard. Playwright's built-in `--shard` splits by count, so this needs your own file lists or a tool.
