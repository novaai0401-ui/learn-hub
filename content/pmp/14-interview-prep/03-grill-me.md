---
title: Grill-me mock round
description: A strict round with follow-ups that test depth.
minutes: 15
objectives:
  - Survive three levels of follow-up
---

Answer aloud before reading on.

**Round 1: "Your CPI is 1.15. Good?"**
Not necessarily. Follow-up: *why?* Work may be under-scoped, invoices late, or quality skipped. Follow-up: *how would you check?* Reconcile accruals, sample percent complete rules, review defects. Follow-up: *SPI 0.7?* Likely under-resourced, so the saving is delay.

**Round 2: "We cut the critical path by two days but the end only moved one. Why?"**
A parallel path became critical. Follow-up: *now what?* Crash both, comparing combined slope with the delay cost.

**Round 3: "Team says agile means no plan."**
Agile plans constantly at finer grain. Follow-up: *sponsor needs a date?* A forecast range from velocity. Follow-up: *contract is fixed?* Fix time and cost, negotiate scope ordering.

**Round 4: "Sponsor tells you to hide a delay."**
Decline to misreport. Follow-up: *they insist?* Follow escalation or ethics policy. Follow-up: *career risk?* Accept it. Integrity is the job.

**Round 5: "Your forecast says P80 is June, and the CEO has announced April."**
Show what April would cost in scope or confidence. Follow-up: *CEO won't move?* Then what can truly ship in April, as an MVP? Follow-up: *team says impossible?* Find out what is, by evidence, and escalate the gap openly.

**Round 6: "Why did you use a T&M contract?"**
Scope was unclear, so a fixed price would have carried padding. Follow-up: *how did you control cost?* A cap, sprint-level burn reviews, and stop rights. Follow-up: *vendor underdelivered?* Reorder work, use the exit clause, and record the lesson in vendor selection.

```js run
const cpi = 1.15, spi = .7;
console.log(cpi > 1 && spi < 1 ? "cheap because late?" : "check");
```

## Exercise: critical shift

Paths are 30, 29. Crash 2 days from the 30 path only. Print new duration.

```js exercise id=shift
const p = [30, 29];
// TODO
```
```text expect id=shift
29
```
```js solution id=shift
const p = [30, 29];
console.log(String(Math.max(p[0] - 2, p[1])));
```

## Interview check

**Q: Largest failure cause you've seen?**
> Answer from experience. A strong pattern is unclear decision rights: name the project, the cost and what you changed.

**Q: Green status, unhappy customer?**
> Metrics are measuring output rather than what the customer values. Agree outcome measures and speak to the customer directly.

**Q: EVM on a research project?**
> Limited, since scope is uncertain. Use milestones, learning goals and stage-gated funding, and say why.

**Q: Change your mind in interview?**
> Yes, when new facts justify it. State what changed; that shows judgement, not weakness.

**Q: Hardest trade-off?**
> Use a real case: the options, the stakeholders, what you gave up, and whether you would choose the same again.
