---
title: Risk management
description: Risk statements, appetite, qualitative analysis, response strategies, issues, and adaptive risk handling.
minutes: 14
objectives:
  - Write a cause-risk-effect statement
  - Score with probability and impact
  - Pick a response for threats and opportunities
---

## Explain it like I'm 10

A risk is an uncertain event that could affect the project, for good or bad. Risk management means finding risks, judging them, planning responses, and watching them. Good risks are opportunities.

Think of a picnic. Rain is a threat: bring an umbrella. A sunny day might let you add games, an opportunity: pack a frisbee.

Tiny example: rain has a 30% chance and would ruin 100 dollars of food. That makes it a high-priority risk. You could avoid it (move indoors) or mitigate it (bring a tent).

Words to know:
- **Risk**: an uncertain event that could affect objectives.
- **Issue**: a risk that has already happened.
- **Risk register**: a list of risks, owners and responses.
- **Threat responses**: avoid, transfer, mitigate, accept, escalate.
- **Opportunity responses**: exploit, share, enhance, accept, escalate.
- **Probability and impact**: how likely a risk is and how bad or good it would be.

## Language

**Risk:** an uncertain event or condition that would affect an objective, for good or ill. **Issue:** something happening now. **Assumption:** believed true. The outline expects you to notice when a risk has become an issue.

Write risks as **cause, risk, effect**: "Because the supplier has one plant (cause), a shutdown may occur (risk), delaying hardware by six weeks (effect)." "Budget risk" is not a risk statement.

**Risk appetite:** how much uncertainty leaders accept in general. **Threshold:** a measurable limit, such as a 5% cost variance. **Tolerance** is used in much the same sense. **Risk attitude** runs from averse to seeking. **Overall project risk** is exposure as a whole, beyond any individual entry.

## Process

Plan, identify, analyse qualitatively, analyse quantitatively, plan responses, implement, monitor. Identify with interviews, assumptions analysis, SWOT, checklists and the **risk breakdown structure**. The **risk register** records risk, owner, score, response, trigger and status. The **risk report** summarizes for leaders.

**Qualitative** scoring: probability × impact, plus urgency and proximity. A matrix prioritizes, but its numbers are ordinal, so do not treat them as money.

## Responses

| Threat | Opportunity | Meaning |
|---|---|---|
| Avoid | Exploit | Remove the uncertainty |
| Mitigate | Enhance | Change probability or impact |
| Transfer | Share | Move or split ownership |
| Accept | Accept | Do nothing now; maybe set a contingency |
| Escalate | Escalate | Outside project authority: hand it up, and get acceptance |

Follow-on vocabulary: **trigger** (a warning), **contingency plan** (run when triggered), **fallback plan** (if that fails), **residual risk** (what remains), **secondary risk** (new risk the response creates), **workaround** (unplanned fix for an unplanned issue).

## Adaptive risk

Short iterations lower risk by themselves. Spikes buy knowledge, and risky stories rank high. A **risk-adjusted backlog** adds response work as items, and a risk burndown shows exposure falling. Hybrid projects keep one register. Sustainability and security risks also belong here, as the outline says; AI tools can suggest risks from past data, but people verify them.

```js run
const rank = [["Vendor shutdown", .3, 8], ["Key person leaves", .5, 6], ["Licence fee rises", .7, 2]];
rank.map(([n, p, i]) => [n, +(p * i).toFixed(2)]).sort((a, b) => b[1] - a[1]).forEach(r => console.log(r.join(": ")));
```

## Exercise: register priority

Score = probability × impact. Print risks with score at or above 2, highest first, with urgent ties first. Show 1 decimal.

```js exercise id=reg
const r = [["A", .2, 5, false], ["B", .4, 5, true], ["C", .5, 4, false], ["D", .3, 9, false]];
// TODO
```
```text expect id=reg
D 2.7
B 2.0
C 2.0
```
```js solution id=reg
const r = [["A", .2, 5, false], ["B", .4, 5, true], ["C", .5, 4, false], ["D", .3, 9, false]];
r.map(([n, p, i, u]) => ({ n, s: +(p * i).toFixed(2), u })).filter(x => x.s >= 2)
  .sort((a, b) => b.s - a.s || b.u - a.u).forEach(x => console.log(`${x.n} ${x.s.toFixed(1)}`));
```

## Exercise: name the response

```js exercise id=resp
const cases = [
  ["buy insurance", "threat"], ["drop the risky feature", "threat"], ["add a redundant server", "threat"],
  ["assign the best team to secure a bonus", "opportunity"], ["joint venture on a new market", "opportunity"],
  ["corporate-wide law change", "threat"],
];
const answer = c => "?"; // TODO transfer, avoid, mitigate, exploit, share, escalate
cases.forEach(c => console.log(answer(c)));
```
```text expect id=resp
transfer
avoid
mitigate
exploit
share
escalate
```
```js solution id=resp
const cases = [
  ["buy insurance", "threat"], ["drop the risky feature", "threat"], ["add a redundant server", "threat"],
  ["assign the best team to secure a bonus", "opportunity"], ["joint venture on a new market", "opportunity"],
  ["corporate-wide law change", "threat"],
];
const names = ["transfer", "avoid", "mitigate", "exploit", "share", "escalate"];
const answer = c => names[cases.indexOf(c)];
cases.forEach(c => console.log(answer(c)));
```

## Interview check

**Q: A risk happens, and the plan had a response. What now?**
> Execute it, use contingency, update the register, tell stakeholders. Then consider whether residual or secondary risks arose.

**Q: A risk happens and nobody planned for it?**
> It is an issue; use a workaround, then log it and look at why identification missed it.

**Q: Mitigate or avoid?**
> Avoid eliminates, usually by changing the plan. Mitigate reduces. Cost and appetite decide.

**Q: Why should one person own each risk?**
> A risk owned by everyone gets no action. The owner needs the authority to act.

**Q: When do you escalate?**
> When the risk sits outside the project's authority or its impact crosses thresholds. It remains logged, and someone must accept ownership.
