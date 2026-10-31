---
title: Change control
description: The exam's most tested process sequence, and how change works in agile.
minutes: 12
objectives:
  - Recite the change sequence
  - Decide who approves
  - Handle change in agile
---

## The sequence

1. **Assess impact** across scope, schedule, cost, quality, risk.
2. Consider options, and raise a **change request**.
3. The **CCB** or sponsor approves or rejects, per governance.
4. If approved, **update the plan and documents, and communicate**.
5. Implement and verify. Log everything in the change log.

Scenario answers follow this: never implement first, never say no outright, never go to the CCB without analysis. A sponsor asking informally still goes through the process. A corrective action within the plan needs no CCB; a change to a baseline does.

| Type | Purpose |
|---|---|
| Corrective | Bring performance back to plan |
| Preventive | Stop a future deviation |
| Defect repair | Fix a nonconforming product |
| Update | Change documents or plan |

**Agile:** a new request goes on the **backlog**. The product owner prioritizes it. Do not change the sprint goal mid-sprint without PO and team agreement. Change is cheap by reprioritizing, but budget or contract changes still follow governance.

```js run
const steps = ["analyze", "request", "CCB decide", "update and communicate", "implement"];
steps.forEach((s, i) => console.log(`${i + 1}. ${s}`));
```

## Exercise: route the request

```js exercise id=route
function route(r) {
  // agile & no contract impact -> "add to backlog"
  // affects baseline -> "analyze, then CCB"
  // otherwise -> "handle within plan"
  return "";
}
console.log(route({ agile: true }));
console.log(route({ baseline: true }));
console.log(route({ agile: true, contract: true, baseline: true }));
console.log(route({}));
```
```text expect id=route
add to backlog
analyze, then CCB
analyze, then CCB
handle within plan
```
```js solution id=route
function route(r) {
  if (r.agile && !r.contract) return "add to backlog";
  if (r.baseline) return "analyze, then CCB";
  return "handle within plan";
}
console.log(route({ agile: true }));
console.log(route({ baseline: true }));
console.log(route({ agile: true, contract: true, baseline: true }));
console.log(route({}));
```

## Going deeper: a change log worked through

A customer wants a new export, costing 30k and adding 2 weeks on the critical path. You log it, analyse scope, cost, schedule, risk and quality, then offer options: approve with funds, swap it for a lower-value item, or defer. The CCB decides. If approved, update baselines, plans, register and team. If rejected, record why and tell the requester. Both outcomes are communicated, because the outline's tasks include reporting the status of proposed changes.

**Emergency changes** may have a fast path, but it must be defined in advance, and documented afterwards. **Configuration management** tracks versions of the product, while change control governs the decision. Too heavy a process pushes people around it, so set thresholds that let small items be decided near the work.

## Interview check

**Q: A senior executive asks a developer directly for a feature. First step?**
> Understand and assess the request, then bring it through change control. Do not implement or refuse outright.

**Q: What if a change was made without approval?**
> Stop further drift, assess, raise it retrospectively, and fix the behaviour with the team.

**Q: Must the PM sit on the CCB?**
> Not necessarily. The PM usually presents analysis; the governance plan names approvers.

**Q: Does an approved change alter the baseline?**
> Yes, if it affects it. Then re-baseline and communicate.

**Q: Gold plating?**
> Adding unrequested extras. It is unauthorized even when well meant.
