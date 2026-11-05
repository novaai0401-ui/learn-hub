---
title: A first tour with the CLI
description: Start a single-node KRaft cluster, create a topic, produce and consume, and read the CLI output like an operator.
minutes: 14
objectives:
  - Start a local Kafka 4.x broker in KRaft mode
  - Create, describe, produce to and consume from a topic with the bundled scripts
  - Interpret kafka-topics and kafka-consumer-groups output
---

## Explain it like I'm 10

This lesson starts a tiny Kafka on one computer and uses the command-line tools to make a topic, write some records into it, and read them back, the way an operator would check a real system.

Think of setting up a toy post office in your bedroom. You build the building (start Kafka), put up a labelled mailbox (create a topic), drop letters in (produce), and read them out (consume). Then you look at the post office's notice board, which tells you which helper is reading which mailbox and how far behind they are.

Tiny example: you create topic "orders" with 3 partitions, send "pizza", "pasta", "salad", then read them with a consumer group called "kitchen". The describe command shows each partition, the group's current offset and the lag, how many records are still unread.

Words to know:
- **Broker**: one Kafka server.
- **KRaft**: Kafka's built-in way to manage itself without ZooKeeper.
- **Topic**: a named stream of records, like a mailbox.
- **Partition**: one slice of a topic, an ordered log of its own.
- **Produce / consume**: write records / read records.
- **Consumer group**: readers sharing the work of one topic.
- **Lag**: how many records a group has not read yet.

## Running Kafka locally

You cannot run a broker in this browser, so commands and output in this lesson are static and the runnable cells simulate the mechanism. Since **Kafka 4.0 (March 2025)** there is no ZooKeeper mode, so every local setup is KRaft.

```bash
# Option A: the official image (apache/kafka), single combined broker+controller node
docker run -d --name kafka -p 9092:9092 apache/kafka:4.1.0

# Option B: from the tarball
KAFKA_CLUSTER_ID="$(bin/kafka-storage.sh random-uuid)"
bin/kafka-storage.sh format --standalone -t "$KAFKA_CLUSTER_ID" -c config/server.properties
bin/kafka-server-start.sh config/server.properties
```

`kafka-storage.sh format` writes `meta.properties` with the cluster ID into each log directory. A KRaft node refuses to start on an unformatted directory, which is a common first-run error.

## Topics

```bash
bin/kafka-topics.sh --bootstrap-server localhost:9092 \
  --create --topic orders --partitions 3 --replication-factor 1

bin/kafka-topics.sh --bootstrap-server localhost:9092 --describe --topic orders
```

```text
Sample output
Topic: orders  TopicId: 3Xq9...  PartitionCount: 3  ReplicationFactor: 1  Configs:
  Topic: orders  Partition: 0  Leader: 1  Replicas: 1  Isr: 1
  Topic: orders  Partition: 1  Leader: 1  Replicas: 1  Isr: 1
  Topic: orders  Partition: 2  Leader: 1  Replicas: 1  Isr: 1
```

Read each line as: partition N is led by broker `Leader`, is assigned to the brokers in `Replicas` (first is the preferred leader), and `Isr` lists the replicas currently in sync. If `Isr` is shorter than `Replicas`, the partition is **under-replicated**.

## Produce and consume

```bash
# key:value pairs
bin/kafka-console-producer.sh --bootstrap-server localhost:9092 --topic orders \
  --property parse.key=true --property key.separator=:
> user-1:{"id":1,"total":30}
> user-2:{"id":2,"total":12}
> user-1:{"id":3,"total":7}

bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic orders \
  --group demo --from-beginning --property print.key=true --property print.partition=true
```

```text
Sample output
Partition:2  user-1  {"id":1,"total":30}
Partition:2  user-1  {"id":3,"total":7}
Partition:0  user-2  {"id":2,"total":12}
```

Both `user-1` records land in the same partition and come out in order. There is **no ordering between partitions**, so `user-2` may print before or after them.

## Consumer groups

```bash
bin/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group demo
```

```text
Sample output
GROUP  TOPIC   PARTITION  CURRENT-OFFSET  LOG-END-OFFSET  LAG  CONSUMER-ID       HOST        CLIENT-ID
demo   orders  0          1               1               0    console-consumer-  /127.0.0.1  console-consumer
demo   orders  1          0               0               0    console-consumer-  /127.0.0.1  console-consumer
demo   orders  2          2               4               2    console-consumer-  /127.0.0.1  console-consumer
```

`LAG = LOG-END-OFFSET - CURRENT-OFFSET`. `CURRENT-OFFSET` is the committed offset: the **next** record the group will read, not the last one it processed.

## Simulating the describe output

```js run
const topic = { name: "orders", partitions: [
  { id: 0, leader: 1, replicas: [1, 2, 3], isr: [1, 2, 3], logEnd: 120 },
  { id: 1, leader: 2, replicas: [2, 3, 1], isr: [2, 3],    logEnd: 98 },
  { id: 2, leader: 3, replicas: [3, 1, 2], isr: [3, 1, 2], logEnd: 143 },
]};
const committed = { 0: 120, 1: 60, 2: 140 };
for (const p of topic.partitions) {
  const urp = p.isr.length < p.replicas.length ? " UNDER-REPLICATED" : "";
  const preferred = p.leader === p.replicas[0] ? "" : " (not preferred leader)";
  console.log(`p${p.id} leader=${p.leader} isr=${p.isr.join(",")} lag=${p.logEnd - committed[p.id]}${urp}${preferred}`);
}
```

## Exercise: parse a describe line

Write `parseDescribe(line)` that turns one partition line of `kafka-topics --describe` into `{ partition, leader, replicas, isr, underReplicated }`, with numbers as numbers.

```js exercise id=parse-describe
function parseDescribe(line) {
  // TODO: use a regex or split on whitespace
  return {};
}
console.log(parseDescribe("Topic: orders  Partition: 1  Leader: 2  Replicas: 2,3,1  Isr: 2,3"));
console.log(parseDescribe("Topic: orders  Partition: 0  Leader: 1  Replicas: 1,2,3  Isr: 1,2,3").underReplicated);
```

```text expect id=parse-describe
{
  "partition": 1,
  "leader": 2,
  "replicas": [
    2,
    3,
    1
  ],
  "isr": [
    2,
    3
  ],
  "underReplicated": true
}
false
```

```js solution id=parse-describe
function parseDescribe(line) {
  const get = k => new RegExp(k + ":\\s+(\\S+)").exec(line)[1];
  const list = s => s.split(",").map(Number);
  const replicas = list(get("Replicas")), isr = list(get("Isr"));
  return { partition: Number(get("Partition")), leader: Number(get("Leader")), replicas, isr, underReplicated: isr.length < replicas.length };
}
console.log(parseDescribe("Topic: orders  Partition: 1  Leader: 2  Replicas: 2,3,1  Isr: 2,3"));
console.log(parseDescribe("Topic: orders  Partition: 0  Leader: 1  Replicas: 1,2,3  Isr: 1,2,3").underReplicated);
```

## Interview check

**Q: What does `Leader: 2 Replicas: 2,3,1 Isr: 2,3` tell you?**
> Partition is led by broker 2 (also the preferred leader, first in the list), assigned to 2, 3, 1, but broker 1 is out of sync. It is under-replicated with one replica missing from the ISR.

**Q: What does CURRENT-OFFSET mean in consumer-group output?**
> The group's committed offset: the offset of the next record to read on restart. Lag is log-end offset minus that value.

**Q: Why might two records with different keys come out in a different order than you produced them?**
> They went to different partitions. Kafka orders only within a partition; a consumer interleaves partitions in whatever order fetches return.

**Q: What must you do before starting a fresh KRaft node?**
> Format its storage with `kafka-storage.sh format` and a cluster ID, so `meta.properties` exists in each log directory.

**Q: Which Kafka versions still let you run ZooKeeper?**
> 3.x only; 3.9 was the last line with ZooKeeper mode (and ZooKeeper-to-KRaft migration). 4.0 removed it.
