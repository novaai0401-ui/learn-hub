---
title: Consumer lag
description: How lag is measured in offsets and time, how to tell a slow consumer from a stuck one, and how to estimate catch-up time.
minutes: 14
objectives:
  - Compute offset lag per partition and per group
  - Convert offset lag to time lag and catch-up time
  - Recognise lag patterns and their usual causes
---

## Explain it like I'm 10

Consumer lag is how far behind a consumer group is: the gap between the newest record in a partition and where the group has read to. Watching lag tells you whether your readers are keeping up.

Think of a conveyor belt of sushi plates. The kitchen puts plates on, a diner takes them off. Lag is the number of plates waiting on the belt. If the diner eats slower than the kitchen cooks, the pile grows. If the diner has stopped eating entirely, the pile grows and nothing comes off at all: stuck, not just slow.

Tiny example: log end offset 1,200, committed offset 1,000: lag is 200 records. Producers add 50 per second, the consumer handles 70 per second, so it gains 20 per second and catches up in about 10 seconds.

Words to know:
- **Lag (in offsets)**: log end offset minus committed offset.
- **Lag (in time)**: how old the oldest unread record is.
- **Log end offset**: the next offset to be written.
- **Slow consumer**: lag grows but commits still move.
- **Stuck consumer**: commits stop moving entirely.
- **Catch-up time**: lag divided by (consume rate minus produce rate).

## Definitions

* **Offset lag** per partition = log-end offset (strictly, the high watermark the consumer can see; for `read_committed`, the LSO) − committed offset.
* **Group lag** = sum over partitions. **Max partition lag** matters more: one stuck partition hides inside a healthy total.
* **Time lag** = now − timestamp of the record at the committed offset. Easier to alert on ("we are 4 minutes behind") because offset lag depends on traffic rate.

Tools: `kafka-consumer-groups.sh --describe`, the consumer's own `records-lag-max` JMX metric, Burrow, kafka-lag-exporter / Kafka Exporter for Prometheus, or Strimzi's built-in Kafka Exporter.

```text
Sample output
GROUP    TOPIC   PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG
billing  orders  0          10450           10460           10
billing  orders  1          9800            15200           5400     <- one partition far behind
billing  orders  2          10111           10115           4
```

## Patterns

| Pattern | Likely cause |
|---|---|
| All partitions lag and grow steadily | Consumers too slow overall: add consumers (up to partition count), speed up processing |
| One partition lags | Hot key / skew, or a poison record retried forever on that partition |
| Lag constant, committed offset not moving at all | Consumer stuck or dead, or group has no members (check CONSUMER-ID column) |
| Sawtooth that resets periodically | Batch commits, or rebalances pausing consumption |
| Lag spikes during deploys | Eager rebalances; use cooperative/static membership |

## Lag calculator

```js run
const partitions = [
  { p: 0, logEnd: 10460, committed: 10450, inRate: 50,  procRate: 60 },
  { p: 1, logEnd: 15200, committed: 9800,  inRate: 50,  procRate: 55 },
  { p: 2, logEnd: 10115, committed: 10111, inRate: 50,  procRate: 60 },
];
let total = 0;
for (const x of partitions) {
  const lag = x.logEnd - x.committed; total += lag;
  const drain = x.procRate - x.inRate;
  const eta = lag === 0 ? "caught up" : drain <= 0 ? "never (falling behind)" : `${Math.ceil(lag / drain)} s to catch up`;
  console.log(`p${x.p}: lag=${lag} ~${(lag / x.inRate).toFixed(0)} s of traffic, ${eta}`);
}
console.log(`group lag=${total}, max=${Math.max(...partitions.map(x => x.logEnd - x.committed))}`);
```

Catch-up time = lag / (processing rate − incoming rate). If processing is not faster than incoming traffic the lag never drains; adding consumers only helps if partitions are spread (here partition 1 needs its own fix).

## Exercise: lag report

Write `report(offsets, timestamps, now)` where `offsets` maps partition to `{ end, committed }` and `timestamps` maps partition to the timestamp (ms) of the record **at** the committed offset (absent if caught up). Return `{ totalLag, maxLagPartition, timeLagMs }` where `timeLagMs` is the maximum over partitions of `now - timestamp` (0 for caught-up partitions).

```js exercise id=lag-report
function report(offsets, timestamps, now) {
  // TODO
  return { totalLag: 0, maxLagPartition: null, timeLagMs: 0 };
}
const offsets = { "orders-0": { end: 500, committed: 500 }, "orders-1": { end: 900, committed: 300 }, "orders-2": { end: 800, committed: 790 } };
const ts = { "orders-1": 1_000_000, "orders-2": 1_170_000 };
console.log(report(offsets, ts, 1_200_000));
```

```text expect id=lag-report
{
  "totalLag": 610,
  "maxLagPartition": "orders-1",
  "timeLagMs": 200000
}
```

```js solution id=lag-report
function report(offsets, timestamps, now) {
  let totalLag = 0, maxLag = -1, maxLagPartition = null, timeLagMs = 0;
  for (const [p, o] of Object.entries(offsets)) {
    const lag = o.end - o.committed;
    totalLag += lag;
    if (lag > maxLag) { maxLag = lag; maxLagPartition = p; }
    if (lag > 0 && timestamps[p] !== undefined) timeLagMs = Math.max(timeLagMs, now - timestamps[p]);
  }
  return { totalLag, maxLagPartition, timeLagMs };
}
const offsets = { "orders-0": { end: 500, committed: 500 }, "orders-1": { end: 900, committed: 300 }, "orders-2": { end: 800, committed: 790 } };
const ts = { "orders-1": 1_000_000, "orders-2": 1_170_000 };
console.log(report(offsets, ts, 1_200_000));
```

## Interview check

**Q: Lag is growing. What do you check first?**
> Whether it is all partitions or one (skew or poison record vs overall capacity), whether the committed offset moves at all (stuck vs slow), whether members are present and stable (rebalance loop), and processing latency of the downstream dependency.

**Q: Why alert on time lag rather than offset lag?**
> Offset lag depends on traffic volume: 10,000 records is seconds on a busy topic and hours on a quiet one. Time lag expresses the business impact directly.

**Q: Will adding consumers always reduce lag?**
> Only up to the partition count, and only if lag is spread across partitions. A single lagging partition is processed by one consumer regardless.

**Q: Lag reads as zero for a read_committed consumer but data is not arriving. Why?**
> Lag is measured to the LSO; an open (hanging) transaction holds the LSO back, so records after it are invisible though the log end moves. Check `kafka-transactions.sh` for hanging transactions.

**Q: How long to catch up 1,000,000 records if you process 3,000/s and 2,000/s arrive?**
> 1,000,000 / (3,000 − 2,000) = 1,000 s, about 17 minutes.
