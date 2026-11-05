---
title: Online schema changes and large data changes
description: ALTER TABLE ALGORITHM=INSTANT/INPLACE/COPY and LOCK, metadata-lock pile-ups, gh-ost vs pt-online-schema-change, and changing millions of rows in small batches.
minutes: 14
objectives:
  - Predict which ALTERs are INSTANT, INPLACE or COPY
  - Explain a metadata-lock pile-up and how to avoid it
  - Compare gh-ost and pt-osc and run a chunked delete
---

## Explain it like I'm 10

Changing a big table's structure while the app is live can lock the table and stop everything. MySQL has different ways to make changes: some only change metadata instantly, some rebuild in place, some copy the whole table. Tools like gh-ost and pt-online-schema-change copy tables gradually without long locks. And when changing millions of rows, you do it in small batches.

Think of repainting a busy school corridor. You do not close it all day; you paint one strip at a time while people walk on the rest, or set up a fresh corridor alongside and switch over.

Example: adding a column with ALGORITHM=INSTANT takes milliseconds. Updating 10 million rows is done 5,000 at a time with short pauses, so replicas and other queries keep up.

**Words to know**
- **Schema change**: altering a table's structure.
- **ALGORITHM=INSTANT / INPLACE / COPY**: metadata only / rebuild in place / full copy.
- **LOCK**: how much concurrent access is allowed during the change.
- **Metadata lock**: a lock on a table's definition; a waiting ALTER can block all new queries behind it.
- **gh-ost / pt-online-schema-change**: tools for online table changes using a shadow table.
- **Batching**: changing rows in small chunks.

## ALGORITHM and LOCK

```sql
ALTER TABLE orders ADD COLUMN note VARCHAR(100), ALGORITHM=INSTANT;
ALTER TABLE orders ADD INDEX idx_status (status), ALGORITHM=INPLACE, LOCK=NONE;
ALTER TABLE orders MODIFY amount DECIMAL(12,2), ALGORITHM=COPY;
```

Naming the algorithm is a safety net: if MySQL cannot do the change that way it **fails immediately**
instead of quietly falling back to a slower, blocking method.

| Change | Typical algorithm (8.0) | Table rebuilt? | Concurrent DML? |
|---|---|---|---|
| add column (any position since 8.0.29; last only from 8.0.12) | INSTANT | no | yes |
| drop column (8.0.29+) | INSTANT | no | yes |
| rename column, set/drop default | INSTANT | no | yes |
| add secondary index | INPLACE | no | yes |
| drop index, rename index | INPLACE (metadata only) | no | yes |
| extend VARCHAR while staying under 256 bytes (utf8mb4 VARCHAR(20) -> VARCHAR(60)) | INPLACE | no | yes |
| change column type, or utf8mb4 VARCHAR(60) -> VARCHAR(100) (crosses 255 bytes) | COPY | yes | **no** |
| change primary key, convert charset | INPLACE or COPY with rebuild | yes | limited / no |

INSTANT only edits the data dictionary. INPLACE rebuilds inside InnoDB, logging concurrent DML and
replaying it at the end. COPY creates a new table and blocks writes for the whole run.

> **MySQL dialect note.** `ALGORITHM`, `LOCK` and these rules are MySQL/InnoDB-specific. SQLite's
> `ALTER TABLE` supports only rename, add column and drop column, so the runnable parts of this lesson
> are the batch data changes further down.

## The metadata-lock pile-up

Every ALTER, even INSTANT, needs an exclusive **metadata lock (MDL)** for a moment. If a long
transaction has touched the table (even a forgotten `SELECT` in an open transaction), the ALTER waits,
and **every new query on that table queues behind the ALTER**. The site goes down while the DDL itself
has not even started.

```sql
SET SESSION lock_wait_timeout = 5;     -- give up quickly instead of blocking everybody
SELECT * FROM sys.schema_table_lock_waits;
SELECT trx_id, trx_started, trx_mysql_thread_id FROM information_schema.innodb_trx
ORDER BY trx_started LIMIT 5;          -- find the old transaction holding things up
```

Rule: run DDL with a short `lock_wait_timeout`, retry, and kill or wait for long transactions first.
A long INPLACE ALTER on the primary also **lags replicas**, which apply it single-threaded after it
finishes on the primary.

## gh-ost vs pt-online-schema-change

When the change would be COPY (or you want throttling and a controlled cut-over), use a tool that
builds a shadow table and swaps it in.

| | pt-online-schema-change (Percona) | gh-ost (GitHub) |
|---|---|---|
| Captures ongoing writes with | **triggers** on the original table | the **binlog** (reads row events like a replica) |
| Load on the primary | triggers add work to every write, in the same transaction | write path untouched; tool applies changes asynchronously |
| Foreign keys | supported (with care) | not supported |
| Throttling / pause | yes (replica lag, load) | yes, and can pause completely; interactive control socket |
| Cut-over | atomic `RENAME TABLE` | atomic rename using a lock-and-rename trick; can be postponed |
| Needs | nothing special | row-based binlog (`binlog_format=ROW`) |

Both copy rows in chunks, watch replica lag, then swap. Prefer INSTANT/INPLACE when it is available,
because they are simpler and faster; reach for these tools for COPY changes on big, busy tables.

## Changing millions of rows in batches

The same idea applies to data changes: one `DELETE` of 50M rows is one giant transaction that bloats
undo, holds locks, and replicates as one long lag spike. Walk the primary key in ranges instead.

```sql setup
CREATE TABLE events (id INTEGER PRIMARY KEY, created_at VARCHAR(10) NOT NULL, kind VARCHAR(10));
INSERT INTO events VALUES
  (1, '2022-11-02', 'click'), (2, '2022-12-15', 'view'),  (3, '2023-01-05', 'click'),
  (4, '2022-10-01', 'view'),  (5, '2023-02-11', 'click'), (6, '2022-12-31', 'view'),
  (7, '2023-03-01', 'view'),  (8, '2022-09-09', 'click'), (9, '2023-03-02', 'click');
```

Each statement is one short transaction over a bounded PK range (a script would loop until the
range passes `MAX(id)`, sleeping between batches when replica lag grows):

```sql run
DELETE FROM events WHERE id >= 1 AND id < 4 AND created_at < '2023-01-01';
DELETE FROM events WHERE id >= 4 AND id < 7 AND created_at < '2023-01-01';
SELECT id, created_at FROM events ORDER BY id;
```

> **MySQL dialect note.** In MySQL you can also write `DELETE ... ORDER BY id LIMIT 10000` in a loop.
> Ranging on the PK is better: each batch seeks straight to its range instead of rescanning rows
> already deleted. `INSERT ... SELECT` into another table takes shared next-key locks on the rows it
> reads from the source under REPEATABLE READ, so batch it too. For bulk loads, `LOAD DATA INFILE` with
> secondary indexes added afterwards is far faster than row-by-row inserts.

## Exercise: finish the purge

Delete all events before `2023-01-01` in **three** PK-range batches of 3 ids each (1-3, 4-6, 7-9),
then return the remaining `id` values ordered.

```sql exercise id=chunked-delete
-- TODO: three range-bounded DELETE statements
SELECT id FROM events ORDER BY id;
```

```text expect id=chunked-delete
OK, 2 rows affected
OK, 2 rows affected
OK, 1 row affected
id
3
5
7
9
```

```sql solution id=chunked-delete
DELETE FROM events WHERE id >= 1 AND id < 4 AND created_at < '2023-01-01';
DELETE FROM events WHERE id >= 4 AND id < 7 AND created_at < '2023-01-01';
DELETE FROM events WHERE id >= 7 AND id < 10 AND created_at < '2023-01-01';
SELECT id FROM events ORDER BY id;
```

## Interview check

- **ALGORITHM=INSTANT vs INPLACE vs COPY?**
  > INSTANT changes only metadata (add/drop column in 8.0.29+, defaults, renames). INPLACE rebuilds or builds inside InnoDB while allowing concurrent DML (secondary indexes). COPY creates a new table and blocks writes throughout (type changes). Name the algorithm so the ALTER fails rather than falling back.
- **An INSTANT ALTER took the site down. How?**
  > It waited for an exclusive metadata lock behind a long-running transaction, and every new query on the table queued behind it. Use a short `lock_wait_timeout`, retry, and clear long transactions first.
- **gh-ost vs pt-online-schema-change?**
  > Both copy into a shadow table in chunks and swap with a rename. pt-osc captures live writes with triggers (extra load in each write's transaction, supports FKs); gh-ost tails the row-based binlog, so it adds no triggers, can pause fully and postpone cut-over, but does not support FKs.
- **How do you delete 100M rows from a hot table?**
  > In small batches by PK range, each its own short transaction, throttled on replica lag; or, if data is partitioned by date, `DROP PARTITION`. Never one huge DELETE.
- **Why do big ALTERs cause replica lag?**
  > The replica applies the ALTER only after it commits on the primary, and it blocks the apply thread for as long as it took there. Online tools spread the work as many small row changes instead.
