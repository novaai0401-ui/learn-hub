---
title: SLI, SLO and SLA
description: Choosing indicators users feel, setting objectives, and how the three differ.
minutes: 12
objectives:
  - Define the three terms
  - Write a good-events SLI
  - Convert an SLO to an error budget
---

## Explain it like I'm 10

Three related ideas for measuring reliability. An SLI is a measurement of something users care about. An SLO is the goal you set for that measurement. An SLA is a contract with customers that says what happens if you miss it.

Think of a pizza shop. The SLI is "how many minutes did each delivery take?" The SLO is the shop's own goal: "99 percent of pizzas arrive within 30 minutes". The SLA is the promise printed on the menu: "if it takes over 45 minutes, it is free". The SLA is looser than the SLO, so the shop notices problems before it has to pay.

Tiny example: SLI = successful requests divided by all requests. Over 30 days, 999,200 of 1,000,000 succeeded: 99.92 percent. SLO is 99.9 percent: met. Small choices, like whether to count slow responses as failures, change the number a lot.

Words to know:
- **SLI**: service level indicator, a measured number.
- **SLO**: service level objective, the target for an SLI.
- **SLA**: service level agreement, a contract with consequences.
- **Good event / valid event**: a request that counts as success / a request that counts at all.
- **Measurement window**: the time period, like 30 days.

- **SLI**: a measurement, ideally `good events / valid events`.
- **SLO**: a target for it over a window, such as 99.9% of requests under 300 ms over 30 days.
- **SLA**: a contract with consequences; it should be looser than the internal SLO.

The Google SRE book's menu: availability, latency, freshness, correctness, durability. Measure close to the user: at the load balancer, or via RUM for front ends, rather than in-process, since a crashed process reports nothing. Use percentiles rather than means. Use few SLOs per service, and set them from what users need, not from what you measured last quarter. A rolling window is typical.

The **error budget** is `1 - SLO`.

```js run
const sli = (good, valid) => (good / valid * 100).toFixed(3) + "%";
console.log(sli(999120, 1000000));
```

## Choices that change the number

- **Request-based or time-based.** `good requests / valid requests` weights by traffic. Time-based counts good minutes, so a total outage at 03:00 counts as much as one at peak. A low-traffic minute can also swing a time-based SLI.
- **Valid events.** Decide what is excluded in advance. Client 4xx usually are, but a 429 you caused may not be.
- **Rolling or calendar window.** Rolling 30 days matches user memory and suits alerting. Calendar months suit contracts, but budget resets on the 1st hide a bad last week.
- **Latency.** Averaging percentiles across pods is invalid. Use histograms and the fraction under a threshold.
- **Composition.** An SLO cannot exceed its hard dependencies (module 9).

## Exercise: budget

```js exercise id=budget
// Return allowed downtime minutes for an SLO percentage over `days`, to 2 dp.
function minutes(slo, days) {
  return ""; // TODO
}
console.log(minutes(99.9, 30));
console.log(minutes(99.99, 30));
console.log(minutes(99.5, 7));
```

```text expect id=budget
43.20
4.32
50.40
```

```js solution id=budget
function minutes(slo, days) {
  return ((100 - slo) / 100 * days * 24 * 60).toFixed(2);
}
console.log(minutes(99.9, 30));
console.log(minutes(99.99, 30));
console.log(minutes(99.5, 7));
```

## Exercise: requests budget

```js exercise id=reqs
// allowed failures for slo over total, remaining budget (negative if exceeded).
function left(slo, total, failed) {
  return ""; // TODO: "allowed remaining"
}
console.log(left(99.9, 1000000, 400));
console.log(left(99.9, 1000000, 1500));
```

```text expect id=reqs
1000 600
1000 -500
```

```js solution id=reqs
function left(slo, total, failed) {
  const allowed = Math.round(total * (100 - slo) / 100);
  return `${allowed} ${allowed - failed}`;
}
console.log(left(99.9, 1000000, 400));
console.log(left(99.9, 1000000, 1500));
```

## Exercise: request-based or time-based

```js exercise id=windows
// buckets: { good, total } per minute. A minute is good if good/total >= 0.999.
// Return "req=X% time=Y%" to 2 dp.
function sli(buckets) {
  return ""; // TODO
}
const g = { good: 1000, total: 1000 };
console.log(sli([g, g, { good: 90, total: 100 }, g]));
```

```text expect id=windows
req=99.68% time=75.00%
```

```js solution id=windows
function sli(buckets) {
  const good = buckets.reduce((s, b) => s + b.good, 0), total = buckets.reduce((s, b) => s + b.total, 0);
  const mins = buckets.filter(b => b.good / b.total >= 0.999).length;
  return `req=${(good / total * 100).toFixed(2)}% time=${(mins / buckets.length * 100).toFixed(2)}%`;
}
const g = { good: 1000, total: 1000 };
console.log(sli([g, g, { good: 90, total: 100 }, g]));
```

## Interview check

**Q: SLI vs SLO vs SLA?**
> The SLI is the measurement, the SLO the internal target over a window, and the SLA a contract with penalties. If there is no consequence, you have an SLO and not an SLA. Only the SLO drives engineering decisions.

**Q: Why should the SLA be looser than the SLO?**
> So you act before you owe customers anything.

**Q: Availability SLI for a web app?**
> Non-5xx responses over valid requests at the load balancer, with latency as a second SLI. The load balancer sees crashed backends, but not DNS or client-side failures, so add synthetic probes or RUM for those.

**Q: Why not use the mean for latency?**
> It hides the tail. Percentiles or "percent under threshold" reflect what users feel.

**Q: Is exceeding the SLO good?**
> Far above it means unspent budget and clients depending on unofficial reliability. Google even tells of planned outages for that reason.
