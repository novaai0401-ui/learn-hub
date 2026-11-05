---
title: Harness pipelines, stages, steps and strategies
description: Stage types, steps and step groups, parallel blocks, deployment execution strategies, and matrix, repeat and parallelism looping strategies.
minutes: 17
objectives:
  - Read and write the structure of a Harness pipeline YAML
  - Choose stage types and deployment execution strategies
  - Expand matrix and parallelism looping strategies with maxConcurrency
---

## Explain it like I'm 10

A Harness pipeline is made of stages, and each stage is made of steps. Steps can be grouped or run in parallel, deploy stages can follow strategies like rolling or canary, and looping strategies can run the same thing many times with different values.

Think of a school sports day. The day (pipeline) has events (stages): running, then jumping. Each event has actions (steps): warm up, race, record times. Some heats run side by side (parallel). A looping strategy is running the same race for each age group.

Tiny example: stage "Build" has steps test and build-image. Stage "Deploy QA" uses a rolling strategy. Stage "Deploy Prod" uses canary. A matrix strategy on a test step with browsers [chrome, firefox] and node [18, 20] creates 4 runs.

Words to know:
- **Pipeline**: the full automated workflow.
- **Stage**: a major phase, like CI, Deploy or Approval.
- **Step / step group**: one action / a set of steps treated together.
- **Parallel block**: steps or stages that run at the same time.
- **Execution strategy**: rolling, blue-green, canary or basic deployment.
- **Matrix / repeat / parallelism**: looping by combinations / over a list / N copies.

## Structure

```text
pipeline
  properties.ci.codebase        (repo the CI stages clone)
  variables                     (pipeline variables)
  stages[]
    stage (type: CI | Deployment | Approval | Custom | Pipeline | SecurityTests ...)
      spec
        (CI)  cloneCodebase, platform/runtime or infrastructure, execution.steps[]
        (CD)  deploymentType, service, environment, execution.steps[] + rollbackSteps[]
      failureStrategies, when (conditional execution), strategy (looping)
    parallel: [ stage, stage ]  (stages in a parallel block run concurrently)
```

Inside `execution.steps` you have `step`, `stepGroup` (a named group with its own failure strategy, conditional execution, and in CD optionally its own Kubernetes container runtime) and `parallel` blocks. Rollback steps run when a failure strategy chooses rollback.

| Stage type | Use |
|---|---|
| `CI` (Build) | Clone, build, test, push image. Steps: `Run`, `RunTests`, `BuildAndPushDockerRegistry`, `BuildAndPushECR`, `SaveCacheS3`/`RestoreCacheS3`, `SaveCacheGCS`/`RestoreCacheGCS`, `SaveCache`/`RestoreCache` (Harness-hosted), `Plugin`, STO scanner steps such as `AquaTrivy`, `Background` (service containers) |
| `Deployment` | CD to Kubernetes/Helm/etc. Steps: `K8sRollingDeploy`, `K8sCanaryDeploy`, `K8sBlueGreenDeploy`, `K8sApply`, `HelmDeploy`, `Verify`, `ShellScript`, `Http` |
| `Approval` | Only approval steps: `HarnessApproval`, `JiraApproval`, `ServiceNowApproval`, `CustomApproval` |
| `Custom` | General-purpose steps without a service/environment (Terraform, scripts, Jira updates) |
| `Pipeline` | Chains another pipeline (pipeline chaining) |

## Deployment execution strategies

When you add a Kubernetes Deployment stage, Harness offers templates for the execution:

| Strategy | Steps generated |
|---|---|
| Rolling | `K8sRollingDeploy`; rollback `K8sRollingRollback` |
| Canary | `K8sCanaryDeploy` -> (verify/approve) -> `K8sCanaryDelete` -> `K8sRollingDeploy`; rollback `K8sCanaryDelete` + `K8sRollingRollback` |
| Blue Green | `K8sBlueGreenDeploy` -> (verify) -> `K8sBGSwapServices`; rollback swaps back |
| Blank Canvas | Nothing, build your own |

Harness's Kubernetes canary is a **pod-count canary**: `K8sCanaryDeploy` creates a separate Deployment named `<name>-canary` with `instanceSelection` Count or Percentage of the manifest's replicas (a percentage is **rounded up**: 50% of 3 replicas gives 2 pods), labelled `harness.io/track: canary` (stable pods get `harness.io/track: stable`); both canary and stable pods sit behind the same Service, so traffic share is roughly proportional to pod count. For precise traffic percentages you add traffic-routing steps (Istio/SMI) or use Argo Rollouts via GitOps.

## Looping strategies

| Strategy | YAML | Result |
|---|---|---|
| `matrix` | axes of values, optional `exclude`, `maxConcurrency` | One iteration per combination |
| `repeat` | `times: N` or `items: [...]`, `maxConcurrency`, optional `until` | N iterations or one per item |
| `parallelism` | `parallelism: N` | N identical copies (test sharding) |

Expressions inside the looped stage/step: `<+matrix.browser>`, `<+repeat.item>`, `<+strategy.iteration>` (0-based) and `<+strategy.iterations>` (total).

```yaml
- stage:
    name: e2e
    identifier: e2e
    type: CI
    strategy:
      matrix:
        browser: [chromium, firefox, webkit]
        shard: ["1/2", "2/2"]
        exclude:
          - browser: webkit
            shard: "2/2"
        maxConcurrency: 2
    spec:
      cloneCodebase: true
      platform: { os: Linux, arch: Amd64 }
      runtime: { type: Cloud, spec: {} }
      execution:
        steps:
          - step:
              type: Run
              name: playwright
              identifier: playwright
              spec:
                shell: Sh
                command: npx playwright test --project=<+matrix.browser> --shard=<+matrix.shard>
```

```js run
function expandMatrix(axes, exclude = []) {
  let combos = [{}];
  for (const [k, vals] of Object.entries(axes)) combos = combos.flatMap(c => vals.map(v => ({ ...c, [k]: v })));
  return combos.filter(c => !exclude.some(e => Object.entries(e).every(([k, v]) => c[k] === v)));
}
const combos = expandMatrix({ browser: ["chromium", "firefox", "webkit"], shard: ["1/2", "2/2"] }, [{ browser: "webkit", shard: "2/2" }]);
combos.forEach((c, i) => console.log(`iteration ${i}: ${c.browser} ${c.shard}`));
console.log(`total ${combos.length}`);
```

## Exercise: batches under maxConcurrency

Given iterations with durations (minutes), compute when each finishes if at most `maxConcurrency` run at once and a new one starts as soon as a slot frees (iterations start in index order). Print `iteration i: start=S end=E`, then `wall=W`.

```js exercise id=max-concurrency
function schedule(durations, maxConcurrency) {
  // TODO
}
schedule([5, 3, 4, 2, 6], 2);
```

```text expect id=max-concurrency
iteration 0: start=0 end=5
iteration 1: start=0 end=3
iteration 2: start=3 end=7
iteration 3: start=5 end=7
iteration 4: start=7 end=13
wall=13
```

```js solution id=max-concurrency
function schedule(durations, maxConcurrency) {
  const slots = Array(maxConcurrency).fill(0); // time each slot becomes free
  let wall = 0;
  durations.forEach((d, i) => {
    let s = 0;
    for (let j = 1; j < slots.length; j++) if (slots[j] < slots[s]) s = j;
    const start = slots[s], end = start + d;
    slots[s] = end; wall = Math.max(wall, end);
    console.log(`iteration ${i}: start=${start} end=${end}`);
  });
  console.log(`wall=${wall}`);
}
schedule([5, 3, 4, 2, 6], 2);
```

## Interview check

**Q: What is the difference between a stage and a step group in Harness?**
> A stage is a major unit with its own type, infrastructure and (for CD) service/environment; stages can run in parallel blocks. A step group groups steps inside a stage with shared failure strategy, conditions and looping, optionally a container runtime.

**Q: How does a Harness Kubernetes canary split traffic?**
> By pod count: `K8sCanaryDeploy` creates a `-canary` Deployment with a count or percentage of replicas behind the same Service. After verification `K8sCanaryDelete` removes it and `K8sRollingDeploy` rolls out to all pods. Precise percentages need traffic-routing integration.

**Q: matrix vs parallelism vs repeat?**
> Matrix runs one iteration per combination of axes (browser x OS). Parallelism runs N identical copies, typically for test splitting. Repeat runs N times or once per item in a list (for example, per region).

**Q: How do you run an e2e stage once per browser but cap cost?**
> A matrix with a browser axis and `maxConcurrency`, optionally `exclude` to drop expensive combinations.

**Q: What does a Pipeline stage do?**
> It runs another pipeline as a stage (pipeline chaining), passing inputs and reading its outputs, so you can compose a CI pipeline and a deploy pipeline owned by different teams.
