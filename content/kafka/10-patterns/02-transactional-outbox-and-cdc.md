---
title: The transactional outbox
description: Why writing to a database and publishing to Kafka is a dual-write problem, and how the outbox pattern with polling or Debezium solves it.
minutes: 16
objectives:
  - Explain the dual-write problem with concrete failure cases
  - Implement the outbox pattern with a relay and idempotent consumers
  - Compare polling relays with Debezium's outbox event router
---

## Explain it like I'm 10

Often a service must save something in its database and also tell other services via Kafka. Doing these as two separate writes is risky: one can succeed and the other fail. The outbox pattern fixes this by writing the message into the database too, then a separate process publishes it.

Think of a shop that must both put money in the till and write a receipt for head office. If the shopkeeper does the till, then gets distracted before writing the receipt, head office never knows. Instead, the receipt is written in the same till book at the same moment, and a courier later copies every new receipt to head office.

Tiny example: in one database transaction you insert order 5 and an outbox row "OrderPlaced 5". Debezium reads the database log, sees the outbox row and publishes it to Kafka. If the app crashes, both or neither were saved.

Where the picture stops working: the courier may deliver a receipt twice, so consumers must handle duplicates.

Words to know:
- **Dual write**: writing to two systems without one shared transaction.
- **Outbox table**: a table holding messages waiting to be published.
- **Polling publisher**: a job that reads the outbox and sends messages.
- **CDC**: reading the database's change log to publish changes.
- **Debezium**: a CDC tool for Kafka Connect.

## The dual-write problem

```java
@Transactional
void placeOrder(Order o) {
  orders.save(o);                       // 1. DB commit (at end of method)
  kafka.send("orders", o.id(), event);  // 2. publish
}
```

Failure cases:

* Publish succeeds, DB transaction rolls back: consumers act on an order that does not exist.
* DB commits, app crashes before publish (or publish times out): the order exists but nobody hears about it.
* Kafka transactions do not help: they cannot include the database.

## The outbox

Write the event into an `outbox` table **in the same DB transaction** as the state change. A separate relay publishes outbox rows to Kafka.

```sql
CREATE TABLE outbox (
  id            UUID PRIMARY KEY,
  aggregate_type VARCHAR(64) NOT NULL,     -- -> topic
  aggregate_id  VARCHAR(64) NOT NULL,      -- -> message key (per-aggregate ordering)
  type          VARCHAR(64) NOT NULL,      -- event type header
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

BEGIN;
INSERT INTO orders (id, customer_id, total) VALUES ('o-7', 'c-1', 42.00);
INSERT INTO outbox (id, aggregate_type, aggregate_id, type, payload)
  VALUES ('e-91', 'order', 'o-7', 'OrderPlaced', '{"orderId":"o-7","total":42.0}');
COMMIT;
```

Relay options:

1. **Polling publisher**: `SELECT ... ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED`, publish, mark sent/delete. Simple; adds DB load and latency; ordering needs care with concurrent relays.
2. **Log-based CDC (Debezium)**: capture inserts into `outbox` from the WAL/binlog and route them with the **Outbox Event Router** SMT (`io.debezium.transforms.outbox.EventRouter`), which maps `aggregate_type` to a topic, `aggregate_id` to the key, and the `id` to a header for dedupe. Low latency, no polling, rows can be deleted right after insert.

```json
{
  "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
  "table.include.list": "public.outbox",
  "transforms": "outbox",
  "transforms.outbox.type": "io.debezium.transforms.outbox.EventRouter",
  "transforms.outbox.route.by.field": "aggregate_type",
  "transforms.outbox.route.topic.replacement": "${routedByValue}.events",
  "transforms.outbox.table.field.event.key": "aggregate_id"
}
```

The relay is **at-least-once** (it can publish then crash before marking). Consumers must dedupe by event `id` (an "inbox" / processed-events table updated in the same transaction as their side effect).

## Simulation

```js run
// Outbox relay with a crash after publishing but before marking rows sent; consumer dedupes by id.
const db = { orders: [], outbox: [] };
function placeOrder(id, total) {                 // one "transaction"
  db.orders.push({ id, total });
  db.outbox.push({ eventId: `e-${id}`, key: id, type: "OrderPlaced", sent: false });
}
const topic = [];
function relay(crashAfterPublish) {
  for (const row of db.outbox.filter(r => !r.sent)) {
    topic.push({ key: row.key, eventId: row.eventId });
    if (crashAfterPublish === row.eventId) return "crashed";
    row.sent = true;
  }
  return "ok";
}
placeOrder("o1", 10); placeOrder("o2", 20); placeOrder("o3", 30);
console.log("relay run 1:", relay("e-o2"));
console.log("relay run 2:", relay(null));
console.log("topic:", topic.map(e => e.eventId).join(","));
const processed = new Set(); let charged = 0;
for (const e of topic) { if (processed.has(e.eventId)) continue; processed.add(e.eventId); charged++; }
console.log(`consumer charged ${charged} orders (topic had ${topic.length} events)`);
```

## Exercise: inbox dedupe with ordering

A consumer receives events with `{ eventId, key, version }`. Apply an event only if its `eventId` is new **and** its `version` is exactly `lastVersion[key] + 1` (starting at 1). Duplicates are `"dup"`, gaps are `"gap"` (park for later), applied are `"ok"`. Return the results joined by commas.

```js exercise id=inbox-dedupe
function consume(events) {
  const results = [];
  // TODO
  return results.join(",");
}
console.log(consume([
  { eventId: "a", key: "o1", version: 1 },
  { eventId: "b", key: "o1", version: 2 },
  { eventId: "b", key: "o1", version: 2 },
  { eventId: "d", key: "o1", version: 4 },
  { eventId: "x", key: "o2", version: 1 },
  { eventId: "c", key: "o1", version: 3 },
]));
```

```text expect id=inbox-dedupe
ok,ok,dup,gap,ok,ok
```

```js solution id=inbox-dedupe
function consume(events) {
  const results = [], seen = new Set(), last = new Map();
  for (const e of events) {
    if (seen.has(e.eventId)) { results.push("dup"); continue; }
    const want = (last.get(e.key) ?? 0) + 1;
    if (e.version !== want) { results.push("gap"); continue; }
    seen.add(e.eventId); last.set(e.key, e.version); results.push("ok");
  }
  return results.join(",");
}
console.log(consume([
  { eventId: "a", key: "o1", version: 1 },
  { eventId: "b", key: "o1", version: 2 },
  { eventId: "b", key: "o1", version: 2 },
  { eventId: "d", key: "o1", version: 4 },
  { eventId: "x", key: "o2", version: 1 },
  { eventId: "c", key: "o1", version: 3 },
]));
```

With per-aggregate keys, Kafka keeps per-aggregate order, so gaps mostly come from relays that publish concurrently; the version check makes the consumer robust anyway.

## Interview check

**Q: What is the dual-write problem?**
> Updating a database and publishing to Kafka are two separate systems without a shared transaction, so a crash or failure between them leaves them inconsistent (event without state, or state without event).

**Q: How does the outbox pattern solve it?**
> The event is inserted into an outbox table in the same local transaction as the state change. A relay (polling or CDC) publishes outbox rows to Kafka afterwards, so the event is published if and only if the transaction committed, at least once.

**Q: Why are consumers still required to be idempotent?**
> The relay can publish and crash before recording that it did, so events can be published twice. Consumers dedupe by event ID.

**Q: Why prefer Debezium over a polling relay?**
> Lower latency, no polling load, correct commit ordering from the log, and the outbox rows can be deleted immediately. Cost: running Connect and Debezium, and managing replication slots.

**Q: What key do you use for outbox events?**
> The aggregate ID, so all events for one aggregate go to the same partition in order.
