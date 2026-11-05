---
title: Working with platform and SRE teams
description: Team Topologies interaction modes, front-end SLIs from real-user monitoring, shared on-call, and how a front-end lead partners with platform and SRE.
minutes: 13
objectives:
  - Use Team Topologies vocabulary for platform interactions
  - Define front-end SLIs from RUM data and own them
  - Describe a healthy escalation and on-call split
---

## Explain it like I'm 10

Front-end teams rely on platform teams, who provide shared tools and infrastructure, and SRE teams, who look after reliability. A good lead knows how to work with them and what the front-end itself must own.

**Picture it:** a school play. The stage crew (platform) builds lights and sound everyone uses. The safety officer (SRE) makes sure nothing falls down. The actors (front-end) still own their performance: if they forget lines, that is on them, not the crew.

**Tiny example:** real-user monitoring shows 1,000 page loads, 950 of them under 2.5 seconds. That is a 95 percent "good load" SLI, which the front-end team owns and can set a target for.

**Words to know:**
- **Platform team**: builds shared internal tools and infrastructure.
- **SRE**: Site Reliability Engineering, focused on reliability and operations.
- **Team Topologies**: a book naming team types and how they interact: collaboration, X-as-a-service, facilitating.
- **RUM**: real-user monitoring, measuring what actual users experience.
- **SLI**: a measured reliability number.
- **Shared on-call**: teams taking turns to respond to alerts together.

## Vocabulary that lands well

*Team Topologies* (Skelton and Pais, 2019) names four team types (stream-aligned, platform, enabling, complicated-subsystem) and three interaction modes:

| Mode | Use when | Example |
|---|---|---|
| **Collaboration** | discovering something new, for a bounded time | FE and platform jointly design the edge-rendering setup |
| **X-as-a-Service** | the interface is stable | FE consumes the CI pipeline and preview environments as a self-service product |
| **Facilitating** | one team helps another gain a capability | SRE coaches FE on writing SLOs and alerts |

A lead's job is to make the mode **explicit** and to move from collaboration to X-as-a-Service once things stabilise. Endless collaboration is a hidden cost for both teams.

## What front-end owns in reliability

Back-end SLOs do not see what users see. The front-end lead should own SLIs from **real-user monitoring (RUM)**: share of page loads with good LCP, INP below threshold, JS error-free sessions, and successful critical journeys (add to cart, checkout). Synthetic checks complement RUM; they do not replace it.

Agree with SRE:

- who gets paged for what (a CDN outage pages platform; a bad front-end deploy pages the FE on-call)
- shared dashboards and one incident process (same severity scale, same incident commander rotation)
- error-budget policy: when the FE budget is spent, FE slows releases, not the platform team

```js run
// p75 LCP from RUM samples (nearest-rank)
const lcp = [1200, 1800, 2100, 2400, 2600, 3100, 900, 1500];
const s = [...lcp].sort((a, b) => a - b);
console.log(`p75 LCP ${s[Math.ceil(0.75 * s.length) - 1]} ms`);
```

## Exercise: RUM SLI

A page load is **good** if `lcp <= 2500` and `err` is false. Write `sli(loads, sloPct)` that prints:

```
SLI <pct with 1 decimal>% vs SLO <sloPct>% -> <ok|breach>
bad: slow=<n> error=<n>
```

A load that is slow *and* errored counts under `error`.

```js exercise id=rum-sli
function sli(loads, sloPct) {
  // TODO
}
sli([
  { lcp: 1800, err: false }, { lcp: 2600, err: false }, { lcp: 2000, err: true },
  { lcp: 2400, err: false }, { lcp: 1200, err: false }, { lcp: 3100, err: false },
  { lcp: 900, err: false }, { lcp: 2500, err: false }, { lcp: 1500, err: false },
  { lcp: 2200, err: false },
], 95);
```

```text expect id=rum-sli
SLI 70.0% vs SLO 95% -> breach
bad: slow=2 error=1
```

```js solution id=rum-sli
function sli(loads, sloPct) {
  let good = 0, slow = 0, error = 0;
  for (const l of loads) {
    if (l.err) error++;
    else if (l.lcp > 2500) slow++;
    else good++;
  }
  const pct = (good / loads.length) * 100;
  console.log(`SLI ${pct.toFixed(1)}% vs SLO ${sloPct}% -> ${pct >= sloPct ? "ok" : "breach"}`);
  console.log(`bad: slow=${slow} error=${error}`);
}
sli([
  { lcp: 1800, err: false }, { lcp: 2600, err: false }, { lcp: 2000, err: true },
  { lcp: 2400, err: false }, { lcp: 1200, err: false }, { lcp: 3100, err: false },
  { lcp: 900, err: false }, { lcp: 2500, err: false }, { lcp: 1500, err: false },
  { lcp: 2200, err: false },
], 95);
```

## Interview check

**Q: The platform team's roadmap blocks your launch. How do you handle it?**
> Understand their priorities first; they serve many teams. Quantify your need and deadline, offer to contribute (an inner-source PR to their tooling, with their review), or agree a temporary workaround with a removal date. Escalate only with a joint proposal, not a complaint.

**Q: What reliability signals should a front-end team own?**
> RUM-based SLIs: good LCP/INP share, JS-error-free sessions, critical-journey success rate, plus deploy-level change fail rate. Back-end availability can be 100% while users see a broken page.

**Q: Who is on call for the front end?**
> The team that ships it. FE has its own rotation or joins a shared one, with runbooks for rollback and feature-flag kill switches. Platform and SRE own infrastructure pages. Routing is agreed in advance, not during the incident.

**Q: What is X-as-a-Service and why move towards it?**
> Consuming another team's capability through a stable self-service interface, with no meetings per request. It minimises coordination cost. Collaboration is for discovery and should be time-boxed.

**Q: How do you build credibility with SRE as a front-end lead?**
> Speak their language: SLOs, error budgets, blameless postmortems. Own your service's alerts and toil, fix the action items from your incidents on time, and bring data rather than anecdotes.
