---
title: ACID, isolation levels and MVCC
description: Transactions and autocommit, the four isolation levels and their anomalies, and how InnoDB's REPEATABLE READ uses MVCC snapshots.
minutes: 14
objectives:
  - Use START TRANSACTION / COMMIT / ROLLBACK and savepoints
  - Map dirty reads, non-repeatable reads and phantoms to isolation levels
  - Explain consistent (snapshot) reads vs locking reads under MVCC
---

## Explain it like I'm 10

A transaction is a group of changes that succeed or fail together. ACID describes the promises a database makes about them. Isolation levels decide how much transactions running at the same time can see of each other's unfinished work. InnoDB keeps old versions of rows so each transaction can read a consistent snapshot.

Think of moving money between two piggy banks. Taking 5 out of one and putting 5 into the other must both happen, or neither. While you are halfway, someone counting the money should not see 5 missing.

Example: a transfer does UPDATE A minus 5, UPDATE B plus 5, then COMMIT. If the server crashes in between, both changes are undone. Under REPEATABLE READ, your SELECTs keep seeing the same snapshot until you commit.

**Words to know**
- **Transaction**: a unit of work committed or rolled back as a whole.
- **ACID**: atomicity, consistency, isolation, durability.
- **Autocommit**: each statement is its own transaction by default.
- **Isolation level**: READ UNCOMMITTED, READ COMMITTED, REPEATABLE READ, SERIALIZABLE.
- **Anomaly**: dirty read, non-repeatable read or phantom.
- **MVCC**: multi-version concurrency control using snapshots.

## Transactions

A transaction groups statements into one atomic unit: **A**tomic (all or nothing, via undo
log), **C**onsistent (constraints hold), **I**solated (concurrent transactions do not see
each other's partial work), **D**urable (committed data survives a crash, via the redo log).

MySQL runs with `autocommit=1`: every statement is its own transaction unless you open one.

```sql setup
CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0));
INSERT INTO accounts VALUES (1,'ana',100),(2,'ben',50);
```

```sql run
BEGIN;
UPDATE accounts SET balance = balance - 30 WHERE id = 1;
UPDATE accounts SET balance = balance + 30 WHERE id = 2;
ROLLBACK;
SELECT id, owner, balance FROM accounts ORDER BY id;
```

The rollback undid both updates. Replace `ROLLBACK` with `COMMIT` and they persist.

> **MySQL dialect note.** MySQL spells it `START TRANSACTION` (or `BEGIN`); also
> `SAVEPOINT s1` / `ROLLBACK TO SAVEPOINT s1`, and `START TRANSACTION READ ONLY` /
> `WITH CONSISTENT SNAPSHOT`. DDL (`CREATE`, `ALTER`, `DROP`) causes an **implicit commit**
> in MySQL, so it cannot be rolled back. An error inside a transaction rolls back only that
> statement, not the whole transaction (except deadlocks and lock-wait timeouts with
> `innodb_rollback_on_timeout`), so the app must decide to ROLLBACK.

## Isolation levels

| Level | Dirty read | Non-repeatable read | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | possible | possible | possible |
| READ COMMITTED | no | possible | possible |
| **REPEATABLE READ** (InnoDB default) | no | no | no for plain SELECTs (snapshot); prevented for locking reads by next-key locks |
| SERIALIZABLE | no | no | no (with autocommit off, plain SELECT becomes `FOR SHARE`) |

```sql
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT @@transaction_isolation;        -- 'REPEATABLE-READ' by default
```

## MVCC in InnoDB

Each row version carries the id of the transaction that wrote it and a pointer to the
previous version in the **undo log**. A **consistent read** (plain `SELECT`) uses a *read
view*: it sees only versions committed before the view was created, walking the undo chain
for newer ones. Readers never block writers and writers never block readers.

* **REPEATABLE READ**: the read view is created at the transaction's first read and reused,
  so repeated SELECTs see the same snapshot.
* **READ COMMITTED**: a fresh read view per statement.
* **Locking reads** (`SELECT ... FOR UPDATE`, `FOR SHARE`, and `UPDATE`/`DELETE`) read the
  **latest committed** version and lock it, not the snapshot. Mixing the two inside one RR
  transaction can look inconsistent: a SELECT shows 100 while `UPDATE ... SET x = x - 10`
  acts on 70 committed by someone else.
* Long-running transactions keep old undo alive (history list length grows, purge lags),
  bloating the undo tablespace and slowing reads.

## Exercise: atomic transfer

Transfer 40 from ana (1) to ben (2) in one transaction and commit; then show balances.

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
1	60
2	90
```

```sql solution id=transfer
BEGIN;
UPDATE accounts SET balance = balance - 40 WHERE id = 1;
UPDATE accounts SET balance = balance + 40 WHERE id = 2;
COMMIT;
SELECT id, balance FROM accounts ORDER BY id;
```

## Interview check

- **What is InnoDB's default isolation level and does it allow phantoms?**
  > REPEATABLE READ. Plain SELECTs read a snapshot, so they see no phantoms; locking reads use next-key locks to block inserts into the scanned range.
- **How does MVCC let readers avoid locks?**
  > Readers reconstruct the version visible to their read view from the undo log instead of waiting for writers' row locks.
- **RR vs RC: when would you switch to READ COMMITTED?**
  > To reduce gap locking and deadlocks in high-write OLTP (many shops run RC with row-based binlog), accepting non-repeatable reads.
- **Can you roll back an ALTER TABLE?**
  > No. DDL causes an implicit commit in MySQL (8.0 DDL is atomic, but not transactional with your DML).
- **What makes the 'D' in ACID work?**
  > The redo log flushed on commit (`innodb_flush_log_at_trx_commit=1`) plus the doublewrite buffer; with binlog, `sync_binlog=1` and two-phase commit keep both in sync.
