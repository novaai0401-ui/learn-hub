---
title: CQRS
description: Separate write and read models, projections, lag, and rebuilds.
minutes: 12
objectives:
  - Build a projection
  - Decide when CQRS is worth it
  - Handle replays idempotently
---

## Explain it like I'm 10

CQRS means using one model for writing data and a separate model for reading it. The read model is shaped for fast queries and kept up to date from events, which means it can lag slightly behind.

Think of a library. The back office keeps the detailed records of every book loan (the write model). The front desk has a printed list "most popular books this week", updated every few minutes (the read model). The list is fast to read, but might be a little out of date.

Tiny example: when an order is placed, the write side saves it and emits OrderPlaced. A projection listens and updates a "customer order summary" table with total spent. A dashboard reads that table instantly. If the projection has a bug, you fix it and rebuild the table by replaying all past events.

Words to know:
- **CQRS**: Command Query Responsibility Segregation.
- **Command**: a request that changes data.
- **Query**: a request that reads data.
- **Write model / read model**: the structures for changing data and for reading it.
- **Projection**: code that builds a read model from events.
- **Lag**: the delay before the read model catches up.
- **Rebuild**: recreating a read model from the full event history.

## Idea

Greg Young's Command Query Responsibility Segregation: separate models for changing and reading. Can be the same database with different code, or a denormalised read store (Elasticsearch, Redis) fed by events. Separate from event sourcing, though often paired.

Use it when reads and writes differ sharply, or views span services. Fowler warns against using it for most systems, as it adds real complexity. Costs: staleness, pipeline to run, rebuilds.

```python run
events = [("placed", "o1", 100), ("placed", "o2", 50), ("cancelled", "o1", 100)]
view = {"count": 0, "revenue": 0}
for t, _, amt in events:
    if t == "placed":
        view["count"] += 1
        view["revenue"] += amt
    else:
        view["count"] -= 1
        view["revenue"] -= amt
print(view)
```

```python exercise id=proj
# Make the projection idempotent: skip events at or below the last applied offset.
events = [(1, 10), (2, 5), (2, 5), (1, 10), (3, 1)]
total = 0
print("TODO")
```
```text expect id=proj
16
```
```python solution id=proj
events = [(1, 10), (2, 5), (2, 5), (1, 10), (3, 1)]
total = 0
last = 0
for off, v in events:
    if off > last:
        total += v
        last = off
print(total)
```

A Kafka offset is per partition, so this guard works only when a row is fed by one partition. Otherwise track an offset per partition or a per-aggregate version.

**TypeScript (Node)**
```ts
async function project(e: OrderPlaced, off: number) {
  await db.query(`UPDATE sales_view SET total = total + $1, last_off = $2 WHERE day = $3 AND last_off < $2`, [e.cents, off, e.day]);
}
```
**Java (Spring Kafka)**
```java
@KafkaListener(topics = "orders", groupId = "sales-view")
void on(OrderPlaced e, @Header(KafkaHeaders.OFFSET) long off) { view.apply(e, off); }
```
**Python (FastAPI)**
```python
@app.get("/sales/{day}")  # query side reads only the view
async def sales(day: str): return await view_repo.get(day)
```
**Go**
```go
_, err := db.Exec(ctx, `UPDATE sales_view SET total=total+$1, last_off=$2 WHERE day=$3 AND last_off<$2`, e.Cents, off, e.Day)
```

## Interview check

**Q: Must CQRS use two databases?**
> No. Separate models is the essence.

**Q: How does the UI handle lag?**
> Optimistic update, the command returns the new state, or poll for a version.

**Q: How do you rebuild a view?**
> Replay from the log into a new table, then atomically switch reads.

**Q: Relation to event sourcing?**
> Event sourcing nearly needs CQRS for queries, but CQRS does not need event sourcing.

**Q: When is it overkill?**
> Plain CRUD with similar reads and writes.
