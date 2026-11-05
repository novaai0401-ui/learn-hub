---
title: Quality metrics
description: DORA, escaped defects, defect density, and what not to measure.
minutes: 10
objectives:
  - Choose outcome metrics
  - Avoid vanity metrics
---

## Explain it like I'm 10

Quality metrics are numbers that show how well a team is delivering good software. The useful ones measure outcomes, like how often bugs reach users, not activity, like how many tests were written. DORA metrics are a well-known set about speed and stability.

It is like judging a football team. Counting how many practice drills they did is activity. Counting goals scored and let in is outcome. Only the second tells you if they are any good.

Tiny example: 6 bugs were found by users last month in 30,000 lines of code, a defect density of 0.2 per 1,000 lines. Escaped defects, the ones found by users, fell from 10 to 6. Counting tests written would reward writing useless tests.

Words to know:
- Metric: a number that measures something.
- Outcome: the real result for users.
- Activity: effort spent, not results.
- DORA metrics: classically deployment frequency, lead time, change failure rate and failed deployment recovery time, now joined by rework rate.
- Escaped defect: a bug found after release.
- Defect density: bugs per amount of code.

## Outcome over activity

| Good | Why |
|---|---|
| Change failure rate (DORA) | Do deployments cause trouble? |
| Failed deployment recovery time | How fast we recover |
| Deployment frequency, lead time | Delivery capability |
| Escaped defects, by severity | What tests missed |
| Defect removal efficiency | Found before release ÷ all found |
| Test suite duration, p95 | Feedback speed |
| Flake rate | Signal quality |
| Rework rate (DORA, newest) | Unplanned deployments caused by production incidents |
| MTTD | How quickly we detect |

Weak measures: number of test cases, bugs filed per tester, raw coverage, pass rate (nearly always high). Any individual metric used for appraisal gets gamed.

Pair metrics, so one cannot be gamed alone: speed with stability. DORA research reports that the two improve together, rather than trading off.

```typescript run
const found = { dev: 40, qa: 30, prod: 10 };
const total = found.dev + found.qa + found.prod;
console.log("DRE", ((found.dev + found.qa) / total * 100).toFixed(1) + "%");
const deploys = 50, failed = 4;
console.log("change failure rate", (failed / deploys * 100).toFixed(1) + "%");
```

## Exercise: defect density

Print defects per KLOC to two places, highest first.

```typescript exercise id=dens
const mods = [{ n: "a", d: 5, loc: 2000 }, { n: "b", d: 2, loc: 400 }];
console.log("TODO");
```

```text expect id=dens
b 5.00
a 2.50
```

```typescript solution id=dens
const mods = [{ n: "a", d: 5, loc: 2000 }, { n: "b", d: 2, loc: 400 }];
const rows = mods.map((m) => ({ n: m.n, v: m.d / (m.loc / 1000) })).sort((x, y) => y.v - x.v);
console.log(rows.map((r) => `${r.n} ${r.v.toFixed(2)}`).join("\n"));
```

## Interview check

**Q: Which metrics show test effectiveness?**
> Escaped defects, change failure rate, and defect removal efficiency; supported by mutation score on critical code.

**Q: What are the DORA metrics?**
> Classically four: deployment frequency, lead time for changes, change failure rate, and failed deployment recovery time. DORA now also reports a fifth, rework rate.

**Q: Why not count test cases?**
> More tests can mean more waste. It measures activity.

**Q: Can defect counts mislead?**
> Yes, they depend on reporting. Weight by severity and track trends.

**Q: How do you prevent gaming?**
> Use paired team-level measures, not individual targets.
