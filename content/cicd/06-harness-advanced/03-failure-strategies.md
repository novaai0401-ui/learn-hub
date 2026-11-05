---
title: Failure strategies and conditional execution
description: Harness failure strategy error types and actions, scope precedence from step to stage, retries, manual intervention, rollback and conditional execution.
minutes: 16
objectives:
  - Configure failure strategies by error type at step, step group and stage level
  - Predict which strategy applies when several are defined
  - Simulate failure handling with retries, manual intervention and rollback
---

## Explain it like I'm 10

A failure strategy says what a pipeline should do when something goes wrong: retry, ask a person, roll back, skip, or stop. Strategies can be set on a step or on a whole stage, and the closest one wins.

Think of a school play. If an actor forgets a line, the prompter whispers it and they try again (retry). If a prop breaks, the director decides what to do (manual intervention). If the stage lights fail, the whole scene restarts from the beginning (stage rollback). A rule written for one actor beats the general rule for the whole cast.

Tiny example: step "smoke-test" has "on timeout: retry 2 times, then roll back the stage". The stage has "on any error: rollback stage". The smoke test times out three times: the step's own rule wins because it is more specific, so it retries twice and then its on-retry-failure action rolls the stage back. If the step failed with an Authorization error instead, which its rule does not cover, the stage rule would apply.

Words to know:
- **Error type**: a category of failure, such as timeout, authentication or connectivity.
- **Action**: what to do: retry, manual intervention, rollback, ignore, abort, mark as success.
- **Scope**: where a strategy applies: step, step group or stage.
- **Precedence**: the more specific strategy wins.
- **Manual intervention**: pause for a person to choose.
- **Conditional execution**: run a step only when a condition is true.

## The building blocks

A **failure strategy** says: on these **error types**, take this **action**. It can be set on a step, a step group, a stage, and (for rollback) at pipeline level.

Error types (names as in the Harness UI): All Errors, Authentication, Authorization, Connectivity, Timeout, Delegate Provisioning, Verification, Policy Evaluation, Approval Rejection, Execution-time Inputs Timeout, Delegate Restart, Unknown. If Harness cannot tell authentication from authorization, it treats it as authentication.

Actions:

| Action | Effect |
|---|---|
| Retry | Re-run the step `retryCount` times with `retryIntervals`, then apply an `onRetryFailure` action |
| Retry Step Group | Re-run the whole step group from the start (feature-flagged in some accounts) |
| Manual Intervention | Pause for a human to choose (retry, ignore, abort, rollback, mark success) with a `timeout` and `onTimeout` action |
| Ignore Failure | Treat as success-with-warning and continue |
| Mark as Success | Mark the step successful and continue |
| Mark as Failure | Fail without rollback |
| Abort | Stop the pipeline |
| Rollback Stage | Run the stage's `rollbackSteps` |
| Rollback Step Group | Run the step group's rollback steps |
| Rollback Pipeline | Roll back all previously successful deployment stages in the pipeline |

```yaml
- step:
    type: ShellScript
    name: smoke test
    identifier: smoke
    timeout: 5m
    spec: { shell: Bash, source: { type: Inline, spec: { script: ./smoke.sh <+infra.namespace> } }, onDelegate: true }
    failureStrategies:
      - onFailure:
          errors: [Connectivity, Timeout]
          action:
            type: Retry
            spec:
              retryCount: 2
              retryIntervals: [10s, 30s]
              onRetryFailure: { action: { type: StageRollback } }
      - onFailure:
          errors: [AllErrors]
          action:
            type: ManualIntervention
            spec:
              timeout: 30m
              onTimeout: { action: { type: StageRollback } }
```

## Precedence

- The **most specific** scope that has a strategy matching the error type wins: step, then step group, then stage. A step-level strategy that does **not** cover the error type falls through to the next scope.
- Within one scope, a strategy naming the specific error type wins over **All Errors**. Harness does not allow the same error type in two strategies at one scope.
- Default (when you add a CD stage): stage-level All Errors -> Rollback Stage. CI stages commonly default to Abort or Mark as Failure.

## Conditional execution

Each stage, step group and step has `when`:

```yaml
when:
  stageStatus: Success          # Success | Failure | All
  condition: <+pipeline.variables.runE2E> == "true" && <+codebase.branch> == "main"
```

`stageStatus: All` with a condition is how you write "always run" cleanup or notification steps.

## Simulation: failure handling

```js run
// Find the applicable action for an error at a step, walking step -> group -> stage.
function findAction(error, scopes) {
  for (const scope of scopes) {
    const specific = scope.strategies.find(s => s.errors.includes(error));
    const all = scope.strategies.find(s => s.errors.includes("AllErrors"));
    const s = specific || all;
    if (s) return { scope: scope.name, action: s.action };
  }
  return { scope: "default", action: { type: "Abort" } };
}
const scopes = [
  { name: "step", strategies: [{ errors: ["Connectivity", "Timeout"], action: { type: "Retry", retryCount: 2 } }] },
  { name: "stepGroup", strategies: [] },
  { name: "stage", strategies: [{ errors: ["AllErrors"], action: { type: "StageRollback" } }, { errors: ["Verification"], action: { type: "ManualIntervention" } }] },
];
for (const e of ["Timeout", "Verification", "Authorization"]) console.log(e, "->", findAction(e, scopes));
```

## Exercise: execute a step with its strategy

Implement `runStep(attempts, strategy)` where `attempts` is the scripted outcome list per attempt (`"ok"` or an error type like `"Timeout"`; if attempts run out reuse the last), and `strategy` is the matched action: `{ type: "Retry", retryCount, onRetryFailure }`, `{ type: "Ignore" }`, `{ type: "StageRollback" }`, `{ type: "Abort" }`. Return the log array: one `attempt N: <outcome>` per attempt, then the final line `step succeeded`, `failure ignored`, `stage rolled back` or `pipeline aborted`. Retry applies only to the first failure; after `retryCount` failed retries apply `onRetryFailure`.

```js exercise id=failure-exec
function runStep(attempts, strategy) {
  const log = [];
  // TODO
  return log;
}
console.log(runStep(["Timeout", "ok"], { type: "Retry", retryCount: 2, onRetryFailure: { type: "StageRollback" } }));
console.log(runStep(["Timeout"], { type: "Retry", retryCount: 2, onRetryFailure: { type: "StageRollback" } }));
console.log(runStep(["Unknown"], { type: "Ignore" }));
console.log(runStep(["ok"], { type: "Abort" }));
```

```text expect id=failure-exec
[
  "attempt 1: Timeout",
  "attempt 2: ok",
  "step succeeded"
]
[
  "attempt 1: Timeout",
  "attempt 2: Timeout",
  "attempt 3: Timeout",
  "stage rolled back"
]
[
  "attempt 1: Unknown",
  "failure ignored"
]
[
  "attempt 1: ok",
  "step succeeded"
]
```

```js solution id=failure-exec
const FINAL = { StageRollback: "stage rolled back", Abort: "pipeline aborted", Ignore: "failure ignored" };
function runStep(attempts, strategy) {
  const log = [];
  const outcome = i => attempts[Math.min(i, attempts.length - 1)];
  let i = 0;
  log.push(`attempt ${i + 1}: ${outcome(i)}`);
  if (outcome(i) === "ok") { log.push("step succeeded"); return log; }
  if (strategy.type === "Retry") {
    for (let r = 0; r < strategy.retryCount; r++) {
      i++;
      log.push(`attempt ${i + 1}: ${outcome(i)}`);
      if (outcome(i) === "ok") { log.push("step succeeded"); return log; }
    }
    log.push(FINAL[strategy.onRetryFailure.type]);
    return log;
  }
  log.push(FINAL[strategy.type]);
  return log;
}
console.log(runStep(["Timeout", "ok"], { type: "Retry", retryCount: 2, onRetryFailure: { type: "StageRollback" } }));
console.log(runStep(["Timeout"], { type: "Retry", retryCount: 2, onRetryFailure: { type: "StageRollback" } }));
console.log(runStep(["Unknown"], { type: "Ignore" }));
console.log(runStep(["ok"], { type: "Abort" }));
```

## Interview check

**Q: A step has a Retry strategy for Connectivity and the stage has All Errors -> Rollback. The step fails with Authorization. What happens?**
> The step strategy does not cover Authorization, so it falls through to the stage strategy and the stage rolls back.

**Q: Rollback Stage vs Rollback Pipeline?**
> Rollback Stage runs only the current stage's rollback steps. Rollback Pipeline rolls back previously successful deployment stages too, useful when services deployed in earlier stages must be reverted together.

**Q: When would you use Manual Intervention?**
> For failures where a human decision adds value (verification inconclusive, flaky external dependency), always with a timeout and a safe `onTimeout` action such as rollback, so the pipeline does not hang forever.

**Q: How do you write an always-run notification step?**
> Conditional execution with `stageStatus: All` (optionally a JEXL condition), so it runs whether earlier steps succeeded or failed.

**Q: Why not retry every failure?**
> Deterministic failures waste time, non-idempotent steps can do damage when repeated, and blanket retries hide flakiness. Retry specific transient error types (Connectivity, Timeout, Delegate Provisioning).
