---
title: Row locks, gap locks and deadlocks
description: Record, gap and next-key locks, SELECT ... FOR UPDATE and SKIP LOCKED, why indexes affect locking, and how to handle deadlocks.
minutes: 14
objectives:
  - Describe record, gap, next-key and insert-intention locks
  - Use SELECT ... FOR UPDATE correctly (and know the lost-update problem it solves)
  - Diagnose and prevent deadlocks
---

## Explain it like I'm 10

When transactions change rows, InnoDB locks them so two cannot change the same row at the same moment. It can also lock the gaps between rows to stop new rows appearing. You can lock rows you are about to change on purpose, or skip rows already locked. A deadlock is when two transactions each wait for the other forever, and MySQL stops one of them.

Think of two children each holding one toy and each wanting the other's. Neither will let go, so a grown-up takes one toy back so the other can play.

Example: transaction A locks row 1 then wants row 2; transaction B locks row 2 then wants row 1. MySQL detects the deadlock and rolls back one. Always locking rows in the same order avoids it.

**Words to know**
- **Row (record) lock**: a lock on one index record.
- **Gap lock**: a lock on the space between index records.
- **Next-key lock**: a record lock plus the gap before it.
- **SELECT ... FOR UPDATE**: reads and locks rows for later change.
- **SKIP LOCKED**: skips rows other transactions have locked, useful for job queues.
- **Deadlock**: a cycle of transactions waiting on each other.
- **Lost update**: two transactions overwrite each other's change.

## Lock types

| Lock | Locks | Purpose |
|---|---|---|
| Shared (S) / Exclusive (X) row lock | an index record | `FOR SHARE` takes S; `FOR UPDATE`, UPDATE, DELETE take X |
| **Record lock** | one index entry | unique-index equality on an existing row |
| **Gap lock** | the gap *between* index entries | stops inserts into a range (RR only) |
| **Next-key lock** | record + gap before it | default for range scans under RR; prevents phantoms |
| Insert intention | a gap, for an insert | inserts into the same gap at different points do not block each other |
| Intention (IS/IX) | table-level | signals row locks below, so `LOCK TABLES` can check quickly |
| Metadata lock (MDL) | table definition | DDL waits for open transactions on the table |

InnoDB locks **index entries, not rows**. If the WHERE has no usable index, the scan locks
every row it touches (effectively the whole table) under RR.

## The lost update and FOR UPDATE

Two sessions read stock = 5, both compute 4, both write 4: one sale is lost. Fixes:

```sql
-- 1. Atomic in-place update (best when possible)
UPDATE products SET stock = stock - 1 WHERE id = 7 AND stock > 0;   -- check affected rows

-- 2. Pessimistic: lock the row while deciding
START TRANSACTION;
SELECT stock FROM products WHERE id = 7 FOR UPDATE;   -- second session blocks here
UPDATE products SET stock = stock - 1 WHERE id = 7;
COMMIT;

-- 3. Optimistic: version column, retry on 0 rows affected
UPDATE products SET stock = 4, version = version + 1 WHERE id = 7 AND version = 12;

-- Job queues: grab unlocked rows without waiting (8.0+)
SELECT id FROM jobs WHERE status = 'ready' ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED;
```

> **MySQL dialect note.** SQLite locks the whole database file and has no `FOR UPDATE`, so
> locking cannot be demonstrated in a runnable cell. The runnable cell below shows the
> atomic-update pattern, which is portable. `NOWAIT` fails immediately instead of waiting;
> `innodb_lock_wait_timeout` (default 50s) bounds waits.

```sql setup
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, stock INTEGER NOT NULL, version INTEGER NOT NULL);
INSERT INTO products VALUES (7,'Widget',1,12),(8,'Gadget',0,3);
-- a simplified snapshot of performance_schema.data_lock_waits + information_schema.innodb_trx
CREATE TABLE lock_waits (waiting_trx INTEGER, blocking_trx INTEGER, locked_row TEXT);
INSERT INTO lock_waits VALUES (4211,4212,'accounts id=2'),(4212,4211,'accounts id=1'),(4300,4211,'accounts id=1');
CREATE TABLE trx (trx_id INTEGER PRIMARY KEY, rows_modified INTEGER);
INSERT INTO trx VALUES (4211,3),(4212,1),(4300,0);
```

```sql run
UPDATE products SET stock = stock - 1 WHERE id = 7 AND stock > 0;   -- 1 row: sold
UPDATE products SET stock = stock - 1 WHERE id = 7 AND stock > 0;   -- 0 rows: sold out
SELECT id, stock FROM products ORDER BY id;
```

## Gap locks in action (conceptual)

```sql
-- index on age with values 10, 20, 30; RR isolation
-- Session A
START TRANSACTION;
SELECT * FROM t WHERE age BETWEEN 15 AND 25 FOR UPDATE;   -- next-key locks (10,20], (20,30]
-- Session B
INSERT INTO t (age) VALUES (12);   -- BLOCKS: gap (10,20) is locked
INSERT INTO t (age) VALUES (35);   -- proceeds
```

Under READ COMMITTED gap locks are (mostly) disabled, so B's first insert succeeds and A
could see a phantom on re-read.

## Deadlocks

A waits for B's lock while B waits for A's. InnoDB detects the cycle immediately and rolls
back the cheaper transaction with **error 1213** (`ER_LOCK_DEADLOCK`); the other proceeds.

```sql
SHOW ENGINE INNODB STATUS\G   -- LATEST DETECTED DEADLOCK section
SET GLOBAL innodb_print_all_deadlocks = ON;   -- log every deadlock to the error log
SELECT * FROM performance_schema.data_locks;  -- 8.0: current locks
```

Prevention: touch rows in a **consistent order** (e.g. sort ids), keep transactions short,
index the WHERE columns so fewer rows are locked, use RC to avoid gap-lock deadlocks, and
always **retry** on 1213 in the application.

### Reading a LATEST DETECTED DEADLOCK sample

Two sessions transfer money in opposite directions: T1 locks account 1 then wants 2, T2 locks 2 then
wants 1.

```
------------------------
LATEST DETECTED DEADLOCK
------------------------
2024-06-01 14:03:10 0x7f3a
*** (1) TRANSACTION:
TRANSACTION 4211, ACTIVE 3 sec starting index read
mysql tables in use 1, locked 1
LOCK WAIT 3 lock struct(s), heap size 1128, 2 row lock(s)
MySQL thread id 18, query id 902 10.0.1.5 app updating
UPDATE accounts SET balance = balance + 10 WHERE id = 2
*** (1) HOLDS THE LOCK(S):
RECORD LOCKS space id 7 page no 4 n bits 72 index PRIMARY of table `bank`.`accounts` trx id 4211 lock_mode X locks rec but not gap
Record lock, heap no 2 PHYSICAL RECORD: n_fields 4; ... 0: len 4; hex 80000001; asc     ;;
*** (1) WAITING FOR THIS LOCK TO BE GRANTED:
RECORD LOCKS space id 7 page no 4 n bits 72 index PRIMARY of table `bank`.`accounts` trx id 4211 lock_mode X locks rec but not gap waiting
Record lock, heap no 3 PHYSICAL RECORD: ... 0: len 4; hex 80000002; asc     ;;
*** (2) TRANSACTION:
TRANSACTION 4212, ACTIVE 2 sec starting index read
UPDATE accounts SET balance = balance + 10 WHERE id = 1
*** (2) HOLDS THE LOCK(S):
... index PRIMARY of table `bank`.`accounts` trx id 4212 lock_mode X locks rec but not gap
Record lock, heap no 3 ... hex 80000002 ...
*** (2) WAITING FOR THIS LOCK TO BE GRANTED:
... index PRIMARY of table `bank`.`accounts` trx id 4212 lock_mode X locks rec but not gap waiting
Record lock, heap no 2 ... hex 80000001 ...
*** WE ROLL BACK TRANSACTION (2)
```

How to read it:
1. **Which statements?** Each `TRANSACTION` block shows only the *current* statement; the earlier one
   that took the held lock is not printed, so match it from application logs (here: the first UPDATE of
   each transfer).
2. **Which index and lock mode?** `index PRIMARY`, `lock_mode X locks rec but not gap`: exclusive record
   locks on PK rows. `hex 80000001` is the PK value 1 (signed INT with the top bit flipped). A `gap` or
   `insert intention` mode would point at range scans or missing indexes instead.
3. **The cycle:** (1) holds id 1 and wants id 2; (2) holds id 2 and wants id 1.
4. **Victim:** InnoDB rolled back (2), the transaction with less undo; the app must retry it.
5. **Fix:** lock rows in a consistent order (always lower id first, e.g. `SELECT ... WHERE id IN (1,2)
   ORDER BY id FOR UPDATE`), keep transactions short, and turn on `innodb_print_all_deadlocks` to log
   every deadlock, not just the latest.

## Exercise: optimistic concurrency

Implement the optimistic update: set Widget's (id 7) `stock` to 0 and bump `version`, but
only if `version` is still 12. Run it twice (the second must affect 0 rows), then show
`id, stock, version` for id 7.

```sql exercise id=optimistic
-- TODO: two identical optimistic UPDATEs
SELECT id, stock, version FROM products WHERE id = 7 ORDER BY id;
```

```text expect id=optimistic
OK, 1 row affected
OK, 0 rows affected
id	stock	version
7	0	13
```

```sql solution id=optimistic
UPDATE products SET stock = 0, version = version + 1 WHERE id = 7 AND version = 12;
UPDATE products SET stock = 0, version = version + 1 WHERE id = 7 AND version = 12;
SELECT id, stock, version FROM products WHERE id = 7 ORDER BY id;
```

## Exercise: find the deadlock cycle

`lock_waits` says who waits for whom (one row per wait). A deadlock is a pair that waits for each
other; a plain waiter (4300) is just queued. InnoDB rolls back the transaction with the smaller
*weight* (roughly rows modified plus locks held), so use `rows_modified` here. Return
`trx_a, trx_b, victim` once per cycle, with `trx_a < trx_b`.

```sql exercise id=deadlock-cycle
SELECT waiting_trx AS trx_a, blocking_trx AS trx_b, NULL AS victim
FROM lock_waits
ORDER BY trx_a;   -- TODO: keep only mutual waits, pick the victim
```

```text expect id=deadlock-cycle
trx_a	trx_b	victim
4211	4212	4212
```

```sql solution id=deadlock-cycle
SELECT w1.waiting_trx AS trx_a, w1.blocking_trx AS trx_b,
       CASE WHEN ta.rows_modified <= tb.rows_modified THEN ta.trx_id ELSE tb.trx_id END AS victim
FROM lock_waits w1
JOIN lock_waits w2 ON w2.waiting_trx = w1.blocking_trx AND w2.blocking_trx = w1.waiting_trx
JOIN trx ta ON ta.trx_id = w1.waiting_trx
JOIN trx tb ON tb.trx_id = w1.blocking_trx
WHERE w1.waiting_trx < w1.blocking_trx
ORDER BY trx_a;
```

On a live server the detector resolves the cycle before you can query it, which is why the
evidence lives in `LATEST DETECTED DEADLOCK` (or the error log with `innodb_print_all_deadlocks`).
The `data_lock_waits` join is how you diagnose a *lock-wait* pile-up that is not a deadlock.

## Interview check

- **What is a next-key lock?**
  > A record lock on an index entry plus a gap lock on the gap before it; InnoDB's default for scans under REPEATABLE READ, preventing phantoms.
- **Why can an UPDATE without an index lock the whole table?**
  > InnoDB locks the index records it scans; with no usable index it scans (and locks) the clustered index entirely.
- **How do you handle deadlocks?**
  > Accept they happen, retry the transaction on error 1213, and reduce them with consistent lock ordering, short transactions, good indexes and RC isolation.
- **FOR UPDATE vs FOR SHARE?**
  > FOR UPDATE takes exclusive locks (blocks other locking reads and writes); FOR SHARE takes shared locks (others can read-lock but not modify). Plain SELECTs are not blocked by either under MVCC.
- **What is SKIP LOCKED good for?**
  > Work queues: each worker grabs rows nobody else has locked, without waiting.
