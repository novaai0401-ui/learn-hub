---
title: Transactional outbox and CDC
description: The dual-write problem, polling relay, Debezium, and ordering.
minutes: 14
objectives:
  - Explain the dual-write problem
  - Build an outbox with a relay
  - Compare polling and log tailing
---

## Explain it like I'm 10

When a service saves to its database and also sends a message, one can succeed while the other fails. That is the dual-write problem. The outbox pattern fixes it by saving the message in the same database transaction, then sending it later.

Think of writing a diary entry and posting a letter about it. If you write the entry but forget to post the letter, your friend never hears. Instead, you write the letter on the same page as the diary entry. A helper later reads the diary and posts any letters not yet sent.

Tiny example: in one transaction, insert order 42 and insert an outbox row "OrderPlaced 42". A relay process reads unsent outbox rows and publishes them to Kafka, then marks them sent. If it crashes after publishing but before marking, the event may be sent twice, so consumers must be idempotent. Debezium can read the database's change log instead of polling.

Words to know:
- **Dual write**: writing to two systems without one shared transaction.
- **Outbox table**: a table of messages waiting to be published.
- **Relay**: a process that publishes outbox rows.
- **Polling**: checking the table repeatedly for new rows.
- **CDC (change data capture)**: reading a database's change log.
- **Debezium**: a popular CDC tool.
- **Ordering**: keeping events in the right sequence, often per key.

## Dual write

`db.commit(); broker.publish()` : crash in between and the event is lost. Reverse the order and consumers see something that may roll back. No transaction spans both.

**Outbox:** write the event to an `outbox` table in the **same local transaction**. A relay publishes afterwards and marks it sent. Result: at-least-once, so consumers must dedupe.

* **Polling relay:** `SELECT ... FOR UPDATE SKIP LOCKED`. Simple, adds load and latency.
* **Log tailing (CDC):** Debezium reads the Postgres WAL or MySQL binlog. Low latency and it has an outbox event router, but more infrastructure.

Key by aggregate ID to preserve per-aggregate order. microservices.io names these relays Polling publisher and Transaction log tailing, and requires messages to reach the broker in send order even with several service instances.

**A trap in polling:** a sequence is assigned at insert, not commit. Transaction A takes id 10, B takes 11, B commits first. A poller that remembers "last id = 11" skips 10 forever. Using a `sent_at IS NULL` flag instead avoids the skip but publishes 11 before 10, which is fine across aggregates and only safe within one because row locks on the aggregate serialise its writers. Log tailing reads commit order, so it has neither problem.

```python run
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
create table orders(id integer primary key);
create table outbox(id integer primary key autoincrement, evt text, sent int default 0);
""")
def place(i, crash=False):
    try:
        with db:
            db.execute("insert into orders values(?)", (i,))
            db.execute("insert into outbox(evt) values(?)", (f"placed {i}",))
            if crash:
                raise RuntimeError
    except RuntimeError:
        pass
place(1)
place(2, crash=True)
print(db.execute("select count(*) from orders").fetchone()[0])
print(db.execute("select evt from outbox").fetchall())
```

The crash removed both rows: state and event cannot diverge.

```python exercise id=relay
# Relay: publish unsent rows in id order. The crash happens AFTER publishing id 2 but BEFORE marking it.
# Run the relay again. Print the published list, showing the duplicate.
rows = [{"id": 1, "sent": 0}, {"id": 2, "sent": 0}]
published = []
print("TODO")
```
```text expect id=relay
[1, 2, 2]
```
```python solution id=relay
rows = [{"id": 1, "sent": 0}, {"id": 2, "sent": 0}]
published = []
def relay(crash_on=None):
    for r in rows:
        if r["sent"]:
            continue
        published.append(r["id"])
        if r["id"] == crash_on:
            return
        r["sent"] = 1
relay(crash_on=2)
relay()
print(published)
```

## Production

**TypeScript (Prisma)**
```ts
await prisma.$transaction([
  prisma.order.create({ data: order }),
  prisma.outbox.create({ data: { type: "OrderPlaced", aggregateId: order.id, payload: order } }),
]);
```
**Java (Spring Boot)**
```java
@Transactional public void place(Order o) {
  orders.save(o);
  outbox.save(new OutboxEvent("OrderPlaced", o.id(), json(o)));
}
```
**Python (FastAPI, SQLAlchemy)**
```python
async with session.begin():
    session.add(order)
    session.add(Outbox(type="OrderPlaced", aggregate_id=order.id, payload=event.model_dump()))
```
**Go**
```go
tx, _ := pool.Begin(ctx); defer tx.Rollback(ctx)
tx.Exec(ctx, `INSERT INTO orders(id) VALUES($1)`, id)
tx.Exec(ctx, `INSERT INTO outbox(type,aggregate_id,payload) VALUES($1,$2,$3)`, "OrderPlaced", id, b)
tx.Commit(ctx)
```

```sql
SELECT id, payload FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED;
```

## Interview check

**Q: Why not publish after commit?**
> A crash in the gap loses the event permanently with no record.

**Q: Does outbox give exactly-once?**
> No, at-least-once. Consumers use an inbox or natural idempotency.

**Q: Can SKIP LOCKED break order?**
> Yes, with several relay workers. Partition by aggregate, or one relay per shard.

**Q: How do you prevent table growth?**
> Delete or partition sent rows; Debezium's pattern can even insert and delete at once as it reads the log.

**Q: Why publish outbox events rather than raw CDC of domain tables?**
> Raw table changes leak your schema as a contract. An outbox row is an intentional public event.
