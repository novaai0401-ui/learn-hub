---
title: Earned value management
description: What PV, EV and AC mean, how EV is credited, and how to read variances and indices without being fooled.
minutes: 14
objectives:
  - Calculate CV, SV, CPI and SPI
  - Apply fixed-formula credit rules
  - Explain why indices can mislead
---

## Explain it like I'm 10

Earned value management measures project performance by comparing planned work, completed work and actual cost. It shows whether you are ahead or behind schedule, and over or under budget.

Think of painting a fence of 10 boards for 10 dollars. By noon you planned 5 boards. You have painted 4, and spent 6 dollars.

Tiny example: planned value is 5, earned value is 4, actual cost is 6. Cost performance index is 4 divided by 6, about 0.67, so you get 67 cents of work for each dollar. Schedule performance index is 4 divided by 5, 0.8, so you are behind.

Words to know:
- **Planned value (PV)**: the value of work planned so far.
- **Earned value (EV)**: the value of work actually done.
- **Actual cost (AC)**: what was spent.
- **CPI**: EV divided by AC; below 1 means over budget.
- **SPI**: EV divided by PV; below 1 means behind schedule.
- **Cost and schedule variance**: EV minus AC, and EV minus PV.

## Three numbers

- **PV:** the budgeted value of work scheduled so far.
- **EV:** the budgeted value of work actually done. Always from the budget, never from what it cost.
- **AC:** what the work done really cost.
- **BAC:** total budget of the work, excluding management reserve.

| Measure | Formula | Below zero / below 1 means |
|---|---|---|
| CV | EV - AC | Over budget |
| SV | EV - PV | Behind schedule |
| CPI | EV / AC | Each spent unit buys under one unit of work |
| SPI | EV / PV | Progress is slower than planned |

A memory hook: EV comes first in all of them. Cost uses AC, schedule uses PV.

## Crediting progress

A subjective "80% done" is how projects stay 80% done for months. Agree rules up front:

| Rule | Credit | Use |
|---|---|---|
| 0/100 | All at finish | Short tasks, strictest |
| 50/50 | Half at start | Tasks spanning two periods |
| 20/80 | 20% at start | Tasks where starting is cheap |
| Weighted milestones | At each checkpoint | Long work packages |

```js run
const tasks = [
  { budget: 100, started: true, done: true },
  { budget: 200, started: true, done: false },
  { budget: 100, started: false, done: false },
];
for (const [name, s] of [["0/100", 0], ["50/50", .5], ["20/80", .2]]) {
  const ev = tasks.reduce((t, x) => t + x.budget * (x.done ? 1 : x.started ? s : 0), 0);
  console.log(`${name}: EV ${ev}`);
}
```

The same facts give EV 100, 200 or 140. The rule matters, and it must not change midway.

## Reading indices with judgement

- **CPI above 1 can be bad news.** Invoices may be late, or testing skipped. Reconcile accruals before celebrating.
- **SPI can hide the critical path.** Lots of float-rich work done early pushes SPI up while a critical task is late.
- **SPI tends to 1 at the end** of a late project, as EV reaches BAC. **Earned schedule** fixes this by measuring in time units.
- **Trends beat snapshots.** CPI usually stabilizes early on large projects, and that is why the BAC / CPI forecast has weight.

**Adaptive use:** AgileEVM treats planned points as PV and done points as EV (lesson 11/02). Only done work earns.

## Exercise: status

BAC 500. Planned 40% by now, 35% done, AC 190.

```js exercise id=evm
const bac = 500, planned = .4, done = .35, ac = 190;
// TODO print CV, SV, CPI, SPI (indices to 2 decimals) on separate lines
```
```text expect id=evm
CV -15
SV -25
CPI 0.92
SPI 0.88
```
```js solution id=evm
const bac = 500, planned = .4, done = .35, ac = 190;
const pv = bac * planned, ev = bac * done;
console.log("CV " + (ev - ac));
console.log("SV " + (ev - pv));
console.log("CPI " + (ev / ac).toFixed(2));
console.log("SPI " + (ev / pv).toFixed(2));
```

## Exercise: read the quadrant

```js exercise id=quad
function read(cpi, spi) {
  // return "over budget, behind" etc using: under/over budget, ahead/behind
  return "";
}
console.log(read(.9, .8)); console.log(read(1.1, .9)); console.log(read(.95, 1.05)); console.log(read(1.2, 1.1));
```
```text expect id=quad
over budget, behind
under budget, behind
over budget, ahead
under budget, ahead
```
```js solution id=quad
function read(cpi, spi) {
  return `${cpi < 1 ? "over" : "under"} budget, ${spi < 1 ? "behind" : "ahead"}`;
}
console.log(read(.9, .8)); console.log(read(1.1, .9)); console.log(read(.95, 1.05)); console.log(read(1.2, 1.1));
```

## Interview check

**Q: CPI 1.15, SPI 0.70. Good news?**
> Probably not. Low spending may simply mean people are not on the work yet. I would check staffing and late invoices.

**Q: Why is EV based on budget rather than actual cost?**
> So that value earned is independent of efficiency. Otherwise overspending would look like progress.

**Q: SPI is 1.0 at closing on a project 3 months late. How?**
> EV reached BAC, so SPI is mathematically 1. Earned schedule or the critical path shows the truth.

**Q: Would you use EVM for research work?**
> Lightly. Without a stable scope, EV is fiction. Milestone or learning-goal tracking is more honest.

**Q: How do you stop gaming of percent complete?**
> Fixed-formula credit, objective milestones, and sampling against acceptance evidence.
