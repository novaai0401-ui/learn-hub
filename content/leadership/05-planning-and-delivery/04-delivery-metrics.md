---
title: Delivery metrics - DORA, cycle time and their misuse
description: The DORA software delivery metrics, how to compute them from deploy data, cycle time breakdowns, and how metrics get gamed.
minutes: 15
objectives:
  - Define the DORA throughput and stability metrics and compute them from a deploy log
  - Break cycle time into stages to find the bottleneck
  - Explain Goodhart's law and the healthy ways to use team metrics
---

## The DORA metrics

DORA (DevOps Research and Assessment, now part of Google Cloud; *Accelerate*, Forsgren, Humble and Kim, 2018) found a small set of software delivery metrics that predict organizational performance. The original "four keys" were deployment frequency, lead time, change fail rate and time to restore (MTTR). The set has changed since: MTTR was renamed **failed deployment recovery time** in 2023, and the 2024 report added a fifth metric, **deployment rework rate**, and regrouped all five as *throughput* and *instability*. dora.dev (2025) lists:

| Metric | Group (2024+) | Definition |
|---|---|---|
| **Change lead time** | throughput | time from commit to running in production |
| **Deployment frequency** | throughput | how often you deploy to production |
| **Failed deployment recovery time** | throughput | time to recover from a failed deployment that needs immediate intervention (formerly MTTR) |
| **Change fail rate** | instability | share of deployments that need immediate intervention (rollback, hotfix) |
| **Deployment rework rate** | instability | share of deployments that are unplanned and made because of a production incident |

Note the regrouping: recovery time is now counted with throughput, not stability. Older material (and many interviewers) still say "four keys, two speed and two stability"; name both framings. (The 2021 report also called reliability a "fifth metric"; DORA now treats reliability as operational performance, not delivery performance.) A key DORA finding is that **speed and stability are not a trade-off**: top performers do well on both.

## Computing them

```js run
// deploy log for one service over 4 weeks (days since start, lead time in hours)
const deploys = [
  { day: 1, leadH: 20, failed: false },
  { day: 2, leadH: 30, failed: true, recoverMin: 45 },
  { day: 4, leadH: 18, failed: false },
  { day: 8, leadH: 50, failed: false },
  { day: 9, leadH: 12, failed: false },
  { day: 15, leadH: 26, failed: true, recoverMin: 180 },
  { day: 16, leadH: 8, failed: false },
  { day: 22, leadH: 16, failed: false },
];
const weeks = 4;
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const failed = deploys.filter(d => d.failed);
console.log({
  deploysPerWeek: deploys.length / weeks,
  medianLeadTimeH: median(deploys.map(d => d.leadH)),
  changeFailRatePct: Math.round((failed.length / deploys.length) * 100),
  medianRecoveryMin: median(failed.map(d => d.recoverMin)),
});
```

Use **medians** (or percentiles), not means: one week-long PR would dominate a mean lead time.

## Cycle time breakdown

Lead time hides where the waiting happens. Break PR cycle time into stages:

```text
first commit -> PR opened -> first review -> approved -> merged -> deployed
   coding        pickup        review         merge      deploy
```

In most teams the biggest stage is **waiting** (pickup and review), not coding. That points to review habits and PR size, not to "developers should code faster".

## Misuse: Goodhart's law

"When a measure becomes a target, it ceases to be a good measure" (Marilyn Strathern's phrasing of Goodhart's law). Classic failures:

- Targeting **deployment frequency** leads to splitting deploys artificially.
- Targeting **change fail rate** leads to under-reporting incidents.
- Targeting **velocity/story points** leads to point inflation.
- **Individual** metrics (lines of code, PR count, commits) destroy collaboration: pairing and reviewing look like low output.

Healthy use: team-level, trend over time, used by the team to find its own bottlenecks, combined with qualitative signals (developer experience surveys; the SPACE framework adds satisfaction, collaboration and efficiency dimensions), and **never** for individual performance ranking.

## Exercise: four keys

Write `fourKeys(deploys, weeks)` returning the object below. Rates and frequencies are rounded to one decimal place (as numbers); medians use the even-count average rule; `medianRecoveryMin` is `null` if nothing failed.

```js exercise id=four-keys
function fourKeys(deploys, weeks) {
  // TODO
  return {};
}
console.log(fourKeys([
  { leadH: 10, failed: false },
  { leadH: 40, failed: true, recoverMin: 30 },
  { leadH: 6, failed: false },
  { leadH: 22, failed: true, recoverMin: 90 },
  { leadH: 14, failed: false },
  { leadH: 9, failed: false },
  { leadH: 31, failed: false },
], 2));
console.log(fourKeys([{ leadH: 5, failed: false }], 1).medianRecoveryMin);
```

```text expect id=four-keys
{
  "deploysPerWeek": 3.5,
  "medianLeadTimeH": 14,
  "changeFailRatePct": 28.6,
  "medianRecoveryMin": 60
}
null
```

```js solution id=four-keys
function fourKeys(deploys, weeks) {
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const r1 = x => Math.round(x * 10) / 10;
  const failed = deploys.filter(d => d.failed);
  return {
    deploysPerWeek: r1(deploys.length / weeks),
    medianLeadTimeH: median(deploys.map(d => d.leadH)),
    changeFailRatePct: r1((failed.length / deploys.length) * 100),
    medianRecoveryMin: failed.length ? median(failed.map(d => d.recoverMin)) : null,
  };
}
console.log(fourKeys([
  { leadH: 10, failed: false },
  { leadH: 40, failed: true, recoverMin: 30 },
  { leadH: 6, failed: false },
  { leadH: 22, failed: true, recoverMin: 90 },
  { leadH: 14, failed: false },
  { leadH: 9, failed: false },
  { leadH: 31, failed: false },
], 2));
console.log(fourKeys([{ leadH: 5, failed: false }], 1).medianRecoveryMin);
```

## Interview check

**Q: Name the DORA metrics.**
> Since the 2024 report there are five: change lead time, deployment frequency and failed deployment recovery time (throughput); change fail rate and deployment rework rate (instability). The classic "four keys" are the first four, with recovery time originally called MTTR and counted as stability.

**Q: Is there a trade-off between speed and stability?**
> DORA's research says no: high performers deploy more often with lower failure rates and faster recovery, because small, frequent changes are easier to test, review and roll back.

**Q: How would you use metrics to improve a team?**
> At team level, as trends, chosen with the team, to find bottlenecks (for example review wait time dominating cycle time), combined with developer experience feedback. Never as individual targets.

**Q: What is Goodhart's law? Give an engineering example.**
> When a measure becomes a target it stops being a good measure. Rewarding PR count produces many tiny meaningless PRs; targeting change fail rate makes teams stop declaring incidents.

**Q: Why medians for lead time?**
> Lead time distributions are skewed by outliers (a PR open for weeks); medians and percentiles describe the typical case and the tail separately, while a mean is dominated by a few outliers.
