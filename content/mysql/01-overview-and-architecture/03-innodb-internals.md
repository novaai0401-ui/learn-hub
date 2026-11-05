---
title: InnoDB vs MyISAM, buffer pool, redo/undo, binlog
description: The storage-engine internals interviewers ask about, conceptually.
minutes: 14
objectives:
  - Compare InnoDB and MyISAM and justify the default
  - Explain the buffer pool, redo log, undo log and doublewrite buffer
  - Distinguish the binlog (server) from the redo log (engine)
---

## Explain it like I'm 10

InnoDB is MySQL's main storage engine. It keeps often-used data in memory in a buffer pool. Before changing data files, it writes changes to a redo log so it can recover after a crash. It keeps old versions in an undo log to roll back or show consistent snapshots. Separately, the binary log records changes for copying to other servers and for recovery.

Think of a shopkeeper. The buffer pool is the shelf behind the counter with popular items. The redo log is a diary written before each sale so nothing is lost if the lights go out. The undo log is the receipt that lets you reverse a sale. The binlog is the copy of sales sent to head office.

Example: you update a price. InnoDB changes the page in memory, writes the change to the redo log, and commits. The data file is updated later.

**Words to know**
- **InnoDB / MyISAM**: the transactional default engine / an older non-transactional engine.
- **Buffer pool**: InnoDB's in-memory cache of data pages.
- **Redo log**: a write-ahead log for crash recovery.
- **Undo log**: old row versions for rollback and consistent reads.
- **Binlog**: the server-level log of changes used for replication and point-in-time recovery.
- **Write-ahead logging**: logging a change before applying it to data files.

## InnoDB vs MyISAM

| | InnoDB (default since 5.5) | MyISAM (legacy) |
|---|---|---|
| Transactions / ACID | Yes | No |
| Locking | Row-level + MVCC | Table-level |
| Foreign keys | Yes | No |
| Crash recovery | Redo log replay | Repair tables manually |
| Primary key | Clustered index (data stored in PK order) | Heap + separate index files |
| `COUNT(*)` with no WHERE | Must scan (or use a small secondary index) | Instant (stored row count) |
| Full-text search | Yes (5.6+) | Yes |

MyISAM's "fast `COUNT(*)`" is the one thing people miss. Everything else (concurrent writes,
durability, referential integrity) made InnoDB the only sensible OLTP choice. MySQL 8 even
moved the system tables (the data dictionary) from MyISAM to InnoDB.

```sql
CREATE TABLE t (id INT PRIMARY KEY) ENGINE=InnoDB;
ALTER TABLE t ENGINE=InnoDB;        -- convert a legacy table
SHOW TABLE STATUS WHERE Name = 't';  -- Engine column
SHOW ENGINES;
```

> **MySQL dialect note.** `ENGINE=`, `SHOW TABLE STATUS` and `SHOW ENGINES` are MySQL-only.
> SQLite has one engine, so the runnable cells below use plain `CREATE TABLE`.

## The buffer pool

InnoDB never reads a row straight from disk. Data and index **pages** (16 KB) are loaded into
the **buffer pool**, an in-memory LRU cache. Reads hit the pool; writes modify the page in the
pool (making it *dirty*) and the page is flushed to disk later by background threads.

- Size it to roughly 50-75% of RAM on a dedicated server (up to ~80% on very large hosts) (`innodb_buffer_pool_size`).
- The LRU is split into young/old sublists so a full table scan does not evict the hot set.
- Hit ratio = `1 - Innodb_buffer_pool_reads / Innodb_buffer_pool_read_requests`.

## Redo log (write-ahead) and undo log

**Redo log** (`ib_logfile*`, the WAL): before a dirty page is flushed, the *change* is appended
sequentially to the redo log and fsynced at commit. Sequential appends are cheap; random page
writes are deferred. After a crash InnoDB replays redo to recover committed changes that
never reached the data files. `innodb_flush_log_at_trx_commit = 1` fsyncs every commit
(durable); `2` writes to the OS cache (survives a MySQL crash, not a power loss); `0` flushes once a second.

**Undo log**: the *previous* version of each modified row. It serves two purposes:
1. **Rollback**: undo the changes of an aborted transaction.
2. **MVCC**: give other transactions a consistent snapshot by reconstructing old row versions.
   A long-running transaction keeps undo from being purged, which is why "history list length"
   grows and the database slows down.

**Doublewrite buffer**: pages are first written to a contiguous doublewrite area, then to their
real location, so a torn (partial) page write can be repaired from the copy.

```
client COMMIT --> redo log fsync --> ack to client
                       |
   background: dirty pages --> doublewrite buffer --> tablespace (.ibd)
```

## The binary log (binlog) is not the redo log

The **binlog** is written by the *server*, not the engine. It records every committed change
(as row images by default, `binlog_format=ROW`) and powers **replication** and point-in-time
recovery. InnoDB's redo log and the binlog are kept consistent at commit by an internal
**two-phase commit** (XA): prepare in InnoDB, write binlog, commit in InnoDB. If the server
crashes between steps, recovery uses the binlog to decide which prepared transactions to commit.

| | Redo log | Binlog |
|---|---|---|
| Owner | InnoDB | MySQL server |
| Content | Physical page changes | Logical row/statement events |
| Purpose | Crash recovery | Replication, PITR, CDC (Debezium) |
| Circular? | Yes, fixed size | No, rotates files, purged by retention |

## Seeing the transactional contract

We cannot crash a server here, but we can see the contract InnoDB and SQLite both honour:
a rolled-back statement leaves no trace.

```sql setup
CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  owner TEXT NOT NULL,
  balance INTEGER NOT NULL
);
INSERT INTO accounts VALUES (1, 'alice', 100), (2, 'bob', 50);
```

```sql run
BEGIN;
UPDATE accounts SET balance = balance - 30 WHERE id = 1;
UPDATE accounts SET balance = balance + 30 WHERE id = 2;
ROLLBACK;
SELECT id, owner, balance FROM accounts ORDER BY id;
```

## Exercise: commit the transfer

Move 30 from alice to bob inside a transaction and **commit** it, then show the table.

```sql exercise id=commit-transfer
BEGIN;
-- TODO: debit alice (id 1) by 30 and credit bob (id 2) by 30, then COMMIT
ROLLBACK;
SELECT id, owner, balance FROM accounts ORDER BY id;
```

```text expect id=commit-transfer
OK
OK, 1 row affected
OK, 1 row affected
OK
id	owner	balance
1	alice	70
2	bob	80
```

```sql solution id=commit-transfer
BEGIN;
UPDATE accounts SET balance = balance - 30 WHERE id = 1;
UPDATE accounts SET balance = balance + 30 WHERE id = 2;
COMMIT;
SELECT id, owner, balance FROM accounts ORDER BY id;
```

## Interview check

- **InnoDB vs MyISAM: when would you ever pick MyISAM?**
  > Practically never today. It lacks transactions, row locks, foreign keys and crash safety. Historically it was chosen for read-only, count-heavy tables. MySQL 8 made the data dictionary InnoDB-only.
- **What is the buffer pool and how do you know it is too small?**
  > The in-memory cache of InnoDB pages. A low hit ratio (`Innodb_buffer_pool_reads` growing relative to read requests) and heavy disk reads on a warm server indicate it is too small.
- **Difference between redo log and undo log?**
  > Redo = what to re-apply after a crash (durability, WAL). Undo = how to revert a row (rollback) and how to show older versions to other transactions (MVCC).
- **Difference between redo log and binlog?**
  > Redo is InnoDB's physical crash-recovery log; binlog is the server's logical change log used for replication and point-in-time recovery. They are coordinated at commit by an internal 2PC.
- **What does `innodb_flush_log_at_trx_commit=2` trade away?**
  > Durability across an OS crash or power loss: a commit is acknowledged once the redo record is in the OS page cache, not on disk. It survives a `mysqld` crash but not a host failure.
