---
title: Monte Carlo forecasting
description: Sampling historic throughput to answer "when" and "how many" with probabilities.
minutes: 13
objectives:
  - Explain Monte Carlo forecasting
  - Implement a seeded simulation
  - Report percentiles
---

## Explain it like I'm 10

Monte Carlo forecasting uses the team's past results to run thousands of pretend futures, then reports how likely each finish date is. Instead of one guess, you get odds, like "85% chance by March 10".

Think of rolling dice. You cannot know one roll, but roll 1,000 times and you learn how often each total appears.

Tiny example: last weeks the team finished 3, 5, 4, 2 and 6 items. To finish 20 items, the computer randomly picks past weeks again and again. In 85 of 100 runs it finishes within 6 weeks, so you say "85% confident in 6 weeks".

Words to know:
- **Monte Carlo simulation**: repeating random trials to see likely outcomes.
- **Throughput**: items finished per week.
- **Percentile**: the value below which a given share of results fall.
- **Probabilistic forecast**: an answer with a confidence level, not a single date.

Where the picture stops working: it assumes the future looks like the past; big changes in team or work break that.

## The idea

Rather than estimate, resample your history. Take past throughput per week. To answer "when will 30 items finish?", repeatedly draw a random past week until 30 are done, and record the weeks. After thousands of trials, the percentiles give a probabilistic date: "85% chance by week X". This assumes the future resembles the past, the system is stable, and that items do not split much further; if refinement typically turns one item into two, scale the target accordingly.

```js run
function rng(seed) { return () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; }
const history = [3, 5, 2, 6, 4, 0, 5, 4];
function trial(target, r) {
  let done = 0, weeks = 0;
  while (done < target) { done += history[Math.floor(r() * history.length)]; weeks++; }
  return weeks;
}
const r = rng(7), N = 2000;
const res = Array.from({ length: N }, () => trial(30, r)).sort((a, b) => a - b);
const p = q => res[Math.floor(q * (N - 1))];
const mean = history.reduce((a, b) => a + b) / history.length;
console.log(`mean rate ${mean}; naive ${Math.ceil(30 / mean)} weeks`);
console.log(`p50 ${p(0.5)} p85 ${p(0.85)} p95 ${p(0.95)}`);
```

Quote the 85th percentile for commitments; the 50th is a coin flip.

## Exercise: percentile

Print the 85th percentile with the same index rule for sorted results 1 to 20 (index floor(0.85×19) = 16, value 17).

```js exercise id=pct
const res = Array.from({ length: 20 }, (_, i) => i + 1);
console.log(0);
```

```text expect id=pct
17
```

```js solution id=pct
const res = Array.from({ length: 20 }, (_, i) => i + 1);
console.log(res[Math.floor(0.85 * (res.length - 1))]);
```

## Interview check

**Q: Why is the mean a poor forecast?**
> By construction half of outcomes land later, and it hides variance. Percentiles give stated confidence.

**Q: What are the assumptions?**
> A stable system, and items of comparable size distribution. A reorganisation invalidates the history.

**Q: How much history do you need?**
> Around 10 samples is a useful start; more if recent and representative. Old data from a different team or process misleads, so I prefer a recent window and re-run the forecast weekly.

**Q: Does it need estimates?**
> No. It uses item counts, so works with no points. Splitting and size variation still matter, so refine to a consistent size and keep the assumption explicit.

**Q: How do you present it to a stakeholder?**
> "85% likely by mid-March, 50% by late February", and update weekly as data arrives.
