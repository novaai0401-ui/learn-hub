---
title: Prioritization, flow and hybrid
description: MoSCoW, WSJF, Kanban, Little's law, and how to run hybrid governance.
minutes: 12
objectives:
  - Rank with WSJF
  - Use Little's law
  - Integrate agile with stage gates
---

## Prioritizing

**MoSCoW:** must, should, could, won't this time. **Kano:** basics, performance, delighters. **WSJF:** cost of delay / job size. **MVP:** smallest thing that tests the value.

**Kanban:** visualize, limit WIP, manage flow, pull. **Little's law:** average cycle time = WIP / throughput. **Lead time** runs from request; **cycle time** from start. Lowering WIP lowers cycle time.

**Hybrid:** map agile releases to gates, translate points to milestones at defined integration points, keep one risk register, and scale with care (Scrum of Scrums, SAFe, LeSS).

```js run
console.log(`cycle time ${30 / 5} days`);
```

## Exercise: WSJF

```js exercise id=wsjf
const j = [["A", 8, 3, 1, 5], ["B", 3, 8, 2, 2], ["C", 5, 2, 8, 3]]; // value, time, risk, size
// TODO print rank order with score to 1 decimal
```
```text expect id=wsjf
B 6.5
C 5.0
A 2.4
```
```js solution id=wsjf
const j = [["A", 8, 3, 1, 5], ["B", 3, 8, 2, 2], ["C", 5, 2, 8, 3]];
j.map(([n, v, t, r, s]) => [n, (v + t + r) / s]).sort((a, b) => b[1] - a[1]).forEach(([n, x]) => console.log(`${n} ${x.toFixed(1)}`));
```

## Going deeper: hybrid governance

Decide at the start: which components use which approach, who owns the single backlog or plan, how risk and change flow across, and what triggers re-planning. Keep a **dependency board** and joint planning (such as PI or big-room planning) to surface cross-team items. Fund by value stream or release envelope where possible. Use three common shapes: agile development with predictive deployment; predictive hardware with agile software; agile discovery followed by predictive roll-out.

**Scaling:** Scrum of Scrums aligns teams; SAFe is a broad framework with planning cadences and roles; LeSS keeps one product backlog across many teams; Disciplined Agile helps pick ways of working. PMI owns Disciplined Agile. Scaling multiplies dysfunction, so fix dependencies first.

**Lead versus cycle:** a customer sees lead time. Teams control cycle time. **Value stream mapping** finds wait time.

## Interview check

**Q: Why finish small high-delay items first?**
> Delay cost accrues per time. Shortest high-value jobs maximize economic return.

**Q: WIP 20, throughput 4 per week. Cycle time?**
> 5 weeks.

**Q: Kanban versus Scrum?**
> Kanban is continuous flow with WIP limits; Scrum uses timeboxes and roles.

**Q: Auditors want documents, but team is agile?**
> Add evidence to definition of done, and automate it.

**Q: SAFe's risk?**
> Heavy process masquerading as agility. Scale only after simplifying.
