---
title: Transactions, savepoints and isolation levels
description: ACID in practice, partial rollback with SAVEPOINT, MVCC row versions, and which anomalies each isolation level allows.
minutes: 15
objectives:
  - Group statements atomically with BEGIN / COMMIT / ROLLBACK
  - Use SAVEPOINT and ROLLBACK TO for partial undo
  - Explain MVCC and the anomalies prevented by READ COMMITTED, REPEATABLE READ and SERIALIZABLE
---

## Explain it like I'm 10

A transaction bundles several changes so they all happen, or none do. Isolation levels decide how much one transaction can see of others running at the same time.

Think of swapping trading cards. You give one and receive one. If only half happens, someone loses a card. A transaction makes the swap all-or-nothing. A savepoint is like a bookmark in the middle: you can undo back to it without cancelling the whole swap.

Tiny example: move 10 coins from Ana (50) to Bo (20). Both changes commit together: Ana 40, Bo 30. If the second step fails, everything rolls back and Ana still has 50.

**Words to know**
- **Transaction**: a group of changes treated as one unit.
- **COMMIT / ROLLBACK**: make the changes permanent, or throw them away.
- **ACID**: atomic, consistent, isolated, durable: the four promises of transactions.
- **SAVEPOINT**: a marker you can roll back to inside a transaction.
- **MVCC**: Postgres keeps several versions of a row so readers and writers do not block each other.
- **Isolation level**: how strictly transactions are kept apart.
- **Anomaly**: a strange result from overlap, like reading a value that changes under you.

## Atomicity

```sql setup
CREATE TABLE accounts (id int PRIMARY KEY, owner text NOT NULL, balance int NOT NULL CHECK (balance >= 0));
INSERT INTO accounts VALUES (1, 'alice', 100), (2, 'bob', 50);
```

Without an explicit `BEGIN`, every statement is its own transaction (autocommit). A money transfer is two
updates that must succeed or fail together:

```sql run
BEGIN;
UPDATE accounts SET balance = balance - 20 WHERE id = 1;
UPDATE accounts SET balance = balance + 20 WHERE id = 2;
ROLLBACK;                       -- change your mind: both updates vanish
SELECT id, owner, balance FROM accounts ORDER BY id;
```

If any statement in a transaction errors, Postgres marks the whole transaction **aborted**: every
further statement fails with "current transaction is aborted, commands ignored until end of transaction
block" until you `ROLLBACK`. (Unlike some databases, it never silently commits the good half.)

## SAVEPOINT: partial rollback

```sql run
BEGIN;
UPDATE accounts SET owner = 'Alice' WHERE id = 1;
SAVEPOINT before_bob;
UPDATE accounts SET owner = 'BOB!!' WHERE id = 2;
ROLLBACK TO SAVEPOINT before_bob;   -- undo only the work after the savepoint
COMMIT;
SELECT id, owner FROM accounts ORDER BY id;
```

ORMs implement "nested transactions" with savepoints. They are not free: many savepoints per transaction
(e.g. one per row in a loop) consume subtransaction slots and can hurt performance badly.

## MVCC in one paragraph

Postgres never updates a row in place. Each row version carries `xmin` (the transaction that created it)
and `xmax` (the one that deleted or replaced it). Each statement or transaction reads from a **snapshot**:
the set of transactions committed when the snapshot was taken. So **readers never block writers and
writers never block readers**; only writers touching the same row wait for each other. Dead versions are
removed later by VACUUM.

```sql run
SELECT xmin::text::bigint > 0 AS has_xmin, xmax::text AS xmax, id, owner FROM accounts ORDER BY id;   -- system columns exist on every table
```

Watch it happen: an UPDATE produces a version with a newer `xmin` and a new `ctid` (xids are compared, not printed):

```sql run
DROP TABLE IF EXISTS v0;
CREATE TEMP TABLE v0 AS SELECT id, xmin::text::bigint AS x, ctid::text AS c FROM accounts;
UPDATE accounts SET owner = owner WHERE id = (SELECT min(id) FROM accounts);
SELECT a.id, a.xmin::text::bigint > v0.x AS new_xmin, a.ctid::text <> v0.c AS new_ctid
FROM accounts a JOIN v0 USING (id) ORDER BY a.id;
DROP TABLE v0;
```

The full story (HOT, dead tuples, autovacuum, wraparound) is in **Internals & operations: MVCC deep dive**.

## Isolation levels

| Level | Snapshot taken | Dirty read | Non-repeatable read | Phantom | Serialization anomaly (e.g. write skew) |
|---|---|---|---|---|---|
| READ UNCOMMITTED | behaves as READ COMMITTED in Postgres | no | | | |
| **READ COMMITTED** (default) | per statement | no | possible | possible | possible |
| REPEATABLE READ | once per transaction | no | no | no (in Postgres) | possible |
| SERIALIZABLE | once + SSI conflict tracking | no | no | no | no: one transaction fails with 40001 |

```sql
BEGIN ISOLATION LEVEL REPEATABLE READ;
-- or: SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;  (first statement in the block)
```

Under REPEATABLE READ and SERIALIZABLE, if you try to update a row another transaction changed after your
snapshot, you get `could not serialize access due to concurrent update` (SQLSTATE 40001). The application
**must retry** the whole transaction. Write skew example: two doctors each check "at least one other doctor
is on call", both see two on call and both go off call. Only SERIALIZABLE (or explicit locks) prevents it.

> This browser runtime has a single connection, so concurrent sessions cannot be demonstrated live;
> think through the interleavings on paper.

## Exercise: an atomic transfer

Move 30 from alice (id 1) to bob (id 2) inside one transaction and commit. Then list balances.

```sql exercise id=transfer
-- TODO: BEGIN; two UPDATEs; COMMIT;
SELECT id, balance FROM accounts ORDER BY id;
```

```text expect id=transfer
OK
OK, 1 row affected
OK, 1 row affected
OK
id	balance
1	70
2	80
```

```sql solution id=transfer
BEGIN;
UPDATE accounts SET balance = balance - 30 WHERE id = 1;
UPDATE accounts SET balance = balance + 30 WHERE id = 2;
COMMIT;
SELECT id, balance FROM accounts ORDER BY id;
```

## Exercise: keep the first change, undo the second

In one transaction: subtract 10 from alice, set a savepoint `s`, set bob's balance to 0, roll back to `s`,
and commit. Then list balances.

```sql exercise id=savepoint
BEGIN;
UPDATE accounts SET balance = balance - 10 WHERE id = 1;
-- TODO: SAVEPOINT, bad update, ROLLBACK TO
COMMIT;
SELECT id, balance FROM accounts ORDER BY id;
```

```text expect id=savepoint
OK
OK, 1 row affected
OK
OK, 1 row affected
OK
OK
id	balance
1	90
2	50
```

```sql solution id=savepoint
BEGIN;
UPDATE accounts SET balance = balance - 10 WHERE id = 1;
SAVEPOINT s;
UPDATE accounts SET balance = 0 WHERE id = 2;
ROLLBACK TO SAVEPOINT s;
COMMIT;
SELECT id, balance FROM accounts ORDER BY id;
```

## Interview check

- **What is the default isolation level in Postgres and what can go wrong under it?**
  > READ COMMITTED. Each statement sees a fresh snapshot, so two reads in one transaction can differ
  > (non-repeatable reads, phantoms) and read-modify-write in the app can lose updates unless you use
  > `UPDATE ... SET x = x + 1`, `SELECT ... FOR UPDATE`, or a higher level.
- **How does MVCC let readers and writers not block each other?**
  > Writers create new row versions; readers pick the version visible to their snapshot using xmin/xmax,
  > so a reader never waits for a writer's lock.
- **What must the application do under SERIALIZABLE?**
  > Catch SQLSTATE 40001 (and 40P01 deadlocks) and retry the whole transaction; transactions should be
  > short and idempotent to retry safely.
- **Does Postgres support dirty reads?**
  > No. READ UNCOMMITTED is accepted syntactically but behaves as READ COMMITTED.
- **What happens after an error inside a transaction?**
  > The transaction is aborted; everything is rejected until ROLLBACK (or ROLLBACK TO a savepoint taken
  > before the error).
