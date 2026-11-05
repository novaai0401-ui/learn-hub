---
title: Windowing, state stores and EOS in Streams
description: Tumbling, hopping, sliding and session windows with event time and grace periods, RocksDB state stores with changelogs and standbys, and exactly_once_v2.
minutes: 18
objectives:
  - Choose a window type and handle late records with a grace period
  - Explain how state stores are made fault tolerant
  - Configure exactly_once_v2 and explain what it guarantees
---

## Explain it like I'm 10

Stream apps often need to count or sum "per time window", such as clicks per minute. Windowing defines those time buckets. State stores are where the app remembers running totals, and exactly-once settings stop totals from being counted twice after a crash.

Think of counting cars passing your window. Tumbling windows: separate jars for 9:00 to 9:05, 9:05 to 9:10. Hopping windows: overlapping jars that start every minute. Session windows: one jar per burst of cars, closing after a quiet gap. A car reported late (it passed at 9:04 but you hear at 9:06) still goes into the 9:00 jar if it arrives within the grace period.

Tiny example: 5-minute tumbling windows with 1-minute grace. Events at 9:01 and 9:03 count 2 for 9:00 to 9:05; an event stamped 9:04 arriving at 9:05:30 is still counted.

Words to know:
- **Event time**: when something happened, not when it arrived.
- **Tumbling / hopping / sliding / session window**: fixed / overlapping / around each event / activity-based.
- **Grace period**: how long late events are still accepted.
- **State store**: local storage for running results, often RocksDB.
- **Changelog topic**: a backup of a state store in Kafka.
- **Standby replica**: a warm copy of state on another instance.
- **exactly_once_v2**: the Streams exactly-once mode.

## Time

Kafka Streams uses **event time** by default: the record's timestamp (set by the producer or `LogAppendTime`), extracted via `TimestampExtractor`. **Stream time** per task is the max event time seen so far; windows close based on stream time, not the wall clock.

## Window types

| Window | Definition | Example |
|---|---|---|
| Tumbling | Fixed size, no overlap: `[0,5) [5,10)` | Orders per 5 minutes |
| Hopping | Fixed size, advance < size, overlapping | 10-min window every 1 min |
| Sliding | Defined by max time difference between records (since 2.7) | "two events within 30 s" |
| Session | Per key, closed by an inactivity gap; merges | User sessions with 30-min idle gap |

```java
orders.groupByKey()
      .windowedBy(TimeWindows.ofSizeAndGrace(Duration.ofMinutes(5), Duration.ofMinutes(1)))
      .count(Materialized.as("orders-per-5m"))
      .suppress(Suppressed.untilWindowCloses(Suppressed.BufferConfig.unbounded()))   // emit once, final
      .toStream()
      .to("orders-per-5m");
```

**Grace period**: a window accepts late (out-of-order) records until stream time passes `windowEnd + grace`. After that, late records are **dropped** (metric `dropped-records`). Without `suppress`, every update to a window is emitted downstream (many intermediate results); with `suppress(untilWindowCloses)`, one final result per window.

## Tumbling window simulation

```js run
// Tumbling windows of size 5 with grace 2, driven by stream time. Each record: [key, eventTime].
function tumbling(records, size, grace) {
  const windows = new Map(); let streamTime = -Infinity; const dropped = [], emitted = [];
  for (const [key, t] of records) {
    streamTime = Math.max(streamTime, t);
    const start = Math.floor(t / size) * size, end = start + size;
    if (streamTime >= end + grace) { dropped.push(`${key}@${t}`); continue; }
    const id = `${key}[${start},${end})`;
    windows.set(id, (windows.get(id) ?? 0) + 1);
    for (const [w, c] of windows) {                    // close windows past end+grace (suppress-style final emit)
      const wEnd = Number(w.match(/,(\d+)\)/)[1]);
      if (streamTime >= wEnd + grace) { emitted.push(`${w}=${c}`); windows.delete(w); }
    }
  }
  return { emitted, open: Object.fromEntries(windows), dropped };
}
const recs = [["a", 1], ["a", 3], ["b", 4], ["a", 6], ["a", 4], ["b", 9], ["a", 2], ["a", 12]];
console.log(JSON.stringify(tumbling(recs, 5, 2), null, 1));
```

`a@4` arrives late (stream time 6) but within grace, so it counts. `a@2` arrives at stream time 9 ≥ 5 + 2, so it is dropped.

## State stores

* Default store: **RocksDB** on local disk (in-memory stores available). Each store is backed by a **changelog topic** (`<app>-<store>-changelog`, compacted; windowed stores use `compact,delete`).
* On failure or reassignment a task **restores** its store by replaying the changelog. That can take minutes for large stores, which is why sticky assignment matters.
* `num.standby.replicas=1` keeps a warm copy on another instance; failover then needs only a short catch-up. KIP-441 (2.6) added warm-up replicas and probing rebalances so tasks only move once the target is caught up.
* Interactive queries let you read a store via `KafkaStreams#store(...)` and expose it over HTTP; you must route requests to the instance that owns the key (`queryMetadataForKey`).

## Exactly-once in Streams

```properties
application.id=revenue-app
processing.guarantee=exactly_once_v2      # since 3.0; brokers 2.5+ required
commit.interval.ms=100                     # default drops from 30000 to 100 under EOS
```

Under EOS, each task's output records, changelog writes and input offset commits go in one Kafka transaction. A crash aborts the open transaction and the task restarts from the last committed offsets with state restored from the changelog up to the last commit. The original `exactly_once` (one producer per task) was deprecated in 3.0 and removed in 4.0. Downstream consumers must use `read_committed` to benefit.

## Exercise: session windows

Implement `sessions(times, gap)` for one key: sort event times, start a new session whenever the difference from the previous event is **greater than** `gap`. Return sessions as `"start-end(count)"` strings.

```js exercise id=session-windows
function sessions(times, gap) {
  // TODO
  return [];
}
console.log(sessions([1, 2, 4, 15, 16, 40], 5).join(" "));
console.log(sessions([10, 3, 8], 5).join(" "));
```

```text expect id=session-windows
1-4(3) 15-16(2) 40-40(1)
3-10(3)
```

```js solution id=session-windows
function sessions(times, gap) {
  const ts = [...times].sort((a, b) => a - b), out = [];
  let cur = null;
  for (const t of ts) {
    if (cur && t - cur.end <= gap) { cur.end = t; cur.n++; }
    else { if (cur) out.push(cur); cur = { start: t, end: t, n: 1 }; }
  }
  if (cur) out.push(cur);
  return out.map(s => `${s.start}-${s.end}(${s.n})`);
}
console.log(sessions([1, 2, 4, 15, 16, 40], 5).join(" "));
console.log(sessions([10, 3, 8], 5).join(" "));
```

Real session windows also **merge** when a late record bridges two sessions; sorting first gives the same final result.

## Interview check

**Q: What is a grace period?**
> How long after a window's end, in stream time, late records are still accepted. After `end + grace`, the window is closed and late records are dropped.

**Q: Event time vs processing time?**
> Event time is when the event happened (record timestamp); processing time is when the app sees it. Streams windows on event time so replays and out-of-order data give correct results.

**Q: How is local state made fault tolerant?**
> Every store write also goes to a compacted changelog topic. A new owner restores from it; standby replicas keep warm copies to shorten failover.

**Q: What does exactly_once_v2 guarantee?**
> Each input record affects output topics and state stores exactly once, by committing outputs, changelog writes and input offsets in one transaction per task. External side effects are not covered.

**Q: Why might a Streams app take ten minutes to recover after a deploy?**
> Large state stores being restored from changelogs on new instances. Use static membership, standby replicas, persistent volumes for RocksDB (StatefulSets), and sticky task assignment.
