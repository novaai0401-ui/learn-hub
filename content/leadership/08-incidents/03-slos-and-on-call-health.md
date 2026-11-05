---
title: SLOs, error budgets and healthy on-call
description: Using SLOs and error budgets to settle the reliability vs features argument, and keeping on-call sustainable as a lead.
minutes: 13
objectives:
  - Define SLI, SLO and SLA and compute an error budget
  - Use error-budget policy to decide between feature work and reliability work
  - Measure and improve on-call load
---

## Explain it like I'm 10

An SLO is a target for how reliable a service should be. The small amount of failure the target allows is the error budget. It settles arguments about whether to ship new features or fix reliability.

**Picture it:** your parents say you can be late for dinner twice a month. Being late twice is fine; that is your budget. If you have already been late twice by the 10th, you must be on time for the rest of the month. On-call is like taking turns being the one who answers the door at night; it should be shared fairly so nobody is exhausted.

**Tiny example:** an SLO of 99.9 percent successful requests over 30 days. With 1,000,000 requests, 1,000 failures are allowed. If 800 have failed by day 15, 80 percent of the budget is used, so the team slows risky releases.

**Words to know:**
- **SLI**: Service Level Indicator, the measured number, such as success rate.
- **SLO**: Service Level Objective, the target for that number.
- **SLA**: Service Level Agreement, a contract with penalties.
- **Error budget**: allowed failures, 100 percent minus the SLO.
- **On-call**: being the person paged when something breaks.
- **Toil**: repetitive manual work that should be automated.

## SLI, SLO, SLA

| Term | Meaning | Example |
|---|---|---|
| **SLI** (indicator) | a measured ratio of good events | share of checkout page loads with LCP < 2.5 s; share of API requests that succeed |
| **SLO** (objective) | target for the SLI over a window | 99.5% of checkout requests succeed over 28 days |
| **SLA** (agreement) | contractual promise with consequences | 99.9% monthly uptime or service credits |

SLOs should be stricter than SLAs, so you notice trouble before you owe money.

## Error budgets

The error budget is `1 - SLO`. At 99.9% over 30 days, you may "spend" 0.1% of the time (about 43 minutes) or of requests failing. The Google SRE book's insight: the budget turns reliability into a **shared, numeric** negotiation between product and engineering.

**Error budget policy (example):** while budget remains, ship features freely. If the budget is exhausted, freeze non-critical releases and prioritise reliability work until it recovers.

```js run
function budget(sloPct, windowDays) {
  const minutes = windowDays * 24 * 60;
  return +(minutes * (1 - sloPct / 100)).toFixed(1);
}
for (const slo of [99, 99.5, 99.9, 99.95, 99.99]) console.log(`${slo}% over 30d -> ${budget(slo, 30)} min of downtime`);
```

Each extra nine cuts the budget by 10x, and usually costs far more than 10x in engineering. Pick the SLO users actually need.

## Healthy on-call

The SRE book suggests capping operational work at about 50% of an SRE's time and keeping incidents per shift low enough that each can be handled thoroughly (ch. 11 "Being On-Call" sets a maximum of two incidents per 12-hour shift, derived from roughly 6 hours of handling and follow-up per incident). For product teams, a lead should track:

- pages per week, and **out-of-hours** pages
- share of pages that were **actionable** (non-actionable alerts should be deleted or fixed)
- repeat incidents with unfinished action items
- rotation size (too small means burnout; 6–8 people per rotation is a common guideline)

## Exercise: error budget status

Write `budgetStatus(sloPct, totalRequests, failedRequests)` returning `{ allowedFailures, used, remainingPct, policy }`:

- `allowedFailures = Math.floor(totalRequests * (1 - sloPct / 100))` (use `Math.round` on `(1 - sloPct/100) * 1e6` first to avoid float noise; see solution)
- `used = failedRequests`
- `remainingPct` = percentage of budget left, rounded to an integer, minimum 0
- `policy`: `"ship"` if remaining > 25, `"caution"` if > 0, else `"freeze"`

```js exercise id=error-budget
function budgetStatus(sloPct, totalRequests, failedRequests) {
  // TODO
  return {};
}
console.log(budgetStatus(99.9, 2000000, 600));
console.log(budgetStatus(99.5, 400000, 1700).policy);
console.log(budgetStatus(99.9, 1000000, 1500).policy);
```

```text expect id=error-budget
{
  "allowedFailures": 2000,
  "used": 600,
  "remainingPct": 70,
  "policy": "ship"
}
caution
freeze
```

```js solution id=error-budget
function budgetStatus(sloPct, totalRequests, failedRequests) {
  const ratePerMillion = Math.round((1 - sloPct / 100) * 1e6);
  const allowedFailures = Math.floor((totalRequests * ratePerMillion) / 1e6);
  const remainingPct = Math.max(0, Math.round(((allowedFailures - failedRequests) / allowedFailures) * 100));
  const policy = remainingPct > 25 ? "ship" : remainingPct > 0 ? "caution" : "freeze";
  return { allowedFailures, used: failedRequests, remainingPct, policy };
}
console.log(budgetStatus(99.9, 2000000, 600));
console.log(budgetStatus(99.5, 400000, 1700).policy);
console.log(budgetStatus(99.9, 1000000, 1500).policy);
```

## Interview check

**Q: SLI vs SLO vs SLA?**
> SLI is the measurement (ratio of good events), SLO the internal target for it over a window, SLA the external contract with penalties. SLOs are set tighter than SLAs.

**Q: How much downtime does 99.9% allow in 30 days?**
> About 43 minutes (43,200 minutes x 0.001 = 43.2).

**Q: How do error budgets resolve the features vs reliability argument?**
> They give both sides an agreed number. While budget remains, product can ship; when it is spent, the policy says reliability work takes priority. The decision becomes data-driven rather than political.

**Q: What front-end SLIs would you define?**
> Core Web Vitals from real-user monitoring (share of page loads with good LCP, INP, CLS), JavaScript error rate per session, and success rate of critical journeys such as checkout completion, measured from the browser.

**Q: Your team's on-call is burning people out. What do you do?**
> Measure pages and out-of-hours load, delete or fix non-actionable alerts, prioritise action items from repeat incidents, enlarge the rotation, add follow-the-sun if possible, compensate on-call fairly, and use error budget policy to fund reliability work.
