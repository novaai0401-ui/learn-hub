---
title: MySQL rapid-fire round
description: The short-answer MySQL/InnoDB questions that come up in senior interviews, plus a pagination exercise.
minutes: 14
objectives:
  - Answer the most common MySQL internals questions in two sentences each
  - Replace OFFSET pagination with keyset pagination
  - Spot classic production gotchas
---

## Keyset pagination (a favourite follow-up)

`LIMIT 20 OFFSET 100000` reads and throws away 100,000 rows. Seek from the last key seen
instead; it is O(page size) with an index on the sort key.

```sql setup
CREATE TABLE posts (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, title TEXT NOT NULL);
INSERT INTO posts VALUES
  (1,'2024-08-01','a'),(2,'2024-08-01','b'),(3,'2024-08-02','c'),(4,'2024-08-03','d'),
  (5,'2024-08-03','e'),(6,'2024-08-04','f'),(7,'2024-08-05','g');
```

```sql run
-- page 1, newest first
SELECT id, created_at, title FROM posts
ORDER BY created_at DESC, id DESC
LIMIT 3;
```

Last row of page 1 is `(2024-08-03, 4)`. Page 2 seeks past it with a tuple comparison
(supported by both MySQL and SQLite; in MySQL it uses an index on `(created_at, id)`):

```sql run
SELECT id, created_at, title FROM posts
WHERE (created_at, id) < ('2024-08-03', 4)
ORDER BY created_at DESC, id DESC
LIMIT 3;
```

## Exercise: page 3

Fetch the next page after the last row of page 2 (`(2024-08-01, 2)`), same ordering, limit 3.

```sql exercise id=page3
SELECT id, created_at, title FROM posts
ORDER BY created_at DESC, id DESC
LIMIT 3;   -- TODO: seek
```

```text expect id=page3
id	created_at	title
1	2024-08-01	a
```

```sql solution id=page3
SELECT id, created_at, title FROM posts
WHERE (created_at, id) < ('2024-08-01', 2)
ORDER BY created_at DESC, id DESC
LIMIT 3;
```

## Rapid fire

**Engines and memory**

- **InnoDB vs MyISAM?** InnoDB: transactions, row locks, MVCC, crash recovery, FKs, clustered PK. MyISAM: table locks, no transactions, no crash safety; legacy.
- **What is the buffer pool and how big?** InnoDB's page cache for data and indexes; typically 50-75% of RAM on a dedicated server, sized so the hot working set fits.
- **Redo vs undo vs binlog?** Redo (InnoDB, physical) replays committed changes after a crash; undo (InnoDB, logical) rolls back and serves MVCC old versions; binlog (server, logical) feeds replication and point-in-time recovery.
- **What is the doublewrite buffer?** Pages are written to a doublewrite area first so a torn 16 KB page write can be repaired on recovery.

**Types and data**

- **`utf8` vs `utf8mb4`?** `utf8` is the 3-byte `utf8mb3` and cannot store emoji; always use `utf8mb4` (8.0 default, collation `utf8mb4_0900_ai_ci`).
- **DATETIME vs TIMESTAMP?** TIMESTAMP is stored in UTC and converted by session time zone, range 1970-2038; DATETIME stores the literal value up to year 9999.
- **Money type?** `DECIMAL(p,s)`, never FLOAT/DOUBLE (binary rounding).
- **`INT(11)` meaning?** Display width only (deprecated); storage is always 4 bytes.
- **`COUNT(*)` slow on InnoDB?** No stored row count because of MVCC (each transaction may see a different count); it scans the smallest index. Keep a counter table or use estimates if needed.

**Queries and ops**

- **`sql_mode` STRICT_TRANS_TABLES?** Rejects invalid/truncated values instead of warning and coercing; keep it on.
- **Online schema change on a huge table?** `ALGORITHM=INSTANT` (add column in 8.0) or `INPLACE, LOCK=NONE`; otherwise gh-ost or pt-online-schema-change, which copy into a shadow table and swap.
- **How do you find slow queries?** Slow query log (`long_query_time`), `performance_schema` / `sys.statement_analysis`, `pt-query-digest`, then `EXPLAIN ANALYZE`.
- **Connection storms?** Each connection is a thread; use app-side pooling (HikariCP) and ProxySQL; tune `max_connections`, and watch `Threads_running`.
- **Backups?** Logical (`mysqldump --single-transaction` or MySQL Shell dump utilities; `mysqlpump` was removed in 8.4) or physical (Percona XtraBackup, MySQL Enterprise Backup) plus binlogs for point-in-time recovery. Test restores.

## MySQL vs PostgreSQL

| Topic | MySQL (InnoDB) | PostgreSQL |
|---|---|---|
| MVCC | old versions in **undo logs**; purge thread cleans up | old row versions stay in the heap; **VACUUM** reclaims them |
| Table storage | **clustered** on the PK; secondary indexes store the PK | heap table; every index points at a tuple location (ctid) |
| Default isolation | REPEATABLE READ (with gap locks) | READ COMMITTED; SERIALIZABLE is true SSI |
| Replication | binlog-based logical (row) replication, GTIDs, Group Replication | WAL physical streaming replication, plus logical replication |
| JSON | `JSON` (binary), index via generated columns or multi-valued indexes | `JSONB` with GIN indexes and rich operators |
| Upsert | `INSERT ... ON DUPLICATE KEY UPDATE` | `INSERT ... ON CONFLICT (...) DO UPDATE` |
| Extensibility | storage engines, plugins | extensions (PostGIS, pg_trgm, TimescaleDB), custom types and indexes |
| DDL | non-transactional (atomic per statement in 8.0), many online ALTERs | transactional DDL |
| Typical strengths | simple OLTP at huge scale, read replicas, tooling (Vitess, ProxySQL) | complex queries, analytics features, data types, strict standards |

A good answer avoids "X is better": pick by workload and the team's operational experience.

## Interview check

- **Why is OFFSET pagination slow on deep pages, and the fix?**
  > MySQL must produce and discard all skipped rows. Use keyset pagination on an indexed, unique sort key.
- **Why does `SELECT COUNT(*)` take seconds on a big InnoDB table?**
  > No cached count under MVCC; it scans an index. Use approximate stats or a maintained counter.
- **Biggest single MySQL config for performance?**
  > `innodb_buffer_pool_size`, followed by redo log capacity and flush settings.
- **`innodb_flush_log_at_trx_commit` values?**
  > 1: fsync redo at every commit (durable, default); 2: write at commit, fsync each second (lose up to 1s on OS crash); 0: write and fsync each second.
- **How do you add a column to a 500 GB table without downtime?**
  > In 8.0 `ALTER TABLE ... ADD COLUMN ..., ALGORITHM=INSTANT`; for changes that cannot be instant, gh-ost/pt-osc with throttling on replica lag.
