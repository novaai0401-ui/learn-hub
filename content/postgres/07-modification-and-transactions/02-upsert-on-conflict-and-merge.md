---
title: Upserts with ON CONFLICT, and MERGE
description: Insert-or-update atomically, refer to the proposed row with EXCLUDED, and synchronize tables with MERGE.
minutes: 13
objectives:
  - Write INSERT ... ON CONFLICT DO NOTHING / DO UPDATE
  - Use EXCLUDED and a conditional WHERE on the update
  - Use MERGE for multi-branch synchronization and know how it differs from ON CONFLICT
---

## Explain it like I'm 10

An upsert means "insert this, or if it already exists, update it", done safely in one step. MERGE goes further and syncs a whole table with another list of changes.

Think of a sticker album. You get a sticker. If the slot is empty, you stick it in. If the slot already has one, you add 1 to "how many spares I have". Checking first and then sticking can go wrong if your friend sticks one in at the same moment.

Tiny example: stock for "pen" is 5. An upsert of 3 pens finds pen already there and makes it 8. A new item "glue" gets inserted with 3. EXCLUDED means "the row I tried to insert".

**Words to know**
- **Upsert**: insert-or-update in one atomic action.
- **ON CONFLICT**: the clause that says what to do when a unique key already exists.
- **EXCLUDED**: the row you proposed, available inside DO UPDATE.
- **Race condition**: a bug where two actions at the same time interfere.
- **MERGE**: a statement that inserts, updates or deletes based on matching a source list.
- **COPY**: a fast way to load many rows at once.
- **Unlogged table**: a faster table that is not crash-safe.

## Why not SELECT then INSERT?

```sql setup
CREATE TABLE inventory (sku text PRIMARY KEY, qty int NOT NULL);
CREATE TABLE incoming (sku text PRIMARY KEY, qty int NOT NULL);
INSERT INTO inventory VALUES ('A', 10), ('B', 5);
INSERT INTO incoming VALUES ('B', 3), ('C', 7);
```

"Check if it exists, then insert or update" has a race: two sessions both see "missing" and both insert,
one fails with a unique violation. `ON CONFLICT` makes the decision inside the insert, using the unique
index as the arbiter, so it is atomic even under concurrency.

```sql run
INSERT INTO inventory (sku, qty) VALUES ('A', 99), ('Z', 1)
ON CONFLICT (sku) DO NOTHING;
SELECT sku, qty FROM inventory ORDER BY sku;
```

## DO UPDATE and EXCLUDED

`EXCLUDED` is the row you tried to insert; the table name refers to the existing row.

```sql run
INSERT INTO inventory (sku, qty) VALUES ('B', 100)
ON CONFLICT (sku) DO UPDATE
  SET qty = EXCLUDED.qty
  WHERE inventory.qty < EXCLUDED.qty      -- optional: skip the update when not needed
RETURNING sku, qty;
```

Rules worth knowing:

* The conflict target (`(sku)` or `ON CONSTRAINT name`) must match a unique index or constraint.
* One statement cannot affect the same row twice: two input rows with the same key raise
  "ON CONFLICT DO UPDATE command cannot affect row a second time". Deduplicate the input first.
* `DO NOTHING` without a target ignores conflicts on any unique constraint.

## MERGE (Postgres 15+)

`MERGE` joins a source to a target and runs different actions for matched and unmatched rows,
including DELETE. Postgres 17 adds `WHEN NOT MATCHED BY SOURCE` and `RETURNING`.

```sql run
MERGE INTO inventory t
USING incoming s ON s.sku = t.sku
WHEN MATCHED AND s.qty = 0 THEN DELETE
WHEN MATCHED THEN UPDATE SET qty = t.qty + s.qty
WHEN NOT MATCHED THEN INSERT (sku, qty) VALUES (s.sku, s.qty);
SELECT sku, qty FROM inventory ORDER BY sku;
```

| | `INSERT ... ON CONFLICT` | `MERGE` |
|---|---|---|
| Concurrency | race-free via unique index arbitration | can still hit unique violations if another session inserts concurrently |
| Actions | insert, else update or nothing | any mix of insert / update / delete per condition |
| Source | VALUES / SELECT | any table or query, joined on any condition |
| Source matching a target row twice | error | error |

Prefer `ON CONFLICT` for high-concurrency upserts by key; use `MERGE` for batch synchronization.

## High write throughput: batching, COPY and unlogged tables

Per-row round trips and per-row commits dominate write cost (each commit is a WAL flush). Faster, in order:

1. **Batch in one transaction** instead of autocommitting each row.
2. **Multi-row INSERT** (`VALUES (...), (...), ...`, hundreds to a few thousand rows per statement), or
   `INSERT ... SELECT FROM unnest($1::text[], $2::int[])` to send whole arrays as two parameters.
3. **COPY** (`COPY t FROM STDIN (FORMAT csv)`, `\copy` in psql, `CopyManager` in JDBC): the fastest path, often 5-10x
   multi-row INSERT. Load into a staging table, then `INSERT ... ON CONFLICT` or MERGE into the real one.
4. For big loads: drop or defer secondary indexes and FKs and rebuild after; raise `maintenance_work_mem` and `max_wal_size`.
5. **UNLOGGED** staging tables skip WAL entirely (truncated after a crash, not replicated).
6. **Sequence cache** (`ALTER SEQUENCE ... CACHE 50`) cuts contention at very high insert rates; gaps get larger.
7. Random **UUIDv4** keys scatter inserts across the whole B-tree (cache misses, page splits, more WAL);
   bigint identity or **UUIDv7** keep inserts at the right edge of the index.

```sql run
DROP TABLE IF EXISTS staging;
CREATE UNLOGGED TABLE staging (sku text, qty int);
INSERT INTO staging SELECT * FROM unnest(ARRAY['A', 'C', 'D'], ARRAY[1, 2, 3]);
BEGIN;
INSERT INTO inventory AS i SELECT sku, qty FROM staging
ON CONFLICT (sku) DO UPDATE SET qty = i.qty + EXCLUDED.qty;
SELECT sku, qty FROM inventory ORDER BY sku;
ROLLBACK;
SELECT relpersistence FROM pg_class WHERE relname = 'staging';
DROP TABLE staging;
```

## Exercise: increment stock with an upsert

Add 5 units of `A` and 1 unit of a new `D` in one statement: insert new SKUs, otherwise add to the
existing quantity. Then list all inventory.

```sql exercise id=upsert-add
-- TODO: INSERT ... ON CONFLICT (sku) DO UPDATE SET qty = inventory.qty + EXCLUDED.qty
SELECT sku, qty FROM inventory ORDER BY sku;
```

```text expect id=upsert-add
OK, 2 rows affected
sku	qty
A	15
B	5
D	1
```

```sql solution id=upsert-add
INSERT INTO inventory (sku, qty) VALUES ('A', 5), ('D', 1)
ON CONFLICT (sku) DO UPDATE SET qty = inventory.qty + EXCLUDED.qty;
SELECT sku, qty FROM inventory ORDER BY sku;
```

## Exercise: synchronize with MERGE

Merge `incoming` into `inventory`: add quantities for existing SKUs, insert new ones. Then list all
inventory. (MERGE reports plain `OK` in this runner.)

```sql exercise id=merge-sync
-- TODO: MERGE INTO inventory ... USING incoming ...
SELECT sku, qty FROM inventory ORDER BY sku;
```

```text expect id=merge-sync
OK
sku	qty
A	10
B	8
C	7
```

```sql solution id=merge-sync
MERGE INTO inventory t
USING incoming s ON s.sku = t.sku
WHEN MATCHED THEN UPDATE SET qty = t.qty + s.qty
WHEN NOT MATCHED THEN INSERT (sku, qty) VALUES (s.sku, s.qty);
SELECT sku, qty FROM inventory ORDER BY sku;
```

## Interview check

- **How do you implement an idempotent "create or update" endpoint in Postgres?**
  > `INSERT ... ON CONFLICT (natural_key) DO UPDATE SET ... RETURNING *`. It is atomic and race-free
  > because the unique index decides, unlike SELECT-then-INSERT.
- **What is EXCLUDED?**
  > A pseudo-table holding the row proposed for insertion, usable in the DO UPDATE SET and WHERE clauses.
- **Does ON CONFLICT consume sequence values on conflict?**
  > Yes. Defaults (including identity/serial) are evaluated before the conflict check, so ids get gaps.
- **ON CONFLICT vs MERGE?**
  > ON CONFLICT is key-based and concurrency-safe; MERGE is a general join-driven sync with
  > insert/update/delete branches but can raise unique violations under concurrent inserts.
