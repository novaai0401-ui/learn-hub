---
title: "Case study: metrics and monitoring platform"
description: A Prometheus/Datadog-style platform end to end - push vs pull ingestion, the time-series data model and cardinality, Gorilla compression, downsampling and retention tiers, the query layer and alert evaluation.
minutes: 21
objectives:
  - Estimate ingestion and storage for millions of active time series
  - Design ingestion, storage (compression, downsampling, retention) and querying for time-series data
  - Compute downsampled rollups and counter rates correctly, and evaluate alerts reliably
---

## Explain it like I'm 10

A metrics and monitoring platform collects numbers from thousands of computers every few seconds, like "requests per second" or "memory used", stores them cheaply, draws graphs, and sends alerts when something looks wrong.

Think of a weather station network. Each station writes down temperature every 15 seconds. You cannot keep every reading forever, so after a few weeks you keep only the minute averages, and after a few months only the hourly ones. If someone labels each reading with every visitor's name, the notebook explodes, so labels must stay few. The alarm bell must still ring even if the big display screen is broken.

Tiny example: a counter reads 10, 25, then the program restarts and reads 4, then 9. A drop means a restart, so the 4 counts from zero: the increase is 15 before the restart plus 9 after (4, then 5 more), so 24, not the -21 you would get by subtracting 25 from 4.

Words to know:
- **Metric**: a named number measured over time.
- **Time series**: one metric with one set of labels, as a list of timestamped values.
- **Label**: a key-value tag on a metric, like service="checkout".
- **Cardinality**: how many distinct label combinations, so how many series.
- **Push vs pull**: apps send metrics / the platform scrapes them.
- **Downsampling (rollup)**: keeping summaries over longer intervals.
- **Counter / gauge / histogram**: a number that only goes up / goes up and down / counts values into buckets.
- **Gorilla compression**: storing small differences between values to save space.

## 1. Requirements

**Functional.** Collect metrics (counters, gauges, histograms) from hosts, containers and applications; store them; query with a PromQL-like language for dashboards; evaluate alert rules and notify (pager, chat, email).

**Non-functional.**

- 10M active series, 15 s resolution; multi-tenant (teams and customers).
- Write path must never block applications: dropping some samples under overload is acceptable, blocking the app is not.
- Dashboard queries over 1 h in < 1 s; over 30 days in < 5 s.
- Retention: raw 15 days, 5-minute rollups 90 days, 1-hour rollups 2 years.
- **The monitoring system must be more available than what it monitors**, and alerting must work when the dashboards do not.

## 2. Estimates

```text
samples/s:   10M series / 15 s                    ~ 667k samples/s
raw size:    16 B/sample (8 B ts + 8 B float)     ~ 10.7 MB/s -> 922 GB/day uncompressed
Gorilla:     ~1.37 B/sample (Facebook's paper)    ~ 79 GB/day -> 15 days raw ~ 1.2 TB (x replication)
rollups:     5-min buckets keep min/max/sum/count  -> 1/20 of the points, each a few values wide
index:       10M series x ~200 B of labels         ~ 2 GB, must be in memory for fast lookups
```

Storage is affordable; the **index and cardinality** are what break time-series systems in practice.

## 3. API

```text
ingest (push):  POST /api/v1/write  (Prometheus remote-write: snappy-compressed protobuf of series + samples)
                OTLP metrics (OpenTelemetry) over gRPC/HTTP
scrape (pull):  GET /metrics on each target, text exposition format
query:          GET /api/v1/query_range?query=sum(rate(http_requests_total[5m])) by (service)&start&end&step=60
rules:          PUT /api/v1/rules/{tenant}  (recording rules + alert rules, YAML)
```

```text
Text exposition format (Sample output of curl :9100/metrics)
# TYPE http_requests_total counter
http_requests_total{service="checkout",code="200"} 1027345
http_requests_total{service="checkout",code="500"} 112
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{service="checkout",le="0.1"} 98012
http_request_duration_seconds_bucket{service="checkout",le="+Inf"} 104230
```

## 4. Data model

A **series** is a metric name plus a sorted set of labels: `http_requests_total{service="checkout",code="500"}`. Its identity is the hash of that label set. Samples are `(timestamp, float64)` appended in time order.

```text
inverted index:  label=value -> postings list of series ids   (service="checkout" -> [17, 42, 99])
series store:    series id -> chunks of compressed samples, one chunk per ~2 h block
blocks:          immutable 2 h blocks on disk/object storage, compacted into larger blocks over time
```

**Cardinality** is the number of distinct label combinations. One label with user ids turns one metric into millions of series; that is the most common way to take down a metrics cluster. Enforce per-tenant series limits at ingestion and reject (with a visible error metric) rather than fall over.

## 5. High-level design

```text
apps/hosts --(scrape by agent, or push remote-write/OTLP)--> collectors/agents (batch, relabel, drop high-cardinality labels)
          -> ingestion gateway (auth tenant, rate + series limits) -> distributor (hash series -> ingester shard, RF 3)
          -> ingesters (in-memory head block, WAL; flush 2 h blocks) -> object storage (S3/GCS)
          -> compactor (merge blocks, dedupe replicas, build 5m/1h rollups, apply retention)
query:    query frontend (split by time, cache results) -> queriers (recent from ingesters, old from blocks)
alerting: rule evaluator (every 15-60 s, per tenant) -> alert manager (group, dedupe, silence, route) -> pager/chat
meta-monitoring: a separate, simpler Prometheus watches the platform itself
```

This is the shape of Cortex, Thanos, Mimir and VictoriaMetrics. A buffer such as Kafka between distributors and ingesters is optional: it absorbs bursts and allows replay, at the cost of latency and another system ([why a log helps](/learn/kafka/01-orientation/01-logs-vs-queues)).

## 6. Deep dive: push vs pull

| | Pull (Prometheus scrape) | Push (remote-write, OTLP, StatsD) |
|---|---|---|
| Target health | a failed scrape is itself a signal (`up == 0`) | silence is ambiguous: dead or idle? |
| Discovery | the server must discover targets (Kubernetes SD) | targets need to know where to send |
| Short-lived jobs | can be missed between scrapes (use a push gateway) | natural |
| Firewalls / NAT | the server must reach targets | outbound only |
| Load control | the server controls the scrape rate | clients can flood you: need limits |

At scale, most platforms do both: a local agent scrapes nearby targets (pull) and remote-writes to the central platform (push).

## 7. Deep dive: compression, downsampling, retention

**Gorilla compression** (Pelkonen et al., Facebook, 2015): timestamps arrive at near-constant intervals, so store the **delta of deltas** (usually 0, a single bit); values change slowly, so XOR each float with the previous and store only the meaningful bits. Average about 1.37 bytes per sample instead of 16.

```js run
// Delta-of-delta encoding of scrape timestamps: almost all zeros for a regular 10 s scrape.
const ts = [1000, 1010, 1020, 1030, 1041, 1051, 1061, 1071];
const deltas = ts.slice(1).map((t, i) => t - ts[i]);
const dod = deltas.slice(1).map((d, i) => d - deltas[i]);
console.log("first ts", ts[0], "first delta", deltas[0]);
console.log("delta-of-delta:", dod.join(" "));
const zeros = dod.filter(x => x === 0).length;
console.log(`${zeros}/${dod.length} values are 0 -> 1 bit each in Gorilla; others use a few bits`);
```

**Downsampling** keeps long ranges cheap: a 1-year graph at 15 s resolution is 2.1M points per series, which no screen can show. Rollups store, per bucket, **min, max, sum and count** (and for histograms, the summed buckets). Never store only the average: averages of averages are wrong whenever buckets have different counts (missed scrapes, restarts), and you cannot recover a max from averages. The query engine picks the coarsest resolution that still gives enough points for the requested step.

**Retention tiers**: raw for days, 5-minute rollups for months, 1-hour rollups for years, enforced by the compactor deleting whole blocks (deleting blocks is cheap; deleting individual samples is not).

## 8. Deep dive: queries and alerting

- **Counters** only go up, except on process restart where they reset to 0. `rate()` detects a decrease as a reset and adds the post-reset value, so restarts do not produce negative rates.
- **Histograms** aggregate across instances by summing bucket counts; quantiles come from the summed buckets (`histogram_quantile`), never from averaging per-instance p99s.
- Query frontend splits a 30-day query into daily pieces, runs them in parallel and caches completed days.
- **Recording rules** precompute expensive expressions (per-service error ratio) every minute.
- **Alerting** must be independent of dashboards: rule evaluators run close to the data, the alert manager deduplicates and groups (one page for 200 failing pods), supports silences and inhibition, and a **dead man's switch** alert fires continuously so its absence pages someone.
- SLO burn-rate alerts (module 09) are recording rules plus multi-window alert rules.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Per-tenant series limits | protects the cluster from cardinality bombs | some teams lose data until they fix labels |
| Rollups with min/max/sum/count | correct long-range graphs, cheap storage | more columns per point; histogram rollups are larger |
| Object storage for blocks | cheap, durable, unlimited retention | query latency for old data; needs caching |
| Replication factor 3 at ingest | survives an ingester loss | 3x write and memory cost, dedupe at query/compaction |
| Separate meta-monitoring | you find out when monitoring is down | another (small) system to run |

## Exercise: a time-series downsampling calculation

Raw gauge samples arrive every 10 s, but two scrapes in the second minute failed. Downsample into 60 s buckets keeping `min`, `max`, `sum` and `count` and print each bucket with its average (2 decimals). Then roll the two buckets up into one 120 s bucket **correctly** (combine sums and counts) and print its average, followed by the wrong "average of averages".

```js exercise id=sd-downsample
const samples = [
  [0, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 60],
  [60, 5], [70, 5], [80, 20],                              // t=90 and t=100 scrapes failed, t=110 missing too
];
const step = 60;
const buckets = {};   // start -> {min, max, sum, count}
// TODO fill buckets
for (const start of Object.keys(buckets).map(Number).sort((a, b) => a - b)) {
  const b = buckets[start];
  console.log(start, "min", b.min, "max", b.max, "sum", b.sum, "count", b.count, "avg", (b.sum / b.count).toFixed(2));
}
// TODO roll up
console.log("120s avg (correct)", "?");
console.log("avg of avgs (wrong)", "?");
```

```text expect id=sd-downsample
0 min 10 max 60 sum 210 count 6 avg 35.00
60 min 5 max 20 sum 30 count 3 avg 10.00
120s avg (correct) 26.67
avg of avgs (wrong) 22.50
```

```js solution id=sd-downsample
const samples = [
  [0, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 60],
  [60, 5], [70, 5], [80, 20],
];
const step = 60;
const buckets = {};
for (const [t, v] of samples) {
  const start = Math.floor(t / step) * step;
  const b = (buckets[start] ||= { min: Infinity, max: -Infinity, sum: 0, count: 0 });
  b.min = Math.min(b.min, v); b.max = Math.max(b.max, v); b.sum += v; b.count++;
}
const starts = Object.keys(buckets).map(Number).sort((a, b) => a - b);
for (const start of starts) {
  const b = buckets[start];
  console.log(start, "min", b.min, "max", b.max, "sum", b.sum, "count", b.count, "avg", (b.sum / b.count).toFixed(2));
}
const all = starts.map(s => buckets[s]);
const sum = all.reduce((s, b) => s + b.sum, 0), count = all.reduce((s, b) => s + b.count, 0);
console.log("120s avg (correct)", (sum / count).toFixed(2));
console.log("avg of avgs (wrong)", (all.reduce((s, b) => s + b.sum / b.count, 0) / all.length).toFixed(2));
```

## Exercise: counter rate across a restart

A counter is scraped every 15 s. The process restarted between t=30 and t=45, so the counter dropped. Compute the total increase the way `rate()` does (a decrease means a reset: count the new value from 0), then the per-second rate over the 60 s window (2 decimals). Also print the naive `last - first` result to see why reset handling matters.

```js exercise id=sd-counter-rate
const points = [[0, 100], [15, 160], [30, 220], [45, 40], [60, 100]];
// TODO
console.log("increase", 0);
console.log("rate/s", "0.00");
console.log("naive", 0);
```

```text expect id=sd-counter-rate
increase 220
rate/s 3.67
naive 0
```

```js solution id=sd-counter-rate
const points = [[0, 100], [15, 160], [30, 220], [45, 40], [60, 100]];
let increase = 0;
for (let i = 1; i < points.length; i++) {
  const prev = points[i - 1][1], cur = points[i][1];
  increase += cur >= prev ? cur - prev : cur;   // reset: the counter restarted from 0
}
const window = points[points.length - 1][0] - points[0][0];
console.log("increase", increase);
console.log("rate/s", (increase / window).toFixed(2));
console.log("naive", points[points.length - 1][1] - points[0][1]);
```

> Simplified: Prometheus `rate()` also extrapolates to the edges of the range window, so its result for this window would be slightly different. The reset rule is the same.

## Interview check

**Q: Push or pull for metrics collection?**
> Pull gives target-health signals for free (`up`) and server-controlled load, but needs discovery and network reach; push suits short-lived jobs, NAT and edge devices but needs rate and cardinality limits. Large platforms combine them: local agents scrape, then push to the central store.

**Q: What is cardinality and why does it matter so much?**
> The number of distinct label combinations, each a separate series in memory and in the index. A label with unbounded values (user id, request id, full URL) explodes series count, memory and query cost. Limit series per tenant at ingestion, drop or relabel bad labels, and put high-cardinality detail in logs or traces instead.

**Q: How do you store a year of metrics cheaply and still query it fast?**
> Compress (Gorilla delta-of-delta timestamps and XOR floats), write immutable blocks to object storage, downsample into 5 m and 1 h rollups keeping min/max/sum/count, apply retention by deleting whole blocks, and let the query layer choose the coarsest resolution that fits the step.

**Q: Why is averaging averages wrong in downsampling?**
> Buckets have different sample counts (missed scrapes, restarts), so each average carries a different weight. Store sum and count and divide at query time; store min and max explicitly because they cannot be recovered from averages.

**Q: How do you make sure you hear about it when monitoring itself breaks?**
> Run alert evaluation separately from dashboards, monitor the platform with an independent meta-monitoring instance, and use a dead man's switch: an always-firing alert whose absence at the receiver pages someone.
