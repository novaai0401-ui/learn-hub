---
title: Kafka vs RabbitMQ, Pulsar, SQS and Kinesis
description: A senior-level comparison of messaging and streaming systems by model, ordering, retention, scaling and operations, and how to choose.
minutes: 15
objectives:
  - Compare log-based and queue-based systems on concrete dimensions
  - Explain what Pulsar's architecture changes relative to Kafka
  - Justify a technology choice for a given workload
---

## Explain it like I'm 10

Kafka is not the only messaging system. RabbitMQ, Pulsar, Amazon SQS and Amazon Kinesis each solve similar problems in different ways. A senior engineer can explain the differences and pick the right one.

Think of ways to send messages in a town. A post office (RabbitMQ, SQS) delivers each letter to one person and then forgets it. A town notice board (Kafka, Kinesis) keeps notices up for weeks so anyone can read them, in order, as often as they like. Pulsar is a notice board whose storage is kept in a separate warehouse, so the board itself is easy to grow.

Tiny example: you need to send "resize this photo" jobs to whoever is free: a queue fits. You need ten different teams to replay the last week of orders: a log like Kafka fits.

Words to know:
- **Queue**: messages removed after one consumer handles them.
- **Log / stream**: messages kept and replayable by many readers.
- **RabbitMQ**: a message broker built around queues and routing.
- **Pulsar**: a streaming system separating serving from storage.
- **SQS**: Amazon's managed queue service.
- **Kinesis**: Amazon's managed stream service.
- **Retention**: how long messages are kept.

## The comparison

| | Kafka | RabbitMQ | Pulsar | Amazon SQS | Amazon Kinesis Data Streams |
|---|---|---|---|---|---|
| Model | Partitioned log | Broker with exchanges and queues (also Streams since 3.9) | Log (segments in BookKeeper), topics with subscriptions | Managed queue | Managed partitioned log (shards) |
| Consumption | Pull, offsets per group | Push, per-message ack | Exclusive, failover, shared, key_shared subscriptions | Pull, visibility timeout, per-message delete | Pull, per-shard iterators, checkpoints (KCL) |
| Ordering | Per partition | Per queue (single consumer) | Per partition; key_shared per key | FIFO queues per message group | Per shard |
| Retention / replay | Configurable, replay any time | Removed on ack (Streams/quorum queues differ) | Configurable, tiered storage native | Max 14 days, no replay after delete | 24 h default, up to 365 days |
| Routing | By topic and key only | Rich: direct, topic, fanout, headers exchanges | Topics, namespaces, multi-tenancy | None (SNS for fan-out) | By partition key |
| Delays / priorities | Not native | Priorities, TTL, DLX, delayed plugin | Delayed delivery | Delay queues, per-message delay | No |
| Throughput | Very high | Moderate-high | Very high | High (managed) | Per shard: 1 MB/s or 1000 rec/s in, 2 MB/s out |
| Storage/compute | Coupled on brokers (tiered storage decouples old data) | Coupled | Decoupled: stateless brokers + BookKeeper bookies | Managed | Managed |
| Exactly-once | Transactions within Kafka | No | Transactions | FIFO dedupe window 5 min | No (at-least-once) |
| Ops burden | Medium (KRaft simplified) | Low-medium | High (brokers, bookies, metadata store) | None | Low |

## Pulsar in one paragraph

Pulsar separates serving (stateless brokers) from storage (Apache BookKeeper). A topic's data is a sequence of ledgers spread over bookies, so adding storage nodes does not require moving partitions, and broker failover is fast because brokers hold no data. Costs: more components to run and fewer engineers who know it. Kafka's tiered storage and KRaft have narrowed the gap.

## Queues for Kafka

**Share groups** (KIP-932) were early access in 4.0, a preview in 4.1, and are **production-ready from Kafka 4.2**. Consumers in a share group consume the **same partition cooperatively**, with per-record acknowledgement (accept, release, reject), acquisition-lock timeouts, redelivery and a delivery-count limit. That gives work-queue semantics without the one-consumer-per-partition limit. What it does not give you: per-key ordering, priorities, per-message TTL or delayed delivery, which RabbitMQ and SQS do have. So the precise answer is "Kafka can now serve work queues on a topic", not "Kafka replaced RabbitMQ". Details are in lesson 06/04.

## Choosing

```js run
// A tiny decision helper: score each system for a workload's requirements (1 = needed).
const caps = {
  Kafka:    { replay: 1, highThroughput: 1, perMessageRouting: 0, delays: 0, noOps: 0, streamProcessing: 1, longRetention: 1 },
  RabbitMQ: { replay: 0, highThroughput: 0, perMessageRouting: 1, delays: 1, noOps: 0, streamProcessing: 0, longRetention: 0 },
  Pulsar:   { replay: 1, highThroughput: 1, perMessageRouting: 0, delays: 1, noOps: 0, streamProcessing: 0, longRetention: 1 },
  SQS:      { replay: 0, highThroughput: 1, perMessageRouting: 0, delays: 1, noOps: 1, streamProcessing: 0, longRetention: 0 },
  Kinesis:  { replay: 1, highThroughput: 1, perMessageRouting: 0, delays: 0, noOps: 1, streamProcessing: 0, longRetention: 1 },
};
function rank(needs) {
  return Object.entries(caps)
    .map(([name, c]) => [name, needs.filter(n => c[n]).length])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([n, s]) => `${n}:${s}/${needs.length}`).join(" ");
}
console.log("event backbone:", rank(["replay", "highThroughput", "streamProcessing", "longRetention"]));
console.log("task queue:    ", rank(["delays", "noOps", "perMessageRouting"]));
```

The scores are a teaching device, not a benchmark. The real discussion is about which constraint dominates.

## Exercise: pick a system

Write `pick(req)` returning `"Kafka"`, `"RabbitMQ"`, `"SQS"` or `"Kinesis"` with these rules in order: if `req.replay` and `req.managedOnly` → `"Kinesis"`; if `req.replay` → `"Kafka"`; if `req.perMessageRouting` → `"RabbitMQ"`; otherwise `"SQS"`.

```js exercise id=pick-system
function pick(req) {
  // TODO
  return "Kafka";
}
console.log(pick({ replay: true }));
console.log(pick({ replay: true, managedOnly: true }));
console.log(pick({ perMessageRouting: true }));
console.log(pick({ managedOnly: true }));
```

```text expect id=pick-system
Kafka
Kinesis
RabbitMQ
SQS
```

```js solution id=pick-system
function pick(req) {
  if (req.replay && req.managedOnly) return "Kinesis";
  if (req.replay) return "Kafka";
  if (req.perMessageRouting) return "RabbitMQ";
  return "SQS";
}
console.log(pick({ replay: true }));
console.log(pick({ replay: true, managedOnly: true }));
console.log(pick({ perMessageRouting: true }));
console.log(pick({ managedOnly: true }));
```

(In practice "managed Kafka" — Amazon MSK, Confluent Cloud, Aiven, Red Hat's managed offerings — is often the answer to "replay but managed".)

## Interview check

**Q: Kafka vs RabbitMQ in one breath?**
> Kafka is a durable, replayable partitioned log for high-throughput event streams with many independent consumers; RabbitMQ is a message broker with rich routing, per-message acks, priorities and delays for task distribution and integration.

**Q: What is Pulsar's key architectural difference?**
> Compute and storage are separated: stateless brokers serve topics stored in BookKeeper, so scaling storage and broker failover do not move partition data.

**Q: When would you pick SQS?**
> Simple work queues on AWS where you want no operations, per-message visibility timeouts and DLQs, and do not need replay or high fan-out (use SNS + SQS for fan-out).

**Q: Kinesis vs Kafka?**
> Both are partitioned logs. Kinesis is fully managed with fixed per-shard limits and shorter default retention; Kafka offers higher limits, compaction, transactions, Streams/Connect ecosystem, and portability, with more to operate (or use MSK/Confluent Cloud).

**Q: Can Kafka do work-queue semantics?**
> Classic consumer groups give one consumer per partition with offset-based progress, not per-message acks. Share groups (KIP-932, production-ready from 4.2) add per-record acks, lock-timeout redelivery and cooperative consumption of a partition, without ordering guarantees.
