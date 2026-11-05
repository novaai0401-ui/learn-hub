---
title: Quotas, fetch tuning and tiered storage
description: How client quotas throttle noisy tenants, which consumer fetch settings trade latency for throughput, and how tiered storage is configured and where it does not apply.
minutes: 14
objectives:
  - Configure produce, fetch and request quotas and explain how throttling works
  - Tune fetch.min.bytes, fetch.max.wait.ms and the fetch size limits
  - Enable tiered storage and state its limits
---

## Explain it like I'm 10

This lesson covers three tuning tools. Quotas stop one noisy app from hogging the cluster. Fetch settings let consumers choose between quick answers and bigger, more efficient reads. Tiered storage moves old data to cheap remote storage.

Quotas: like a playground rule that each child gets the slide for at most five turns a minute, so no one blocks everyone else.

Fetch tuning: a waiter can bring each dish as soon as it is ready (low latency) or wait until the whole table's order is ready (better efficiency).

Tiered storage: recent toys stay in your room; old toys go to the attic but can still be fetched.

Tiny example: client "reports" is limited to 10 MB per second; when it goes faster, the broker delays its responses. A consumer sets fetch.min.bytes to 64 KB and fetch.max.wait.ms to 200, getting bigger batches. A topic keeps 1 day on local disk and 90 days in object storage.

Words to know:
- **Quota**: a limit on bytes or request time per client.
- **Throttling**: slowing a client that exceeds its quota.
- **fetch.min.bytes / fetch.max.wait.ms**: minimum data to wait for / longest wait.
- **Tiered storage**: older segments kept in remote storage like S3.
- **Local retention**: how much stays on broker disks.

## Client quotas

On a shared cluster, one runaway producer can saturate a broker's network for every tenant. **Quotas** cap usage per `user`, per `client-id`, or per both, and the limit applies **per broker**.

| Quota | Unit | Config key |
|---|---|---|
| Produce bandwidth | bytes/s | `producer_byte_rate` |
| Fetch bandwidth | bytes/s | `consumer_byte_rate` |
| Request time | % of one network/IO thread | `request_percentage` |
| Partition mutations | mutations/s | `controller_mutation_rate` (create/delete topics and partitions) |

```bash
bin/kafka-configs.sh --bootstrap-server kafka:9092 --alter \
  --add-config 'producer_byte_rate=10485760,consumer_byte_rate=20971520' \
  --entity-type users --entity-name analytics
bin/kafka-configs.sh --bootstrap-server kafka:9092 --describe --entity-type users --entity-name analytics
```

Throttling does **not** return an error. The broker measures the rate over a sliding window (`quota.window.num` 11 samples × `quota.window.size.seconds` 1 s). When a client is over its quota, the broker still answers but returns a `throttle_time_ms` and mutes that client's channel for that long. The client also backs off. Producers simply see higher latency, and the client metrics `produce-throttle-time-avg` and `fetch-throttle-time-avg` show it. In Strimzi, quotas sit in `KafkaUser.spec.quotas`.

The delay is roughly `(observedRate - quota) / quota × window`, which is long enough to pull the average back down to the quota.

## Exercise: throttle time

Implement `throttleMs(observedBytesPerSec, quotaBytesPerSec, windowMs)` with the formula above, rounded to an integer, and 0 when the client is within quota.

```js exercise id=quota-throttle
function throttleMs(observed, quota, windowMs) {
  // TODO
  return 0;
}
console.log(throttleMs(15_000_000, 10_000_000, 11_000));
console.log(throttleMs(9_000_000, 10_000_000, 11_000));
console.log(throttleMs(12_000_000, 10_000_000, 11_000));
```

```text expect id=quota-throttle
5500
0
2200
```

```js solution id=quota-throttle
function throttleMs(observed, quota, windowMs) {
  if (observed <= quota) return 0;
  return Math.round(((observed - quota) / quota) * windowMs);
}
console.log(throttleMs(15_000_000, 10_000_000, 11_000));
console.log(throttleMs(9_000_000, 10_000_000, 11_000));
console.log(throttleMs(12_000_000, 10_000_000, 11_000));
```

## Consumer fetch tuning

| Setting | Default | Effect |
|---|---|---|
| `fetch.min.bytes` | 1 | Broker waits until at least this much data is available... |
| `fetch.max.wait.ms` | 500 | ...or this long, whichever comes first |
| `max.partition.fetch.bytes` | 1 MiB | Per-partition cap per fetch (a larger first batch is still returned, so progress is never blocked) |
| `fetch.max.bytes` | 50 MiB | Cap per fetch response |
| `max.poll.records` | 500 | Records handed to the app per `poll()`; does not change the fetch size |

Raising `fetch.min.bytes` (for example to 64 KiB) means fewer, larger fetches, which cuts broker CPU and request rate. The cost is up to `fetch.max.wait.ms` of extra latency on quiet topics.

```js run
// When does a fetch return? Data arrives at `rateBytesPerMs`.
function fetchReturnsAfter(minBytes, maxWaitMs, rateBytesPerMs) {
  const fillMs = rateBytesPerMs > 0 ? Math.ceil(minBytes / rateBytesPerMs) : Infinity;
  return Math.min(fillMs, maxWaitMs);
}
for (const [label, rate] of [["busy topic (1 MB/s)", 1000], ["quiet topic (1 KB/s)", 1], ["idle topic", 0]]) {
  console.log(`${label.padEnd(22)} min=1B: ${fetchReturnsAfter(1, 500, rate)} ms   min=64KiB: ${fetchReturnsAfter(65536, 500, rate)} ms`);
}
```

How to read the output. At 1 MB/s a 64 KiB minimum fills in about 66 ms, so a busy partition pays a small, bounded delay. A quiet partition always waits the full 500 ms `fetch.max.wait.ms`. That is the trade: raise `fetch.min.bytes` where throughput matters, and lower `fetch.max.wait.ms` too if quiet-topic latency matters. In real Kafka the minimum counts bytes across all partitions in the fetch, not one partition.

## Tiered storage (KIP-405)

Early access in 3.6, **production-ready in 3.9**. Closed segments are copied to object storage through a pluggable `RemoteStorageManager`. Brokers keep only a local tail.

```properties
# broker
remote.log.storage.system.enable=true
remote.log.storage.manager.class.name=<plugin class, e.g. an S3 RSM implementation>
# topic
remote.storage.enable=true
local.retention.ms=86400000      # keep 1 day on local disk
retention.ms=2592000000          # 30 days in total, most of it remote
```

* Only **closed** segments are tiered. The active segment is always local.
* Consumers reading old offsets fetch from remote storage through the broker, so the first read is slower than a page-cache hit.
* **Compacted topics are not supported** for tiering.
* The gains: broker disks size to the local tail, so replacing or adding a broker copies far less data, and retention becomes cheap.

## Interview check

**Q: A tenant's batch job slows the whole cluster. What do you do?**
> Set a `producer_byte_rate` or `consumer_byte_rate` quota for that user or client-id, and a `request_percentage` quota if it floods small requests. Throttling delays responses rather than failing them. Watch the throttle-time client metrics to confirm.

**Q: Is a quota cluster-wide?**
> No, it is enforced per broker. A 10 MB/s user quota on 6 brokers lets the client push up to about 60 MB/s in total if its partitions are spread across all brokers.

**Q: How do you make consumers cheaper for brokers without hurting busy-topic latency much?**
> Raise `fetch.min.bytes` so the broker batches responses, and bound the latency with `fetch.max.wait.ms`. On a busy topic the minimum fills in tens of milliseconds (64 KiB at 1 MB/s is about 66 ms). On a quiet topic you pay the full max wait, so lower `fetch.max.wait.ms` if that latency matters.

**Q: What does tiered storage not do?**
> It does not tier the active segment or compacted topics, and it does not make reads of old data as fast as local reads. It also does not change offsets or the client API.

**Q: What does `max.poll.records` control?**
> How many already-fetched records one `poll()` returns to the application. It bounds per-poll processing time (and so the risk of exceeding `max.poll.interval.ms`), not network fetch size.
