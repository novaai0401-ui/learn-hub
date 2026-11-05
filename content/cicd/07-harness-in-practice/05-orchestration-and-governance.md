---
title: Harness orchestration and governance
description: Pipeline chaining, barriers, resource constraints and Queue steps, the ServiceNow change-management flow, and OPA policies on pipelines.
minutes: 20
objectives:
  - Chain pipelines with a Pipeline stage and pass inputs and outputs across them
  - Pick between barriers, resource constraints and Queue steps for a concurrency problem
  - Build a ServiceNow create, approve and close flow with a change window
  - Write and place OPA policies on pipelines with the right event and severity
---

## Explain it like I'm 10

When many pipelines run in a big company, they need coordination and rules. This lesson covers chaining pipelines, making them wait for each other, stopping two from changing the same thing at once, following formal change approval, and automatic policy checks.

Think of a busy railway. Trains connect at stations (chaining). Two trains wait at a meeting point until both arrive (barrier). Only one train may use a single-track bridge at a time; others queue (resource constraint). The railway office must stamp each new timetable (change management), and an inspector checks every train follows the safety rules (policy).

Tiny example: pipelines A and B both deploy to "prod-eu". A resource constraint makes B wait until A is done. Before deploying, a ServiceNow change ticket is created and must be approved. An OPA policy denies any pipeline that deploys to prod without an approval stage.

Words to know:
- **Pipeline chaining**: one pipeline running another as a stage.
- **Barrier**: a sync point stages wait at together.
- **Resource constraint**: only one deployment to the same infrastructure at a time.
- **Queue step**: an explicit queue for a named resource.
- **Change management**: formal approval of production changes.
- **OPA / Rego**: Open Policy Agent and its policy language.

## Pipeline chaining

A **Pipeline stage** (`type: Pipeline`) runs another pipeline as one stage of a parent pipeline. Teams use it to compose a CI pipeline owned by the app team with a deploy pipeline owned by the platform team.

```yaml
- stage:
    name: deploy
    identifier: deploy
    type: Pipeline
    spec:
      org: retail
      project: platform
      pipeline: k8s_deploy           # child pipeline identifier
      inputs:                        # child runtime inputs, filled from the parent
        identifier: k8s_deploy
        variables:
          - name: imageTag
            type: String
            value: <+pipeline.stages.ci.spec.execution.steps.version.output.outputVariables.VERSION>
      outputs:                       # child values exposed to the parent
        - name: deployedRelease
          value: <+pipeline.stages.rollout.spec.execution.steps.apply.output.outputVariables.RELEASE>
```

Later parent stages read the child output as `<+pipeline.stages.deploy.output.deployedRelease>`.

Facts that come up in interviews (Harness docs, Pipeline chaining):

- **No nested chaining**: a pipeline that itself contains a Pipeline stage cannot be used as a child.
- **Permissions**: edit on the parent and view on the child to build the chain; execute on **both** to run it. The child can live in another org or project.
- **Pre-flight checks do not validate child pipelines**, so a broken child fails at run time.
- Child outputs exist only after the child stage completes. Artifacts and test reports stay in the child's execution, not the parent's.
- Parent and child keep their own settings (notifications, for example) during their own part of the run.
- Looping strategies (matrix, repeat, parallelism) work on a Pipeline stage, so one parent can run the same deploy pipeline per region.

## Barriers, resource constraints and Queue steps

Three different tools for three different concurrency problems:

| Tool | Scope | Solves | How |
|---|---|---|---|
| **Barrier** | One pipeline (cross parent/child only behind a feature flag) | "These parallel stages must reach point X together" | `flowControl.barriers` declares ids; a `Barrier` step with `barrierRef` in each parallel stage or step group |
| **Resource constraint** | Account by default (project scope behind a flag) | "Never deploy the same service to the same infrastructure twice at once" | Automatic on every deploy stage, keyed on service + environment + connector + infrastructure; later stages queue |
| **Queue step** | Account | "Only one run may do this critical section at a time" | `type: Queue` with a custom `key` and `scope: Pipeline` or `Stage` |

```yaml
pipeline:
  flowControl:
    barriers:
      - { name: db-migrated, identifier: db_migrated }
  stages:
    - parallel:
        - stage:
            name: migrate-db
            identifier: migrate_db
            type: Custom
            spec:
              execution:
                steps:
                  - step: { type: ShellScript, name: flyway, identifier: flyway, timeout: 10m,
                            spec: { shell: Bash, source: { type: Inline, spec: { script: flyway migrate } } } }
                  - step: { type: Barrier, name: wait, identifier: wait, timeout: 30m, spec: { barrierRef: db_migrated } }
        - stage:
            name: deploy-api
            identifier: deploy_api
            type: Deployment
            spec:
              execution:
                steps:
                  - step: { type: Barrier, name: wait, identifier: wait, timeout: 30m, spec: { barrierRef: db_migrated } }
                  - step: { type: K8sRollingDeploy, name: rollout, identifier: rollout, timeout: 15m, spec: { skipDryRun: false } }
```

Barrier rules: every stage that uses the same `barrierRef` and can run concurrently must arrive before any continues; if one participant fails before arriving, the others are signalled to fail; a timeout fails the barrier; each stage then follows its own failure strategy. Barrier steps are allowed only in **Deploy** and **Custom** stages. A classic bug: reusing the same barrier id in `rollbackSteps` creates a cycle that waits for a stage that is not rolling back, so give the rollback flow its own barrier id.

Resource constraints: you see them as a **Resource Constraint** step at the start of a deploy stage, with the queue length on hover. Turn them off per stage with **Allow simultaneous deployments on the same infrastructure**. They do not apply to Custom stages unless the stage has an environment.

## Simulation: resource-constraint queue

```js run
// Deploy requests arrive in order; one active deployment per key, the rest wait FIFO.
function schedule(requests, allowSimultaneous = new Set()) {
  const busyUntil = {}, log = [];
  for (const r of requests) {
    const key = `${r.service}|${r.env}|${r.infra}`;
    if (allowSimultaneous.has(r.pipeline)) { log.push(`${r.pipeline}: ${key} start=${r.at} end=${r.at + r.mins} (constraint off)`); continue; }
    const start = Math.max(r.at, busyUntil[key] ?? 0);
    busyUntil[key] = start + r.mins;
    log.push(`${r.pipeline}: ${key} start=${start} end=${start + r.mins}${start > r.at ? ` (queued ${start - r.at}m)` : ""}`);
  }
  return log;
}
const reqs = [
  { pipeline: "cart-hotfix", service: "cart", env: "prod", infra: "eu", at: 0, mins: 10 },
  { pipeline: "cart-release", service: "cart", env: "prod", infra: "eu", at: 2, mins: 15 },
  { pipeline: "cart-us", service: "cart", env: "prod", infra: "us", at: 3, mins: 10 },
  { pipeline: "web-release", service: "web", env: "prod", infra: "eu", at: 4, mins: 5 },
];
schedule(reqs).forEach(l => console.log(l));
```

Only `cart-release` waits: same service, environment and infrastructure as the running hotfix. The US deploy and the `web` deploy have different keys.

## ServiceNow change management

The usual regulated flow, all inside one pipeline:

```text
ServiceNowCreate (change_request) -> ServiceNowApproval (state=Scheduled, inside change window)
   -> deploy stage -> ServiceNowUpdate (close: state=Closed, close_code, close_notes)
```

```yaml
- step:
    type: ServiceNowCreate
    name: create change
    identifier: create_cr
    timeout: 5m
    spec:
      connectorRef: account.servicenow
      ticketType: change_request
      createType: Normal               # Normal | Standard | Form
      fields:
        - { name: short_description, value: "Deploy cart-api <+artifacts.primary.tag> to prod" }
        - { name: start_date, value: <+pipeline.variables.windowStartUtc> }   # ServiceNow API takes UTC only
        - { name: end_date, value: <+pipeline.variables.windowEndUtc> }
- step:
    type: ServiceNowApproval
    name: wait for CAB
    identifier: cab
    timeout: 3d
    spec:
      connectorRef: account.servicenow
      ticketType: change_request
      ticketNumber: <+execution.steps.create_cr.ticket.ticketNumber>
      approvalCriteria:
        type: KeyValues
        spec: { matchAnyCondition: false, conditions: [{ key: state, operator: equals, value: Scheduled }] }
      rejectionCriteria:
        type: KeyValues
        spec: { matchAnyCondition: true, conditions: [{ key: state, operator: equals, value: Canceled }] }
      changeWindow: { startField: start_date, endField: end_date }
      retryInterval: 1m
```

Points to make:

- `createType: Standard` uses a pre-approved standard change template; ServiceNow fills and approves it, so the approval step passes immediately. That is how low-risk changes go fast while normal changes still go to CAB. `Form` templates need the "Integration for Harness Software Delivery Platform" app installed in ServiceNow.
- `changeWindow` names the ticket fields holding the window start and end. Per the Harness docs, once the ticket is approved Harness proceeds only if the current time is inside that window, so approval alone is not enough to deploy outside the slot.
- Rejection and timeout land in the failure strategy as **Approval Rejection** and **Timeout** errors. Nothing has deployed yet, so the usual action is Abort or Mark as Failure, not rollback.
- Close the loop: a `ServiceNowUpdate` step after the deploy (and in rollback steps) writes the result, so CAB evidence and DORA change-failure data come from the pipeline, not from people.

## OPA policies on pipelines

Harness Policy as Code runs OPA with Rego. A **policy** is a rule; nothing is enforced until it is in a **policy set**, which names the **entity type** (Pipeline, Template, Service, Environment, Connector, Secret, Feature Flag, ...), the **event** and a **severity** per policy.

| Event | When it runs |
|---|---|
| On Save | When the pipeline YAML is saved (UI, API or a Git Experience sync) |
| On Run | After the pre-flight checks, before the run starts |
| On Step Start | When each step starts (behind the `PIPE_IS_PRE_STEP_OPA_POLICY_EVALUATION_ENABLED` flag) |

Severity: **Error and Exit** blocks the save or run; **Warn and Continue** shows the message and lets it proceed. There is also a **Policy step** (`type: Policy`, `policySets: [...]`) to evaluate a policy set against any JSON in the middle of a pipeline, for example a Terraform plan.

```rego
package pipeline

# Every Deployment stage that targets a production environment needs a HarnessApproval step.
deny[msg] {
  stage := input.pipeline.stages[_].stage
  stage.type == "Deployment"
  stage.spec.environment.environmentRef == "prod"
  not has_approval(stage)
  msg := sprintf("stage '%s' deploys to prod without a HarnessApproval step", [stage.name])
}

has_approval(stage) {
  stage.spec.execution.steps[_].step.type == "HarnessApproval"
}
```

Gotchas: Harness sends the entity's JSON with **expressions unresolved** (an environment given as an expression arrives as the literal `<+...>` string, so write rules that also deny unresolved values in fields you care about); stages inside `parallel` blocks sit one level deeper (`stages[_].parallel[_].stage`); the input includes metadata about the user who triggered the event, so you can write role-based rules; Harness SaaS does not allow `http.send` in policies.

## Exercise: barrier outcome

`barrier(participants, timeout)` gets, for each stage using the barrier, either `{ arrivesAt }` (minutes) or `{ failsAt }`. Rules from the Harness docs: if any participant fails before every participant has arrived, every stage still waiting fails with `"signalled to fail"`; if the last arrival is later than `timeout`, every waiting stage fails with `"barrier timeout"`; otherwise all continue at the last arrival time. Return `"<stage>: continue at <t>"`, `"<stage>: failed"` for the failing stage, or `"<stage>: <reason>"` for the others, in input order. Assume at most one participant fails.

```js exercise id=barrier-outcome
function barrier(participants, timeout) {
  // TODO
  return [];
}
console.log(barrier([{ stage: "migrate", arrivesAt: 6 }, { stage: "api", arrivesAt: 1 }, { stage: "web", arrivesAt: 2 }], 30));
console.log(barrier([{ stage: "migrate", failsAt: 4 }, { stage: "api", arrivesAt: 1 }, { stage: "web", arrivesAt: 2 }], 30));
console.log(barrier([{ stage: "migrate", arrivesAt: 45 }, { stage: "api", arrivesAt: 1 }], 30));
```

```text expect id=barrier-outcome
[
  "migrate: continue at 6",
  "api: continue at 6",
  "web: continue at 6"
]
[
  "migrate: failed",
  "api: signalled to fail",
  "web: signalled to fail"
]
[
  "migrate: barrier timeout",
  "api: barrier timeout"
]
```

```js solution id=barrier-outcome
function barrier(participants, timeout) {
  const failing = participants.filter(p => "failsAt" in p);
  if (failing.length) {
    return participants.map(p => ("failsAt" in p ? `${p.stage}: failed` : `${p.stage}: signalled to fail`));
  }
  const last = Math.max(...participants.map(p => p.arrivesAt));
  if (last > timeout) return participants.map(p => `${p.stage}: barrier timeout`);
  return participants.map(p => `${p.stage}: continue at ${last}`);
}
console.log(barrier([{ stage: "migrate", arrivesAt: 6 }, { stage: "api", arrivesAt: 1 }, { stage: "web", arrivesAt: 2 }], 30));
console.log(barrier([{ stage: "migrate", failsAt: 4 }, { stage: "api", arrivesAt: 1 }, { stage: "web", arrivesAt: 2 }], 30));
console.log(barrier([{ stage: "migrate", arrivesAt: 45 }, { stage: "api", arrivesAt: 1 }], 30));
```

In the third case `migrate` never reaches the barrier inside the timeout, so the barrier itself fails and every participant gets that error, then follows its own failure strategy.

## Exercise: policy set evaluation

Implement `evaluate(pipeline, policies, event)`. Each policy has `name`, `events` (list), `severity` (`"error"` or `"warn"`) and `check(pipeline)` returning a list of deny messages. Only policies whose `events` include `event` run. Return `{ status, messages }`: `status` is `"error"` if any error-severity policy denied, else `"warning"` if any warn-severity policy denied, else `"pass"`; `messages` are `"<severity>: <msg>"` in policy order.

```js exercise id=opa-policy-set
function evaluate(pipeline, policies, event) {
  // TODO
  return { status: "pass", messages: [] };
}
const stagesOf = p => p.stages.flatMap(s => (s.parallel ? s.parallel : [s]));
const policies = [
  { name: "prod-approval", events: ["onSave", "onRun"], severity: "error",
    check: p => stagesOf(p).filter(s => s.type === "Deployment" && s.env === "prod" && !s.steps.includes("HarnessApproval")).map(s => `${s.id} deploys to prod without approval`) },
  { name: "no-runtime-env", events: ["onSave"], severity: "warn",
    check: p => stagesOf(p).filter(s => s.env === "<+input>").map(s => `${s.id} environment is a runtime input`) },
  { name: "scan-required", events: ["onRun"], severity: "error",
    check: p => (stagesOf(p).some(s => s.steps.includes("AquaTrivy")) ? [] : ["no AquaTrivy scan step"]) },
];
const pipeline = { stages: [
  { id: "ci", type: "CI", steps: ["Run", "AquaTrivy"] },
  { parallel: [
    { id: "prod_eu", type: "Deployment", env: "prod", steps: ["K8sCanaryDeploy"] },
    { id: "adhoc", type: "Deployment", env: "<+input>", steps: ["K8sRollingDeploy"] },
  ] },
] };
console.log(evaluate(pipeline, policies, "onSave"));
console.log(evaluate({ stages: [pipeline.stages[1].parallel[1]] }, policies, "onSave"));
console.log(evaluate({ stages: [pipeline.stages[1].parallel[1]] }, policies, "onRun"));
```

```text expect id=opa-policy-set
{
  "status": "error",
  "messages": [
    "error: prod_eu deploys to prod without approval",
    "warn: adhoc environment is a runtime input"
  ]
}
{
  "status": "warning",
  "messages": [
    "warn: adhoc environment is a runtime input"
  ]
}
{
  "status": "error",
  "messages": [
    "error: no AquaTrivy scan step"
  ]
}
```

```js solution id=opa-policy-set
function evaluate(pipeline, policies, event) {
  const messages = [];
  let hasError = false, hasWarn = false;
  for (const pol of policies) {
    if (!pol.events.includes(event)) continue;
    for (const msg of pol.check(pipeline)) {
      messages.push(`${pol.severity}: ${msg}`);
      if (pol.severity === "error") hasError = true; else hasWarn = true;
    }
  }
  return { status: hasError ? "error" : hasWarn ? "warning" : "pass", messages };
}
const stagesOf = p => p.stages.flatMap(s => (s.parallel ? s.parallel : [s]));
const policies = [
  { name: "prod-approval", events: ["onSave", "onRun"], severity: "error",
    check: p => stagesOf(p).filter(s => s.type === "Deployment" && s.env === "prod" && !s.steps.includes("HarnessApproval")).map(s => `${s.id} deploys to prod without approval`) },
  { name: "no-runtime-env", events: ["onSave"], severity: "warn",
    check: p => stagesOf(p).filter(s => s.env === "<+input>").map(s => `${s.id} environment is a runtime input`) },
  { name: "scan-required", events: ["onRun"], severity: "error",
    check: p => (stagesOf(p).some(s => s.steps.includes("AquaTrivy")) ? [] : ["no AquaTrivy scan step"]) },
];
const pipeline = { stages: [
  { id: "ci", type: "CI", steps: ["Run", "AquaTrivy"] },
  { parallel: [
    { id: "prod_eu", type: "Deployment", env: "prod", steps: ["K8sCanaryDeploy"] },
    { id: "adhoc", type: "Deployment", env: "<+input>", steps: ["K8sRollingDeploy"] },
  ] },
] };
console.log(evaluate(pipeline, policies, "onSave"));
console.log(evaluate({ stages: [pipeline.stages[1].parallel[1]] }, policies, "onSave"));
console.log(evaluate({ stages: [pipeline.stages[1].parallel[1]] }, policies, "onRun"));
```

The `stagesOf` helper is the JavaScript version of the Rego gotcha: forget the `parallel` level and the prod rule silently never fires.

## Interview check

**Q: How do you let an app team's CI pipeline trigger the platform team's deploy pipeline in Harness?**
> Add a Pipeline stage in the app pipeline that references the platform pipeline (org, project, identifier), map the image tag into the child's inputs with an expression, and read child outputs back as `<+pipeline.stages.<id>.output.<name>>`. The child cannot itself chain another pipeline, the runner needs execute permission on both, and pre-flight does not validate the child.

**Q: Barrier, resource constraint or Queue step: which fixes "two pipelines deployed cart-api to prod-eu at the same time"?**
> Nothing extra: resource constraints already queue deploys with the same service, environment, connector and infrastructure, unless someone enabled simultaneous deployments. A Queue step is for a custom critical section across pipelines (for example a shared database migration); a barrier synchronises parallel stages inside one pipeline.

**Q: Walk through a ServiceNow-gated production deploy.**
> `ServiceNowCreate` opens a change request (Normal, or Standard for pre-approved changes), `ServiceNowApproval` polls until the state matches the approval criteria and the change window has opened, the deploy runs, and `ServiceNowUpdate` closes the ticket with the result, also from the rollback path. Rejection or timeout goes to the failure strategy, usually Abort, because nothing was deployed.

**Q: Your OPA policy requiring approvals on prod passes, yet prod deploys run without approval. What do you check?**
> Whether the environment is a runtime input (the policy saw `<+input>`, not `prod`), whether the stage sits in a `parallel` block the rule does not walk, whether the policy is in a policy set for the Pipeline entity and the right event, and whether its severity is Warn and Continue rather than Error and Exit.

**Q: On Save vs On Run policies?**
> On Save gives authors fast feedback and stops bad YAML entering the repo or Harness. On Run is evaluated after pre-flight for every execution, so it also catches pipelines that were saved before the policy existed or changed in Git outside the UI. Both see unresolved expressions. Common setup: warn on save, error on run, and error on save for rules that can never be legitimately broken.
