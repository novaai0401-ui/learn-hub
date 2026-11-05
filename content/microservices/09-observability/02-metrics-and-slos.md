---
title: Metrics, SLOs and error budgets
description: RED and USE, percentiles from histograms, and burn rate.
minutes: 12
objectives:
  - Choose RED and USE metrics
  - Explain why percentiles do not average
  - Calculate an error budget
---

## Explain it like I'm 10

Metrics are numbers measured over time, such as requests per second or error rate. An SLO is a target, such as "99.9 percent of requests succeed". Burn rate tells you how fast you are using up the small amount of failure the target allows.

Think of a pocket-money budget. If you are allowed to spend £10 a month on sweets, that is your "error budget". Spending £5 in the first two days is a fast burn rate: at that pace you will run out long before the month ends.

Tiny example: SLO 99.9 percent over 30 days allows 0.1 percent failures. If the error rate suddenly hits 1.4 percent, the burn rate is 14, meaning the whole month's budget would be gone in about two days. Latency percentiles are calculated from histograms, which can be added up across servers; ready-made percentiles cannot.

Words to know:
- **Metric**: a number measured over time.
- **RED**: Rate, Errors and Duration, for request-driven services.
- **USE**: Utilisation, Saturation and Errors, for resources.
- **SLI**: Service Level Indicator, the measured quantity.
- **SLO**: Service Level Objective, the target for the SLI.
- **Error budget**: how much failure the SLO allows.
- **Burn rate**: how fast the error budget is being used.
- **Histogram vs summary**: bucket counts that can be combined, versus precomputed percentiles that cannot.

## What to measure

**RED** per service: rate, errors, duration. **USE** per resource: utilisation, saturation, errors. Google's four golden signals add saturation.

**SLI** is a measure, **SLO** the target, **SLA** the contract with penalties. A 99.9% SLO allows 43.2 minutes per 30 days. Alert on **burn rate**, not on CPU.

Use histograms, not averages. You cannot average percentiles across instances; aggregate buckets. Avoid high-cardinality labels such as user ID.

```python run
import math
lat = sorted([10, 12, 11, 13, 500, 14, 12, 11, 10, 15])
print(sum(lat) / len(lat))
print(lat[math.ceil(0.5 * len(lat)) - 1])
print(lat[math.ceil(0.99 * len(lat)) - 1])
```

The mean of 60.8 describes no real request.

```python exercise id=budget
# 30-day window, SLO 99.9%. Print the budget in minutes, then the burn rate if the error rate is 1.44%.
print("TODO")
```
```text expect id=budget
43.2
14.4
```
```python solution id=budget
slo = 0.999
print(round(30 * 24 * 60 * (1 - slo), 1))
print(round(0.0144 / (1 - slo), 1))
```

Burn rate 14.4 is the classic fast-burn page: it uses 2% of a 30-day budget in an hour.

**TypeScript (prom-client)**
```ts
const h = new Histogram({ name: "http_duration_seconds", help: "latency", labelNames: ["route", "code"] });
```
**Java (Spring Boot, Micrometer)**
```java
Timer.builder("http.duration").publishPercentileHistogram().register(registry).record(() -> work());
```
**Python (FastAPI, prometheus_client)**
```python
H = Histogram("http_duration_seconds", "latency", ["route"])
with H.labels("/orders").time(): await work()
```
**Go**
```go
h := promauto.NewHistogramVec(prometheus.HistogramOpts{Name: "http_duration_seconds"}, []string{"route"})
h.WithLabelValues("/orders").Observe(d.Seconds())
```

```promql
histogram_quantile(0.99, sum by (le) (rate(http_duration_seconds_bucket[5m])))
```

## Choosing an SLI

A good SLI is the proportion of good events seen from the user's side: `good / valid`, for example requests under 300 ms and not 5xx, measured at the load balancer. Availability by uptime hides partial failure. Exclude nothing without a reason; a 4xx caused by your bug is still bad. SLOs on critical journeys beat SLOs on every internal service, and a dependent service cannot promise more than its required dependencies allow.

## Why histograms aggregate and summaries do not

A Prometheus histogram counts into cumulative buckets (`le`), so buckets add across instances and `histogram_quantile` interpolates linearly within a bucket. The accuracy is limited by bucket width, so put edges near your SLO threshold. A client-side summary computes quantiles per instance, and they cannot be combined. Prometheus native histograms pick buckets automatically.

```python exercise id=hq
# Cumulative buckets (le, count). Estimate p95 as Prometheus does: find the bucket containing
# rank 0.95 * total, and interpolate linearly between its bounds. Print to 3 decimals.
b = [(0.1, 50), (0.25, 90), (0.5, 98), (1.0, 100)]
print("TODO")
```
```text expect id=hq
0.406
```
```python solution id=hq
b = [(0.1, 50), (0.25, 90), (0.5, 98), (1.0, 100)]
rank = 0.95 * b[-1][1]
lo, below = 0.0, 0
for le, c in b:
    if c >= rank:
        print(f"{lo + (le - lo) * (rank - below) / (c - below):.3f}")
        break
    lo, below = le, c
```

Hand check: rank 95 falls in 0.25 to 0.5, 5 of its 8 observations in: 0.25 + 0.25 × 5/8 = 0.406.

Cardinality is a product: 20 routes × 5 status codes × 300 pods is 30,000 series for one metric, before any histogram buckets.

## Interview check

**Q: Why not alert on CPU?**
> It is a cause, not user pain. Alert on SLO burn.

**Q: Budget exhausted, then what?**
> Pause risky releases, prioritise reliability, by agreed policy.

**Q: Cardinality danger?**
> Each label combination is a series, so memory explodes.

**Q: Why does p99 matter in fan-out?**
> A request touching 100 servers very likely meets one p99 value (63%).

**Q: Average latency fine but users complain?**
> Look at tail percentiles and per-route breakdowns.
