---
title: Cost of deployment choices
description: What strategies cost, FinOps basics, and how to argue reliability in money.
minutes: 10
objectives:
  - Price a strategy's extra capacity
  - Compare downtime cost with redundancy cost
---

Every safety mechanism costs money, so compare it with what it saves. Blue-green doubles capacity for the release window; active-active runs at under 50% utilisation; cross-region replication adds data transfer, often the surprise item. Node-level savings are covered in the Kubernetes track (`11-operations/06-cost-optimisation`).

**FinOps** basics: tag by team, show per-service cost, set budgets and anomaly alerts, and measure unit cost such as cost per order. Levers: rightsize, autoscale, commitments (savings plans) for the baseline, spot for fault-tolerant workloads, shut down previews overnight, set retention on logs and metrics, and watch out for egress.

The argument for reliability: `expected loss = hours of outage per year × revenue per hour`. Compare total cost, meaning infrastructure plus expected loss, across tiers. The cheapest tier changes with revenue per hour, so the answer is per service. Revenue is only part of it: add SLA credits and churn, and remember that a rare regional event has wide uncertainty, so show a range.

```js run
const blueGreen = (pods, costPerPodHour, hoursPerMonth) => pods * costPerPodHour * hoursPerMonth;
console.log(blueGreen(20, 0.1, 40));
```

## Exercise: is the upgrade worth it?

```js exercise id=cost
// Annual saving from reducing outage hours vs annual extra cost.
// Return "worth it (net N)" or "not worth it (net -N)".
function roi(hoursBefore, hoursAfter, revenuePerHour, extraMonthly) {
  return ""; // TODO
}
console.log(roi(10, 1, 20000, 5000));
console.log(roi(2, 1, 20000, 5000));
```

```text expect id=cost
worth it (net 120000)
not worth it (net -40000)
```

```js solution id=cost
function roi(hoursBefore, hoursAfter, revenuePerHour, extraMonthly) {
  const net = (hoursBefore - hoursAfter) * revenuePerHour - extraMonthly * 12;
  return `${net > 0 ? "worth it" : "not worth it"} (net ${net})`;
}
console.log(roi(10, 1, 20000, 5000));
console.log(roi(2, 1, 20000, 5000));
```

## Exercise: cheapest total cost

```js exercise id=tiers
// Tier total = cost + h * rev. Return "name total" for the lowest.
const T = [{ n: "single", cost: 0, h: 20 }, { n: "warm", cost: 120000, h: 4 }, { n: "active", cost: 600000, h: 0.5 }];
function best(rev) {
  return ""; // TODO
}
console.log(best(1000));
console.log(best(20000));
console.log(best(200000));
```

```text expect id=tiers
single 20000
warm 200000
active 700000
```

```js solution id=tiers
const T = [{ n: "single", cost: 0, h: 20 }, { n: "warm", cost: 120000, h: 4 }, { n: "active", cost: 600000, h: 0.5 }];
function best(rev) {
  const r = T.map(t => [t.n, t.cost + t.h * rev]).sort((a, b) => a[1] - b[1])[0];
  return `${r[0]} ${r[1]}`;
}
console.log(best(1000));
console.log(best(20000));
console.log(best(200000));
```

## Interview check

**Q: Finance says multi-region is too costly. How do you respond?**
> Quantify expected outage cost and RTO need per service, then offer tiers: active-active only for critical paths, warm standby or backups for others.

**Q: What are hidden multi-region costs?**
> Data transfer, duplicated observability, engineering complexity and testing.

**Q: Which workloads suit spot?**
> Stateless, interruptible ones such as batch or CI, with graceful shutdown.

**Q: What is unit economics in FinOps?**
> Cloud cost per business unit, such as per order, which separates growth from waste.

**Q: How do you cut preview environment cost?**
> TTLs, scale-to-zero, shared dependencies, and tearing down on merge.
