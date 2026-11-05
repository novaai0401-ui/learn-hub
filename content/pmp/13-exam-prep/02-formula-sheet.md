---
title: Formula sheet
description: Every formula in one place, with a runnable calculator.
minutes: 8
objectives:
  - Recall all formulas
  - Write a brain-dump routine
---

## Explain it like I'm 10

The formula sheet gathers all the maths you need for the PMP: earned value, forecasting, PERT, communication channels, expected value and more. Knowing them helps you answer calculation questions quickly.

Think of a cooking cheat sheet with measurements. You do not have to remember everything if you have the key ones clear.

Tiny example: CPI is EV divided by AC. If EV is 80 and AC is 100, CPI is 0.8. Communication channels for 6 people: 6 times 5, divided by 2, is 15.

Words to know:
- **EV, PV, AC**: earned value, planned value, actual cost.
- **CPI and SPI**: cost and schedule performance indices.
- **EAC, ETC, VAC, TCPI**: forecasting measures.
- **PERT**: best plus 4 times most likely plus worst, divided by 6.
- **EMV**: expected monetary value, probability times impact.
- **Channels**: n times (n minus 1), divided by 2.

| Area | Formula |
|---|---|
| CV, SV | EV - AC, EV - PV |
| CPI, SPI | EV / AC, EV / PV |
| EAC | BAC / CPI; AC + BAC - EV; AC + bottom-up ETC; AC + (BAC - EV) / (CPI × SPI) |
| ETC, VAC | EAC - AC, BAC - EAC |
| TCPI | (BAC - EV) / (BAC - AC); to a new EAC: (BAC - EV) / (EAC - AC) |
| PERT | (O + 4M + P) / 6, SD (P - O) / 6 |
| Path SD | root of the sum of task variances |
| Triangular | (O + M + P) / 3 |
| Crash slope | (crash cost - normal cost) / (normal - crash duration) |
| CPIF/FPIF fee | target fee + seller share × (target cost - actual cost) |
| Sigma | ±1σ 68.27%, ±2σ 95.45%, ±3σ 99.73% |
| Total float | LS - ES or LF - EF |
| Free float | smallest successor ES - own EF |
| Channels | n(n - 1) / 2 |
| EMV | p × impact |
| PTA | TC + (ceiling - TP) / buyer share |
| PV, NPV | FV / (1 + r)^n, sum of PV less cost |
| Velocity | points done per sprint |
| Little's law | cycle time = WIP / throughput |

```js run
const f = { cpi: (e, a) => e / a, ch: n => n * (n - 1) / 2, pert: (o, m, p) => (o + 4 * m + p) / 6 };
console.log(f.cpi(90, 100), f.ch(6), f.pert(1, 2, 9));
```

## Exercise: quick drill

BAC 200, 60% done, 50% planned, AC 130. Print CPI, SPI, EAC typical, and TCPI to 2 decimals each.

```js exercise id=dr
// TODO
```
```text expect id=dr
CPI 0.92
SPI 1.20
EAC 216.67
TCPI 1.14
```
```js solution id=dr
const b = 200, ev = .6 * b, pv = .5 * b, ac = 130, cpi = ev / ac;
console.log("CPI " + cpi.toFixed(2));
console.log("SPI " + (ev / pv).toFixed(2));
console.log("EAC " + (b / cpi).toFixed(2));
console.log("TCPI " + ((b - ev) / (b - ac)).toFixed(2));
```

## Interview check

**Q: Does the exam supply a calculator?**
> Candidates have generally been given an on-screen calculator. PMI's outline does not state it, so confirm in the current handbook for your delivery mode.

**Q: Is a brain dump worth practising?**
> Writing formulas from memory is useful study. Whether and when you may write them down depends on current exam rules, so check those and never rely on it.

**Q: How much of the exam is maths?**
> PMI publishes no share. The outline stresses scenarios, so expect interpretation more than heavy calculation: know what a number means for the decision.

**Q: What is the hardest formula trap?**
> Picking the EAC. The scenario wording decides, not habit: one-off, continuing, flawed estimate, or combined pressure.

**Q: Does CPI 0.8 with TCPI 1.3 make sense?**
> Yes, arithmetically. It means recovery demands much better efficiency than seen so far, so the target is probably unrealistic.
