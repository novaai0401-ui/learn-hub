---
title: System design questions with Kafka
description: Worked design questions (order pipeline, real-time analytics, multi-region, front-end event ingestion) with the trade-offs an interviewer expects, and a capacity drill.
minutes: 22
objectives:
  - Structure a Kafka-centric design answer from requirements to failure modes
  - Choose keys, partitions, semantics and topology for a given workload
  - Defend trade-offs on ordering, delivery guarantees and multi-region replication
---

## Explain it like I'm 10

This lesson works through system design questions where Kafka plays a central role, like an online shop's order pipeline, collecting clicks from websites, and running across several regions. It shows a repeatable way to answer and the trade-offs interviewers want to hear.

Think of designing a new school canteen. First you ask: how many students, how fast at lunchtime, any allergies? Then you plan lines, kitchens and storage. Finally you check the numbers: can 3 cooks really feed 600 children in 30 minutes?

Tiny example: clickstream design. Browsers send events to a small collector service, not straight to Kafka. The collector writes to a "clicks" topic keyed by session id, with 24 partitions. A capacity drill: 50,000 events per second times 1 KB is 50 MB per second; times 3 replicas is 150 MB per second written across the brokers.

Words to know:
- **Design template**: a fixed order of steps for answering.
- **Requirements**: what the system must do and how fast.
- **Clickstream**: a stream of user interface events.
- **Multi-region**: running in several geographic locations.
- **Replication across regions (MirrorMaker, cluster linking)**: copying topics between clusters.
- **Capacity drill**: quick maths to size the system.

## A template

1. **Requirements**: throughput (avg/peak), record size, latency, ordering scope, delivery guarantee, retention/replay, consumers.
2. **Topics and keys**: one topic per event type or per aggregate stream; key for ordering and compaction.
3. **Partitions and RF**: from throughput and parallelism; RF 3, min ISR 2, rack-aware.
4. **Producers**: idempotent, acks=all, outbox if a DB is involved.
5. **Consumers**: groups per use case, commit strategy, idempotency, DLQ/retries.
6. **Schemas**: registry, compatibility mode, upgrade order.
7. **Failure modes and operations**: broker loss, AZ loss, region loss, poison pills, lag alerts, rebalances.

## Design 1: e-commerce order pipeline

* `orders.events` keyed by order ID (per-order lifecycle ordering), Avro with `BACKWARD_TRANSITIVE`.
* Order service writes order + outbox in Postgres; Debezium outbox router publishes.
* Payment, inventory, notification each in their own group; payment and inventory are saga participants with idempotent handlers (dedupe by event ID).
* Notification uses retry topics + DLQ (ordering not critical); payment retries in place briefly then parks the key (ordering critical).
* Analytics via a sink connector to the warehouse with upsert.

## Design 2: front-end clickstream ingestion

Browsers must **not** talk to Kafka directly (no browser protocol, credentials exposure, unbounded clients). Put a thin ingestion API (Node or the Strimzi Kafka Bridge) in front:

```text
 browser --(batch POST /events, sendBeacon on unload)--> ingest API (Node, stateless, HPA)
   --> Kafka "web.events" (key = sessionId, lz4, linger.ms=20, acks=all)
   --> Streams: sessionize (session windows, 30 min gap) -> "web.sessions"
   --> sink: object storage / warehouse; real-time dashboard via ksqlDB pull queries or a WebSocket fan-out service
```

* Key by session ID for per-session order; enough partitions for peak (front-end traffic is spiky; size for peak, not average).
* At-least-once with event IDs generated client-side for dedupe; schema in the registry, `FORWARD` compatibility if producers (front-end bundles cached in browsers) upgrade before consumers can.
* Back-pressure: if Kafka is unavailable the API buffers briefly then sheds load (HTTP 503) rather than exhausting memory.

## Design 3: multi-region

| Approach | How | Trade-off |
|---|---|---|
| Active-passive with MirrorMaker 2 | MM2 replicates topics (prefixed `us-east.orders`) and translates consumer offsets (checkpoints) | Async: RPO > 0; failover requires moving consumers to translated offsets |
| Active-active with MM2 | Each region writes locally, MM2 replicates both ways with prefixes to avoid loops | Conflicts and ordering across regions; consumers read local + remote topics |
| Stretched cluster | One cluster across 3 close regions/AZs, rack-aware RF 3, min ISR 2 | Synchronous: RPO 0, but cross-region latency on every `acks=all` write |
| Managed links | Confluent Cluster Linking, MSK Replicator | Offset-preserving mirror, vendor-specific |

Kafka offsets are not equal across clusters, which is why offset translation (MM2 `checkpoints` topic, `RemoteClusterUtils`) exists.

## Capacity drill

```js run
// Clickstream: 2M daily active users, 150 events/user/day, 800 bytes avg, peak = 6x average.
const users = 2_000_000, perUser = 150, bytes = 800, peakFactor = 6;
const avgEps = users * perUser / 86400;
const peakEps = avgEps * peakFactor;
const peakMBps = peakEps * bytes / 1e6;
const perPartitionMBps = 5;                // conservative consumer-side processing rate per partition
const partitions = Math.ceil(peakMBps / perPartitionMBps);
const retentionDays = 3, rf = 3;
const storageTB = avgEps * bytes * 86400 * retentionDays * rf / 1e12;
console.log(`avg ${Math.round(avgEps)} ev/s, peak ${Math.round(peakEps)} ev/s = ${peakMBps.toFixed(1)} MB/s`);
console.log(`partitions >= ${partitions} (round up to a multiple of brokers, add headroom)`);
console.log(`storage ~${storageTB.toFixed(2)} TB for ${retentionDays} days at RF ${rf} (before compression)`);
```

## Exercise: design checklist scorer

An interviewer marks a design answer. Write `score(design)` that awards one point for each: `acks === "all"`, `minIsr >= 2`, `rf >= 3`, `idempotentConsumers === true`, `dlq === true`, `schemaRegistry === true`, and `key` is not `null`. Return `"X/7"` plus the names of missing items in the order listed, as `"missing: a, b"` or `"missing: none"`.

```js exercise id=design-score
function score(d) {
  // TODO
  return "0/7 missing: none";
}
console.log(score({ acks: "all", minIsr: 2, rf: 3, idempotentConsumers: true, dlq: true, schemaRegistry: true, key: "orderId" }));
console.log(score({ acks: "1", minIsr: 1, rf: 3, idempotentConsumers: false, dlq: true, schemaRegistry: false, key: null }));
```

```text expect id=design-score
7/7 missing: none
2/7 missing: acks, minIsr, idempotentConsumers, schemaRegistry, key
```

```js solution id=design-score
function score(d) {
  const checks = [
    ["acks", d.acks === "all"], ["minIsr", d.minIsr >= 2], ["rf", d.rf >= 3],
    ["idempotentConsumers", d.idempotentConsumers === true], ["dlq", d.dlq === true],
    ["schemaRegistry", d.schemaRegistry === true], ["key", d.key !== null],
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([n]) => n);
  return `${checks.length - missing.length}/${checks.length} missing: ${missing.length ? missing.join(", ") : "none"}`;
}
console.log(score({ acks: "all", minIsr: 2, rf: 3, idempotentConsumers: true, dlq: true, schemaRegistry: true, key: "orderId" }));
console.log(score({ acks: "1", minIsr: 1, rf: 3, idempotentConsumers: false, dlq: true, schemaRegistry: false, key: null }));
```

## Interview check

**Q: Design a system where every order event must be processed exactly once and in order per order.**
> Key by order ID, RF 3 / min ISR 2 / acks=all, idempotent producer and outbox from the order DB, consumers process partitions sequentially and dedupe by event ID in the same DB transaction as their effect (or Kafka transactions if output is Kafka-only). DLQ only for permanent errors with a key-order guard.

**Q: Should a React app publish directly to Kafka?**
> No. Use an ingestion API or the Kafka REST/HTTP bridge: it authenticates users, validates and batches events, protects the cluster from unbounded clients, and keeps credentials server-side.

**Q: How would you replicate Kafka across regions?**
> MirrorMaker 2 (or a managed link) asynchronously for DR with offset translation; a stretched cluster only when regions are close enough to absorb synchronous `acks=all` latency and RPO must be zero.

**Q: How do you choose the key for a topic?**
> By the entity whose events must stay ordered and that consumers aggregate or join on (order ID, account ID, session ID), checking that its distribution is not too skewed.

**Q: How do you evolve an event schema used by many teams?**
> Registry with a transitive compatibility mode, additive changes with defaults, upgrade order per mode (consumers first for BACKWARD), new topic or versioned event type for breaking changes, and contract tests in CI.
