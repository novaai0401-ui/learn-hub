---
title: Error budgets and burn-rate alerts
description: Burn rate maths, multiwindow alerts, and error budget policy that governs deployments.
minutes: 15
objectives:
  - Compute burn rate and time to exhaustion
  - Implement a multiwindow alert
  - Write an error budget policy
---

## Explain it like I'm 10

If your goal is 99.9 percent success, then 0.1 percent of requests are allowed to fail. That allowance is your error budget. Burn rate measures how fast you are using it up, and alerts fire when it is disappearing too quickly.

Think of a monthly pocket money allowance of 30 coins. Spending 1 coin a day is fine: you last the month. Spending 10 coins in one morning means you will run out in three days, so a parent should step in now, not at the end of the month.

Tiny example: 30-day budget. A burn rate of 1 uses it in exactly 30 days. A burn rate of 14.4 uses 2 percent of the budget in one hour, which pages someone urgently. Checking both a long window (1 hour) and a short window (5 minutes) avoids alerts for blips that already ended. Policy: if the budget is spent, pause risky deploys and work on reliability.

Words to know:
- **Error budget**: allowed failures, equal to 100 percent minus the SLO.
- **Burn rate**: how fast the budget is consumed compared with an even pace.
- **Multiwindow alert**: an alert requiring both a long and a short window to agree.
- **Page**: an urgent alert that wakes someone up.
- **Error budget policy**: agreed actions when the budget runs low.

**Burn rate** is how fast you spend budget relative to plan: `errorRate / (1 - SLO)`. Burn 1 uses the budget exactly over the window. At burn `b` it lasts `window / b`.

Budget consumed in time `t`: `b * t / window`. So burn 14.4 for 1 hour of a 720-hour window spends 2%.

## Multiwindow, multi-burn-rate alerts

A threshold on the raw error rate is either noisy or slow. The SRE Workbook's recommended pattern for a 99.9%, 30-day SLO:

| Severity | Burn | Long window | Short window | Budget used |
|---|---|---|---|---|
| Page | 14.4 | 1 h | 5 min | 2% |
| Page | 6 | 6 h | 30 min | 5% |
| Ticket | 1 | 3 d | 6 h | 10% |

Both windows must exceed the threshold. The long one gives significance; the short one means it's **still happening**, so the alert resets quickly after a fix.

Thresholds come from the budget you will tolerate: `burn = budgetFraction x period / window`. So 2% of 720 h over 1 h gives 14.4, 5% over 6 h gives 6, and 10% over 72 h gives 1. The short window is one twelfth of the long one.

Detection time follows too: `(1 - SLO) / errorRatio x window x burn`. A total outage trips the 14.4 rule in about 52 s; a 2% error ratio takes about 43 minutes.

```yaml
# Prometheus, assuming recording rules for the error ratio per window
- alert: CheckoutFastBurn
  expr: |
    job:slo_errors:ratio_rate1h{job="checkout"} > (14.4 * 0.001)
    and
    job:slo_errors:ratio_rate5m{job="checkout"} > (14.4 * 0.001)
  labels: { severity: page }
```

For low traffic the Workbook lists four options: generate artificial traffic, combine small services into a larger group, change the product so a single failure matters less, or loosen the SLO.

## Error budget policy

Budget aligns development and SRE. Written ahead of time and agreed with product:

- Budget remains: ship.
- Budget spent: freeze risky releases, spend on reliability.
- Exceptions for security fixes.

Deploy gates can read it: Harness or a pipeline step queries the SLO and blocks.

```js run
const burn = (err, slo) => err / (1 - slo);
const daysLeft = b => 30 / b;
const b = burn(0.0144, 0.999);
console.log(b.toFixed(1), daysLeft(b).toFixed(2) + " days");
```

## Exercise: multiwindow alert

```js exercise id=burn
// w has error rates: h1, m5, h6, m30. For SLO 99.9.
// Page "fast" if burn(h1) >= 14.4 and burn(m5) >= 14.4.
// Else "slow" if burn(h6) >= 6 and burn(m30) >= 6. Else "none".
function alert(w) {
  return ""; // TODO
}
console.log(alert({ h1: 0.02, m5: 0.02, h6: 0.003, m30: 0.01 }));
console.log(alert({ h1: 0.02, m5: 0.0005, h6: 0.003, m30: 0.0005 }));
console.log(alert({ h1: 0.008, m5: 0.008, h6: 0.007, m30: 0.008 }));
```

```text expect id=burn
fast
none
slow
```

```js solution id=burn
function alert(w) {
  const b = e => e / 0.001;
  if (b(w.h1) >= 14.4 && b(w.m5) >= 14.4) return "fast";
  if (b(w.h6) >= 6 && b(w.m30) >= 6) return "slow";
  return "none";
}
console.log(alert({ h1: 0.02, m5: 0.02, h6: 0.003, m30: 0.01 }));
console.log(alert({ h1: 0.02, m5: 0.0005, h6: 0.003, m30: 0.0005 }));
console.log(alert({ h1: 0.008, m5: 0.008, h6: 0.007, m30: 0.008 }));
```

## Exercise: budget simulator

```js exercise id=sim
// Each entry is [hours, burnRate]. Window is 720 hours. Return % of budget used to 1 dp,
// and "freeze" if >= 100, else "ship".
function used(periods) {
  return ""; // TODO: "20.0 ship"
}
console.log(used([[1, 14.4], [36, 10]]));
console.log(used([[72, 10]]));
```

```text expect id=sim
52.0 ship
100.0 freeze
```

```js solution id=sim
function used(periods) {
  const pct = periods.reduce((s, [h, b]) => s + h * b, 0) / 720 * 100;
  return `${pct.toFixed(1)} ${pct >= 100 ? "freeze" : "ship"}`;
}
console.log(used([[1, 14.4], [36, 10]]));
console.log(used([[72, 10]]));
```

## Exercise: derive the thresholds

```js exercise id=thresh
// Burn rate that spends budgetPct of a 720 h budget in windowH hours, to 1 dp.
function burnFor(budgetPct, windowH) {
  return ""; // TODO
}
console.log(burnFor(2, 1), burnFor(5, 6), burnFor(10, 72));
```

```text expect id=thresh
14.4 6.0 1.0
```

```js solution id=thresh
function burnFor(budgetPct, windowH) {
  return (budgetPct / 100 * 720 / windowH).toFixed(1);
}
console.log(burnFor(2, 1), burnFor(5, 6), burnFor(10, 72));
```

## Exercise: time to fire

```js exercise id=detect
// Seconds until a window alert fires: (1 - slo) / err * windowH * 3600 * burn, rounded.
function detect(err, slo, windowH, burn) {
  return 0; // TODO
}
console.log(detect(1, 0.999, 1, 14.4));
console.log(detect(0.02, 0.999, 1, 14.4));
```

```text expect id=detect
52
2592
```

```js solution id=detect
function detect(err, slo, windowH, burn) {
  return Math.round((1 - slo) / err * windowH * 3600 * burn);
}
console.log(detect(1, 0.999, 1, 14.4));
console.log(detect(0.02, 0.999, 1, 14.4));
```

## Interview check

**Q: What is a burn rate of 14.4?**
> Spending budget 14.4 times too fast: 2% in an hour, and all of a 30-day budget in about two days.

**Q: Why two windows?**
> The long window gives significance and prevents paging on blips. Alone it would keep firing for up to an hour after a fix, so the short window, one twelfth of the long one, proves it is still happening and lets the alert reset quickly.

**Q: The budget is spent but a feature is due. What do you do?**
> Follow the agreed policy: freeze risky changes unless leadership accepts the risk explicitly and in writing. The policy prevents a negotiation during stress.

**Q: Low-traffic service and burn alerts?**
> One failure among 100 requests an hour is a 1% rate, which burns at 10x on a 99.9% SLO. The Workbook's options are artificial traffic, grouping services, product changes that reduce the impact of a single failure, or a looser SLO.

**Q: Does a dependency's outage spend your budget?**
> Yes, if users felt it. That justifies a fallback, though policy may exempt it from a freeze.
