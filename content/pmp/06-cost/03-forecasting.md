---
title: EAC, ETC, VAC and TCPI
description: Picking the right forecast by scenario and telling an executive what it means.
minutes: 14
objectives:
  - Choose among four EAC formulas
  - Compute ETC, VAC and both TCPI forms
  - Turn a forecast into a decision
---

## Explain it like I'm 10

Forecasting predicts what a project will cost in total, based on performance so far. Different formulas fit different stories: will the past continue, or was it a one-off? TCPI shows how efficient you must be from now on to hit a target.

Think of saving for a 100-dollar toy. You meant to save 10 a week but have saved only 8. If that continues, it will take longer. To catch up, you must save more than 10 a week.

Tiny example: budget 100, CPI 0.8. If performance continues, the estimate at completion is 100 divided by 0.8, which is 125. The variance at completion is 100 minus 125, so 25 over.

Words to know:
- **BAC**: budget at completion, the total planned budget.
- **EAC**: estimate at completion, the forecast total cost.
- **ETC**: estimate to complete, the remaining cost.
- **VAC**: variance at completion, BAC minus EAC.
- **TCPI**: to-complete performance index, the efficiency needed for the rest.

## Pick the EAC by the story

| Scenario wording | Formula |
|---|---|
| Original estimate is flawed; re-estimate remaining work | AC + bottom-up ETC |
| Variance was one-off; rest goes to budget | AC + (BAC - EV) |
| Current cost performance continues | BAC / CPI |
| Cost and schedule pressure both shape the remainder | AC + (BAC - EV) / (CPI × SPI) |

**ETC** = EAC - AC. **VAC** = BAC - EAC; negative means an overrun.

**TCPI** is the efficiency required on remaining work:

- To hit BAC: (BAC - EV) / (BAC - AC)
- To hit a new EAC: (BAC - EV) / (EAC - AC)

TCPI well above recent CPI means the target is unrealistic. Rules of thumb vary, but a gap of more than about 0.1 deserves a hard conversation. If AC already exceeds BAC, the BAC form is meaningless: the budget is gone.

```js run
const bac = 1000, ev = 400, ac = 500, cpi = ev / ac;
console.log("typical", (bac / cpi).toFixed(0));
console.log("atypical", ac + bac - ev);
console.log("TCPI to BAC", ((bac - ev) / (bac - ac)).toFixed(2));
```

Spending 25% too much per unit so far implies 1,250 if it continues. A one-off gives 1,100. Reaching 1,000 needs 1.20 efficiency against 0.80 so far: not credible without a change.

## Exercise: full forecast

BAC 1000, PV 450, EV 400, AC 500.

```js exercise id=eac
const bac = 1000, pv = 450, ev = 400, ac = 500;
// TODO print: typical EAC, atypical EAC, both-index EAC (2 decimals), ETC and VAC from typical,
// TCPI to BAC, TCPI to typical EAC (2 decimals)
```
```text expect id=eac
typical 1250.00
atypical 1100.00
both 1343.75
ETC 750.00
VAC -250.00
TCPI BAC 1.20
TCPI EAC 0.80
```
```js solution id=eac
const bac = 1000, pv = 450, ev = 400, ac = 500;
const cpi = ev / ac, spi = ev / pv;
const typ = bac / cpi;
console.log("typical " + typ.toFixed(2));
console.log("atypical " + (ac + bac - ev).toFixed(2));
console.log("both " + (ac + (bac - ev) / (cpi * spi)).toFixed(2));
console.log("ETC " + (typ - ac).toFixed(2));
console.log("VAC " + (bac - typ).toFixed(2));
console.log("TCPI BAC " + ((bac - ev) / (bac - ac)).toFixed(2));
console.log("TCPI EAC " + ((bac - ev) / (typ - ac)).toFixed(2));
```

## Exercise: pick the formula

```js exercise id=pick
function pick(story) {
  // "flawed" -> "bottom-up"; "one-off" -> "AC+BAC-EV"; "continues" -> "BAC/CPI"; "both" -> "CPI*SPI"
  return "";
}
["one-off", "continues", "flawed", "both"].forEach(s => console.log(pick(s)));
```
```text expect id=pick
AC+BAC-EV
BAC/CPI
bottom-up
CPI*SPI
```
```js solution id=pick
function pick(story) {
  return { flawed: "bottom-up", "one-off": "AC+BAC-EV", continues: "BAC/CPI", both: "CPI*SPI" }[story];
}
["one-off", "continues", "flawed", "both"].forEach(s => console.log(pick(s)));
```

## Interview check

**Q: Explain TCPI 1.3 to a sponsor.**
> We must get 1.30 of work per dollar from now on. If we have run at 0.90, the budget is not achievable without reducing scope or adding funds.

**Q: Why might BAC / CPI be too optimistic?**
> It ignores schedule pressure, and costs like overtime or late rework may yet rise. Add the CPI × SPI view as a range.

**Q: What is your first move with a negative VAC?**
> Validate the data, find the driver, then bring options to the sponsor. I would not just report a number.

**Q: AC exceeds BAC and work remains. Now what?**
> TCPI to BAC is meaningless. Re-estimate, set a new EAC, and take it through governance.

**Q: Does a new baseline erase the overrun?**
> It resets measurement, not history. Be open about it, and keep the original for lessons.
