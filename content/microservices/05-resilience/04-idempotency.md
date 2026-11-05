---
title: Idempotency
description: Idempotency keys, inbox dedupe, races, and what to store.
minutes: 13
objectives:
  - Define idempotency vs safety
  - Implement idempotency keys with a conflict check
  - Deduplicate consumers
---

## Explain it like I'm 10

An operation is idempotent if doing it twice has the same effect as doing it once. Because messages and retries can repeat, services must make important actions idempotent, usually by remembering what they have already handled.

Think of a lift button. Pressing "floor 3" five times still takes you to floor 3 once. A "pay £10" button is different: pressing it twice could pay £20, unless the shop keeps a list of receipts it already processed.

Tiny example: a payment request carries the idempotency key abc. The service checks its table: not seen, so it charges and saves abc with the result. A retry with abc finds the saved result and returns it without charging again. A message consumer keeps an "inbox" table of message IDs it has processed. Two copies arriving at the same instant must not both pass the check, so the save must be atomic.

Words to know:
- **Idempotent**: repeating it has the same effect as doing it once.
- **Idempotency key**: a unique ID marking one logical request.
- **Inbox / dedupe table**: a record of message IDs already handled.
- **Race condition**: two actions clashing because of timing.
- **Unique constraint**: a database rule preventing duplicate keys.
- **Stored response**: the saved result returned for repeats.

## Definition

An operation is idempotent if doing it N times has the same effect as once. `GET`, `PUT`, `DELETE` are idempotent by HTTP semantics, `POST` is not. Because at-least-once delivery and retries are universal, you need this everywhere.

**Idempotency key (Stripe's pattern):** the client generates a UUID per logical operation. The server, in one transaction with the work, inserts `(key, request_hash, response)` with a unique constraint.

* Same key, same body: return the stored response.
* Same key, different body: reject with an error, as Stripe does.
* Same key in progress: 409, or wait. The IETF `Idempotency-Key` header draft suggests 409 here and 422 for a reused key with a different body.
* Store failures too: Stripe saves the first result for a key, including a 500, so a retry gets the same outcome rather than a second try at side effects.

The **unique constraint** is what makes it safe. Check-then-insert without it races.

```python run
store, charges = {}, []
def pay(key, body):
    if key in store:
        h, resp = store[key]
        return resp if h == hash(str(body)) else "422 key reused"
    charges.append(body)
    resp = f"charged {body}"
    store[key] = (hash(str(body)), resp)
    return resp

print(pay("k1", 100))
print(pay("k1", 100))
print(pay("k1", 200))
print(len(charges))
```

```python exercise id=inbox
# Inbox dedupe: a consumer gets messages with ids, some redelivered. Balance must count each id once.
msgs = [("m1", 10), ("m2", 5), ("m1", 10)]
print("TODO")
```
```text expect id=inbox
15
```
```python solution id=inbox
msgs = [("m1", 10), ("m2", 5), ("m1", 10)]
seen = set()
bal = 0
for i, amt in msgs:
    if i not in seen:
        seen.add(i)
        bal += amt
print(bal)
```

## Production

**TypeScript (Node, pg)**
```ts
const ins = await tx.query(
  "INSERT INTO idem(key, hash) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING key", [key, hash]);
if (ins.rowCount === 0) return stored(key, hash);
```
**Java (Spring Boot)**
```java
@Transactional
public Receipt pay(String key, Req r) {
  if (repo.insertIfAbsent(key, r.hash()) == 0) return repo.stored(key, r.hash());
  return doCharge(r);
}
```
**Python (FastAPI, SQLAlchemy)**
```python
stmt = insert(Idem).values(key=key, hash=h).on_conflict_do_nothing().returning(Idem.key)
if (await session.execute(stmt)).first() is None:
    return await stored(session, key, h)
```
**Go**
```go
tag, err := tx.Exec(ctx, `INSERT INTO idem(key,hash) VALUES($1,$2) ON CONFLICT DO NOTHING`, key, h)
if tag.RowsAffected() == 0 { return stored(ctx, tx, key, h) }
```

## Interview check

**Q: Two identical requests race. What happens?**
> The unique constraint lets one insert, the other blocks then conflicts, and it returns or reports in progress.

**Q: Who creates the key?**
> The client, per logical attempt, reused across retries.

**Q: How long do you keep keys?**
> Longer than any retry window. Stripe documents at least 24 hours for pruning.

**Q: Can Redis `SET NX` do this?**
> For dedupe yes, but it is outside the DB transaction, so a crash between may lose or block work. Same-DB storage is safest.

**Q: Natural idempotency without keys?**
> Upserts by business ID, conditional updates with a version, state machines refusing repeat transitions.
