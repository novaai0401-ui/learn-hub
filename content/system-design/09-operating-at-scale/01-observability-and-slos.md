---
title: Observability, SLIs, SLOs and error budgets
description: Logs, metrics and traces, RED/USE methods, percentiles, SLO definition, error budgets and multi-window burn-rate alerts.
minutes: 16
objectives:
  - Use logs, metrics and traces for what each does best, with OpenTelemetry
  - Define SLIs and SLOs and compute an error budget
  - Write burn-rate alerts instead of threshold alerts
---

## Explain it like I'm 10

Observability means being able to tell, from the outside, what your running system is doing and why it is slow or broken. SLOs are clear targets for how reliable it should be, and an error budget is the small amount of failure you are allowed.

Think of a car dashboard. The speedometer and fuel gauge are metrics (numbers over time). The trip log is logs (what happened, step by step). A GPS trace of the route is a trace (where time was spent along the journey). Your promise "I arrive on time 999 days out of 1,000" is the SLO; that one late day is your error budget.

Tiny example: a 99.9% target over 30 days allows about 43 minutes of full outage. If you burn half of it in one bad afternoon, you slow down risky launches.

Words to know:
- **Metrics**: numbers measured over time, like requests per second.
- **Logs**: text records of individual events.
- **Traces**: the path and timing of one request across many services.
- **SLI**: a measured indicator, like the share of fast, successful requests.
- **SLO**: a target for that indicator over a period.
- **SLA**: a contract promise with penalties, usually looser than the SLO.
- **Error budget**: the allowed failure, one minus the SLO.
- **Burn rate**: how fast you are using up the error budget.
- **Percentile**: the value a given share of requests stay under, like p99.

## The three signals

| Signal | Answers | Cost driver | Tools |
|---|---|---|---|
| Metrics | is something wrong? how much? | cardinality of labels | Prometheus, Grafana, Datadog |
| Logs | what exactly happened in this request? | volume | Loki, ELK/OpenSearch, Splunk |
| Traces | where did the time go across services? | sampling rate | Jaeger, Tempo, Zipkin |

**OpenTelemetry** is the vendor-neutral standard for emitting all three; context propagates via the W3C `traceparent` header. Correlate by putting `trace_id` in every log line.

Methods: **RED** for services (Rate, Errors, Duration) and **USE** for resources (Utilization, Saturation, Errors). Google's four golden signals: latency, traffic, errors, saturation.

**Percentiles, not averages.** Never average percentiles across hosts; aggregate histograms (Prometheus `histogram_quantile` over summed buckets).

```text
# PromQL: p99 latency per service from histogram buckets
histogram_quantile(0.99, sum by (le, service) (rate(http_request_duration_seconds_bucket[5m])))
```

**Cardinality:** never label metrics with user id or request id; each unique label set is a time series.

## SLI, SLO, SLA, error budget

- **SLI:** a measured ratio, e.g. good requests / valid requests (good = status < 500 and latency < 300 ms).
- **SLO:** target for the SLI over a window: 99.9% over 30 days.
- **SLA:** contractual promise with penalties, looser than the SLO.
- **Error budget:** `1 - SLO`. 99.9% over 30 days = 43.2 minutes of full outage, or 0.1% of requests. When the budget is spent, freeze risky launches and spend on reliability (Google SRE book).

## Burn rate

Burn rate = observed error rate / budgeted error rate. Burn rate 1 spends exactly the budget in the window. The SRE workbook recommends **multi-window, multi-burn-rate** alerts, e.g. page if burn rate > 14.4 over both 1 h and 5 min (2% of a 30-day budget in an hour).

```js run
const slo = 0.999, windowDays = 30;
const budget = 1 - slo;
console.log("budget minutes/30d:", (budget * windowDays * 24 * 60).toFixed(1));
function burnRate(errors, total) { return (errors / total) / budget; }
const cases = [[50, 100000], [1500, 100000], [20000, 100000]];
for (const [e, t] of cases) {
  const br = burnRate(e, t);
  const hoursToExhaust = (windowDays * 24) / br;
  console.log(`errors ${(e / t * 100).toFixed(2)}% -> burn ${br.toFixed(1)}x, budget gone in ${hoursToExhaust.toFixed(1)} h`);
}
```

## Exercise: SLO compliance

Given daily `[good, total]` request counts for a 30-day window (simplified to 5 days here), print the SLI as a percentage with 3 decimals, whether a 99.9% SLO is met, and the remaining budget as a percentage of the budget (can be negative), 1 decimal.

```js exercise id=sd-slo
const days = [[999_500, 1_000_000], [998_000, 1_000_000], [1_000_000, 1_000_000], [999_900, 1_000_000], [999_800, 1_000_000]];
const slo = 0.999;
// TODO
console.log("sli", "?");
console.log("met", "?");
console.log("budget left", "?");
```

```text expect id=sd-slo
sli 99.944%
met true
budget left 44.0%
```

```js solution id=sd-slo
const days = [[999_500, 1_000_000], [998_000, 1_000_000], [1_000_000, 1_000_000], [999_900, 1_000_000], [999_800, 1_000_000]];
const slo = 0.999;
const good = days.reduce((s, d) => s + d[0], 0), total = days.reduce((s, d) => s + d[1], 0);
const sli = good / total;
const allowedBad = (1 - slo) * total, bad = total - good;
console.log("sli", (sli * 100).toFixed(3) + "%");
console.log("met", sli >= slo);
console.log("budget left", ((1 - bad / allowedBad) * 100).toFixed(1) + "%");
```

## Interview check

**Q: SLI vs SLO vs SLA?**
> SLI is the measurement (ratio of good events), SLO the internal target over a window, SLA the external contract with consequences, set looser than the SLO so you breach the SLO first.

**Q: What does an error budget change in practice?**
> It turns reliability into a shared, quantified resource: while budget remains, teams ship freely; when it is exhausted, launches pause and work shifts to reliability. It ends "100% reliability" arguments.

**Q: Why alert on burn rate rather than error rate thresholds?**
> Burn rate ties alerts to user impact on the SLO: fast burns page immediately, slow burns create tickets. Multi-window checks reduce false positives and reset quickly after recovery.

**Q: Why not average p99 across instances?**
> Percentiles are not additive; the mean of p99s is not the fleet p99. Aggregate histogram buckets and compute the quantile from the sum.

**Q: How would you trace a slow request across 8 services?**
> OpenTelemetry instrumentation with W3C trace context propagation through HTTP and message headers, tail-based sampling to keep slow/error traces, and trace ids in logs to jump from a span to its logs.
