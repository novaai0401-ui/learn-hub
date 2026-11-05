---
title: Pipeline DAGs - runAfter, when expressions and finally
description: How Tekton schedules a Pipeline as a DAG, what when-skips and failures do to downstream tasks, and how finally tasks see status. Simulated.
minutes: 16
objectives:
  - Predict the execution order of a Pipeline from runAfter and result references
  - Explain when-expression skips versus failures
  - Use finally tasks with $(tasks.status) and $(tasks.<name>.status)
  - Set timeouts and retries
---

## Explain it like I'm 10

A Tekton Pipeline does not just run Tasks one after another. It treats them as a graph: a Task starts as soon as all the Tasks it depends on are done. This lesson shows how skips, failures and "finally" Tasks behave.

Think of making breakfast. You can boil the kettle and toast bread at the same time, but tea needs the kettle first, and the plate needs both tea and toast. If you skip toast because there is no bread, things depending only on toast are skipped too. Washing up always happens at the end, whatever went wrong.

Tiny example: clone, then lint and test in parallel, then build after both. A "when" condition skips "deploy" if the branch is not main. If test fails, build never starts, and the "finally" task "notify" still runs and can read that the pipeline failed.

Words to know:
- **DAG**: directed acyclic graph, tasks with arrows and no loops.
- **runAfter**: says one Task must wait for another.
- **Result dependency**: using another Task's result also creates an ordering.
- **when expression**: a condition that can skip a Task.
- **finally task**: runs at the end regardless of success or failure.
- **Aggregate status**: the overall result that finally tasks can read.

## Scheduling rules

* A task starts when **all its dependencies have finished**. Dependencies are `runAfter` **and** implicit ones from
  `$(tasks.X.results.Y)` references. Tasks with no dependencies start **in parallel**.
* **when expressions** (`input`, `operator: in|notin`, `values`) are evaluated just before the task would start.
  False: the task is **Skipped**. By default only that task is skipped; tasks that merely `runAfter` it still run. A
  task that consumes a skipped task's **results** is skipped too (the result does not exist).
* **Failure**: if a task fails (after `retries`), no **new** tasks are started; running tasks finish. The run is
  `Failed`.
* **finally** tasks run after all `tasks` are done or the run stops on failure, **always**, in parallel unless they
  depend on each other's results. They can read `$(tasks.status)` (`Succeeded`, `Failed`, `Completed` (succeeded with
  some skipped), `None`) and `$(tasks.<name>.status)` (`Succeeded`, `Failed`, `None` for skipped/not run).
* Timeouts: `spec.timeouts.pipeline`, `.tasks`, `.finally` on the PipelineRun; per-task `timeout`.

```yaml
tasks:
  - name: clone
  - name: lint
    runAfter: [clone]
  - name: unit
    runAfter: [clone]
  - name: build
    runAfter: [lint, unit]
  - name: deploy-dev
    runAfter: [build]
    when:
      - input: $(params.branch)
        operator: in
        values: [main]
  - name: smoke
    runAfter: [deploy-dev]
finally:
  - name: notify
    params:
      - name: status
        value: $(tasks.status)
```

```text
clone --+--> lint --+--> build --> deploy-dev (when branch=main) --> smoke
        +--> unit --+
finally: notify (always)
```

## Simulation: the DAG runner

```js run
// Deterministic Tekton-like scheduler. Each "wave" starts every task whose deps are all done.
function runPipeline(p, ctx) {
  const state = {}, results = {}, log = [];
  const deps = t => [...(t.runAfter ?? []), ...(t.uses ?? []).map(u => u.split(".")[0])];
  let failed = false, wave = 0;
  while (true) {
    const ready = p.tasks.filter(t => !state[t.name] && deps(t).every(d => state[d]));
    if (failed || ready.length === 0) break;
    wave++;
    for (const t of ready) {
      const missing = (t.uses ?? []).find(u => !(u in results));
      if (missing) { state[t.name] = "Skipped"; log.push(`wave ${wave}: ${t.name} Skipped (result ${missing} missing)`); continue; }
      if (t.when && !t.when(ctx)) { state[t.name] = "Skipped"; log.push(`wave ${wave}: ${t.name} Skipped (when false)`); continue; }
      let attempt = 0, ok = false;
      do { ok = !(ctx.fail ?? []).includes(t.name) || attempt >= (ctx.flaky?.[t.name] ?? Infinity); attempt++; }
      while (!ok && attempt <= (t.retries ?? 0));
      state[t.name] = ok ? "Succeeded" : "Failed";
      if (ok) for (const r of t.results ?? []) results[`${t.name}.${r}`] = `${t.name}-${r}`;
      log.push(`wave ${wave}: ${t.name} ${state[t.name]}${attempt > 1 ? ` after ${attempt} attempts` : ""}`);
      if (!ok) failed = true;
    }
  }
  for (const t of p.tasks) if (!state[t.name]) { state[t.name] = "None"; log.push(`${t.name} not run`); }
  const vals = Object.values(state);
  const overall = vals.includes("Failed") ? "Failed" : vals.includes("Skipped") || vals.includes("None") ? "Completed" : "Succeeded";
  for (const f of p.finally ?? []) log.push(`finally: ${f.name} sees tasks.status=${overall}`);
  return { log, overall };
}
const pipeline = {
  tasks: [
    { name: "clone" },
    { name: "lint", runAfter: ["clone"] },
    { name: "unit", runAfter: ["clone"], retries: 1 },
    { name: "build", runAfter: ["lint", "unit"], results: ["IMAGE_DIGEST"] },
    { name: "deploy-dev", runAfter: ["build"], uses: ["build.IMAGE_DIGEST"], when: c => c.branch === "main" },
    { name: "smoke", runAfter: ["deploy-dev"] },
  ],
  finally: [{ name: "notify" }],
};
for (const ctx of [{ branch: "main" }, { branch: "feature" }, { branch: "main", fail: ["unit"], flaky: { unit: 1 } }, { branch: "main", fail: ["lint"] }]) {
  const r = runPipeline(pipeline, ctx);
  console.log(`--- ${JSON.stringify(ctx)} => ${r.overall}`);
  r.log.forEach(l => console.log(l));
}
```

Things to notice: on `feature`, deploy-dev is skipped but `smoke` (which only has `runAfter`) still runs, which is
Tekton's default behaviour and often surprises people; guard `smoke` with the same `when`. The flaky unit test
succeeds on retry. When lint fails, build/deploy/smoke never start, and finally still runs.
Simplifications: tasks run in discrete waves with no durations; real Tekton starts each task as soon as its own
dependencies finish.

## Exercise: execution waves

Print the tasks started in each wave for this pipeline, one line per wave, names sorted and joined by `,`.

```js exercise id=dag-waves
const tasks = [
  { name: "clone" },
  { name: "deps", runAfter: ["clone"] },
  { name: "lint", runAfter: ["clone"] },
  { name: "unit", runAfter: ["deps"] },
  { name: "e2e", runAfter: ["deps"] },
  { name: "image", runAfter: ["lint", "unit", "e2e"] },
];
// TODO: compute waves: a wave is every task whose runAfter deps all finished in earlier waves
```

```text expect id=dag-waves
clone
deps,lint
e2e,unit
image
```

```js solution id=dag-waves
const tasks = [
  { name: "clone" },
  { name: "deps", runAfter: ["clone"] },
  { name: "lint", runAfter: ["clone"] },
  { name: "unit", runAfter: ["deps"] },
  { name: "e2e", runAfter: ["deps"] },
  { name: "image", runAfter: ["lint", "unit", "e2e"] },
];
const done = new Set();
while (done.size < tasks.length) {
  const wave = tasks.filter(t => !done.has(t.name) && (t.runAfter ?? []).every(d => done.has(d))).map(t => t.name).sort();
  wave.forEach(n => done.add(n));
  console.log(wave.join(","));
}
```

## Exercise: finally status

Use `runPipeline` semantics: a pipeline where every task succeeded except one task that was skipped by `when`.
What does `$(tasks.status)` show? Print it.

```js exercise id=finally-status
const states = { clone: "Succeeded", build: "Succeeded", "deploy-prod": "Skipped" };
function aggregate(states) {
  // TODO: Failed if any failed; Completed if any skipped/None; else Succeeded
  return "";
}
console.log(aggregate(states));
```

```text expect id=finally-status
Completed
```

```js solution id=finally-status
const states = { clone: "Succeeded", build: "Succeeded", "deploy-prod": "Skipped" };
function aggregate(states) {
  const v = Object.values(states);
  if (v.includes("Failed")) return "Failed";
  if (v.includes("Skipped") || v.includes("None")) return "Completed";
  return "Succeeded";
}
console.log(aggregate(states));
```

## Interview check

**Q: How does Tekton decide task order?**

> It builds a DAG from `runAfter` and implicit dependencies from result references; any task whose dependencies are
> done starts, so independent tasks run in parallel.

**Q: A `when` expression skips deploy. Does the task after it run?**

> By default yes if it only has `runAfter` on the skipped task, because the when-skip is scoped to that task. It is
> skipped if it consumes the skipped task's results. Put the same `when` on downstream tasks or group them.

**Q: What are finally tasks for?**

> Always-run cleanup and notification: post status to Git/Slack, delete test namespaces, release locks. They read
> `$(tasks.status)` and per-task status and run even after failures or timeouts of the main tasks.

**Q: A task failed; what happens to running tasks and the rest?**

> Running tasks complete, no new tasks start, finally tasks run, and the PipelineRun is Failed. Use `retries` for
> known-flaky tasks.

**Q: How do you make a pipeline faster?**

> Parallelise independent tasks, avoid one RWO PVC that pins all tasks to one node when tasks do not share files,
> cache dependencies on a workspace, keep images small, and use results instead of files for small values.
