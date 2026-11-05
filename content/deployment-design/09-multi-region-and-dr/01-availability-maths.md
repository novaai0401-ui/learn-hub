---
title: Availability maths
description: Nines, serial and parallel composition, and why dependencies cap your SLO.
minutes: 11
objectives:
  - Convert nines to downtime
  - Combine availability in series and parallel
  - Spot correlated failure
---

## Explain it like I'm 10

Availability is the share of time a service works, often written as "nines", like 99.9 percent. This lesson shows how to calculate it when a service depends on other services, and why a chain is only as strong as its weakest links.

Think of a string of fairy lights wired one after another: if any bulb fails, the whole string goes dark. Two separate strings side by side are different: the room stays lit if either string works. Serial parts multiply their weaknesses; parallel parts cover for each other.

Tiny example: your app (99.9 percent) needs a database (99.9 percent). In series: 0.999 times 0.999 is about 99.8 percent, worse than either. Two independent copies of a 99 percent service in parallel: only fails when both fail, 1 minus 0.01 times 0.01 is 99.99 percent.

Where the picture stops working: copies often share a cause of failure, like the same bad config, so real parallel gains are smaller than the maths says.

Words to know:
- **Availability**: fraction of time the service works.
- **Nines**: 99.9 percent is three nines, about 43 minutes down a month.
- **Serial / parallel**: all parts needed / any one part enough.
- **MTBF / MTTR**: average time between failures / average time to recover.
- **Common cause failure**: one problem breaking several copies at once.
- **SLO**: the availability target you promise yourself.

| Availability | Downtime per 30 days |
|---|---|
| 99% | 7.2 h |
| 99.9% | 43.2 min |
| 99.99% | 4.32 min |
| 99.999% | 25.9 s |

**Series** (all needed): multiply. Three services at 99.9% give 99.7%. So you cannot be more available than your hard dependencies, unless you degrade gracefully.

**Parallel** (any suffices): `1 - (1 - a)^n`. Two independent 99% regions give 99.99%. The word **independent** carries the weight: a shared control plane, bad config pushed everywhere or the same DNS provider breaks the formula. Each additional nine costs far more and restricts how fast humans may act: at 99.999% you have no time for a person to respond at all.

```js run
const series = (...a) => a.reduce((x, y) => x * y, 1);
const parallel = (a, n) => 1 - (1 - a) ** n;
console.log(series(0.999, 0.999, 0.999).toFixed(6));
console.log(parallel(0.99, 2).toFixed(4));
```

## MTBF, MTTR and common cause

`Availability = MTBF / (MTBF + MTTR)`. Halving repair time buys the same as doubling time between failures, and it is usually far cheaper, which is why this track spends so long on detection and rollback.

Real redundancy has a **common-cause fraction** `b`: the share of failures that hit all copies at once, such as a bad global config. For a pair with unavailability `u`:

```text
unavailability = b*u + (1 - b)*u^2
```

Two 99% regions with `b = 0.1` give 99.891%, not 99.99%. The common-cause term dominates, so a tenth of shared failures costs you a whole nine. This is why rings and region-by-region rollouts matter more than a third region.

```js run
const pair = (a, b) => { const u = 1 - a; return (1 - (b * u + (1 - b) * u * u)) * 100; };
console.log(pair(0.99, 0).toFixed(3), pair(0.99, 0.1).toFixed(3));
```

## Exercise: system availability

```js exercise id=avail
// A gateway (series) in front of n parallel replicas of a service, then a DB (series).
// Return the percentage to 3 decimals.
function system(gw, svc, n, db) {
  return ""; // TODO
}
console.log(system(0.9999, 0.99, 3, 0.9995));
```

```text expect id=avail
99.940%
```

```js solution id=avail
function system(gw, svc, n, db) {
  return (gw * (1 - (1 - svc) ** n) * db * 100).toFixed(3) + "%";
}
console.log(system(0.9999, 0.99, 3, 0.9995));
```

## Exercise: repair or reliability

```js exercise id=mttr
// Availability as a percentage to 3 dp, from MTBF and MTTR in hours.
function avail(mtbf, mttr) {
  return ""; // TODO
}
console.log(avail(720, 1), avail(720, 0.5), avail(1440, 1));
```

```text expect id=mttr
99.861% 99.931% 99.931%
```

```js solution id=mttr
function avail(mtbf, mttr) {
  return (mtbf / (mtbf + mttr) * 100).toFixed(3) + "%";
}
console.log(avail(720, 1), avail(720, 0.5), avail(1440, 1));
```

## Interview check

**Q: How much downtime is 99.95% monthly?**
> About 21.6 minutes in 30 days.

**Q: Why not just target 100%?**
> It is unreachable, and clients' networks are worse anyway. Each nine costs much more and slows change. The target should match user need.

**Q: Your dependency is 99.9%. Can you offer 99.99%?**
> Only by making it non-critical through caching, fallback, queuing or a redundant provider.

**Q: Why is multi-AZ not the same as multi-region?**
> AZs protect against data-centre failure with low latency. Regions protect against regional control plane or wider failure, at the cost of latency and consistency.

**Q: What breaks the parallel formula?**
> Correlated failure: shared deploys, config, control planes or dependencies. With a 10% common-cause share, two 99% regions yield about 99.89%. So remove shared fate first, with staggered rollouts and independent control planes, before you add copies.
