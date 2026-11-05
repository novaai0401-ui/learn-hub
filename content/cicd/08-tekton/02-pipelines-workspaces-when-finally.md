---
title: Tekton Pipelines, workspaces, when and finally
description: Building a DAG with runAfter and result references, sharing files through workspaces and PVC access modes, guarding tasks with when expressions and cleaning up in finally.
minutes: 17
objectives:
  - Write a Tekton Pipeline and PipelineRun with workspaces and results
  - Predict execution order and skipping with runAfter, results, when and finally
  - Simulate Tekton's scheduling semantics
---

## Explain it like I'm 10

A Tekton Pipeline links Tasks together into a graph. Workspaces are shared folders Tasks use to pass files. "when" conditions can skip Tasks, and "finally" Tasks always run at the end to clean up or report.

Think of making a sandwich lunch with friends. One friend fetches bread (clone), two others butter and slice cheese at the same time (lint and test), and the last assembles (build) once both are done. They all share one kitchen counter (workspace). If there is no cheese today, the cheese step is skipped (when). Whatever happens, someone wipes the counter at the end (finally).

Tiny example: clone writes code into workspace "source". lint and test both run after clone. build uses "runAfter: [lint, test]". deploy has "when: branch in [main]". The finally task "notify" reads the overall status and posts a message. The shared PVC needs the right access mode if Tasks run on different nodes.

Words to know:
- **Pipeline**: Tasks connected into a DAG.
- **runAfter**: explicit ordering between Tasks.
- **Result reference**: using another Task's result, which also creates order.
- **Workspace**: shared storage declared by Tasks and bound by the run.
- **PVC / access mode**: a storage claim / whether many nodes may mount it.
- **when expression**: a condition to run or skip a Task.
- **finally**: Tasks run after all others, success or failure.

## A pipeline for a Next.js app

```yaml
apiVersion: tekton.dev/v1
kind: Pipeline
metadata: { name: shop-web-ci }
spec:
  params:
    - { name: git-url, type: string }
    - { name: git-revision, type: string, default: main }
    - { name: image, type: string }
  workspaces:
    - name: source
    - name: docker-config
  results:
    - { name: image-digest, value: $(tasks.build-image.results.IMAGE_DIGEST) }
  tasks:
    - name: clone
      taskRef:
        resolver: hub
        params: [{ name: kind, value: task }, { name: name, value: git-clone }, { name: version, value: "0.9" }]
      params: [{ name: url, value: $(params.git-url) }, { name: revision, value: $(params.git-revision) }]
      workspaces: [{ name: output, workspace: source }]
    - name: test
      runAfter: [clone]
      taskRef: { name: npm-build }
      params: [{ name: scripts, value: ["lint", "test"] }]
      workspaces: [{ name: source, workspace: source }]
    - name: build-image
      runAfter: [test]
      taskRef: { resolver: cluster, params: [{ name: kind, value: task }, { name: name, value: buildah }, { name: namespace, value: openshift-pipelines }] }
      params: [{ name: IMAGE, value: $(params.image) }]
      workspaces: [{ name: source, workspace: source }, { name: dockerconfig, workspace: docker-config }]
    - name: deploy-dev
      when:
        - { input: $(params.git-revision), operator: in, values: ["main"] }
      params: [{ name: digest, value: $(tasks.build-image.results.IMAGE_DIGEST) }]   # implicit dependency
      taskRef: { name: oc-set-image }
  finally:
    - name: notify
      params:
        - { name: status, value: $(tasks.status) }          # Succeeded | Failed | Completed (some skipped) | None
        - { name: build-status, value: $(tasks.build-image.status) }
      taskRef: { name: slack-notify }
---
apiVersion: tekton.dev/v1
kind: PipelineRun
metadata: { generateName: shop-web-ci- }
spec:
  pipelineRef: { name: shop-web-ci }
  params:
    - { name: git-url, value: https://github.com/acme/shop-web }
    - { name: image, value: image-registry.openshift-image-registry.svc:5000/shop/web:latest }
  taskRunTemplate: { serviceAccountName: pipeline }
  timeouts: { pipeline: 1h, tasks: 50m, finally: 10m }
  workspaces:
    - name: source
      volumeClaimTemplate:
        spec: { accessModes: [ReadWriteOnce], resources: { requests: { storage: 2Gi } } }
    - name: docker-config
      secret: { secretName: registry-auth }
```

Points:

- **Ordering** comes from `runAfter` and from **result references** (`deploy-dev` implicitly runs after `build-image`). Tasks with no ordering run in parallel.
- **Resolvers** (`hub`, `git`, `bundles`, `cluster`, `http`) fetch Task definitions remotely; `ClusterTask` is deprecated in favour of the cluster resolver.
- **Workspaces** bind at run time to a PVC, a `volumeClaimTemplate` (a fresh PVC per run, deleted with the run's owner), `emptyDir` (only within one TaskRun), ConfigMap, Secret or CSI. With a `ReadWriteOnce` PVC, all pods using it must land on the same node; Tekton's **affinity assistant** schedules them together (which also limits parallelism to one node).
- **when** expressions (`in` / `notin`, on params and results, or CEL `cel:` expressions when enabled) skip a task. By default the skip applies **only to that task**; dependents ordered by `runAfter` still run. Tasks that consume a skipped task's **results** are skipped.
- If any task **fails**, no new tasks start, running ones finish, and **finally** tasks run. `$(tasks.status)` and `$(tasks.<name>.status)` are available in finally.
- `timeouts` at pipeline, tasks and finally level.

## Simulation: Tekton scheduler

```js run
function runPipeline(tasks, finallyTasks, ctx) {
  const st = {}, order = [];
  let failed = false;
  const deps = t => [...(t.runAfter || []), ...(t.uses || [])];
  while (true) {
    const ready = tasks.filter(t => !(t.name in st) && deps(t).every(d => d in st));
    if (!ready.length) break;
    for (const t of ready) {
      if (failed) { st[t.name] = "None (not started)"; continue; }
      if ((t.uses || []).some(u => st[u] !== "Succeeded")) { st[t.name] = "Skipped (missing result)"; continue; }
      if (t.when && !t.when(ctx)) { st[t.name] = "Skipped (when)"; continue; }
      st[t.name] = t.outcome; order.push(t.name);
      if (t.outcome === "Failed") failed = true;
    }
  }
  const overall = failed ? "Failed" : Object.values(st).some(s => s.startsWith("Skipped")) ? "Completed" : "Succeeded";
  finallyTasks.forEach(f => (st[f] = `ran with tasks.status=${overall}`));
  return st;
}
const tasks = [
  { name: "clone", outcome: "Succeeded" },
  { name: "test", runAfter: ["clone"], outcome: "Succeeded" },
  { name: "build-image", runAfter: ["test"], outcome: "Succeeded", when: c => c.revision === "main" },
  { name: "deploy-dev", uses: ["build-image"], outcome: "Succeeded" },
  { name: "report", runAfter: ["build-image"], outcome: "Succeeded" },
];
console.log(runPipeline(tasks, ["notify"], { revision: "feature/x" }));
```

Simplification: ready tasks are processed in declaration order within a wave; real Tekton runs them concurrently.

## Exercise: failure propagation

Using the same rules, write `statuses(tasks, ctx)` (no finally) and print it for a run on `main` where `test` fails. Expected: `clone` Succeeded, `test` Failed, everything downstream not started.

```js exercise id=tekton-failure
function statuses(tasks, ctx) {
  // TODO: same scheduling rules as the simulation above
  return {};
}
const tasks = [
  { name: "clone", outcome: "Succeeded" },
  { name: "lint", runAfter: ["clone"], outcome: "Succeeded" },
  { name: "test", runAfter: ["clone"], outcome: "Failed" },
  { name: "build-image", runAfter: ["lint", "test"], outcome: "Succeeded", when: c => c.revision === "main" },
  { name: "deploy-dev", uses: ["build-image"], outcome: "Succeeded" },
];
console.log(statuses(tasks, { revision: "main" }));
```

```text expect id=tekton-failure
{
  "clone": "Succeeded",
  "lint": "Succeeded",
  "test": "Failed",
  "build-image": "None (not started)",
  "deploy-dev": "None (not started)"
}
```

```js solution id=tekton-failure
function statuses(tasks, ctx) {
  const st = {};
  let failed = false;
  const deps = t => [...(t.runAfter || []), ...(t.uses || [])];
  while (true) {
    const ready = tasks.filter(t => !(t.name in st) && deps(t).every(d => d in st));
    if (!ready.length) break;
    for (const t of ready) {
      if (failed) { st[t.name] = "None (not started)"; continue; }
      if ((t.uses || []).some(u => st[u] !== "Succeeded")) { st[t.name] = "Skipped (missing result)"; continue; }
      if (t.when && !t.when(ctx)) { st[t.name] = "Skipped (when)"; continue; }
      st[t.name] = t.outcome;
      if (t.outcome === "Failed") failed = true;
    }
  }
  return st;
}
const tasks = [
  { name: "clone", outcome: "Succeeded" },
  { name: "lint", runAfter: ["clone"], outcome: "Succeeded" },
  { name: "test", runAfter: ["clone"], outcome: "Failed" },
  { name: "build-image", runAfter: ["lint", "test"], outcome: "Succeeded", when: c => c.revision === "main" },
  { name: "deploy-dev", uses: ["build-image"], outcome: "Succeeded" },
];
console.log(statuses(tasks, { revision: "main" }));
```

Note: in real Tekton `lint` and `test` start in parallel, so `lint` completes even though `test` fails; the simulation reproduces that because both were ready in the same wave.

## Interview check

**Q: How do tasks in a Tekton pipeline share the cloned source?**
> Through a workspace bound to a PVC or volumeClaimTemplate, mounted into each task's pod. emptyDir does not work across tasks because each task is a separate pod.

**Q: What is the affinity assistant?**
> A Tekton mechanism that co-schedules all TaskRun pods sharing a ReadWriteOnce PVC onto the same node, since RWO volumes can only attach to one node at a time.

**Q: A task is skipped by a when expression. Do its dependents run?**
> Tasks ordered after it with runAfter still run (when expressions are scoped to the guarded task). Tasks that consume its results are skipped, since the results do not exist.

**Q: What runs after a task fails?**
> Already-running tasks finish, no new tasks start, and finally tasks run with access to `$(tasks.status)` and each task's status.

**Q: Why use resolvers?**
> To fetch Tasks and Pipelines from Artifact Hub, Git, OCI bundles or the cluster at run time, so definitions are versioned and shared without copying them into each namespace; `ClusterTask` is deprecated in their favour.
