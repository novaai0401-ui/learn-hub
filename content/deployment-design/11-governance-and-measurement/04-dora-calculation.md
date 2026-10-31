---
title: Calculating DORA metrics
description: A full calculation from deployment records, plus how to interpret results without gaming.
minutes: 11
objectives:
  - Compute all five metrics
  - Pick median over mean
  - Interpret the trade-offs between metrics
---

Definitions and history are in the CI/CD track (`11-supply-chain-and-metrics/03-dora-metrics`): deployment frequency, change lead time, failed deployment recovery time, change fail rate, and deployment rework rate. DORA groups them as **throughput** (change lead time, deployment frequency, failed deployment recovery time) and **instability** (change fail rate, rework rate). Note that recovery time sits under throughput. The 2025 DORA report moved from four performance clusters towards team archetypes, so avoid quoting "elite" thresholds as current.

Interpretation: throughput and instability generally go together in the right direction. If frequency rises while rework climbs, you are shipping faster but fixing in production. Do not rank teams against each other, and do not make these individual targets; Goodhart's law applies. Compare a team to itself over time. Compare by service type, since a firmware team differs from a web team.

```js run
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
console.log(median([1, 2, 100]), (1 + 2 + 100) / 3);
```

## Exercise: DORA report

```js exercise id=dora
// d: { leadH, failed, recoveryH?, unplanned }. Return
// "freq=X/day lead=Y cfr=Z% recovery=R rework=W%"
// lead is median, recovery is median over failed deploys, % are rounded.
function report(d, days) {
  return ""; // TODO
}
const ds = [
  { leadH: 2, failed: false, unplanned: false },
  { leadH: 4, failed: true, recoveryH: 1, unplanned: false },
  { leadH: 30, failed: false, unplanned: true },
  { leadH: 6, failed: false, unplanned: false },
];
console.log(report(ds, 8));
```

```text expect id=dora
freq=0.5/day lead=5 cfr=25% recovery=1 rework=25%
```

```js solution id=dora
const median = a => {
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
function report(d, days) {
  const failed = d.filter(x => x.failed);
  const pct = n => Math.round(n / d.length * 100);
  return `freq=${d.length / days}/day lead=${median(d.map(x => x.leadH))} cfr=${pct(failed.length)}% ` +
    `recovery=${median(failed.map(x => x.recoveryH))} rework=${pct(d.filter(x => x.unplanned).length)}%`;
}
const ds = [
  { leadH: 2, failed: false, unplanned: false },
  { leadH: 4, failed: true, recoveryH: 1, unplanned: false },
  { leadH: 30, failed: false, unplanned: true },
  { leadH: 6, failed: false, unplanned: false },
];
console.log(report(ds, 8));
```

## Exercise: read the trend

```js exercise id=trend
// Throughput improved if after.freq > before.freq. Stability held if neither cfr nor rework rose.
// Return "healthy", "shipping-faster-fixing-in-prod", "safer-but-slower" or "stuck".
function read(before, after) {
  return ""; // TODO
}
const a = { freq: 1, cfr: 10, rework: 5 };
console.log(read(a, { freq: 2, cfr: 8, rework: 5 }));
console.log(read(a, { freq: 2, cfr: 10, rework: 9 }));
console.log(read(a, { freq: 1, cfr: 5, rework: 5 }));
console.log(read(a, { freq: 1, cfr: 15, rework: 5 }));
```

```text expect id=trend
healthy
shipping-faster-fixing-in-prod
safer-but-slower
stuck
```

```js solution id=trend
function read(before, after) {
  const fast = after.freq > before.freq;
  const stable = after.cfr <= before.cfr && after.rework <= before.rework;
  if (fast) return stable ? "healthy" : "shipping-faster-fixing-in-prod";
  return stable ? "safer-but-slower" : "stuck";
}
const a = { freq: 1, cfr: 10, rework: 5 };
console.log(read(a, { freq: 2, cfr: 8, rework: 5 }));
console.log(read(a, { freq: 2, cfr: 10, rework: 9 }));
console.log(read(a, { freq: 1, cfr: 5, rework: 5 }));
console.log(read(a, { freq: 1, cfr: 15, rework: 5 }));
```

## Interview check

**Q: How would you start measuring DORA?**
> Pull deployments from the CD system, commits from Git, and failures from incidents, per service. Automate it; don't survey.

**Q: Why median lead time?**
> A few old commits distort the mean.

**Q: Change fail rate fell to 0 after people stopped reporting. What's wrong?**
> The metric was gamed by being a target. Derive it from rollbacks, hotfixes and incidents.

**Q: Rework rate vs change fail rate?**
> Fail rate counts deployments needing intervention; rework counts unplanned deployments made because of a production incident.

**Q: Frequency improved and stability dropped. Your read?**
> Automation outpaced safety: inspect batch size, test quality and rollout gates before pushing further. DORA's 2025 report noted a similar pattern with AI adoption.
