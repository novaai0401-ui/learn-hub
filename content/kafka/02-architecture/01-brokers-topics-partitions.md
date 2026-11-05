---
title: Brokers, topics and partitions
description: How a topic is split into partitions, how partitions are placed on brokers, and what that means for ordering and throughput.
minutes: 14
objectives:
  - Explain why partitions exist and what they guarantee
  - Describe replica placement across brokers and racks
  - Predict the consequences of adding partitions to a keyed topic
---

## Explain it like I'm 10

A Kafka topic is split into partitions, and those partitions are spread across several servers called brokers. This splitting is what lets Kafka handle huge amounts of data, but it also decides what order you can rely on.

Think of a supermarket with several checkout lanes. One lane is a partition. Customers in the same lane are served in order, but there is no promised order between lanes. More lanes means more customers served at once. Each lane is staffed in one store branch (broker), with backup copies kept in other branches.

Tiny example: topic "clicks" has 3 partitions on brokers 1, 2 and 3. All clicks from user "mia" go to partition 2 because of her key, so her clicks stay in order. Bob's clicks in partition 0 may be read before or after hers.

Where the picture stops working: if you add partitions later, the same key may start going to a different lane, breaking per-key order across the change.

Words to know:
- **Broker**: a Kafka server that stores partitions.
- **Partition**: an ordered, append-only slice of a topic.
- **Replica placement**: which brokers hold copies of each partition.
- **Ordering guarantee**: order is kept only within one partition.
- **Throughput**: how much data per second the system handles.

## Partitions are the whole game

A topic is just a name. The real objects are **partitions**: each is an independent ordered log, replicated across brokers. Partitions give you:

* **Parallelism**: producers write to many partitions at once; a group can have up to N active consumers for N partitions.
* **Ordering**: strict order within a partition, none across partitions.
* **Placement**: each partition's replicas live on different brokers, so load and failure are spread.

```text
Topic "orders", 3 partitions, replication factor 3, 3 brokers

            broker 1          broker 2          broker 3
 orders-0   [LEADER]          follower          follower
 orders-1   follower          [LEADER]          follower
 orders-2   follower          follower          [LEADER]
```

Leadership is spread so each broker handles a share of the produce/fetch traffic. Clients talk directly to the **leader** of each partition (and, with KIP-392 since 2.4, consumers may fetch from a nearby follower via `client.rack` and `replica.selector.class`).

## Replica placement

When you create a topic without an explicit assignment, Kafka places replicas round-robin across brokers with a random starting offset, and with `broker.rack` set it spreads each partition's replicas across racks (availability zones). The first replica in the list is the **preferred leader**; `auto.leader.rebalance.enable=true` (default) moves leadership back to it after a failure recovers.

```js run
// Simplified rack-aware round-robin placement (real Kafka also randomises the start broker
// and shifts follower positions; this shows the idea, not the exact algorithm).
const brokers = [ {id:1,rack:"a"}, {id:2,rack:"b"}, {id:3,rack:"c"}, {id:4,rack:"a"}, {id:5,rack:"b"}, {id:6,rack:"c"} ];
// interleave by rack: a,b,c,a,b,c
function place(partitions, rf) {
  const out = [];
  for (let p = 0; p < partitions; p++) {
    const replicas = [];
    for (let r = 0; r < rf; r++) replicas.push(brokers[(p + r) % brokers.length].id);
    out.push({ partition: p, replicas, racks: replicas.map(id => brokers.find(b => b.id === id).rack).join("") });
  }
  return out;
}
place(4, 3).forEach(x => console.log(`p${x.partition} replicas=${x.replicas} racks=${x.racks} leader=${x.replicas[0]}`));
```

Every partition ends up with one replica per rack, so losing a whole zone loses at most one copy.

## Adding partitions

You can increase a topic's partition count but **never decrease** it.

```bash
bin/kafka-topics.sh --bootstrap-server localhost:9092 --alter --topic orders --partitions 6
```

The trap: the default partitioner maps a key with `hash(key) % numPartitions`. Change `numPartitions` and most keys move to a different partition. Old records for a key stay in the old partition, new ones go to the new partition, and per-key ordering across that boundary is broken. Stateful consumers (and Kafka Streams state) keyed by partition also break. Plan partition counts up front, or migrate to a new topic.

## Exercise: how many keys move?

Using the toy hash below (`hash(key) % n`), count how many of the 1000 keys `key-0`..`key-999` land in a different partition when going from 6 to 8 partitions, and from 6 to 12. Print both counts.

```js exercise id=keys-move
const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
function moved(from, to) {
  // TODO: count keys whose partition changes
  return 0;
}
console.log(`6 -> 8: ${moved(6, 8)}`);
console.log(`6 -> 12: ${moved(6, 12)}`);
```

```text expect id=keys-move
6 -> 8: 739
6 -> 12: 502
```

```js solution id=keys-move
const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
function moved(from, to) {
  let n = 0;
  for (let i = 0; i < 1000; i++) { const h = hash(`key-${i}`); if (h % from !== h % to) n++; }
  return n;
}
console.log(`6 -> 8: ${moved(6, 8)}`);
console.log(`6 -> 12: ${moved(6, 12)}`);
```

Even doubling (6 to 12) moves about half the keys. Kafka has no consistent hashing for partitions.

## Interview check

**Q: Why can you not reduce the partition count of a topic?**
> Partitions hold data with offsets that consumers have committed against. Merging logs would break offsets and ordering, so Kafka only supports adding. To shrink, create a new topic and migrate.

**Q: What happens to key ordering when you add partitions?**
> `hash % n` changes for most keys, so new records for a key may go to a different partition than older ones. Per-key order across the change is lost, and anything keyed by partition (state, caches) must be rebuilt.

**Q: Who do producers and consumers talk to for a given partition?**
> The partition leader, found from metadata. Consumers can fetch from a follower in the same rack if `client.rack` and a rack-aware replica selector are configured (KIP-392, 2.4+).

**Q: How does rack awareness help?**
> With `broker.rack` set, replicas of a partition are spread across racks/AZs, so an AZ outage loses at most one replica per partition if RF is at least the number of racks.

**Q: What is a preferred leader and why does it matter?**
> The first replica in the assignment. Kafka moves leadership back to it (automatic leader rebalance) so leader load stays balanced after broker restarts.
