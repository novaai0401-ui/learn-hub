---
title: Quality metrics
description: DORA, escaped defects, defect density, and what not to measure.
minutes: 10
objectives:
  - Choose outcome metrics
  - Avoid vanity metrics
---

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
