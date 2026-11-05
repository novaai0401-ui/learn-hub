---
title: Tekton Tasks, params and results
description: Tekton's Kubernetes-native model, Task and TaskRun, steps as containers in one pod, params of string/array/object type, results and their size limits, and variable substitution.
minutes: 17
objectives:
  - Explain how a Tekton TaskRun maps to a Kubernetes pod and containers
  - Declare and pass params and results with correct substitution syntax
  - Implement Tekton-style param and result resolution
---

## Explain it like I'm 10

Tekton is a CI/CD system that runs inside Kubernetes. Its basic building block is a Task: a list of steps that run as containers in one pod. Tasks take inputs called params and can hand back small outputs called results.

Think of a recipe card at a cooking class. The card (Task) lists steps: wash, chop, cook. Blanks on the card, like "how many servings?", are params. When you finish, you write a short note, like "made 4 portions", on a sticky label: that is a result. Each time someone actually cooks the recipe, that is a TaskRun.

Tiny example: Task "greet" has a string param "name" with default "world" and one step "echo Hello $(params.name)". A TaskRun with name=Mia prints "Hello Mia". It writes "done" into the result "status". Results must stay small, around a few kilobytes, so big files go in workspaces instead.

Words to know:
- **Tekton**: Kubernetes-native CI/CD building blocks.
- **Task**: a reusable list of steps.
- **Step**: one container run inside the Task's pod.
- **TaskRun**: one execution of a Task.
- **Param**: an input, of type string, array or object.
- **Result**: a small output written to a file.
- **Variable substitution**: replacing $(params.x) with the actual value.

## Tekton in one paragraph

Tekton is a CNCF (CD Foundation) project that adds CI/CD **custom resources** to Kubernetes. A controller watches them and creates pods. There is no central build server: pipelines are Kubernetes objects, runs are Kubernetes objects, and logs are pod logs. OpenShift Pipelines is Red Hat's supported distribution of Tekton (Pipelines, Triggers, Chains, plus the `tkn` CLI and a console UI). The stable API is `tekton.dev/v1`. Its history, from the Tekton release notes: v0.43.0 (December 2022) first served v1 `Task`, `TaskRun`, `Pipeline` and `PipelineRun` CRDs as a preview; later 0.x releases made v1 the API to write; **Tekton Pipelines 1.0 shipped in May 2025**. As of October 2026 the latest release is **v1.17**, and the supported LTS lines are v1.15, v1.12, v1.9 and v1.6 (v1.6 reaches end of life on 31 October 2026). Tekton picks four LTS releases a year, each supported for a year. `v1beta1` is still served and converted, so you will meet it in old manifests and blog posts. Notable v1 changes: `resources` (PipelineResources) are gone, `ClusterTask` is deprecated in favour of the `cluster` resolver, `taskRef.bundle` became the `bundles` resolver, and the PipelineRun `timeout` became `timeouts: { pipeline, tasks, finally }`. **Tekton Triggers** still uses `triggers.tekton.dev/v1beta1`.

| Resource | Meaning |
|---|---|
| `Task` | Reusable definition: params, results, workspaces, ordered steps |
| `TaskRun` | One execution of a Task = **one pod**; each step = one container, run sequentially |
| `Pipeline` | DAG of Tasks with data passed by params, results and workspaces |
| `PipelineRun` | One execution of a Pipeline = one TaskRun (pod) per task |
| `StepAction` | Reusable step referenced from a Task's `steps[].ref` (marked stable in current Tekton docs) |

Steps run in order inside one pod because Tekton injects an **entrypoint** binary that makes each container wait for the previous step's completion file. Steps share the pod's `/workspace` volumes and `/tekton/results`.

## A Task

```yaml
apiVersion: tekton.dev/v1
kind: Task
metadata: { name: npm-build }
spec:
  params:
    - name: node-image
      type: string
      default: node:20-alpine
    - name: scripts
      type: array
      default: ["lint", "test", "build"]
    - name: registry
      type: object
      properties: { host: { type: string }, repo: { type: string } }
  results:
    - name: version
      description: package version plus short sha
  workspaces:
    - name: source
  steps:
    - name: install
      image: $(params.node-image)
      workingDir: $(workspaces.source.path)
      script: npm ci
    - name: run-scripts
      image: $(params.node-image)
      workingDir: $(workspaces.source.path)
      command: ["npm", "run-script"]
      args: ["$(params.scripts[*])"]
    - name: version
      image: $(params.node-image)
      workingDir: $(workspaces.source.path)
      script: |
        #!/bin/sh
        printf "%s" "$(node -p "require('./package.json').version")" > $(results.version.path)
```

Substitution syntax:

| Syntax | Meaning |
|---|---|
| `$(params.name)` | string param (also `$(params["name"])`) |
| `$(params.arr[*])` | whole array, only valid in an args/command list position |
| `$(params.arr[0])` | one element |
| `$(params.obj.key)` | object param key |
| `$(results.name.path)` | file path where the step writes the result |
| `$(workspaces.source.path)` | mount path of the workspace |
| `$(context.taskRun.name)`, `$(context.pipelineRun.uid)` | context variables |

**Results** are small: by default they travel through the container termination message, which Kubernetes caps at 4096 bytes per container, and Tekton applies limits across the TaskRun's results. Larger outputs go in a workspace; Tekton's beta "larger results via sidecar logs" feature (`results-from: sidecar-logs`, with `max-result-size`) lifts that limit. Results end with whatever you wrote - use `printf`/`echo -n`, because a trailing newline becomes part of the value.

```bash
tkn task start npm-build -p scripts="lint,test" -w name=source,claimName=src-pvc --showlog
tkn taskrun describe npm-build-run-x7k2p
```

```text
Sample output
Name:        npm-build-run-x7k2p
Status:      Succeeded
Results
 NAME        VALUE
 ∙ version   1.8.0
Steps
 NAME            STATUS
 ∙ install       Completed
 ∙ run-scripts   Completed
 ∙ version       Completed
```

## Simulation: param substitution

```js run
function substitute(str, params) {
  return str.replace(/\$\(params(?:\.([\w-]+)|\["([\w-]+)"\])(?:\.([\w-]+)|\[(\d+)\])?\)/g, (m, a, b, key, idx) => {
    const v = params[a ?? b];
    if (v === undefined) throw new Error(`unknown param in ${m}`);
    if (key !== undefined) return v[key];
    if (idx !== undefined) return v[Number(idx)];
    if (Array.isArray(v)) throw new Error(`${m}: array param must be used as [*] in an args list`);
    return v;
  });
}
function expandArgs(args, params) {
  return args.flatMap(a => { const m = a.match(/^\$\(params\.([\w-]+)\[\*\]\)$/); return m ? params[m[1]] : [substitute(a, params)]; });
}
const params = { "node-image": "node:20-alpine", scripts: ["lint", "test"], registry: { host: "quay.io", repo: "shop/web" } };
console.log(substitute("$(params.node-image)", params));
console.log(substitute("$(params.registry.host)/$(params.registry.repo):$(params.scripts[0])", params));
console.log(expandArgs(["run-script", "$(params.scripts[*])", "--if-present"], params));
```

## Exercise: resolve results across a pipeline

Implement `resolve(str, ctx)` that replaces `$(params.X)` from `ctx.params` and `$(tasks.T.results.R)` from `ctx.results[T][R]`. A missing result throws `Error("result R of task T not available")` (in Tekton, a task consuming another's result implicitly runs after it, and if the producer failed or was skipped the consumer cannot run). Results have a trailing newline trimmed only if `ctx.trimNewline` is true, otherwise kept as is (print with `JSON.stringify` to see it).

```js exercise id=tekton-results
function resolve(str, ctx) {
  // TODO
  return str;
}
const ctx = { params: { repo: "quay.io/shop/web" }, results: { build: { digest: "sha256:abc123\n", version: "1.8.0" } }, trimNewline: false };
console.log(JSON.stringify(resolve("$(params.repo)@$(tasks.build.results.digest)", ctx)));
console.log(JSON.stringify(resolve("$(params.repo)@$(tasks.build.results.digest)", { ...ctx, trimNewline: true })));
console.log(resolve("v$(tasks.build.results.version)", ctx));
try { resolve("$(tasks.scan.results.report)", ctx); } catch (e) { console.log(e.message); }
```

```text expect id=tekton-results
"quay.io/shop/web@sha256:abc123\n"
"quay.io/shop/web@sha256:abc123"
v1.8.0
result report of task scan not available
```

```js solution id=tekton-results
function resolve(str, ctx) {
  return str
    .replace(/\$\(params\.([\w-]+)\)/g, (m, p) => ctx.params[p])
    .replace(/\$\(tasks\.([\w-]+)\.results\.([\w-]+)\)/g, (m, t, r) => {
      const v = ctx.results[t]?.[r];
      if (v === undefined) throw new Error(`result ${r} of task ${t} not available`);
      return ctx.trimNewline ? v.replace(/\n$/, "") : v;
    });
}
const ctx = { params: { repo: "quay.io/shop/web" }, results: { build: { digest: "sha256:abc123\n", version: "1.8.0" } }, trimNewline: false };
console.log(JSON.stringify(resolve("$(params.repo)@$(tasks.build.results.digest)", ctx)));
console.log(JSON.stringify(resolve("$(params.repo)@$(tasks.build.results.digest)", { ...ctx, trimNewline: true })));
console.log(resolve("v$(tasks.build.results.version)", ctx));
try { resolve("$(tasks.scan.results.report)", ctx); } catch (e) { console.log(e.message); }
```

## Interview check

**Q: What runs where in Tekton?**
> Each TaskRun is a pod; each step is a container in that pod, executed sequentially through Tekton's injected entrypoint. Each task in a PipelineRun gets its own pod, so tasks share data only through results, params and workspaces.

**Q: Results vs workspaces?**
> Results are small strings (digests, versions, URLs) passed through termination messages with a ~4 KB limit, and they create an implicit ordering. Workspaces are volumes for files (source, build output, caches).

**Q: Why did my image reference end with a newline?**
> The step wrote the result with `echo`, which appends `\n`, and the result keeps it. Use `printf "%s"` or `echo -n`.

**Q: What does `$(params.args[*])` do and where is it allowed?**
> It expands an array param into separate list items; it is valid only as a whole element of `command`/`args` (and similar list fields), not inside a string.

**Q: What is OpenShift Pipelines?**
> Red Hat's supported Tekton distribution installed via an operator, bundling Pipelines, Triggers, Chains, shared tasks resolved through the cluster resolver (ClusterTasks are deprecated), `tkn`, and console integration.
