---
title: DORA metrics
description: The five DORA metrics (deployment frequency, change lead time, failed deployment recovery time, change fail rate, deployment rework rate) - definitions, history, data sources, calculation and gaming.
minutes: 16
objectives:
  - Define each DORA metric precisely and say where the data comes from
  - Calculate the metrics from deployment and incident records
  - Discuss pitfalls, gaming and how to use the metrics with teams
---

## Explain it like I'm 10

DORA metrics are a small set of numbers showing how well a team delivers software, both how fast and how safely. This track uses five: how often you deploy, how long changes take to reach production, how fast you recover from a failed deployment, how often changes fail, and how often you must redo deployments.

Think of a bakery's report card: loaves sold per day, time from mixing to shelf, how quickly a burnt batch is replaced, how many batches had to be thrown away, and how many unplanned re-bakes happened. A great bakery is fast and careful.

Tiny example: in a month, 40 deploys; 4 caused failures, so change fail rate is 10 percent. Median commit-to-production time was 6 hours. Failed deployments were recovered in a median of 35 minutes. 3 deploys were unplanned fixes for earlier ones: rework rate 7.5 percent.

Where the picture stops working: if people are judged only on these numbers, they can game them, so use them for learning, not ranking.

Words to know:
- **Deployment frequency**: how often code goes to production.
- **Change lead time**: from commit to running in production.
- **Failed deployment recovery time**: how long to restore after a bad deploy.
- **Change fail rate**: share of deployments that cause failures.
- **Deployment rework rate**: share of deploys that are unplanned fixes.
- **Median**: the middle value when sorted.

## The metrics

| Metric | dora.dev group | Definition (dora.dev) |
|---|---|---|
| **Change lead time** | Throughput | Time for a change to go from committed to version control to running in production |
| **Deployment frequency** | Throughput | How often the application is deployed to production (or the time between deployments) |
| **Failed deployment recovery time** | Throughput | Time to recover from a deployment that fails and needs immediate intervention |
| **Change fail rate** | Instability | Share of deployments that need immediate intervention, typically a rollback or hotfix |
| **Deployment rework rate** | Instability | Share of deployments that are unplanned and happen because of an incident in production |

How the set changed, per dora.dev's metrics history: the original **four keys** grouped MTTR with change failure rate under stability. The **2023** report renamed and redefined MTTR as **failed deployment recovery time**, so it counts only recovery from failed deployments, not every outage. The **2024** report added a fifth metric, **deployment rework rate**, and regrouped the five: recovery time now sits under **throughput**, and change fail rate and rework rate form **instability**. In an interview, say "five metrics since 2024", name rework rate exactly, and know why recovery time moved: it measures how fast the team can push a fix through the pipeline.

Rework rate vs change fail rate: a deployment that is rolled back counts as a change failure; the hotfix deployment you ship *because of* a production incident is rework. A team with a low change fail rate but a high rework rate is fixing forward a lot.

DORA research (Accelerate, State of DevOps reports, dora.dev) shows these move together: high performers deploy more often **and** fail less. The metrics describe a **system** (service + team + pipeline), not individuals.

## Data sources

- Deployments: the CD system (Harness deployment records, Argo CD sync history, GitHub deployments API). Count **production** deployments per service.
- Lead time: commit timestamps from Git joined to the deployment that first contained them. Use the **median** (or p50/p90), never the mean, because a few old commits dominate the mean.
- Failures: incidents (PagerDuty, ServiceNow) linked to the deployment that caused them, rollbacks recorded by the pipeline, hotfix deployments.
- Harness SEI and similar tools calculate these; Google's Four Keys project was a reference implementation.

## Simulation: calculator

```js run
const H = 3600e3;
const deploys = [
  { id: "d1", at: 10 * H, commits: [2 * H, 5 * H], failed: false },
  { id: "d2", at: 30 * H, commits: [20 * H], failed: true, restoredAt: 31.5 * H },
  { id: "d3", at: 54 * H, commits: [40 * H, 50 * H, 52 * H], failed: false },
  { id: "d4", at: 80 * H, commits: [70 * H], failed: true, restoredAt: 84 * H },
  { id: "d5", at: 100 * H, commits: [99 * H], failed: false },
];
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const days = 100 / 24;
const leadTimes = deploys.flatMap(d => d.commits.map(c => (d.at - c) / H));
const failed = deploys.filter(d => d.failed);
console.log({
  deploysPerDay: +(deploys.length / days).toFixed(2),
  medianLeadTimeHours: median(leadTimes),
  changeFailureRate: `${(failed.length / deploys.length * 100).toFixed(0)}%`,
  medianRecoveryHours: median(failed.map(d => (d.restoredAt - d.at) / H)),
});
```

## Pitfalls and gaming

- **Splitting deploys** to raise frequency without shipping value; pair with lead time and outcome metrics.
- **Not recording failures**: CFR looks great if rollbacks are not linked to deploys. Make the pipeline record them automatically.
- **Mean vs median** for lead time and recovery.
- **Comparing teams** with different contexts (mobile app with store review vs web) or using metrics in performance reviews: Goodhart's law. Use them for a team's own trend and to find bottlenecks (e.g. lead time dominated by approval waits).
- Lead time definition: from **first commit** includes PR review time; from **merge** isolates the pipeline. State which you use.

Improving them: smaller batches, trunk-based development, automated tests, progressive delivery with automatic rollback (cuts recovery time), fewer manual approvals, feature flags (separate deploy from release).

## Exercise: DORA report

Implement `dora(deploys, periodDays)` returning `{ deploymentFrequency, leadTimeP50h, changeFailureRate, recoveryP50h, reworkRate }`, where `deploymentFrequency` is deploys per week rounded to 1 decimal, lead times are hours from each commit to its deploy (median), `changeFailureRate` and `reworkRate` are percentages rounded to integers (`reworkRate` = share of deploys with `unplanned: true`, meaning deployments made because of a production incident), and `recoveryP50h` is the median of `restoredAfterH` for failed deploys (`null` if none).

```js exercise id=dora
function dora(deploys, periodDays) {
  // TODO
  return {};
}
const deploys = [
  { leadTimesH: [4, 6], failed: false, unplanned: false },
  { leadTimesH: [30], failed: true, restoredAfterH: 2, unplanned: false },
  { leadTimesH: [1], failed: false, unplanned: true },
  { leadTimesH: [8, 12, 50], failed: false, unplanned: false },
  { leadTimesH: [3], failed: true, restoredAfterH: 0.5, unplanned: false },
  { leadTimesH: [2], failed: false, unplanned: true },
  { leadTimesH: [5], failed: true, restoredAfterH: 6, unplanned: false },
];
console.log(dora(deploys, 14));
console.log(dora([{ leadTimesH: [10], failed: false, unplanned: false }], 7));
```

```text expect id=dora
{
  "deploymentFrequency": 3.5,
  "leadTimeP50h": 5.5,
  "changeFailureRate": 43,
  "recoveryP50h": 2,
  "reworkRate": 29
}
{
  "deploymentFrequency": 1,
  "leadTimeP50h": 10,
  "changeFailureRate": 0,
  "recoveryP50h": null,
  "reworkRate": 0
}
```

```js solution id=dora
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function dora(deploys, periodDays) {
  const n = deploys.length;
  const failed = deploys.filter(d => d.failed);
  return {
    deploymentFrequency: Math.round((n / periodDays) * 7 * 10) / 10,
    leadTimeP50h: median(deploys.flatMap(d => d.leadTimesH)),
    changeFailureRate: Math.round((failed.length / n) * 100),
    recoveryP50h: median(failed.map(d => d.restoredAfterH)),
    reworkRate: Math.round((deploys.filter(d => d.unplanned).length / n) * 100),
  };
}
const deploys = [
  { leadTimesH: [4, 6], failed: false, unplanned: false },
  { leadTimesH: [30], failed: true, restoredAfterH: 2, unplanned: false },
  { leadTimesH: [1], failed: false, unplanned: true },
  { leadTimesH: [8, 12, 50], failed: false, unplanned: false },
  { leadTimesH: [3], failed: true, restoredAfterH: 0.5, unplanned: false },
  { leadTimesH: [2], failed: false, unplanned: true },
  { leadTimesH: [5], failed: true, restoredAfterH: 6, unplanned: false },
];
console.log(dora(deploys, 14));
console.log(dora([{ leadTimesH: [10], failed: false, unplanned: false }], 7));
```

## Interview check

**Q: Name the DORA metrics and what each measures.**
> Five since the 2024 report. Throughput: change lead time, deployment frequency and failed deployment recovery time. Instability: change fail rate and deployment rework rate (unplanned deployments made because of a production incident). The 2023 report replaced MTTR with failed deployment recovery time, and 2024 added rework rate and moved recovery time into throughput.

**Q: How do you measure change failure rate reliably?**
> Link each production deployment to outcomes automatically: rollbacks and hotfix deploys recorded by the pipeline and incidents tagged with the causing deployment. Divide failed deployments by total production deployments.

**Q: Why median lead time?**
> Lead time distributions are skewed; a few long-lived commits inflate the mean. The median (plus p90) reflects typical experience and outliers separately.

**Q: Leadership wants to rank teams by deployment frequency. Your response?**
> The metrics measure systems with different constraints and are easy to game when used as targets. Use them for each team's trend and bottleneck analysis, together with outcome and reliability metrics.

**Q: Which practices most reduce failed deployment recovery time?**
> Automated rollback driven by verification (canary analysis, CV), feature-flag kill switches, small changes that are easy to diagnose, and good observability with deploy markers.
