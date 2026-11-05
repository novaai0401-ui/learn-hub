---
title: Charter, plan and baselines
description: What the charter authorizes, what the plan integrates, and why baselines matter.
minutes: 10
objectives:
  - List charter contents
  - Name the three baselines
  - Distinguish plan from documents
---

## Explain it like I'm 10

Integration means making all parts of a project fit together: scope, schedule, cost, risk and more. The charter starts the project and the project management plan explains how it will be run. Baselines are the approved versions of scope, schedule and cost used to measure progress.

Think of planning a birthday party. The charter is your parents saying "yes, you can have a party". The plan covers the guest list, food, timing and budget. The baseline is the approved plan you check against on the day.

Tiny example: adding 2 more games to the party adds 1 hour and 20 dollars. Integration means seeing that one change touches time, cost and maybe the venue booking too.

Words to know:
- **Integration**: coordinating all areas of a project.
- **Project charter**: authorises the project.
- **Project management plan**: describes how the project will be run.
- **Baseline**: the approved version of the plan used for comparison.
- **Scope, schedule and cost baselines**: approved work, timeline and budget.

## Integration is the PM's unique job

Teams specialize; only the PM must balance trade-offs across all of it.

**Charter:** purpose, high-level requirements, risks, milestones, budget, success criteria, assigned PM and authority. Signed by the sponsor, who funds and backs the work.

**Project management plan:** the subsidiary plans (scope, schedule, cost, quality, resource, comms, risk, procurement, stakeholder) plus **baselines**. **Project documents** (risk register, issue log, lessons register) are not the plan and update more freely.

**Performance measurement baseline:** scope + schedule + cost. Changing it needs formal change control. **Assumptions** are believed true; **constraints** limit you. Both go in the assumption log.

```js run
const needsCCB = item => ["scope baseline", "schedule baseline", "cost baseline"].includes(item);
for (const i of ["cost baseline", "issue log"]) console.log(`${i}: ${needsCCB(i) ? "change control" : "update directly"}`);
```

## Exercise: integrated impact

A change touches several baselines. Return the total cost including 10% contingency and the new finish given critical path effect.

```js exercise id=imp
const base = { budget: 500000, weeks: 40 };
const change = { cost: 20000, addedWeeks: 3, onCriticalPath: false };
// TODO print "budget 522000, weeks 40" (added weeks only count on the critical path)
```
```text expect id=imp
budget 522000, weeks 40
```
```js solution id=imp
const base = { budget: 500000, weeks: 40 };
const change = { cost: 20000, addedWeeks: 3, onCriticalPath: false };
const budget = base.budget + Math.round(change.cost * 1.1);
const weeks = base.weeks + (change.onCriticalPath ? change.addedWeeks : 0);
console.log(`budget ${budget}, weeks ${weeks}`);
```

## Going deeper: what integration looks like

The kickoff aligns people on the charter and plan. **Directing work** produces deliverables and data; **monitoring** turns data into information; **reports** turn information into decisions. Those three words are distinct: raw work performance data, analysed information, then reports.

A change in one plan affects others, so a slip in vendor delivery touches schedule, cost, resource and communication plans at once. Before sign-off, check the consolidated plan for gaps and dependencies, and whether the business value still holds. The outline lists this explicitly. **Business documents** (case and benefits plan) sit above the plan, and a sponsor owns them.

## Interview check

**Q: Who signs the charter?**
> The sponsor or initiator with funding authority, not the PM.

**Q: Assumption versus constraint?**
> Assumption is uncertain and needs validating; constraint is a fixed limit.

**Q: Does agile have a baseline?**
> Often a release or budget envelope; scope flexes within it.

**Q: The PM's core integration job?**
> Making trade-offs and keeping plans consistent.

**Q: Is the risk register part of the plan?**
> It is a project document. The risk management plan is part of the plan.
