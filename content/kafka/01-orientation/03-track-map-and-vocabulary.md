---
title: Track map and core vocabulary
description: Prerequisites, how this track is organised, and the twenty words you must use precisely in a Kafka interview.
minutes: 10
objectives:
  - Know what this track assumes and how its modules build on each other
  - Use core Kafka terms precisely
  - Trace one record from producer to consumer through the vocabulary
---

## Explain it like I'm 10

This lesson is the map for the whole Kafka track: what you should know first, how the modules build on each other, and the key words you must use precisely in an interview.

Think of the first day at a new school. You get a building map, a timetable, and a list of words everyone uses ("homeroom", "period", "assembly"). Knowing the words exactly matters: if you say "classroom" when you mean "assembly hall", people get confused.

Tiny example: tracing one record. A producer sends "order 7" with key "customer-3". The key decides it lands in partition 1. The leader broker for partition 1 writes it at offset 52, followers copy it, and then a consumer in the "billing" group reads offset 52 and commits 53, meaning "next I want 53".

Words to know:
- **Producer / consumer**: writes records / reads records.
- **Key**: a value that decides which partition a record goes to.
- **Partition / offset**: an ordered slice of a topic / a position in it.
- **Leader / follower**: the replica that handles writes / copies that follow it.
- **Replica**: one copy of a partition.
- **Commit**: a consumer saving the next offset it will read.

## Prerequisites

* JavaScript (all runnable cells are JS simulations; no imports, no network).
* Basic networking (TCP, TLS) and a rough idea of disks and replication.
* For later modules: Docker/Kubernetes basics (module 09), and Java/Spring familiarity for the static Java and Spring Kafka examples (module 08).

## How the track is organised

| Module | Focus | Simulations you will run |
|---|---|---|
| 02 Architecture | Brokers, partitions, segments, KRaft | segment and offset index lookup |
| 03 Replication | ISR, acks, high watermark | acks/ISR durability table, HW advancement |
| 04 Producers | Partitioners, batching, idempotence | murmur2 partitioner, sequence dedupe |
| 05 Consumers | Groups, rebalancing, commits, lag | range/round-robin/sticky assignors, crash replay, lag |
| 06 Semantics and storage | EOS, compaction, schemas | transaction visibility, compaction, compatibility checker |
| 07 Connect and Streams | CDC, KStream/KTable, windows | table materialisation, tumbling windows |
| 08 Clients and security | kafkajs, Java, Spring, SASL/ACLs | ACL authorizer |
| 09 Operations | Sizing, monitoring, DLQ, Strimzi | partition sizing, retry-topic router |
| 10 Patterns | Outbox, event sourcing, sagas, comparisons | outbox relay, saga orchestration |
| 11 Interview prep | Rapid-fire, scenarios, design | mixed drills |

Every simulation states where it simplifies. Real commands, configs and YAML are shown as static blocks with "Sample output" labels.

## Vocabulary

| Term | Precise meaning |
|---|---|
| Record | Key (optional), value, timestamp, headers. Stored inside a record batch. |
| Topic | Named stream, split into partitions. |
| Partition | Ordered, append-only log. Unit of ordering, parallelism and replication. |
| Offset | Position of a record in one partition. Monotonic, never reused. |
| Broker | Server that stores partition replicas and serves clients. |
| Controller | Node in the KRaft quorum managing cluster metadata (leaders, ISR, topics). |
| Replica | Copy of a partition on a broker; one leader, the rest followers. |
| ISR | In-sync replicas: those caught up with the leader within `replica.lag.time.max.ms`. |
| High watermark | Highest offset replicated to all ISR members; consumers read only below it. |
| Producer | Client that appends records; picks partition via the partitioner. |
| Consumer group | Set of consumers sharing a `group.id`; each partition goes to one member. |
| Group coordinator | Broker managing a group's membership and committed offsets (`__consumer_offsets`). |
| Committed offset | The next offset a group will read for a partition. |
| Lag | Log-end offset (or high watermark) minus committed offset. |
| Retention | Deleting old segments by time or size. |
| Compaction | Keeping only the latest value per key. |

## Trace a record

```js run
// One record's journey, as a list of steps a real cluster performs.
const record = { key: "user-7", value: "{\"total\":42}" };
const partitions = 3;
const partition = [...record.key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % partitions; // toy hash, not murmur2
const steps = [
  `producer: serialize key/value, partitioner picks partition ${partition}`,
  `producer: add to batch for orders-${partition}, send when batch.size or linger.ms is hit`,
  `leader broker: append batch to active segment, assign offsets`,
  `followers: fetch from leader, append, report their log end offset`,
  `leader: advance high watermark when all ISR have it; ack the producer (acks=all)`,
  `consumer: fetch below high watermark, process, commit offset+1`,
];
steps.forEach((s, i) => console.log(`${i + 1}. ${s}`));
```

## Exercise: match the term

Write `define(term)` returning the short definition from the table for `"offset"`, `"isr"`, and `"lag"` (exact strings shown in the expected output). Return `"unknown"` otherwise.

```js exercise id=define-terms
function define(term) {
  // TODO
  return "unknown";
}
["offset", "isr", "lag", "zookeeper"].forEach(t => console.log(`${t}: ${define(t)}`));
```

```text expect id=define-terms
offset: position of a record in one partition
isr: replicas caught up with the leader
lag: log-end offset minus committed offset
zookeeper: unknown
```

```js solution id=define-terms
function define(term) {
  const d = {
    offset: "position of a record in one partition",
    isr: "replicas caught up with the leader",
    lag: "log-end offset minus committed offset",
  };
  return d[term] ?? "unknown";
}
["offset", "isr", "lag", "zookeeper"].forEach(t => console.log(`${t}: ${define(t)}`));
```

## Interview check

**Q: What is the unit of ordering in Kafka?**
> The partition. Within a partition offsets are strictly ordered; across partitions there is no global order.

**Q: What is the unit of parallelism for consumers?**
> Also the partition. Within one group a partition is consumed by exactly one member, so more members than partitions leaves some idle.

**Q: Where are committed offsets stored?**
> In the internal compacted topic `__consumer_offsets`, written by the group coordinator broker. (Very old clients stored them in ZooKeeper.)

**Q: Is the offset a global ID for a record?**
> No. It is unique only within a partition. A record is identified by (topic, partition, offset).

**Q: What is the difference between the broker and the controller?**
> Brokers store data and serve clients. Controllers (the KRaft quorum) manage metadata: topic creation, partition leadership and ISR changes. In small clusters one process can play both roles (combined mode), which is not recommended for production.
