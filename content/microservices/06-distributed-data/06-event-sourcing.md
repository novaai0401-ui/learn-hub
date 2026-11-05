---
title: Event sourcing
description: State as a fold over events, snapshots, optimistic concurrency, schema upcasting, GDPR.
minutes: 14
objectives:
  - Rebuild state from an event stream
  - Use expected version on append
  - Discuss versioning and erasure
---

## Explain it like I'm 10

Event sourcing stores every change as an event in an append-only list, instead of only storing the current state. The current state is worked out by replaying the events from the start.

Think of a bank statement. Instead of just writing "balance: £30", it lists every deposit and withdrawal. Adding them up gives the balance, and you can see exactly how you got there. To save time, you can note "balance on 1 March: £20" and only add later lines.

Tiny example: events Deposited 50, Withdrew 30, Deposited 10. Folding them gives a balance of 30. A snapshot at event 2 stores 20, so you only replay event 3. If two writers both expect to add event 4, only one succeeds; the other must reload and try again. When old events have an outdated shape, an upcaster converts them on read. Personal data needs care, because events are never edited.

Words to know:
- **Event sourcing**: storing state as a sequence of events.
- **Event store**: the append-only list of events.
- **Fold / replay**: applying events in order to compute state.
- **Snapshot**: a saved state so replay can start later.
- **Optimistic concurrency**: appending only if the expected version matches.
- **Upcasting**: converting old event versions into the new shape.
- **GDPR / crypto-shredding**: privacy law, and deleting a key to make stored personal data unreadable.

## Idea

The log of events is the source of truth, and current state is a left fold. You get audit and time travel. You pay in schema evolution, unfamiliar queries, and hard deletion.

* **Concurrency:** append with `expectedVersion`, rejecting if another writer got in.
* **Snapshots:** speed up long streams, as a cache and never the truth.
* **Evolution:** events are immutable, so **upcast** old forms when reading.
* **Erasure:** crypto-shredding: encrypt personal data per subject and delete the key.

```python run
from functools import reduce
def apply(s, e):
    k, v = e
    return s + v if k == "dep" else s - v
events = [("dep", 100), ("wd", 30), ("dep", 5)]
print(reduce(apply, events, 0))
print(reduce(apply, events[:2], 0))
```

```python exercise id=es
# Append with optimistic concurrency. Raise-free: return "conflict" if expected != len(stream), else append and return new version.
stream = ["a", "b"]
def append(expected, e):
    return None
print(append(2, "c"))
print(append(2, "d"))
print(stream)
```
```text expect id=es
3
conflict
['a', 'b', 'c']
```
```python solution id=es
stream = ["a", "b"]
def append(expected, e):
    if expected != len(stream):
        return "conflict"
    stream.append(e)
    return len(stream)
print(append(2, "c"))
print(append(2, "d"))
print(stream)
```

A fold in each language:

**TypeScript (Node)**
```ts
const balance = events.reduce((s, e) => (e.type === "dep" ? s + e.v : s - e.v), 0);
```
**Java (Spring Boot, Axon style records)**
```java
sealed interface Ev permits Dep, Wd {}
record Dep(long v) implements Ev {} record Wd(long v) implements Ev {}
long bal = events.stream().mapToLong(e -> switch (e) { case Dep d -> d.v(); case Wd w -> -w.v(); }).sum();
```
**Python (FastAPI)**
```python
bal = sum(e.v if e.type == "dep" else -e.v for e in await store.load(account_id))
```
**Go**
```go
for _, e := range events { if e.Type == "dep" { bal += e.V } else { bal -= e.V } }
```

Append-only with concurrency in SQL:

```sql
INSERT INTO events(stream_id, version, type, data) VALUES ($1, $2, $3, $4);
-- PRIMARY KEY (stream_id, version) rejects the concurrent writer
```

## Interview check

**Q: Audit log vs event sourcing?**
> An audit log sits beside state and can drift. In event sourcing the events are the state.

**Q: When does it fit?**
> Domains with inherent history: ledgers, compliance, undo. Not general CRUD.

**Q: How do you change an event's schema?**
> Add new versions, upcast old events on read, or do a copy-transform migration rarely.

**Q: GDPR erasure?**
> Crypto-shredding, or store PII outside the event referenced by ID.

**Q: Why are events not commands?**
> Events are facts already accepted; replay must not re-run side effects or re-validate.
