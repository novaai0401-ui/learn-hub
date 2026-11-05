---
title: Pipeline anatomy and DAG execution
description: Triggers, stages, jobs and steps, how pipelines become directed acyclic graphs, and a runnable DAG executor with conditions and retries.
minutes: 15
objectives:
  - Name the building blocks every CI/CD system shares
  - Model a pipeline as a DAG and compute its execution order and parallelism
  - Implement conditions and retries in a DAG executor
---

## Explain it like I'm 10

A pipeline is a set of automated jobs that runs when something happens, like a push. Jobs can depend on each other, and the whole shape forms a graph that says which jobs can run at the same time and which must wait.

Think of getting ready for school. Showering and making toast can happen in parallel, but you must get dressed before putting on shoes, and you need both shoes and lunch before leaving. Drawing these "must come before" arrows gives a map with no loops: a DAG.

Tiny example: lint and unit-test both start right after checkout (level 1). Build waits for both (level 2). Deploy waits for build (level 3). If unit-test fails once due to a hiccup, a retry rule runs it again; if deploy has the condition "only on main", it is skipped on other branches.

Words to know:
- **Trigger**: the event that starts a pipeline.
- **Stage / job / step**: a phase / a unit of work on one machine / one command.
- **Dependency**: one job needing another to finish first.
- **DAG**: directed acyclic graph, arrows with no loops.
- **Topological level**: a group of jobs that can run together because their dependencies are done.
- **Condition / retry**: a rule to skip a job / to run a failed job again.

## Shared vocabulary across tools

| Concept | Harness | Tekton | GitHub Actions | GitLab CI | Jenkins |
|---|---|---|---|---|---|
| Whole workflow | Pipeline | Pipeline / PipelineRun | Workflow | Pipeline | Pipeline (Jenkinsfile) |
| Big phase | Stage | (Task group, no stage concept) | Job | Stage | stage |
| Unit run on one machine/pod | Stage (CI stage pod) | Task / TaskRun (one pod) | Job (one runner) | Job | agent block |
| Single command | Step | Step (one container) | Step | script line | step |
| Explicit dependency | stages order, `dependsOn` via parallel blocks | `runAfter`, result references | `needs:` | `needs:` | sequential/`parallel` |

Every engine eventually builds a **directed acyclic graph** (DAG): nodes are units of work, edges are "must finish before". A cycle is a configuration error. Nodes with all dependencies done are **ready** and may run in parallel.

```text
          +--> unit-tests --+
checkout -+                 +--> package --> deploy-dev --> e2e
          +--> lint --------+
          +--> sbom --------------------------------------^ (only needs checkout)
```

## Topological levels

Kahn's algorithm repeatedly takes every node whose in-degree is zero. Each round is one "wave" of parallel work, and the number of waves is the critical path length in nodes.

```js run
const dag = {
  checkout: [],
  lint: ["checkout"],
  "unit-tests": ["checkout"],
  sbom: ["checkout"],
  package: ["lint", "unit-tests"],
  "deploy-dev": ["package"],
  e2e: ["deploy-dev", "sbom"],
};
function levels(dag) {
  const remaining = new Map(Object.entries(dag).map(([k, deps]) => [k, new Set(deps)]));
  const waves = [];
  while (remaining.size) {
    const ready = [...remaining].filter(([, d]) => d.size === 0).map(([k]) => k).sort();
    if (!ready.length) throw new Error("cycle detected: " + [...remaining.keys()].join(","));
    waves.push(ready);
    ready.forEach(k => remaining.delete(k));
    remaining.forEach(d => ready.forEach(r => d.delete(r)));
  }
  return waves;
}
levels(dag).forEach((w, i) => console.log(`wave ${i + 1}: ${w.join(", ")}`));
```

## A DAG executor with conditions and retries

Real engines add three things on top of ordering:

1. **Conditions** - run a node only if an expression is true (Harness conditional execution, Tekton `when`, Actions `if:`). A skipped node counts as "done" for ordering, but dependents usually see it as skipped.
2. **Status propagation** - if a dependency failed, dependents are skipped unless they explicitly run "always" (Tekton `finally`, Actions `if: always()`, Harness "Always execute this step").
3. **Retries** - re-run a failed node up to N times before declaring failure.

Below, each node has a scripted sequence of outcomes so the result is deterministic. Simplification: nodes in one wave run sequentially in name order; real engines run them concurrently.

```js run
function runPipeline(nodes, ctx) {
  const status = {};
  const log = [];
  const order = Object.keys(nodes);
  const done = new Set();
  while (done.size < order.length) {
    const ready = order.filter(n => !done.has(n) && nodes[n].needs.every(d => done.has(d))).sort();
    for (const name of ready) {
      const node = nodes[name];
      const depFailed = node.needs.some(d => status[d] === "failed" || status[d] === "skipped-upstream");
      if (depFailed && !node.always) { status[name] = "skipped-upstream"; }
      else if (node.when && !node.when(ctx)) { status[name] = "skipped-condition"; }
      else {
        let attempt = 0, ok = false;
        const max = 1 + (node.retries || 0);
        while (attempt < max && !ok) { ok = node.outcomes[Math.min(attempt, node.outcomes.length - 1)]; attempt++; }
        status[name] = ok ? "succeeded" : "failed";
        if (attempt > 1) log.push(`${name}: ${attempt} attempts`);
      }
      done.add(name);
    }
  }
  log.forEach(l => console.log(l));
  return status;
}
const nodes = {
  build: { needs: [], outcomes: [true] },
  test: { needs: ["build"], outcomes: [false, true], retries: 2 },
  "deploy-prod": { needs: ["test"], outcomes: [true], when: c => c.branch === "main" },
  notify: { needs: ["deploy-prod"], outcomes: [true], always: true },
};
console.log(runPipeline(nodes, { branch: "feature/x" }));
```

> Retries hide flakiness. A senior answer: retry only steps with known transient failure modes (network pulls, cloud API rate limits), record the retry count as a metric, and never retry a test suite blindly.

## Exercise: detect the critical path length

Write `criticalPath(dag, durations)` returning the longest total duration from any root to any leaf (the minimum wall-clock time with unlimited parallelism).

```js exercise id=critical-path
function criticalPath(dag, durations) {
  // TODO: earliest finish of node = duration + max(earliest finish of deps)
  return 0;
}
const dag = { checkout: [], lint: ["checkout"], test: ["checkout"], sbom: ["checkout"], package: ["lint", "test"], deploy: ["package"], e2e: ["deploy", "sbom"] };
const durations = { checkout: 1, lint: 2, test: 7, sbom: 3, package: 2, deploy: 3, e2e: 5 };
console.log(criticalPath(dag, durations));
console.log(criticalPath({ a: [], b: ["a"], c: [] }, { a: 4, b: 1, c: 9 }));
```

```text expect id=critical-path
18
9
```

```js solution id=critical-path
function criticalPath(dag, durations) {
  const memo = {};
  const finish = n => memo[n] ??= durations[n] + Math.max(0, ...dag[n].map(finish));
  return Math.max(...Object.keys(dag).map(finish));
}
const dag = { checkout: [], lint: ["checkout"], test: ["checkout"], sbom: ["checkout"], package: ["lint", "test"], deploy: ["package"], e2e: ["deploy", "sbom"] };
const durations = { checkout: 1, lint: 2, test: 7, sbom: 3, package: 2, deploy: 3, e2e: 5 };
console.log(criticalPath(dag, durations));
console.log(criticalPath({ a: [], b: ["a"], c: [] }, { a: 4, b: 1, c: 9 }));
```

## Interview check

**Q: Why model pipelines as DAGs instead of linear stage lists?**
> A DAG expresses true dependencies, so independent work (lint, unit tests, SBOM) runs in parallel and the pipeline's wall time equals the critical path, not the sum of all steps.

**Q: How do you make a slow pipeline faster without removing checks?**
> Measure the critical path, parallelise or shard nodes on it, cache dependencies and build layers, move slow suites off the merge path (nightly or post-merge with fast rollback), and run only affected projects in a monorepo.

**Q: What happens to dependents when a node is skipped by a condition?**
> It depends on the engine. In Tekton, a task skipped by `when` does not by default skip dependents unless they consume its results. In GitHub Actions, dependents of a skipped job are skipped unless they use `if: always()` or similar. Always check the engine's semantics.

**Q: When is a retry appropriate?**
> For idempotent steps with transient failure modes. Not for deterministic failures, and not for non-idempotent deploy steps unless the step is designed to be re-run.

**Q: Where do "always run" nodes fit?**
> Cleanup and notification: deleting ephemeral environments, publishing test reports, notifying chat. Tekton has `finally` tasks, Harness has conditional execution "Always", Actions has `if: always()`.
