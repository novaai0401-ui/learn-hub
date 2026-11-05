---
title: OpenShift Pipelines - Tekton Tasks, Pipelines and runs
description: Steps, Tasks, Pipelines, TaskRuns and PipelineRuns, params, results, workspaces, resolvers, and how Tekton runs as pods.
minutes: 15
objectives:
  - Write a Task with steps, params, results and a workspace
  - Compose a Pipeline and start a PipelineRun with a workspace PVC
  - Explain how Tekton maps to pods and containers
  - Use resolvers (bundles, git, hub, cluster) instead of ClusterTasks
---

## Explain it like I'm 10

OpenShift Pipelines is built on Tekton, a system for running build and test steps inside the cluster. You describe small jobs as Tasks, chain them into Pipelines, and each run happens in real pods.

Think of a cooking class recipe book. A Step is one instruction ("chop onions"). A Task is a whole recipe made of steps, cooked at one counter (one pod). A Pipeline is a menu of several recipes. When you actually cook, you make a TaskRun or PipelineRun, like writing "cooked on Tuesday" on a copy of the recipe.

Tiny example: a Task "npm-test" has two steps: install and test. Each step becomes a container inside one pod, running in order and sharing a folder. A param "script" defaults to "test", so the second step runs "npm run test". A result "coverage" reports 84, and later Tasks can read it.

Words to know:
- **Tekton**: an open-source CI/CD system running on Kubernetes.
- **Step**: one container in a Task.
- **Task / TaskRun**: a reusable set of steps / one execution of it.
- **Pipeline / PipelineRun**: an ordered set of Tasks / one execution of it.
- **Param**: an input value.
- **Result**: a small output value from a Task.
- **Workspace**: shared storage between steps or Tasks.
- **Resolver**: fetches Tasks or Pipelines from Git, bundles or a hub.

## What OpenShift Pipelines is

**Red Hat OpenShift Pipelines** is the supported distribution of **Tekton** (Pipelines, Triggers, Chains, Results,
Pipelines-as-Code), installed by an operator into `openshift-pipelines`. Each run is just pods in your namespace:
no central Jenkins master.

| Concept | Is |
|---|---|
| **Step** | One container in a pod, runs to completion, in order |
| **Task** | Ordered steps = **one pod**. Steps share the pod's volumes |
| **Pipeline** | A **DAG** of Tasks, ordered by `runAfter` and result dependencies |
| **TaskRun / PipelineRun** | One execution, with actual param values and workspace bindings |
| **Workspace** | A volume declared by a Task/Pipeline, bound at run time (PVC, volumeClaimTemplate, emptyDir, ConfigMap, Secret) |
| **Result** | A small string (or array/object) a Task writes to `$(results.name.path)`, read as `$(tasks.t.results.name)` |

```yaml
apiVersion: tekton.dev/v1
kind: Task
metadata: { name: npm-test }
spec:
  params:
    - name: script
      default: test
  workspaces:
    - name: source
  results:
    - name: coverage
  steps:
    - name: install
      image: registry.access.redhat.com/ubi9/nodejs-22
      workingDir: $(workspaces.source.path)
      script: npm ci
    - name: test
      image: registry.access.redhat.com/ubi9/nodejs-22
      workingDir: $(workspaces.source.path)
      script: |
        npm run $(params.script) -- --coverage
        node -e "console.log(require('./coverage/coverage-summary.json').total.lines.pct)" | tr -d '\n' > $(results.coverage.path)
---
apiVersion: tekton.dev/v1
kind: Pipeline
metadata: { name: web-ci }
spec:
  params: [{ name: git-url }, { name: revision, default: main }]
  workspaces: [{ name: shared }]
  tasks:
    - name: clone
      taskRef:
        resolver: cluster
        params:
          - { name: kind, value: task }
          - { name: name, value: git-clone }
          - { name: namespace, value: openshift-pipelines }
      params: [{ name: URL, value: $(params.git-url) }, { name: REVISION, value: $(params.revision) }]
      workspaces: [{ name: output, workspace: shared }]
    - name: test
      runAfter: [clone]
      taskRef: { name: npm-test }
      workspaces: [{ name: source, workspace: shared }]
    - name: build-image
      runAfter: [test]
      taskRef:
        resolver: cluster
        params:
          - { name: kind, value: task }
          - { name: name, value: buildah }
          - { name: namespace, value: openshift-pipelines }
      params: [{ name: IMAGE, value: image-registry.openshift-image-registry.svc:5000/team-a/web:$(params.revision) }]
      workspaces: [{ name: source, workspace: shared }]
---
apiVersion: tekton.dev/v1
kind: PipelineRun
metadata: { generateName: web-ci- }
spec:
  pipelineRef: { name: web-ci }
  params: [{ name: git-url, value: https://github.com/acme/web }]
  workspaces:
    - name: shared
      volumeClaimTemplate:
        spec:
          accessModes: [ReadWriteOnce]
          resources: { requests: { storage: 1Gi } }
  taskRunTemplate:
    serviceAccountName: pipeline
```

```bash
tkn pipeline start web-ci -p git-url=https://github.com/acme/web -w name=shared,volumeClaimTemplateFile=pvc.yaml --showlog
tkn pipelinerun logs -f --last
tkn taskrun list
```

Notes:

* The operator creates a `pipeline` service account in every namespace, with rights to push to the internal registry.
* **ClusterTasks are deprecated** (removed in recent OpenShift Pipelines releases); Red Hat ships its tasks in
  `openshift-pipelines` and you reference them with the **cluster resolver** as above, or the **bundles**, **git**
  and **hub** resolvers.
* A RWO workspace PVC forces all tasks that use it onto **the same node** (the affinity assistant does this), which
  limits parallelism. Results pass small data; workspaces pass files.
* `tekton.dev/v1` is the current API (v1beta1 deprecated).

## Simulation: how a Task becomes a pod

```js run
function taskRunToPod(task, params) {
  const sub = s => s.replace(/\$\(params\.(\w+)\)/g, (_, k) => params[k] ?? task.params.find(p => p.name === k)?.default);
  return {
    kind: "Pod",
    initContainers: ["prepare (entrypoint binary)", "place-scripts"],
    containers: task.steps.map((s, i) => ({ name: `step-${s.name}`, image: s.image, script: sub(s.script), waitsFor: i === 0 ? null : `step-${task.steps[i - 1].name}` })),
    volumes: task.workspaces.map(w => `workspace-${w.name}`).concat(["tekton-internal-results"]),
  };
}
const task = {
  params: [{ name: "script", default: "test" }],
  workspaces: [{ name: "source" }],
  steps: [{ name: "install", image: "ubi9/nodejs-22", script: "npm ci" }, { name: "test", image: "ubi9/nodejs-22", script: "npm run $(params.script)" }],
};
console.log(taskRunToPod(task, { script: "test:ci" }));
```

Tekton injects an entrypoint binary so each step container waits for the previous one to finish (via files in a
shared volume), which is how sequential steps run inside one pod.

## Exercise: resolve results references

Write `resolve(str, results)` replacing `$(tasks.<task>.results.<name>)` with the value from
`results[task][name]`. Print the resolved string.

```js exercise id=tkn-results
const results = { test: { coverage: "87.5" }, "build-image": { IMAGE_DIGEST: "sha256:abc" } };
const s = "deploy $(tasks.build-image.results.IMAGE_DIGEST) cov=$(tasks.test.results.coverage)";
function resolve(str, results) {
  // TODO
  return str;
}
console.log(resolve(s, results));
```

```text expect id=tkn-results
deploy sha256:abc cov=87.5
```

```js solution id=tkn-results
const results = { test: { coverage: "87.5" }, "build-image": { IMAGE_DIGEST: "sha256:abc" } };
const s = "deploy $(tasks.build-image.results.IMAGE_DIGEST) cov=$(tasks.test.results.coverage)";
function resolve(str, results) {
  return str.replace(/\$\(tasks\.([\w-]+)\.results\.([\w-]+)\)/g, (_, t, n) => results[t][n]);
}
console.log(resolve(s, results));
```

## Interview check

**Q: Task vs Pipeline vs PipelineRun?**

> A Task is ordered steps run as containers in one pod. A Pipeline is a DAG of Tasks wired by runAfter, results and
> workspaces. A PipelineRun is one execution with concrete params, workspace bindings and a service account; it creates
> TaskRuns, which create pods.

**Q: How do tasks share files?**

> Through a workspace bound to a PVC or volumeClaimTemplate. Small values go through results. With an RWO PVC the
> affinity assistant schedules the tasks on the same node.

**Q: Why Tekton instead of Jenkins on OpenShift?**

> Cloud-native: each run is pods with their own resources and SA, no shared master to scale and patch, declarative
> CRDs that live in Git, and supported by Red Hat. Jenkins pipeline builds in BuildConfig are deprecated.

**Q: How are steps sequenced inside a pod when containers start together?**

> Tekton overrides each step's entrypoint with its own binary that waits for the previous step's completion file, then
> runs the command and writes its own completion file.

**Q: ClusterTasks are gone. How do you share tasks?**

> Resolvers: the cluster resolver for tasks in a shared namespace, bundles for OCI-packaged tasks, git for tasks in a
> repo, and hub for Artifact Hub. Version them like code.
