---
title: Rapid-fire drill
description: Short answers on terms and numbers.
minutes: 10
objectives:
  - Answer in one line
---

## Explain it like I'm 10

Rapid fire is a drill of many short questions answered quickly, such as definitions and quick formulas. It builds fast, accurate recall under pressure.

Think of times-tables practice. You do not work out 6 times 7; you just know it is 42.

Tiny example: "What is SPI?" Answer: "EV divided by PV; below 1 means behind schedule." "What is the critical path?" Answer: "The longest path, which sets the shortest duration."

Words to know:
- **Recall**: remembering without looking.
- **Drill**: fast repeated practice.
- **Self-score**: checking your own answers.
- **Crisp answer**: short and accurate.
- **Formula recall**: knowing key sums like CPI equals EV divided by AC without a sheet.

Why it helps: in a real interview, a quick, confident definition leaves more time for the harder follow-up questions that show your judgment.

| Question | Answer |
|---|---|
| CPI below 1? | Over budget |
| SPI 1.1? | Ahead |
| Zero float? | Critical |
| Lag? | Waiting time |
| Crash? | Add resources |
| Fast track? | Overlap work |
| MR owner? | Sponsor |
| Contingency for? | Known unknowns |
| Risk happened? | Issue |
| Exploit? | Ensure opportunity |
| Transfer example? | Insurance |
| Who sets backlog order? | PO |
| Accountable count? | One |
| Channels with 6? | 15 |
| PTA needs? | FPIF ceiling |
| Most buyer risk? | CPFF |
| Most seller risk? | FFP |
| Rule of seven? | Non-random pattern |
| Herzberg pay? | Hygiene |
| Best conflict mode? | Collaborate, when time and stakes allow |
| Rule of thumb for SD of path? | Add variances, not SDs |
| Free float? | Delay before a successor moves |
| ETC? | EAC - AC |
| Management reserve in BAC? | No |
| Control vs spec limits? | Process vs customer |
| Residual vs secondary? | Left over vs newly created |
| WSJF? | Cost of delay / size |
| Little's law? | WIP / throughput |
| QA vs QC? | Process vs product |
| Team charter vs project charter? | Rules vs authorization |

```js run
console.log([6, 9].map(n => n * (n - 1) / 2));
```

## Exercise: self-score

```js exercise id=rf
const scores = [1, 1, 0, 1, 1];
// TODO print percent
```
```text expect id=rf
80%
```
```js solution id=rf
const scores = [1, 1, 0, 1, 1];
console.log(scores.reduce((a, b) => a + b) * 100 / scores.length + "%");
```

## Interview check

**Q: VAC?**
> BAC - EAC; negative is an overrun.

**Q: SD for 2, 8?**
> (8 - 2) / 6 = 1.

**Q: Velocity comparable?**
> No. Points are relative to each team.

**Q: Fallback?**
> Plan B when response fails.

**Q: Bidder conference aim?**
> Equal information.
