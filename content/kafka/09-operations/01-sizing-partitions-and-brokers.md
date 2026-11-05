---
title: Sizing partitions and brokers
description: Choosing partition counts from throughput and consumer parallelism, the real costs of too many partitions, and back-of-envelope broker capacity maths.
minutes: 16
objectives:
  - Derive a partition count from target throughput and per-partition rates
  - Explain the costs of very high partition counts
  - Estimate disk and network capacity for a cluster
---

## Explain it like I'm 10

Sizing means choosing how many partitions a topic needs and how many brokers the cluster needs, using simple maths about how much data flows in and how fast it can be processed.

Think of opening checkout lanes for a busy day. If each cashier can serve 10 customers a minute and you expect 60 a minute, you need at least 6 lanes, maybe 8 for safety. But too many lanes costs money: each needs staff, lights and supervision.

Tiny example: you need 100 MB per second. One partition's consumer can handle 10 MB per second, so you need at least 10 partitions, and up to 10 consumers can share them. With replication factor 3, the cluster writes 300 MB per second in total; if each broker safely handles 100 MB per second, you need at least 3 brokers, plus headroom.

Where the picture stops working: unlike lanes, partition counts are hard to change later without disturbing per-key order, so plan ahead.

Words to know:
- **Partition count**: how many partitions a topic has.
- **Throughput**: data per second.
- **Consumer parallelism**: how many consumers can work at once (at most one per partition in a group).
- **Headroom**: spare capacity for spikes and failures.
- **Too many partitions**: more files, memory, and slower leader elections.

## Partition count formula

```text
 partitions >= max( target_throughput / producer_throughput_per_partition,
                    target_throughput / consumer_throughput_per_partition,
                    max_consumer_instances_you_want_in_one_group )
```

Measure per-partition throughput with `kafka-producer-perf-test.sh` / `kafka-consumer-perf-test.sh` on your hardware and record size; consumer-side processing (DB writes, HTTP calls) is usually the bottleneck, not Kafka. Then add headroom for growth, because **adding partitions later remaps keys**.

```bash
bin/kafka-producer-perf-test.sh --topic perf --num-records 2000000 --record-size 1000 \
  --throughput -1 --producer-props bootstrap.servers=kafka:9092 acks=all linger.ms=10 compression.type=lz4
```

```text
Sample output
2000000 records sent, 187441.6 records/sec (178.76 MB/sec), 152.33 ms avg latency, 612.00 ms max latency,
141 ms 50th, 298 ms 95th, 401 ms 99th, 577 ms 99.9th.
```

## Costs of too many partitions

* **Open files and memory**: each partition replica has segment files and index mmaps; each producer keeps a batch buffer per partition it writes.
* **Recovery and failover**: more leaders to move on broker failure. KRaft removed most of the controller bottleneck, but recovery of unflushed logs after an unclean shutdown still scales with partitions.
* **End-to-end latency**: a follower fetches for all partitions it replicates; with `acks=all` many partitions per broker pair means more replication work per request.
* **Rebalance and Streams task count** grow with partitions.

Rules of thumb (verify for your version and hardware): stay within low thousands of partition replicas per broker for classic setups; KRaft clusters are tested far higher at the cluster level, but per-broker limits come from disk, memory and file handles. Prefer a moderate count (e.g. 6–48 for a busy topic) over defaulting to hundreds.

## Capacity maths

```js run
function capacity({ mbInPerSec, rf, retentionDays, consumerGroups, brokers, diskHeadroom = 0.6 }) {
  const writeMb = mbInPerSec * rf;                          // leader write + follower writes
  const replicationOutMb = mbInPerSec * (rf - 1);           // leaders send to followers
  const consumerOutMb = mbInPerSec * consumerGroups;        // each group reads everything
  const storageTb = mbInPerSec * 86400 * retentionDays * rf / 1e6;
  return {
    clusterDiskWriteMBps: writeMb,
    clusterNetworkOutMBps: replicationOutMb + consumerOutMb,
    perBrokerNetworkOutMBps: +((replicationOutMb + consumerOutMb) / brokers).toFixed(1),
    storageTB: +storageTb.toFixed(1),
    perBrokerDiskTB: +(storageTb / brokers / diskHeadroom).toFixed(1),
  };
}
console.log(capacity({ mbInPerSec: 50, rf: 3, retentionDays: 7, consumerGroups: 4, brokers: 6 }));
```

Read it: 50 MB/s in becomes 150 MB/s of disk writes, 300 MB/s of network out (100 replication + 200 consumers), ~90 TB retained, ~25 TB of disk per broker at 60% target fill. Network out, not disk, often caps a broker. Tiered storage (KIP-405, production-ready in 3.9) moves old segments to object storage and changes the storage line of this maths.

## Exercise: choose partitions

Write `choosePartitions({ targetMBps, producerMBpsPerPartition, consumerMBpsPerPartition, maxConsumers, growth })` that applies the formula, multiplies by `growth` (e.g. 1.5), rounds up, and then rounds up to a multiple of the broker count `brokers` so leaders spread evenly.

```js exercise id=choose-partitions
function choosePartitions(o) {
  // TODO
  return 1;
}
console.log(choosePartitions({ targetMBps: 120, producerMBpsPerPartition: 25, consumerMBpsPerPartition: 8, maxConsumers: 10, growth: 1.5, brokers: 6 }));
console.log(choosePartitions({ targetMBps: 5, producerMBpsPerPartition: 25, consumerMBpsPerPartition: 10, maxConsumers: 3, growth: 2, brokers: 3 }));
```

```text expect id=choose-partitions
24
6
```

```js solution id=choose-partitions
function choosePartitions(o) {
  const base = Math.max(o.targetMBps / o.producerMBpsPerPartition, o.targetMBps / o.consumerMBpsPerPartition, o.maxConsumers);
  const withGrowth = Math.ceil(base * o.growth);
  return Math.ceil(withGrowth / o.brokers) * o.brokers;
}
console.log(choosePartitions({ targetMBps: 120, producerMBpsPerPartition: 25, consumerMBpsPerPartition: 8, maxConsumers: 10, growth: 1.5, brokers: 6 }));
console.log(choosePartitions({ targetMBps: 5, producerMBpsPerPartition: 25, consumerMBpsPerPartition: 10, maxConsumers: 3, growth: 2, brokers: 3 }));
```

## Interview check

**Q: How do you choose a partition count?**
> From measured per-partition producer and consumer throughput against target throughput, the desired consumer parallelism, plus growth headroom, since increasing later breaks key placement. Round to spread leaders evenly over brokers.

**Q: Why not just create 1,000 partitions per topic?**
> More files, memory and producer buffers, slower recovery and leader movement, more replication overhead, larger rebalances and more Streams tasks, for no gain if consumers cannot use the parallelism.

**Q: 50 MB/s ingress, RF 3, 4 consumer groups. What network egress?**
> Replication 100 MB/s plus consumers 200 MB/s = 300 MB/s across the cluster (less if consumers fetch from same-rack followers, but egress volume is similar).

**Q: What does tiered storage change?**
> Old segments move to object storage (S3, GCS, Azure Blob); brokers keep only recent data locally. Retention can grow without proportional broker disks, and broker replacement is faster. KIP-405 was production-ready in 3.9.

**Q: What tool measures raw throughput?**
> `kafka-producer-perf-test.sh` and `kafka-consumer-perf-test.sh`, using realistic record sizes, `acks`, compression and batching settings.
