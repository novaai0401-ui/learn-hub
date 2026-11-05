---
title: Validate scope, control scope, and creep
description: Verification versus validation, acceptance, and stopping scope creep without saying no.
minutes: 9
objectives:
  - Order control quality and validate scope
  - Identify creep and gold plating
  - Use definition of done
---

## Explain it like I'm 10

Validate scope means the customer formally accepts finished deliverables. Control scope means watching for and managing changes to scope. Scope creep is when extra work sneaks in without approval.

Think of a homework project. Validating is your teacher checking and accepting it. Scope creep is your friend saying "just add one more drawing" again and again until it is twice the work.

Tiny example: the plan had 50 features; you are now building 58, and 8 were never approved. That gap of 8 is scope creep and must go through change control.

Words to know:
- **Validate scope**: customer acceptance of deliverables.
- **Control quality**: checking correctness inside the team, usually before validation.
- **Control scope**: monitoring scope and managing changes.
- **Scope creep**: uncontrolled growth in scope.
- **Gold plating**: the team adding extras nobody asked for.

## Two gates

**Control quality** (verification, internal: is it built right?) comes before **validate scope** (customer acceptance: is it the right thing?). Output: accepted deliverables, or change requests.

**Creep** is uncontrolled growth. **Gold plating** is the team adding extras. **Agile:** definition of done (team-wide) and acceptance criteria (per story), with the sprint review as feedback.

```js run
const d = { qaPassed: true, customerAccepted: false };
console.log(d.qaPassed && d.customerAccepted ? "done" : "not accepted");
```

## Exercise: scope variance

Count items not in baseline, and baseline items missing.

```js exercise id=sv
const baseline = ["login", "search", "report"], built = ["login", "search", "darkmode"];
// TODO
```
```text expect id=sv
creep: darkmode
missing: report
```
```js solution id=sv
const baseline = ["login", "search", "report"], built = ["login", "search", "darkmode"];
console.log("creep: " + built.filter(x => !baseline.includes(x)).join(","));
console.log("missing: " + baseline.filter(x => !built.includes(x)).join(","));
```

## Going deeper: tracing a scope dispute

A customer says reporting is missing. Open the RTM, find the requirement's source and test. If it was in scope, it is a defect and needs repair. If not, it is a change. If it was ambiguous, find the shared intent, then handle by change control. Keep the customer involved early with demos. Late surprises indicate an absent feedback loop, not a difficult customer. Status accounting for scope uses variance analysis: compare what was accepted with the baseline.

## Interview check

**Q: Which comes first, control quality or validate scope?**
> Control quality. Do not show the customer unverified work.

**Q: Customer rejects a deliverable. Next?**
> Record it, analyze the cause, raise a change request or defect repair.

**Q: Definition of done versus acceptance criteria?**
> Done applies to all items; acceptance criteria are specific to a story.

**Q: How do you stop creep?**
> A clear baseline, change control, and visible trade-offs.

**Q: Is gold plating good customer service?**
> No. It adds unapproved risk and cost.
