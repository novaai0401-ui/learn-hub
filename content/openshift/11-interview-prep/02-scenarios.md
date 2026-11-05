---
title: Scenario and debugging questions
description: Eight interview scenarios with the reasoning an interviewer expects, and a runnable incident walk-through.
minutes: 16
objectives:
  - Reason through multi-cause OpenShift incidents out loud
  - Choose the least-privilege fix and justify it
  - Show verification steps, not just the fix
---

## Explain it like I'm 10

This lesson gives eight realistic OpenShift problems an interviewer might describe, with the reasoning they want to hear and a runnable incident walk-through.

Think of a detective game. You get a clue ("users see 'Application is not available'"), and you must say which questions you would ask and which evidence you would check, step by step, rather than just guessing the answer.

Tiny example: "After an upgrade, a team's pods will not start: 'unable to validate against any security context constraint'." You ask what changed, then check the pod's securityContext and which SCCs its service account can use. You find the image runs as root and they had relied on "anyuid" that was removed. Fix: rebuild the image for arbitrary UIDs rather than granting more privilege.

Words to know:
- **Scenario**: a described production problem.
- **Evidence**: output from commands, logs and events.
- **Root cause**: the main reason behind the problem.
- **Least privilege**: granting only the permissions truly needed.
- **Incident walk-through**: replaying the steps of solving an incident.

## Scenarios

**1. "We migrated our Node app from EKS and it CrashLoops with EACCES."**
Random UID under restricted-v2. Prove with `oc debug deploy/x` (`id`, `ls -ln`). Fix the Dockerfile: group-0 ownership,
`chmod g=u`, `HOME`, port 8080. Do not grant anyuid. Verify the pod's `openshift.io/scc` is restricted-v2.

**2. "After enabling a default-deny NetworkPolicy, every route times out."**
The router is in another namespace. Add an allow-from-ingress policy using the
`policy-group.network.openshift.io/ingress` namespace selector; also allow monitoring if you scrape metrics.

**3. "Prod pods can't pull the image dev built."**
Cross-namespace internal registry pull. Grant `system:image-puller` on dev to `system:serviceaccounts:prod`, or better,
promote through an external registry by digest.

**4. "The 4.20 to 4.21 upgrade is stuck at 85% for two hours."**
`oc get co` (probably machine-config progressing), `oc get mcp`, MCD logs: a node cannot drain because a PDB with
`minAvailable: 1` protects a single-replica app. Fix the app's replicas/PDB, not the upgrade.

**5. "A new operator version broke our cluster overnight."**
Subscription with Automatic approval. Switch production to Manual, pin channels, test operator upgrades in staging,
and remember one InstallPlan may cover all operators in a namespace.

**6. "Developers keep creating projects and the cluster is full."**
Remove `self-provisioner` from `system:authenticated:oauth`, add a project request template with quotas and limit
ranges, ClusterResourceQuota per team, and a request workflow (GitOps-managed namespaces).

**7. "Blue-green release of the front end with instant rollback."**
Two Deployments and Services; Route with `alternateBackends`; switch weights 100/0 to 0/100; rollback by switching back.
Or Argo Rollouts. Readiness probes and session handling matter.

**8. "Lightspeed suggested `oc adm policy add-scc-to-user privileged -z default`. Junior applied it."**
Revert it, check what ran with privileges since, explain least privilege, add policy (Gatekeeper/Kyverno or RBAC so
juniors cannot bind SCCs), and make AI-suggested changes go through review like any other change.

## Simulation: incident walk-through

```js run
// Each step: an observation and the hypothesis it supports. Stop at the first confirmed root cause.
const incident = {
  routeStatus: "503 Application is not available",
  endpoints: 0,
  rsEvents: ["Error creating: pods is forbidden: unable to validate against any security context constraint: runAsUser: Invalid value: 0"],
  recentChange: "Helm chart upgraded: securityContext.runAsUser=0 added",
};
const steps = [
  { check: "route 503?", ok: i => i.routeStatus.startsWith("503"), next: "look at endpoints" },
  { check: "endpoints empty?", ok: i => i.endpoints === 0, next: "why no pods? read ReplicaSet events" },
  { check: "SCC denial in events?", ok: i => i.rsEvents.some(e => /security context constraint/.test(e)), next: "what changed in the pod spec?" },
  { check: "recent change sets root?", ok: i => /runAsUser=0/.test(i.recentChange), next: "ROOT CAUSE: chart forces UID 0; remove runAsUser, fix image if it needs root" },
];
for (const s of steps) {
  const r = s.ok(incident);
  console.log(`${r ? "yes" : "no "} ${s.check} -> ${r ? s.next : "branch elsewhere"}`);
  if (!r) break;
}
```

## Exercise: least-privilege choice

For each problem pick the least-privilege fix from the options (each option has a privilege score; pick the lowest
that `solves` the problem). Print the chosen option names joined by `,`.

```js exercise id=least-priv
const problems = [
  { name: "EACCES on /app", options: [
    { name: "grant-anyuid", score: 5, solves: true },
    { name: "fix-dockerfile-group0", score: 1, solves: true },
    { name: "grant-privileged", score: 10, solves: true } ] },
  { name: "needs fixed uid 1001", options: [
    { name: "grant-anyuid", score: 5, solves: true },
    { name: "grant-nonroot-v2", score: 3, solves: true },
    { name: "do-nothing", score: 0, solves: false } ] },
];
// TODO
```

```text expect id=least-priv
fix-dockerfile-group0,grant-nonroot-v2
```

```js solution id=least-priv
const problems = [
  { name: "EACCES on /app", options: [
    { name: "grant-anyuid", score: 5, solves: true },
    { name: "fix-dockerfile-group0", score: 1, solves: true },
    { name: "grant-privileged", score: 10, solves: true } ] },
  { name: "needs fixed uid 1001", options: [
    { name: "grant-anyuid", score: 5, solves: true },
    { name: "grant-nonroot-v2", score: 3, solves: true },
    { name: "do-nothing", score: 0, solves: false } ] },
];
console.log(problems.map(p => p.options.filter(o => o.solves).sort((a, b) => a.score - b.score)[0].name).join(","));
```

## Interview check

**Q: Walk me through debugging an app that works in Docker but not on OpenShift.**

> Events first (SCC or quota rejection?), then logs (EACCES, bind errors), then `oc debug` to reproduce under the same
> UID. Typical fixes are image permissions, ports and HOME. Verify the pod runs under restricted-v2.

**Q: How do you handle a vendor image that must run as UID 1001?**

> Dedicated service account, grant nonroot-v2 (any non-zero UID) rather than anyuid, set `runAsUser: 1001` in the pod
> spec, document the exception and review it periodically.

**Q: How do you stop automatic operator upgrades breaking production?**

> Manual InstallPlan approval, pinned channels, staging clusters on the same catalog with upgrades tested first, and
> mirrored catalogs that only contain approved versions.

**Q: How would you investigate intermittent 503s during deployments?**

> Check readiness probes, `maxUnavailable`, graceful shutdown (preStop sleep, SIGTERM handling), and router logs for
> endpoints removed late; reproduce with a load test during a rollout.

**Q: A colleague applied an AI-suggested privileged SCC grant. Your response?**

> Remove it, assess exposure (which pods ran privileged, audit logs), fix the real issue, then put guardrails in place:
> RBAC preventing SCC binding, policy engines, and the rule that AI-suggested changes go through code review.
