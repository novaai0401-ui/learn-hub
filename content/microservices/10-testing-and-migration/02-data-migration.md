---
title: Data migration
description: Expand and contract, backfill, dual writes, CDC cutover without downtime.
minutes: 13
objectives:
  - Run expand and contract
  - Extract a table into a new service
  - Reconcile two stores
---

## Explain it like I'm 10

Changing database structures, or moving data out of a monolith into a new service, must be done without downtime. The usual approach is expand and contract: add the new shape, copy data over, move readers and writers, then remove the old shape.

Think of moving a library to a new building without closing it. You build the new shelves, copy books across, keep both buildings in sync while people switch over, and only close the old building once nobody uses it.

Tiny example: renaming column "name" to "full_name". Step 1: add full_name. Step 2: write to both. Step 3: backfill old rows. Step 4: read from full_name. Step 5: stop writing name, then drop it. When extracting a service, change data capture can stream changes from the old database to the new one until cutover.

Words to know:
- **Migration**: changing data structure or location.
- **Expand and contract**: add new, migrate, then remove old.
- **Backfill**: filling new columns or tables with existing data.
- **Dual write**: writing to old and new places during transition.
- **CDC**: change data capture, streaming database changes.
- **Cutover**: the moment traffic switches to the new system.
- **Zero downtime**: users never see an outage.

## Expand and contract

Schema change without downtime:

1. **Expand:** add new column, nullable. Old code still runs.
2. Write both.
3. Backfill in small batches.
4. Read new, behind a flag.
5. **Contract:** stop writing old, drop it.

Each step is deployable and reversible; rollback must work with old code.

## Extracting a service's data

Move ownership: copy with CDC (Debezium) so the new store follows; verify with reconciliation; switch reads; switch writes; stop the sync. Application dual writes can diverge on partial failure, so prefer CDC or outbox.

```python run
old = {1: "a", 2: "b"}
new = {}
def write(k, v):
    old[k] = v
    new[k] = v
write(3, "c")
for k, v in old.items():
    new.setdefault(k, v)
print(old == new)
```

`setdefault` matters: backfill must not overwrite a newer dual-written value.

```python exercise id=recon
# Reconcile: print keys missing in new, then keys with different values.
old = {1: "a", 2: "b", 3: "c"}
new = {1: "a", 3: "x"}
print("TODO")
```
```text expect id=recon
missing [2]
diff [3]
```
```python solution id=recon
old = {1: "a", 2: "b", 3: "c"}
new = {1: "a", 3: "x"}
print("missing", [k for k in old if k not in new])
print("diff", [k for k in old if k in new and old[k] != new[k]])
```

```sql
ALTER TABLE orders ADD COLUMN email text;                    -- expand, no default rewrite
UPDATE orders SET email = u.email FROM users u
 WHERE u.id = orders.user_id AND orders.id BETWEEN $1 AND $2 AND orders.email IS NULL; -- batched
CREATE INDEX CONCURRENTLY orders_email ON orders(email);     -- Postgres, no write lock
```

A dual write switch, in each language:

**TypeScript (Node)**
```ts
await oldRepo.save(o); if (flags.writeNew) await queue.add("sync", o);
```
**Java (Spring Boot)**
```java
oldRepo.save(o); if (flags.writeNew()) outbox.add(new OrderSynced(o));
```
**Python (FastAPI)**
```python
session.add(o)
if flags.write_new: session.add(Outbox(type="OrderSynced", payload=o.dict()))
```
**Go**
```go
saveOld(ctx, tx, o); if flags.WriteNew { addOutbox(ctx, tx, "OrderSynced", o) }
```

## The hard parts

**NOT NULL on Postgres:** add a `CHECK (col IS NOT NULL) NOT VALID` (brief lock), `VALIDATE CONSTRAINT` (no write block), then `SET NOT NULL`, which since Postgres 12 uses the validated check and skips the scan, then drop the check. On MySQL use online DDL or `gh-ost` for large tables.

**Snapshot plus stream:** a backfill and CDC overlap, so an old snapshot row can land after a newer change. Apply by version, or use Debezium's incremental snapshots, whose watermarks remove the conflict.

```python exercise id=merge
# Target starts from a snapshot of key -> (version, value). Apply CDC (key, version, value) in order,
# keeping the higher version.
target = {1: (1, "a"), 2: (3, "b")}
cdc = [(1, 2, "a2"), (2, 2, "stale"), (3, 1, "c")]
print("TODO")
```
```text expect id=merge
{1: (2, 'a2'), 2: (3, 'b'), 3: (1, 'c')}
```
```python solution id=merge
target = {1: (1, "a"), 2: (3, "b")}
cdc = [(1, 2, "a2"), (2, 2, "stale"), (3, 1, "c")]
for k, ver, val in cdc:
    if k not in target or ver > target[k][0]:
        target[k] = (ver, val)
print(target)
```

**Cutover order:** shadow reads, reads on new behind a flag, then writes. A short write freeze on one aggregate or tenant at a time is often simpler than a perfect zero-pause scheme. Until the sync reverses direction, new writes make rollback lossy, so reverse the CDC stream before moving writes. Migrate per tenant to limit the blast radius.

**Cross-service foreign keys** go away: replace them with an ID plus reconciliation, and find orphans with a periodic job.

## Interview check

**Q: Why not drop the column in the same release?**
> Rollback and in-flight old pods still need it.

**Q: Big backfill risks?**
> Lock and replication lag. Batch, throttle, resume by key.

**Q: Why is dual write risky?**
> No atomicity: one write can fail, so stores diverge silently.

**Q: How do you know cutover is safe?**
> Reconciliation at zero drift, shadow reads matching, a rollback path.

**Q: Adding a NOT NULL column?**
> Add nullable, backfill, add a constraint `NOT VALID`, then validate.
