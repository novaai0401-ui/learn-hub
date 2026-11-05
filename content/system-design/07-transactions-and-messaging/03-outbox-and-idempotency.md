---
title: Transactional outbox, CDC and idempotency
description: The dual-write problem, the outbox pattern with polling or log tailing, inbox deduplication and idempotency keys for APIs.
minutes: 15
objectives:
  - Explain the dual-write problem and fix it with an outbox
  - Compare polling publisher and CDC log tailing (Debezium)
  - Implement idempotency keys and consumer-side deduplication
---

## Explain it like I'm 10

When a service saves something to its database and also has to announce it on a message queue, one of the two can fail, leaving them out of step. The outbox pattern fixes that, and idempotency makes repeated messages harmless.

Think of a school office. When the secretary records a new student, she also writes a note in an "announcements" tray on the same desk, in the same moment. A runner later carries notes from the tray to the noticeboard. If the runner trips and is not sure the note got pinned, he pins it again; the board ignores a note it already has.

Tiny example: your payment app sends "charge 20 dollars" with ticket number abc-1. The network glitches and the app sends it again with abc-1. The server sees it already handled abc-1 and returns the first answer without charging twice.

Words to know:
- **Dual write**: writing to two systems separately, where one can succeed and the other fail.
- **Outbox**: a table in the same database where events are saved alongside the data change.
- **Relay**: the process that reads the outbox and publishes to the broker.
- **CDC (change data capture)**: reading the database's own change log to publish events.
- **At-least-once delivery**: every message arrives, but some may arrive more than once.
- **Idempotency key**: a unique id on a request so a retry is not processed twice.
- **Inbox (dedupe table)**: a record of message ids already processed.

## The dual-write problem

```text
BEGIN; INSERT order; COMMIT;     -- succeeds
publish("OrderCreated")          -- process crashes here -> event lost forever
```

Publishing first is no better (event without an order). There is no atomic commit across a DB and a broker without 2PC.

## Outbox

Write the business row **and** an outbox row in the same local transaction. A relay publishes outbox rows to the broker and marks them sent.

```sql
BEGIN;
INSERT INTO orders(id, status) VALUES ('o1', 'PENDING');
INSERT INTO outbox(id, aggregate_id, type, payload) VALUES ('e1', 'o1', 'OrderCreated', '{"id":"o1"}');
COMMIT;
```

Relay options:

- **Polling publisher:** `SELECT ... FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED`; simple, adds DB load and latency.
- **Transaction log tailing (CDC):** Debezium reads the Postgres WAL (logical decoding) or MySQL binlog and publishes to Kafka; low latency, ordered, no polling. Debezium has an outbox event router for exactly this (Kafka track: [transactional outbox and CDC](/learn/kafka/10-patterns/02-transactional-outbox-and-cdc)).

The relay can crash after publishing but before marking sent, so it **re-publishes**: delivery is **at least once**. Consumers must be idempotent.

## Idempotency

- **API idempotency keys:** client sends `Idempotency-Key: <uuid>` on POST; server stores key → response (with request hash) for e.g. 24 h; a retry returns the stored response. Stripe popularised this; an IETF draft standardises the header.
- **Consumer inbox:** store processed message ids in the same transaction as the side effect (`INSERT INTO inbox(msg_id) ... ON CONFLICT DO NOTHING`); skip duplicates.
- **Natural idempotency:** `SET status = 'PAID'` is idempotent; `balance = balance - 10` is not without dedupe.

```js run
// Outbox relay with a crash between publish and mark-sent; consumer dedupes with an inbox.
const outbox = [{ id: "e1", type: "OrderCreated", sent: false }, { id: "e2", type: "OrderPaid", sent: false }];
const broker = [];
function relay(crashAfterPublish) {
  for (const e of outbox.filter(e => !e.sent)) {
    broker.push({ ...e });
    if (crashAfterPublish && e.id === "e1") return "crashed";
    e.sent = true;
  }
  return "ok";
}
console.log("relay run 1:", relay(true));
console.log("relay run 2:", relay(false));
console.log("broker has:", broker.map(m => m.id).join(","));
const inbox = new Set(); const applied = [];
for (const m of broker) { if (inbox.has(m.id)) continue; inbox.add(m.id); applied.push(m.type); }
console.log("consumer applied:", applied.join(","));
```

## Exercise: idempotency-key middleware

Implement `handle(key, body)` for `POST /payments`: same key + same body returns the stored response without charging again; same key + different body returns `422`; new key charges and stores. Print responses and total charged.

```js exercise id=sd-idem-key
const store = new Map(); let charged = 0; let nextId = 1;
function handle(key, body) {
  // TODO
  charged += body.amount;
  return { status: 201, id: "pay_" + nextId++ };
}
console.log(handle("k1", { amount: 50 }));
console.log(handle("k1", { amount: 50 }));
console.log(handle("k1", { amount: 70 }));
console.log(handle("k2", { amount: 20 }));
console.log("charged", charged);
```

```text expect id=sd-idem-key
{
  "status": 201,
  "id": "pay_1"
}
{
  "status": 201,
  "id": "pay_1"
}
{
  "status": 422,
  "error": "key reused with different body"
}
{
  "status": 201,
  "id": "pay_2"
}
charged 70
```

```js solution id=sd-idem-key
const store = new Map(); let charged = 0; let nextId = 1;
function handle(key, body) {
  const fingerprint = JSON.stringify(body);
  const prev = store.get(key);
  if (prev) return prev.fingerprint === fingerprint ? prev.response : { status: 422, error: "key reused with different body" };
  charged += body.amount;
  const response = { status: 201, id: "pay_" + nextId++ };
  store.set(key, { fingerprint, response });
  return response;
}
console.log(handle("k1", { amount: 50 }));
console.log(handle("k1", { amount: 50 }));
console.log(handle("k1", { amount: 70 }));
console.log(handle("k2", { amount: 20 }));
console.log("charged", charged);
```

## Interview check

**Q: What is the dual-write problem?**
> Updating a database and publishing a message (or writing two stores) as separate operations; a crash between them leaves them inconsistent, and there is no atomic commit across both without 2PC.

**Q: Outbox with polling vs CDC?**
> Polling is simple and portable but adds query load and latency. CDC tails the transaction log (WAL/binlog) with tools like Debezium: lower latency, preserves commit order, no extra queries, but more infrastructure.

**Q: Does the outbox give exactly-once delivery?**
> No, at-least-once: the relay can publish and crash before marking sent. Combined with idempotent consumers you get effectively-once processing.

**Q: How do idempotency keys handle concurrent retries?**
> Insert the key with an "in progress" state using a unique constraint before doing work; a concurrent duplicate sees the row and waits or gets `409`. Store the final response for replay, with an expiry.

**Q: Why include a request fingerprint with the key?**
> To catch client bugs that reuse a key for a different request; returning the old response would silently do the wrong thing, so respond `422`.
