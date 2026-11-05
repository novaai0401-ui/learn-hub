---
title: EMV, decision trees and simulation
description: Expected monetary value, decision trees, sizing contingency, sensitivity analysis and Monte Carlo.
minutes: 14
objectives:
  - Compute EMV and reason about a decision tree
  - Size contingency from risks
  - Interpret a simulation percentile
---

## Explain it like I'm 10

Quantitative risk analysis uses numbers to measure risk effects. Expected monetary value multiplies probability by impact. Decision trees compare choices with risks, and simulations show many possible outcomes.

Think of a game where a coin flip wins you 10 dollars on heads and nothing on tails. On average, each flip is worth 5 dollars. That average is expected value.

Tiny example: a 20% chance of losing 5,000 has an expected value of minus 1,000. A 10% chance of gaining 2,000 adds plus 200. Together the expected value is minus 800, so a contingency of about 800 covers them on average.

Words to know:
- **Expected monetary value (EMV)**: probability times impact.
- **Decision tree**: a diagram of choices and chance events with their values.
- **Monte Carlo simulation**: running many random trials to see likely results.
- **Sensitivity analysis**: finding which risks affect the result most.
- **Tornado diagram**: a chart showing sensitivity, longest bars first.

## Expected monetary value

**EMV** = probability × impact, with threats negative and opportunities positive. Summing EMVs gives a defensible first figure for contingency. EMV describes a long-run average. Any single risk will cost either zero or its full impact, so a catastrophic risk with a low EMV still needs a response.

## Decision trees

Squares are decisions and circles are chance events. Work **right to left**: at each chance node compute the EMV, subtract the upfront cost, and take the best branch at the decision.

Example: Build costs 120; 60% high demand pays 300, 40% low pays 100. Buy costs 60; high pays 200, low pays 120.

- Build: .6 × 300 + .4 × 100 - 120 = 100
- Buy: .6 × 200 + .4 × 120 - 60 = 108

Choose Buy. Note that if decision-makers are risk-averse, a lower variance can matter on its own.

## Simulation and sensitivity

**Monte Carlo** runs the model thousands of times, sampling from duration or cost ranges. It yields a distribution. You say "80% chance of finishing by X", the **P80**, not one date. It captures merge bias, which CPM misses. A **tornado diagram** ranks which inputs sway the result most, so you know where to focus.

```js run
// Small seeded simulation: sum of three triangular task durations.
let s = 12345;
const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
const tri = (a, m, b) => {
  const u = rnd(), c = (m - a) / (b - a);
  return u < c ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m));
};
const runs = [];
for (let i = 0; i < 2000; i++) runs.push(tri(2, 4, 12) + tri(3, 5, 7) + tri(4, 8, 10));
runs.sort((a, b) => a - b);
const pct = q => runs[Math.floor(q * runs.length)].toFixed(1);
console.log(`Sum of likely values: ${4 + 5 + 8}`);
console.log(`P50 ${pct(.5)}, P80 ${pct(.8)}, P95 ${pct(.95)}`);
```

Note that even P50 lands above the sum of likely values, because the first task has a long tail. This is the argument against a single-point plan, and it simplifies by treating tasks as independent.

## Exercise: contingency

```js exercise id=emv
const r = [[.3, -50000], [.1, -200000], [.5, -10000], [.2, 40000]];
// TODO print threat EMV, opportunity EMV, net, as whole numbers
```
```text expect id=emv
threats -40000
opportunities 8000
net -32000
```
```js solution id=emv
const r = [[.3, -50000], [.1, -200000], [.5, -10000], [.2, 40000]];
const e = r.map(([p, i]) => Math.round(p * i));
const t = e.filter(x => x < 0).reduce((a, b) => a + b, 0), o = e.filter(x => x > 0).reduce((a, b) => a + b, 0);
console.log("threats " + t);
console.log("opportunities " + o);
console.log("net " + (t + o));
```

## Exercise: decision tree

Options as above, plus a test option costing 90: 60% high pays 260, 40% low pays 170. Print each value to 1 decimal, then the choice.

```js exercise id=tree
const opts = { Build: [120, 300, 100], Buy: [60, 200, 120], Test: [90, 260, 170] };
const pHigh = .6;
// TODO
```
```text expect id=tree
Build 100.0
Buy 108.0
Test 134.0
choose Test
```
```js solution id=tree
const opts = { Build: [120, 300, 100], Buy: [60, 200, 120], Test: [90, 260, 170] };
const pHigh = .6;
let best = "", top = -Infinity;
for (const [k, [c, h, l]] of Object.entries(opts)) {
  const v = pHigh * h + (1 - pHigh) * l - c;
  console.log(`${k} ${v.toFixed(1)}`);
  if (v > top) { top = v; best = k; }
}
console.log("choose " + best);
```

## Interview check

**Q: Risk has 1% chance of a 10M loss. EMV is 100k. Is 100k enough?**
> For a portfolio maybe. For one project it is misleading: treat it by mitigation or transfer, as it could end the business case.

**Q: Why report P80 over one date?**
> It states confidence. Sponsors can choose how much risk to buy.

**Q: Walk me through a decision tree.**
> Lay out decisions and chances, then calculate back from the outcomes. Net off costs, and pick the highest EMV, subject to appetite.

**Q: What does a tornado tell you?**
> Which uncertainty moves the result most, so analysis and mitigation go there first.

**Q: Qualitative or quantitative first?**
> Qualitative for all, quantitative only for the top risks. Simulation has a cost.
