---
title: Triggers and approvals
description: Webhook, artifact, manifest and cron triggers with conditions; Harness, Jira and ServiceNow approvals with criteria, timeouts and separation of duties.
minutes: 15
objectives:
  - Configure triggers with payload, branch and changed-file conditions
  - Use Harness, Jira and ServiceNow approval steps correctly
  - Implement trigger matching and approval evaluation logic
---

## Explain it like I'm 10

Triggers start pipelines automatically, for example when code is pushed, a new image appears, or a clock time arrives. Approvals pause a pipeline until the right people say yes, in Harness or in tools like Jira or ServiceNow.

Think of a school trip. The trip starts when the bus arrives (trigger) or every Friday at 9 (cron). Before leaving, the head teacher must sign the form, and the person who planned the trip cannot sign their own form (separation of duties). If nobody signs within an hour, the trip is cancelled (timeout).

Tiny example: a webhook trigger fires on push to main if the changed files include "src/". An artifact trigger fires when image shop:1.9 lands in the registry. A ServiceNow approval waits until change ticket CHG123 is "Approved", with a 4-hour timeout.

Words to know:
- **Trigger**: an automatic pipeline start.
- **Webhook / artifact / manifest / cron trigger**: Git event / new image / changed chart / schedule.
- **Condition**: an extra filter, such as branch or file path.
- **Approval step**: a pause waiting for sign-off.
- **Jira / ServiceNow approval**: approvals based on a ticket's status.
- **Separation of duties**: the author cannot approve their own change.
- **Timeout**: how long to wait before failing.

## Trigger types

| Type | Fires on | Typical use |
|---|---|---|
| Webhook (GitHub, GitLab, Bitbucket, Azure Repos, Harness Code, Custom) | Push, PR, tag, issue comment | CI on PR, deploy on merge to main |
| Artifact | New image tag/version in a registry | CD when CI from another system publishes |
| Manifest | New Helm chart version | Deploy chart releases |
| Scheduled (Cron) | Cron expression | Nightly e2e, weekly dependency scans |

```yaml
trigger:
  name: pr-to-main
  identifier: pr_to_main
  pipelineIdentifier: shop_web_ci
  orgIdentifier: retail
  projectIdentifier: shop
  enabled: true
  source:
    type: Webhook
    spec:
      type: Github
      spec:
        type: PullRequest
        spec:
          connectorRef: org.github_shop
          autoAbortPreviousExecutions: true
          payloadConditions:
            - { key: targetBranch, operator: Equals, value: main }
          headerConditions: []
          actions: [Open, Reopen, Synchronize]
          jexlCondition: <+trigger.payload.pull_request.draft> == false
  inputSetRefs: [ci_default]
```

Conditions include source/target branch, changed files (`changedFiles` with operators like `StartsWith`, `Regex`), header conditions and arbitrary JEXL on the payload. `autoAbortPreviousExecutions` cancels the run for the previous commit of the same PR, saving runner minutes.

## Approvals

| Step | Waits until | Notes |
|---|---|---|
| `HarnessApproval` | N approvers from user groups approve | `minimumCount`, `disallowPipelineExecutor` for separation of duties, approver inputs (e.g. change reason) usable later |
| `JiraApproval` | A Jira issue matches approval criteria (e.g. `Status = Approved`) | Pair with `JiraCreate`/`JiraUpdate` to create and transition the change ticket |
| `ServiceNowApproval` | A ServiceNow change request matches criteria (e.g. `state = Implement`), optionally within a change window | Pair with `ServiceNowCreate`/`ServiceNowUpdate` |
| `CustomApproval` | A script returns values matching criteria | Integrate other systems |

```yaml
- step:
    type: HarnessApproval
    name: prod sign-off
    identifier: prod_signoff
    timeout: 1d
    spec:
      approvalMessage: Deploy <+artifacts.primary.tag> to production?
      includePipelineExecutionHistory: true
      approvers:
        userGroups: [org.release_managers]
        minimumCount: 2
        disallowPipelineExecutor: true
      approverInputs:
        - { name: changeReason, defaultValue: "" }
- step:
    type: ServiceNowApproval
    name: CAB
    identifier: cab
    timeout: 3d
    spec:
      connectorRef: account.servicenow
      ticketNumber: <+pipeline.stages.change.spec.execution.steps.create_cr.ticket.ticketNumber>
      ticketType: change_request
      approvalCriteria:
        type: KeyValues
        spec: { matchAnyCondition: false, conditions: [{ key: state, operator: equals, value: Implement }] }
      rejectionCriteria:
        type: KeyValues
        spec: { matchAnyCondition: true, conditions: [{ key: state, operator: equals, value: Canceled }] }
```

When an approval times out or is rejected, the failure strategy decides (error types **Approval Rejection** and **Timeout**). Common choice: abort, or mark as failure without rollback because nothing was deployed.

Senior view: manual approvals are the slowest node in most pipelines. Prefer automated evidence (tests, scans, CV, change ticket auto-created and auto-approved for low-risk standard changes) and keep human approval for high-risk changes.

## Simulation: approval evaluation

```js run
function evaluateApproval(spec, executor, actions) {
  const approvals = new Set(), log = [];
  for (const a of actions) {
    if (!spec.groupMembers.includes(a.user)) { log.push(`${a.user}: not in approver group, ignored`); continue; }
    if (spec.disallowPipelineExecutor && a.user === executor) { log.push(`${a.user}: is the executor, ignored`); continue; }
    if (a.action === "reject") { log.push(`${a.user}: rejected`); return { status: "Rejected", log }; }
    approvals.add(a.user);
    log.push(`${a.user}: approved (${approvals.size}/${spec.minimumCount})`);
    if (approvals.size >= spec.minimumCount) return { status: "Approved", log };
  }
  return { status: "Waiting", log };
}
const spec = { groupMembers: ["ana", "raj", "li", "omar"], minimumCount: 2, disallowPipelineExecutor: true };
console.log(evaluateApproval(spec, "ana", [{ user: "ana", action: "approve" }, { user: "bob", action: "approve" }, { user: "raj", action: "approve" }, { user: "li", action: "approve" }]));
```

## Exercise: trigger matching

Implement `matches(trigger, event)`: the event type must be in `trigger.events`, `event.targetBranch` must match `trigger.branchRegex`, and if `trigger.changedFilesPrefix` is set at least one changed file must start with it. Draft PRs never match. Return `true`/`false`.

```js exercise id=trigger-match
function matches(trigger, event) {
  // TODO
  return false;
}
const t = { events: ["Open", "Synchronize"], branchRegex: "^(main|release/.+)$", changedFilesPrefix: "apps/web/" };
const events = [
  { action: "Open", targetBranch: "main", draft: false, changedFiles: ["apps/web/page.tsx"] },
  { action: "Open", targetBranch: "main", draft: true, changedFiles: ["apps/web/page.tsx"] },
  { action: "Synchronize", targetBranch: "release/2.4", draft: false, changedFiles: ["libs/ui/button.tsx", "apps/web/x.ts"] },
  { action: "Synchronize", targetBranch: "develop", draft: false, changedFiles: ["apps/web/x.ts"] },
  { action: "Close", targetBranch: "main", draft: false, changedFiles: ["apps/web/x.ts"] },
  { action: "Open", targetBranch: "main", draft: false, changedFiles: ["docs/readme.md"] },
];
console.log(events.map(e => matches(t, e)).join(","));
```

```text expect id=trigger-match
true,false,true,false,false,false
```

```js solution id=trigger-match
function matches(trigger, event) {
  if (event.draft) return false;
  if (!trigger.events.includes(event.action)) return false;
  if (!new RegExp(trigger.branchRegex).test(event.targetBranch)) return false;
  if (trigger.changedFilesPrefix && !event.changedFiles.some(f => f.startsWith(trigger.changedFilesPrefix))) return false;
  return true;
}
const t = { events: ["Open", "Synchronize"], branchRegex: "^(main|release/.+)$", changedFilesPrefix: "apps/web/" };
const events = [
  { action: "Open", targetBranch: "main", draft: false, changedFiles: ["apps/web/page.tsx"] },
  { action: "Open", targetBranch: "main", draft: true, changedFiles: ["apps/web/page.tsx"] },
  { action: "Synchronize", targetBranch: "release/2.4", draft: false, changedFiles: ["libs/ui/button.tsx", "apps/web/x.ts"] },
  { action: "Synchronize", targetBranch: "develop", draft: false, changedFiles: ["apps/web/x.ts"] },
  { action: "Close", targetBranch: "main", draft: false, changedFiles: ["apps/web/x.ts"] },
  { action: "Open", targetBranch: "main", draft: false, changedFiles: ["docs/readme.md"] },
];
console.log(events.map(e => matches(t, e)).join(","));
```

## Interview check

**Q: How do you avoid wasting CI minutes when a developer pushes five commits to a PR quickly?**
> Enable auto-abort of previous executions for the same PR (Harness `autoAbortPreviousExecutions`, Actions `concurrency` with `cancel-in-progress`).

**Q: How do you implement separation of duties for production deploys in Harness?**
> A Harness Approval with a release-manager user group, `minimumCount` of 2 and `disallowPipelineExecutor: true`, plus RBAC preventing the author from editing the pipeline or approving.

**Q: How do Jira and ServiceNow approvals work?**
> The pipeline creates or references a ticket, then the approval step polls it until approval criteria (status or field values) match or rejection criteria match or it times out. With ServiceNow you can also honour change windows.

**Q: Artifact trigger vs webhook trigger?**
> Webhook triggers fire on Git events. Artifact triggers fire when a new image or package version appears in a registry, useful when CI runs elsewhere and CD should follow automatically.

**Q: Why are manual approvals a DORA problem?**
> They add queue time to lead time and batch changes together. Replace them with automated evidence where risk allows and reserve human approval for high-risk changes.
