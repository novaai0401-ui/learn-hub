---
title: Kafka Connect and Debezium CDC
description: Source and sink connectors, workers, tasks and converters, single message transforms, and change data capture from database logs with Debezium.
minutes: 18
objectives:
  - Explain Connect workers, connectors, tasks, converters and SMTs
  - Configure a sink with error tolerance and a dead letter queue
  - Describe how Debezium turns a database log into change events
---

## Explain it like I'm 10

Kafka Connect moves data between Kafka and other systems, like databases or search engines, using ready-made plug-ins instead of custom code. Debezium is a set of plug-ins that watch a database's own change log and turn every insert, update and delete into a Kafka record.

Think of conveyor belts at an airport. Some belts bring bags into the sorting hall (source connectors), others carry bags out to planes (sink connectors). Workers run the belts, and tasks are individual belts. Debezium is like a camera watching the check-in desk's logbook, reporting every bag added or removed.

Tiny example: a customer's address changes in Postgres. Debezium reads the write-ahead log and produces a record with "before: Old Street" and "after: New Road". A sink connector then updates the search index. Bad records go to a dead letter queue instead of stopping the belt.

Words to know:
- **Connector**: a plug-in that moves data in or out.
- **Source / sink**: into Kafka / out of Kafka.
- **Worker / task**: a Connect process / a unit of copying work.
- **Converter**: turns data into bytes, for example JSON or Avro.
- **SMT (single message transform)**: a small change applied to each record.
- **CDC (change data capture)**: streaming database changes.
- **DLQ**: a topic for records that failed.

## Why Connect

Writing a robust "copy table X into Kafka" or "Kafka into S3" app means handling offsets, retries, scaling, schema conversion and restarts. **Kafka Connect** is a framework that does that, configured by JSON instead of code.

```text
  ┌──────────── Connect cluster (distributed mode, group.id=connect-cluster) ────────────┐
  │ worker 1                    worker 2                    worker 3                     │
  │  task pg-source-0            task s3-sink-0             task s3-sink-1               │
  └──────────────────────────────────────────────────────────────────────────────────────┘
     config.storage.topic   offset.storage.topic   status.storage.topic   (compacted)
```

* **Connector**: the plugin plus config (e.g. JDBC sink). It splits work into **tasks** (`tasks.max`).
* **Worker**: JVM process running tasks. Workers form a group and rebalance tasks (incremental cooperative since 2.3).
* **Converter**: bytes ⇄ Connect records (`AvroConverter`, `JsonConverter`, `ProtobufConverter`, `StringConverter`).
* **SMT** (single message transform): light per-record edits (rename field, route topic, extract key). Not for joins or aggregations.
* Source connectors store their **source offsets** (e.g. a binlog position) in `offset.storage.topic`; sink connectors use a normal consumer group (`connect-<name>`).

## A sink with a DLQ

```json
{
  "name": "orders-jdbc-sink",
  "config": {
    "connector.class": "io.confluent.connect.jdbc.JdbcSinkConnector",
    "topics": "orders",
    "tasks.max": "3",
    "connection.url": "jdbc:postgresql://pg:5432/shop",
    "insert.mode": "upsert",
    "pk.mode": "record_key",
    "key.converter": "org.apache.kafka.connect.storage.StringConverter",
    "value.converter": "io.confluent.connect.avro.AvroConverter",
    "value.converter.schema.registry.url": "http://registry:8081",
    "errors.tolerance": "all",
    "errors.deadletterqueue.topic.name": "dlq.orders-jdbc-sink",
    "errors.deadletterqueue.context.headers.enable": "true",
    "errors.retry.timeout.ms": "60000"
  }
}
```

```bash
curl -s -X PUT -H "Content-Type: application/json" --data @sink.json \
  http://connect:8083/connectors/orders-jdbc-sink/config
curl -s http://connect:8083/connectors/orders-jdbc-sink/status
```

`upsert` keyed by the record key makes the sink idempotent, so at-least-once redelivery is harmless. `errors.tolerance=all` with a DLQ routes records that fail conversion or transformation to the DLQ topic (with the error in headers) instead of killing the task. Note: the DLQ in Connect covers converter/SMT failures and, since KIP-610 (2.6), sink connectors that report bad records via `ErrantRecordReporter`; it does not automatically catch every failure inside a connector's `put()`.

## Debezium CDC

**Change data capture** reads the database's own replication log (Postgres WAL via logical decoding, MySQL binlog, SQL Server CDC tables, Oracle LogMiner, MongoDB change streams) and emits one event per row change. Compared with polling (`SELECT ... WHERE updated_at > ?`), log-based CDC sees **deletes**, every intermediate update, and has low load and latency.

```json
{
  "before": { "id": 7, "status": "NEW" },
  "after":  { "id": 7, "status": "PAID" },
  "source": { "connector": "postgresql", "db": "shop", "table": "orders", "lsn": 23849120, "txId": 911 },
  "op": "u",
  "ts_ms": 1767225600000
}
```

* `op`: `c` create, `u` update, `d` delete, `r` snapshot read. A delete is followed by a **tombstone** (key, null value) so compacted topics drop the key.
* Initial **snapshot** reads existing rows, then switches to streaming from the log position recorded at snapshot start. Incremental snapshots (signal table) avoid long locks.
* Topic per table: `<topic.prefix>.<schema>.<table>`, keyed by primary key, so per-row order is preserved.
* The `ExtractNewRecordState` SMT flattens the envelope to just `after` for consumers that want rows.
* Postgres pitfall: a replication slot that the connector stops reading keeps **WAL forever** and can fill the disk. Monitor slot lag.

## Simulating a CDC stream

```js run
// Turn a sequence of row operations into Debezium-style events and a materialised view.
const ops = [
  { op: "c", id: 1, row: { id: 1, status: "NEW" } },
  { op: "c", id: 2, row: { id: 2, status: "NEW" } },
  { op: "u", id: 1, row: { id: 1, status: "PAID" } },
  { op: "d", id: 2 },
];
const table = new Map(), events = [];
for (const o of ops) {
  const before = table.get(o.id) ?? null;
  if (o.op === "d") { table.delete(o.id); events.push({ key: o.id, op: "d", before, after: null }, { key: o.id, value: null }); }
  else { table.set(o.id, o.row); events.push({ key: o.id, op: o.op, before, after: o.row }); }
}
events.forEach(e => console.log(JSON.stringify(e)));
console.log("view:", JSON.stringify([...table.values()]));
```

## Exercise: SMT chain

Implement two SMTs and apply them in order: `extractNewState` (replace an envelope value with its `after`, and drop the event entirely if `op === "d"` with `after === null`; keep tombstones as they are), then `routeByTable` (set `topic` to `"cdc." + table`).

```js exercise id=smt-chain
const events = [
  { topic: "shop.public.orders", value: { op: "c", after: { id: 1 }, source: { table: "orders" } } },
  { topic: "shop.public.orders", value: { op: "d", after: null, before: { id: 1 }, source: { table: "orders" } } },
  { topic: "shop.public.orders", value: null, key: 1 },
  { topic: "shop.public.users", value: { op: "u", after: { id: 9, name: "ada" }, source: { table: "users" } } },
];
function extractNewState(e) { return e; /* TODO */ }
function routeByTable(e) { return e; /* TODO: tombstones keep their topic's table: take it from the topic name's last segment */ }
const out = events.map(extractNewState).filter(Boolean).map(routeByTable);
out.forEach(e => console.log(`${e.topic} ${JSON.stringify(e.value)}`));
```

```text expect id=smt-chain
cdc.orders {"id":1}
cdc.orders null
cdc.users {"id":9,"name":"ada"}
```

```js solution id=smt-chain
const events = [
  { topic: "shop.public.orders", value: { op: "c", after: { id: 1 }, source: { table: "orders" } } },
  { topic: "shop.public.orders", value: { op: "d", after: null, before: { id: 1 }, source: { table: "orders" } } },
  { topic: "shop.public.orders", value: null, key: 1 },
  { topic: "shop.public.users", value: { op: "u", after: { id: 9, name: "ada" }, source: { table: "users" } } },
];
function extractNewState(e) {
  if (e.value === null) return e;                       // tombstone passes through
  if (e.value.op === "d" && e.value.after === null) return null;
  return { ...e, value: e.value.after };
}
function routeByTable(e) {
  const table = e.topic.split(".").pop();
  return { ...e, topic: `cdc.${table}` };
}
const out = events.map(extractNewState).filter(Boolean).map(routeByTable);
out.forEach(e => console.log(`${e.topic} ${JSON.stringify(e.value)}`));
```

(The real `ExtractNewRecordState` has options such as `delete.tombstone.handling.mode` to keep, drop or rewrite deletes.)

## Interview check

**Q: What are workers, connectors and tasks?**
> Workers are JVMs forming a Connect cluster. A connector is a configured plugin instance that splits its job into tasks. Tasks do the copying and are balanced across workers.

**Q: Why log-based CDC instead of polling a table?**
> It captures deletes and every change in commit order, with low latency and no query load, and needs no `updated_at` column. Polling misses deletes and intermediate updates.

**Q: How does a sink connector achieve effectively-once?**
> Idempotent writes (upsert by key) or storing Kafka offsets in the target system transactionally. Plain at-least-once plus upsert is the common choice.

**Q: What is the risk with a Postgres replication slot?**
> If the connector is down or slow, the slot pins WAL and disk usage grows until the database runs out of space. Alert on slot lag and drop abandoned slots.

**Q: When is an SMT the wrong tool?**
> For anything stateful or multi-record (joins, aggregation, enrichment from other topics). Use Kafka Streams, Flink or ksqlDB.
