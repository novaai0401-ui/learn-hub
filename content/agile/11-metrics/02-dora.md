---
title: DORA metrics
description: The current five software delivery metrics and how to compute them.
minutes: 10
objectives:
  - Name the five metrics
  - Compute them from a deploy log
---

## Explain it like I'm 10

DORA metrics are a well-researched set of measures of how well a team delivers software. They balance speed (how often and how fast you ship) with stability (how often things break and how fast you recover).

Think of a pizza delivery shop. How often they deliver, how quickly an order reaches you, how often they bring the wrong pizza, how fast they fix a wrong order, and how many extra unplanned trips they make because something went wrong.

Tiny example: a change merged Monday at 9:00 reaches production Tuesday at 9:00. Its lead time for changes is 24 hours.

Words to know:
- **Deployment frequency**: how often you release to production.
- **Lead time for changes**: time from code committed to running in production.
- **Change fail rate**: share of deployments needing immediate repair, like a rollback.
- **Failed deployment recovery time**: how quickly you recover from a bad deployment.
- **Deployment rework rate**: share of deployments that were unplanned, made because of a production incident; added in 2024, making five metrics.
- **DORA**: DevOps Research and Assessment, the research group behind these.

## DORA

From the DORA research and *Accelerate*. The metrics today are five, in two groups:

- **Throughput**: change lead time (commit to production), deployment frequency, and failed deployment recovery time.
- **Instability**: change fail rate (deployments needing immediate intervention, such as a rollback or hotfix), and deployment rework rate.

The original four were extended with rework rate in 2024. The research finds throughput and stability tend to go together rather than trade off, and top performers do well on all five. The 2025 report moved away from Elite-to-Low tiers towards team profiles, so older tier thresholds are dated. Deployment rework rate is the ratio of deployments that are unplanned but happen because of an incident in production. Time to restore (MTTR) was the older recovery measure; it was refined because it did not separate failures caused by a change from those with external causes, like a data-centre outage.

**How to measure:** pull deployment data from the pipeline and incident data from the incident tool, and agree what "deployment" and "failure" mean for your service. Measure per application or service, since a mainframe and a web front end differ. The metrics describe delivery, not whether you built the right thing. Some third-party lists name reliability as the fifth metric; dora.dev's current five do not.

Do not rank teams on them; use them to improve your own.

```js run
const deploys = [
  { day: 1, failed: false, planned: true }, { day: 2, failed: true, planned: true, recoverH: 3 },
  { day: 2, failed: false, planned: false }, { day: 4, failed: false, planned: true },
  { day: 5, failed: false, planned: true },
];
const n = deploys.length;
const bad = deploys.filter(d => d.failed);
console.log(`freq ${n / 5}/day`);
console.log(`change fail rate ${bad.length / n * 100}%`);
console.log(`rework ${deploys.filter(d => !d.planned).length / n * 100}%`);
console.log(`recovery ${bad.reduce((a, d) => a + d.recoverH, 0) / bad.length}h`);
```

## Exercise: lead time

Hours from commit to deploy are given. Print the median.

```js exercise id=lt
const h = [5, 1, 30, 4, 2];
console.log(0);
```

```text expect id=lt
4
```

```js solution id=lt
const h = [5, 1, 30, 4, 2];
console.log([...h].sort((a, b) => a - b)[Math.floor(h.length / 2)]);
```

## Interview check

**Q: Name the DORA metrics.**
> Throughput: change lead time, deployment frequency, failed deployment recovery time. Instability: change fail rate and deployment rework rate. Older lists have four, with MTTR.

**Q: Is there a speed versus stability trade-off?**
> The research finds they tend to move together: small batches and automation improve both. A trade-off can exist locally for a short time, but the best teams do well on both.

**Q: How does a Scrum Master use them?**
> To find delivery constraints in Retrospectives. For example, a long lead time with most of it in review points to a clear experiment. I keep them as team tools, since judging people with them invites gaming.

**Q: What happened to the benchmarks?**
> The 2025 report moved towards archetypal team profiles rather than Elite-to-Low tiers, so quoting an "elite" threshold is dated. Each team should compare itself with its past and consider context.

**Q: How do DORA metrics relate to agile?**
> They measure the delivery system, which supports frequent delivery of working software. But agile also asks whether the software is valuable, so I pair them with product outcomes.

**Q: Change fail rate versus rework rate?**
> Change fail rate counts deployments needing immediate intervention like a rollback. Rework rate counts unplanned deployments made because of a production incident. Together they show how much of your delivery goes on repair.
