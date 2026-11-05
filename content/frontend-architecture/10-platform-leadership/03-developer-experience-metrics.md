---
title: Developer experience metrics
description: Measuring a front-end platform with DORA, SPACE and DevEx, the front-end specific signals (CI duration, flake rate, dev-server start and HMR latency, PR cycle time), computing them from event logs, and avoiding metric gaming.
minutes: 14
objectives:
  - Compute the four DORA metrics from deployment and incident data
  - Choose front-end DX signals and targets, combining system data with surveys
  - Use metrics to justify platform investments without turning them into targets that get gamed
---

## Explain it like I'm 10

Developer experience is how easy and pleasant it is for engineers to do their work. Platform teams measure it, so they know which slow or annoying things to fix first.

**Picture it:** a school measuring how long pupils queue for lunch, how often the printer jams, and how pupils feel about it. Those numbers show where to spend money. But if teachers are rewarded only for "short queues", they might close the queue early, which games the number.

**Tiny example:** a platform team adds a remote build cache, and the slow end of CI (p90) drops from 24 minutes to 9. With 120 engineers each opening 6 pull requests a week and saving 15 minutes on each, that is 180 engineer-hours a week. Numbers like that get a platform project funded. The team also tracks the flake rate: the share of passing runs that only passed after a retry.

**Words to know:**
- **Developer experience (DevEx)**: how smooth engineering work feels and flows.
- **DORA**: four delivery metrics, like deploy frequency.
- **SPACE**: a framework covering Satisfaction, Performance, Activity, Communication and Efficiency.
- **CI duration**: how long automated checks take.
- **Flake rate**: share of runs failing without a real bug.
- **HMR latency**: time for a code change to appear in the browser.
- **PR cycle time**: from opening a pull request to merging.
- **Metric gaming**: improving the number without improving reality.

## Frameworks

- **DORA** (DevOps Research and Assessment): **deployment frequency**, **lead time for changes** (commit to production), **change failure rate** (share of deployments causing a failure that needs remediation) and **time to restore service** (renamed **failed deployment recovery time** in recent DORA reports). They measure delivery throughput and stability together; improving one at the expense of the other shows up.
- **SPACE** (Forsgren et al., 2021): Satisfaction and well-being, Performance, Activity, Communication and collaboration, Efficiency and flow. A reminder that no single number captures productivity; mix perceptual (survey) and system data.
- **DevEx** (Noda, Storey, Forsgren, Greiler, 2023): three dimensions, **feedback loops**, **cognitive load** and **flow state**.

## Front-end specific signals

| Signal | Why it matters | Typical target |
|---|---|---|
| Dev server cold start, HMR update latency | feedback loop dozens of times an hour | under a few seconds start; HMR well under 1 s |
| CI duration for a typical PR (p50, p90) | waiting time, context switching | p90 under 10 to 15 min |
| Flake rate (tests passing only on retry) | trust in CI | under 1 percent of runs |
| PR cycle time (open to merge), review wait | flow | under 1 day median |
| Main branch red time | team-wide blockage | near zero |
| Time to first commit for a new engineer | onboarding, cognitive load | days, not weeks |
| Design system version lag, % of UI on DS | consistency, upgrade cost | |
| Survey: "I can ship a change confidently" | perception | trend upward quarterly |

The platform team's product is the developer workflow; treat these like product metrics with owners, baselines, targets and a quarterly review.

```js run
// DORA metrics from a deployment log (times in hours since an arbitrary epoch).
const deploys = [
  { id: 1, at: 10, commits: [2, 5], failed: false },
  { id: 2, at: 34, commits: [20, 30], failed: true, restoredAt: 36 },
  { id: 3, at: 50, commits: [40], failed: false },
  { id: 4, at: 80, commits: [60, 70, 75], failed: false },
  { id: 5, at: 130, commits: [100], failed: true, restoredAt: 131.5 },
  { id: 6, at: 160, commits: [150, 155], failed: false },
];
const days = (deploys.at(-1).at - deploys[0].at) / 24;
const median = xs => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const leadTimes = deploys.flatMap(d => d.commits.map(c => d.at - c));
const failures = deploys.filter(d => d.failed);
console.log(`deployment frequency: ${(deploys.length / days).toFixed(2)} per day`);
console.log(`lead time for changes (median): ${median(leadTimes)} h`);
console.log(`change failure rate: ${((failures.length / deploys.length) * 100).toFixed(1)}%`);
console.log(`time to restore (median): ${median(failures.map(d => d.restoredAt - d.at))} h`);
```

```js exercise id=dx
// Implement ciReport(runs): runs are { pr, minutes, passed, retried } (retried = passed only after a retry).
// Return { p50, p90, flakeRate } where p50/p90 use nearest rank over minutes, and flakeRate is the percentage
// (one decimal, as a string) of passed runs that needed a retry.
function ciReport(runs) {
  // TODO
  return { p50: 0, p90: 0, flakeRate: "0.0" };
}
const runs = [
  { pr: 1, minutes: 8, passed: true }, { pr: 2, minutes: 12, passed: true, retried: true },
  { pr: 3, minutes: 9, passed: true }, { pr: 4, minutes: 30, passed: false },
  { pr: 5, minutes: 11, passed: true }, { pr: 6, minutes: 7, passed: true },
  { pr: 7, minutes: 14, passed: true, retried: true }, { pr: 8, minutes: 10, passed: true },
  { pr: 9, minutes: 22, passed: true }, { pr: 10, minutes: 9, passed: true },
];
console.log(ciReport(runs));
```

```text expect id=dx
{
  "p50": 10,
  "p90": 22,
  "flakeRate": "22.2"
}
```

```js solution id=dx
function ciReport(runs) {
  const s = runs.map(r => r.minutes).sort((a, b) => a - b);
  const rank = p => s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)];
  const passed = runs.filter(r => r.passed);
  const flaky = passed.filter(r => r.retried).length;
  return { p50: rank(50), p90: rank(90), flakeRate: ((flaky / passed.length) * 100).toFixed(1) };
}
const runs = [
  { pr: 1, minutes: 8, passed: true }, { pr: 2, minutes: 12, passed: true, retried: true },
  { pr: 3, minutes: 9, passed: true }, { pr: 4, minutes: 30, passed: false },
  { pr: 5, minutes: 11, passed: true }, { pr: 6, minutes: 7, passed: true },
  { pr: 7, minutes: 14, passed: true, retried: true }, { pr: 8, minutes: 10, passed: true },
  { pr: 9, minutes: 22, passed: true }, { pr: 10, minutes: 9, passed: true },
];
console.log(ciReport(runs));
```

## Using metrics well

- **Goodhart's law**: when a measure becomes a target, it stops being a good measure. Deployment frequency targets produce empty deploys; coverage targets produce assertion-free tests. Use metrics to find bottlenecks and to verify improvements, not to rank teams or individuals.
- **Pair system data with surveys**: a short quarterly DX survey catches problems logs cannot (confusing docs, unclear ownership, cognitive load from too many tools).
- **Tie investments to outcomes**: "remote caching cut p90 CI from 24 to 9 minutes; 120 engineers x 6 PRs/week x 15 min saved = 180 engineer-hours/week" is how a platform roadmap gets funded.
- **Segment**: averages hide the team whose CI takes 40 minutes.

## Interview check

**Q: What are the DORA metrics?**
> Deployment frequency, lead time for changes, change failure rate, and time to restore service (failed deployment recovery time). Two measure throughput and two measure stability; high performers are good at both.

**Q: Which DX metrics would you track for a front-end platform?**
> Dev-server start and HMR latency, CI duration p50/p90, flake rate, PR cycle time and review wait, main-branch red time, onboarding time to first commit, design-system adoption and version lag, plus a quarterly developer survey, and DORA for delivery.

**Q: How do you justify investing in build tooling?**
> Baseline the waiting time (CI p90, local build, HMR), estimate engineer-hours lost per week, pilot the change on one team, measure the improvement, and translate it into hours and lead time saved. Include quality effects such as fewer flaky runs.

**Q: What is wrong with setting a target of 90 percent test coverage?**
> It invites gaming (tests without meaningful assertions, testing trivial code) and says nothing about whether critical behaviour is tested. Use coverage to find untested risky areas, and measure outcomes such as escaped defects and change failure rate.

**Q: What does the DevEx framework add to DORA?**
> It focuses on the developer's lived experience: feedback loop speed, cognitive load and flow. DORA shows delivery outcomes; DevEx explains why they are what they are and where friction lies, mostly via surveys combined with system data.
