---
title: Row locks, deadlocks and job queues
description: SELECT FOR UPDATE and its variants, optimistic locking, how deadlocks arise and are prevented, and SKIP LOCKED queues.
minutes: 14
objectives:
  - Choose between FOR UPDATE, FOR NO KEY UPDATE, FOR SHARE and NOWAIT / SKIP LOCKED
  - Implement optimistic locking with a version column
  - Explain deadlock detection and how lock ordering prevents it
---

## Explain it like I'm 10

When two people change the same row at once, someone's change can be lost. Locks make others wait their turn. Deadlocks happen when two people wait for each other forever. SKIP LOCKED lets workers grab different jobs without waiting.

Think of two children each holding one end of a skipping rope and refusing to let go until the other does. That is a deadlock; Postgres spots it and makes one let go. A job queue is a pile of chores where each child takes a chore nobody else is holding.

Tiny example: jobs 1, 2, 3 waiting. Worker A locks job 1. Worker B, using SKIP LOCKED, takes job 2 instead of waiting.

**Words to know**
- **Lock**: a hold on a row so others must wait to change it.
- **SELECT FOR UPDATE**: read rows and lock them for changing.
- **Pessimistic locking**: lock first, then change.
- **Optimistic locking**: do not lock; check a version number at save time and fail if it moved.
- **Lost update**: one change silently overwrites another.
- **Deadlock**: two transactions each waiting for a lock the other holds.
- **SKIP LOCKED**: skip rows someone else has locked.

## Pessimistic locking: SELECT ... FOR UPDATE

```sql setup
CREATE TABLE jobs (id int PRIMARY KEY, status text NOT NULL, priority int NOT NULL);
CREATE TABLE docs (id int PRIMARY KEY, body text NOT NULL, version int NOT NULL);
INSERT INTO jobs VALUES (1, 'pending', 1), (2, 'pending', 5), (3, 'done', 9), (4, 'pending', 5);
INSERT INTO docs VALUES (1, 'v1', 1);
```

Plain `SELECT` takes no row locks (MVCC). When you read a row in order to change it based on what you
read, lock it so no one else changes it in between:

```sql run
BEGIN;
SELECT id, status FROM jobs WHERE id = 1 FOR UPDATE;   -- others block on UPDATE/DELETE/FOR UPDATE of row 1
UPDATE jobs SET status = 'running' WHERE id = 1;
COMMIT;
SELECT id, status FROM jobs ORDER BY id;
```

| Lock clause | Blocks | Typical use |
|---|---|---|
| `FOR UPDATE` | all other row locks and writes | you will update or delete the row |
| `FOR NO KEY UPDATE` | same, but lets FK checks (`FOR KEY SHARE`) through | updates not touching the key (UPDATE takes this one) |
| `FOR SHARE` | writers, not other sharers | make sure a row stays as read |
| `FOR KEY SHARE` | only deletes / key changes | what foreign key checks take |

Modifiers: `NOWAIT` errors immediately instead of waiting; `SKIP LOCKED` silently skips locked rows.

## A job queue with SKIP LOCKED

Several workers each grab the next job without blocking one another or double-processing:

```sql
WITH next AS (
  SELECT id FROM jobs
  WHERE status = 'pending'
  ORDER BY priority DESC, id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
UPDATE jobs SET status = 'running' FROM next WHERE jobs.id = next.id
RETURNING jobs.id;
```

## Optimistic locking

Instead of holding locks during user think time, store a `version` and make the UPDATE conditional.
Zero rows affected means someone else won; reload and retry (HTTP 409 / `OptimisticLockException` in JPA).

```sql run
UPDATE docs SET body = 'mine', version = version + 1 WHERE id = 1 AND version = 1;
UPDATE docs SET body = 'stale write', version = version + 1 WHERE id = 1 AND version = 1;
SELECT id, body, version FROM docs ORDER BY id;
```

### FOR UPDATE vs optimistic: which one?

| | `SELECT ... FOR UPDATE` (pessimistic) | version column (optimistic) |
|---|---|---|
| Conflict handling | second writer **waits** | second writer gets 0 rows and **retries** |
| Best when | contention is high and the transaction is short and inside the DB | contention is low, or the "transaction" spans user think time / several HTTP requests |
| Risks | lock waits, deadlocks, holding locks across network calls | retry storms under heavy contention |

**SERIALIZABLE (SSI) internals**: serializable transactions run on a normal snapshot, but Postgres records
**SIRead (predicate) locks** for what each one read and tracks read-write dependencies between concurrent transactions.
When it sees a "dangerous structure" (two consecutive rw-antidependencies that could form a cycle) it aborts one with
SQLSTATE `40001`. SIRead locks never block; the cost is false-positive aborts, so every serializable transaction needs a
retry loop and should be short. Good indexes reduce false positives (predicate locks get finer-grained).

### A scripted two-session interleaving

This runtime has one connection, so here is the timeline you would see in two `psql` windows (sample output):

```text
-- session A                                   -- session B
BEGIN;
SELECT qty FROM stock WHERE id = 1 FOR UPDATE;
 qty = 5
                                               BEGIN;
                                               SELECT qty FROM stock WHERE id = 1 FOR UPDATE;
                                               -- blocks: wait_event_type = Lock, wait_event = transactionid
UPDATE stock SET qty = 4 WHERE id = 1;
COMMIT;
                                               -- unblocks and sees the committed row
                                                qty = 4
                                               UPDATE stock SET qty = 3 WHERE id = 1;
                                               COMMIT;
```

The same race without FOR UPDATE under READ COMMITTED: both read 5, both write 4, a **lost update**. Under REPEATABLE READ,
B's UPDATE fails with `could not serialize access due to concurrent update` instead, and B retries.

## Deadlocks

T1 locks row A then wants B; T2 locks B then wants A. Each waits for the other forever. Postgres's deadlock
detector (after `deadlock_timeout`, default 1s) aborts one of them with SQLSTATE `40P01`.

Prevention:

* Lock rows in a **consistent order** (e.g. `ORDER BY id ... FOR UPDATE`, or transfer from the lower id first).
* Keep transactions short; do not wait for user input or HTTP calls while holding locks.
* Retry on 40P01.

Table-level locks matter too: most `ALTER TABLE` forms take `ACCESS EXCLUSIVE`, which waits behind every
running query and then blocks all new ones. Set `lock_timeout` before migrations. Advisory locks
(`pg_advisory_xact_lock(key)`) give application-defined mutexes, e.g. "only one cron instance runs".

> PGlite runs a single connection, so blocking cannot be shown here; the statements still run.

## Exercise: claim the next job

Run the queue-claim statement above (highest priority pending job, lowest id on ties, with
`FOR UPDATE SKIP LOCKED`) and return the claimed job's `id`.

```sql exercise id=claim-job
-- TODO: WITH next AS (SELECT ... FOR UPDATE SKIP LOCKED) UPDATE ... RETURNING jobs.id
SELECT id FROM jobs WHERE false;
```

```text expect id=claim-job
id
2
```

```sql solution id=claim-job
WITH next AS (
  SELECT id FROM jobs
  WHERE status = 'pending'
  ORDER BY priority DESC, id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
UPDATE jobs SET status = 'running' FROM next WHERE jobs.id = next.id
RETURNING jobs.id;
```

## Exercise: detect a lost update

Write two identical optimistic updates of doc 1 (set body to `'b'`, bump version, only where
`version = 1`), then select `id, version`. The second must affect 0 rows.

```sql exercise id=optimistic
-- TODO: two conditional UPDATEs
SELECT id, version FROM docs ORDER BY id;
```

```text expect id=optimistic
OK, 1 row affected
OK, 0 rows affected
id	version
1	2
```

```sql solution id=optimistic
UPDATE docs SET body = 'b', version = version + 1 WHERE id = 1 AND version = 1;
UPDATE docs SET body = 'b', version = version + 1 WHERE id = 1 AND version = 1;
SELECT id, version FROM docs ORDER BY id;
```

## Interview check

- **Optimistic vs pessimistic locking?**
  > Pessimistic (`FOR UPDATE`) blocks competitors for the transaction's duration: good for short, highly
  > contended critical sections. Optimistic (version column) takes no locks and detects conflicts at write
  > time: good for low contention and long user think time.
- **How does a deadlock happen and how does Postgres resolve it?**
  > Two transactions each hold a lock the other needs. The detector runs after `deadlock_timeout` and aborts
  > one with 40P01. Prevent by consistent lock order and short transactions.
- **What does SKIP LOCKED give you?**
  > Rows locked by other transactions are skipped instead of waited on, so many workers can pull from one
  > table as a queue without contention or double processing.
- **Why can a simple ALTER TABLE take down production?**
  > It needs ACCESS EXCLUSIVE; it queues behind a long-running query and every new query queues behind it.
  > Use `SET lock_timeout`, retry, and prefer non-rewriting / CONCURRENTLY variants.
