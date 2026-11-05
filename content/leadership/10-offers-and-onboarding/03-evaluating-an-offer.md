---
title: Evaluating an offer and the role behind it
description: Looking past the number - equity mechanics, level and scope, team health signals, and a weighted scorecard for comparing offers.
minutes: 12
objectives:
  - Understand RSU and option basics enough to compare offers
  - Assess role scope and team health from what you learned in the loop
  - Compare offers with a weighted scorecard that reflects your priorities
---

## Explain it like I'm 10

A job offer is more than a salary. You should understand shares, the level you are hired at, what you will actually own, and whether the team is healthy.

**Picture it:** choosing between two summer camps. One gives more pocket money, but the other has the activities you love, kind leaders, and lets you lead a group. Writing down what matters and scoring each camp helps you compare fairly.

**Tiny example:** 4,000 shares vesting over four years with a one-year cliff. You get nothing for 12 months, then 1,000 shares at the one-year mark, then about 83 shares each month after. Leave at month 11 and you get zero.

**Words to know:**
- **Equity**: ownership in the company, as shares or options.
- **Vesting**: earning your shares over time.
- **Cliff**: the period before any shares vest.
- **RSU / option**: shares granted outright / the right to buy shares at a set price.
- **Level and scope**: your official seniority and what you would own.
- **Scorecard**: a weighted list of factors used to compare offers.

> General information, not financial advice. Equity taxation differs by country and grant type; check with a qualified advisor.

## Equity basics

| | RSUs | Stock options |
|---|---|---|
| What you get | shares, delivered as they vest | the right to buy shares at a fixed strike price |
| Value | share price x shares (always positive if the company has value) | (share price - strike) x shares; can be zero |
| Typical at | public and late-stage companies | early-stage startups |
| Watch for | vesting schedule, refresh grants | strike price, exercise window after leaving, dilution, preference stack |

Vesting is commonly four years with a one-year **cliff** (nothing until month 12, then monthly or quarterly), though some companies front-load or back-load vesting. Ask for the schedule in writing. For private companies, the paper value of options can turn out to be worth nothing, so weigh it accordingly.

## The role behind the number

From the loop, you should be able to answer:

- **Scope:** how many teams, what decisions you own, IC vs manager balance.
- **Manager:** did you meet them; would you learn from them?
- **Team health:** incident handling, deploy frequency, on-call load, how they talked about each other.
- **Product:** is it growing; is engineering respected by product?
- **Growth:** is there a path to staff/principal or EM, and examples of people who took it?

## Scorecard

```js run
const weights = { comp: 0.3, scope: 0.25, manager: 0.2, growth: 0.15, wlb: 0.1 };
const offers = {
  "BigCo": { comp: 5, scope: 3, manager: 3, growth: 3, wlb: 4 },
  "ScaleUp": { comp: 4, scope: 5, manager: 4, growth: 5, wlb: 3 },
};
for (const [name, s] of Object.entries(offers)) {
  const total = Object.entries(weights).reduce((t, [k, w]) => t + w * s[k], 0);
  console.log(`${name}: ${total.toFixed(2)}`);
}
```

Same tool as the architecture decision matrix in module 04, and the same caveat: weights are yours, and set them **before** scoring.

## Exercise: vesting schedule

Write `vested(totalShares, months, cliffMonths, vestMonths)` returning shares vested after `months`, assuming nothing vests before the cliff, then linear monthly vesting (the cliff month releases everything accrued so far), capped at `totalShares`. Round down to whole shares.

```js exercise id=vesting
function vested(totalShares, months, cliffMonths, vestMonths) {
  // TODO
  return 0;
}
console.log(vested(4800, 11, 12, 48));
console.log(vested(4800, 12, 12, 48));
console.log(vested(4800, 30, 12, 48));
console.log(vested(4800, 60, 12, 48));
console.log(vested(1000, 7, 6, 36));
```

```text expect id=vesting
0
1200
3000
4800
194
```

```js solution id=vesting
function vested(totalShares, months, cliffMonths, vestMonths) {
  if (months < cliffMonths) return 0;
  return Math.floor(Math.min(totalShares, (totalShares * months) / vestMonths));
}
console.log(vested(4800, 11, 12, 48));
console.log(vested(4800, 12, 12, 48));
console.log(vested(4800, 30, 12, 48));
console.log(vested(4800, 60, 12, 48));
console.log(vested(1000, 7, 6, 36));
```

## Interview check

**Q: What is a vesting cliff?**
> A period (commonly one year) before which no equity vests; at the cliff, the accrued portion vests at once, then vesting continues monthly or quarterly.

**Q: RSUs vs options?**
> RSUs are shares granted outright as they vest, valuable as long as the share has value. Options are the right to buy at a strike price and are only worth the difference between share price and strike, which can be zero; they also need exercising, sometimes within a short window after leaving.

**Q: Beyond compensation, what do you evaluate in an offer?**
> Level and scope, the manager, team health (incident culture, delivery practices, on-call), product trajectory, growth paths and work-life balance.

**Q: Which signals from the loop suggest an unhealthy team?**
> Interviewers who blame other teams, no clear answer about the last incident or how decisions are made, very long lead times, heroic on-call stories, or a hiring manager who cannot describe what success looks like.

**Q: How do you compare two quite different offers?**
> Annualise total compensation over the same horizon, then use a weighted scorecard for non-financial factors with weights chosen before scoring, and sanity-check the result against your gut.
