---
title: Kafka Streams and ksqlDB
description: The stream-table duality, KStream versus KTable versus GlobalKTable, co-partitioning for joins, repartitioning, and how ksqlDB maps SQL onto Streams.
minutes: 18
objectives:
  - Explain the stream-table duality and pick KStream, KTable or GlobalKTable
  - State the co-partitioning requirement for joins and when repartition topics appear
  - Read a small Kafka Streams topology and its ksqlDB equivalent
---

## Explain it like I'm 10

Kafka Streams is a Java library for writing programs that read topics, transform or combine the data, and write results back to Kafka. ksqlDB lets you do similar things by writing SQL-like queries.

The key idea is that a stream and a table are two views of the same thing. A stream is a bank statement: every deposit and withdrawal in order. A table is your current balance. Replay the statement and you get the balance; record every change of balance and you get a statement.

Tiny example: stream of clicks (mia, home), (ben, shop), (mia, shop). A table of "latest page per user" is mia: shop, ben: shop. To join orders with customers by customer id, both topics must have the same number of partitions and the same keying, so matching keys meet in the same place.

Words to know:
- **Kafka Streams**: a library for stream processing apps.
- **KStream**: a stream of independent events.
- **KTable**: a table of latest value per key.
- **GlobalKTable**: a table copied fully to every app instance.
- **Co-partitioning**: same partition count and key scheme on both join sides.
- **Repartition**: rewriting data with a new key into an internal topic.
- **ksqlDB**: SQL queries that run as Streams applications.

## What Kafka Streams is

A **Java library** (not a cluster) for stateful stream processing. Your app is a normal JVM service; scaling is just running more instances with the same `application.id`, which is also the consumer group id. Work is split into **stream tasks**, one per input partition (per sub-topology), and tasks are balanced across instances.

## Stream-table duality

* **KStream**: every record is an independent event ("Ada paid 30"). Insert semantics.
* **KTable**: records are upserts to the latest value per key ("Ada's balance is 30"). Backed by a compacted changelog and a local state store. Null value = delete.
* **GlobalKTable**: a KTable fully replicated to every instance (all partitions), so joins do not need co-partitioning. Good for small reference data.

A table is the aggregation of a stream; a stream is the changelog of a table.

```java
StreamsBuilder b = new StreamsBuilder();
KStream<String, Order> orders = b.stream("orders");                // key = customerId
KTable<String, Customer> customers = b.table("customers");          // key = customerId

orders.join(customers, (o, c) -> new Enriched(o, c.tier()))         // KStream-KTable join: lookup
      .groupByKey()
      .aggregate(() -> 0.0, (k, e, sum) -> sum + e.total(),
                 Materialized.as("revenue-by-customer"))            // state store + changelog topic
      .toStream()
      .to("revenue-by-customer");
```

## Co-partitioning

KStream-KStream and KStream-KTable joins require both inputs to be **co-partitioned**: same key, same number of partitions, same partitioner. Then partition 3 of `orders` and partition 3 of `customers` hold the same keys and land in the same task.

If you re-key (`selectKey`, `map`, `groupBy` on a new key), Streams inserts an internal **repartition topic** (`<app>-...-repartition`) and writes through it so records are correctly partitioned before the join or aggregation. That is extra network and storage; avoid unnecessary re-keying.

```js run
// Why co-partitioning matters: join only works if a key's records meet in the same partition/task.
const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 0);
const orders = ["ada", "bob", "cy", "dee"].map(k => ({ key: k, part: hash(k) % 4 }));
for (const customerPartitions of [4, 6]) {
  const matched = orders.filter(o => hash(o.key) % customerPartitions === o.part).length;
  console.log(`orders(4 partitions) join customers(${customerPartitions} partitions): ${matched}/${orders.length} keys co-located`);
}
```

Streams checks partition counts at startup and throws `TopologyException` for joins on mismatched counts; it cannot check that both producers used the same partitioner.

## ksqlDB

ksqlDB is a server that compiles SQL into Kafka Streams topologies.

```sql
CREATE STREAM orders (customer_id VARCHAR KEY, total DOUBLE)
  WITH (KAFKA_TOPIC='orders', VALUE_FORMAT='AVRO');
CREATE TABLE customers (customer_id VARCHAR PRIMARY KEY, tier VARCHAR)
  WITH (KAFKA_TOPIC='customers', VALUE_FORMAT='AVRO');

CREATE TABLE revenue AS
  SELECT o.customer_id, SUM(o.total) AS revenue
  FROM orders o JOIN customers c ON o.customer_id = c.customer_id
  GROUP BY o.customer_id EMIT CHANGES;

-- pull query against the materialised state
SELECT revenue FROM revenue WHERE customer_id = 'ada';
```

Push queries (`EMIT CHANGES`) stream results continuously; pull queries look up current state like a key-value store. ksqlDB is Confluent Community Licensed (not Apache 2.0), which matters for some organisations; Flink SQL is the common open alternative.

## Exercise: stream vs table

Process the same input as a **KStream aggregation** (count events per key) and as a **KTable** (latest value per key, null deletes). Print both as objects.

```js exercise id=stream-vs-table
const input = [
  { key: "ada", value: "gold" }, { key: "bob", value: "silver" }, { key: "ada", value: "platinum" },
  { key: "cy", value: "bronze" }, { key: "bob", value: null },
];
function streamCount(records) { return {}; /* TODO: count records per key (tombstones count as events too) */ }
function table(records) { return {}; /* TODO: latest value per key, null removes */ }
console.log(streamCount(input));
console.log(table(input));
```

```text expect id=stream-vs-table
{
  "ada": 2,
  "bob": 2,
  "cy": 1
}
{
  "ada": "platinum",
  "cy": "bronze"
}
```

```js solution id=stream-vs-table
const input = [
  { key: "ada", value: "gold" }, { key: "bob", value: "silver" }, { key: "ada", value: "platinum" },
  { key: "cy", value: "bronze" }, { key: "bob", value: null },
];
function streamCount(records) {
  const out = {};
  for (const r of records) out[r.key] = (out[r.key] ?? 0) + 1;
  return out;
}
function table(records) {
  const out = {};
  for (const r of records) r.value === null ? delete out[r.key] : (out[r.key] = r.value);
  return out;
}
console.log(streamCount(input));
console.log(table(input));
```

(Real `KStream.groupByKey().count()` skips records with null values; here the stream is a plain event count to emphasise insert semantics.)

## Interview check

**Q: KStream vs KTable?**
> KStream treats each record as an independent event (insert); KTable treats records as upserts of the latest value per key (update, null = delete) and is materialised in a state store backed by a compacted changelog.

**Q: When do you use a GlobalKTable?**
> For small, slowly changing reference data you want to join without co-partitioning. Every instance holds the full table, so it costs memory and startup time on each instance.

**Q: What is a repartition topic?**
> An internal topic Streams creates when you change the key before a stateful operation, so records with the same new key end up in the same partition and task.

**Q: How do you scale a Kafka Streams app?**
> Run more instances with the same `application.id`. Max parallelism is the number of input partitions (tasks). Instances beyond that are idle or standbys.

**Q: How does ksqlDB relate to Kafka Streams?**
> ksqlDB compiles SQL statements into Kafka Streams topologies running on ksqlDB servers. Persistent queries are long-running Streams apps; pull queries read their state stores.
