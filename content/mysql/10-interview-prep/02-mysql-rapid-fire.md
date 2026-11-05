---
title: MySQL rapid-fire round
description: The short-answer MySQL/InnoDB questions that come up in senior interviews, plus a pagination exercise.
minutes: 14
objectives:
  - Answer the most common MySQL internals questions in two sentences each
  - Replace OFFSET pagination with keyset pagination
  - Spot classic production gotchas
---

## Explain it like I'm 10

A quick-fire round of short MySQL and InnoDB questions that come up in senior interviews, a side-by-side comparison with PostgreSQL, and a few hands-on favourites: page-by-page results, month-over-month growth, and a median.

Think of a quiz where each answer should be one or two clear sentences, like "why is COUNT(*) slow on a big InnoDB table?" or "why should money never be FLOAT?".

Example: OFFSET 100000 makes the database read and throw away 100,000 rows. Keyset pagination instead says WHERE id > last_seen_id ORDER BY id LIMIT 20, which jumps straight to the right spot using the index.

**Words to know**
- **Rapid-fire**: many short questions answered quickly.
- **Keyset (seek) pagination**: paging by remembering the last key seen.
- **OFFSET pagination**: paging by skipping rows, which slows down deep pages.
- **LAG**: a window function that reads the previous row, used for growth.
- **Median**: the middle value once sorted (the average of the middle two when the count is even).
- **PostgreSQL**: another popular open-source relational database.

## Keyset pagination (a favourite follow-up)

`LIMIT 20 OFFSET 100000` reads and throws away 100,000 rows. Seek from the last key seen
instead; it is O(page size) with an index on the sort key.

```sql setup
CREATE TABLE posts (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, title TEXT NOT NULL);
INSERT INTO posts VALUES
  (1,'2024-08-01','a'),(2,'2024-08-01','b'),(3,'2024-08-02','c'),(4,'2024-08-03','d'),
  (5,'2024-08-03','e'),(6,'2024-08-04','f'),(7,'2024-08-05','g');
CREATE TABLE sales (id INTEGER PRIMARY KEY, d TEXT NOT NULL, amount INTEGER NOT NULL);
INSERT INTO sales VALUES
  (1,'2024-01-05',100),(2,'2024-01-20',50),(3,'2024-02-03',120),
  (4,'2024-03-10',90),(5,'2024-03-28',90),(6,'2024-04-02',300);
```

```sql run
-- page 1, newest first
SELECT id, created_at, title FROM posts
ORDER BY created_at DESC, id DESC
LIMIT 3;
```

Last row of page 1 is `(2024-08-03, 5)`. Page 2 seeks past it with a tuple comparison
(supported by both MySQL and SQLite; in MySQL it uses an index on `(created_at, id)`):

```sql run
SELECT id, created_at, title FROM posts
WHERE (created_at, id) < ('2024-08-03', 5)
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

## Exercise: month-over-month growth

Two more favourites use the `sales` table. First, aggregate to one row per month, **then**
apply `LAG`. Return `month` (`YYYY-MM`), `revenue`, `prev` and `pct` (growth in percent,
`ROUND(... * 100.0 / prev, 1)`, NULL for the first month). Order by month.
(In MySQL the month key is `DATE_FORMAT(d, '%Y-%m')`, and the pct column prints `-20.0` and `50.0`;
this runner drops the trailing `.0`.)

```sql exercise id=mom-growth
SELECT strftime('%Y-%m', d) AS month, SUM(amount) AS revenue, NULL AS prev, NULL AS pct
FROM sales
GROUP BY month
ORDER BY month;
```

```text expect id=mom-growth
month	revenue	prev	pct
2024-01	150	NULL	NULL
2024-02	120	150	-20
2024-03	180	120	50
2024-04	300	180	66.7
```

```sql solution id=mom-growth
WITH m AS (
  SELECT strftime('%Y-%m', d) AS month, SUM(amount) AS revenue
  FROM sales GROUP BY strftime('%Y-%m', d)
)
SELECT month, revenue,
       LAG(revenue) OVER (ORDER BY month) AS prev,
       ROUND((revenue - LAG(revenue) OVER (ORDER BY month)) * 100.0
             / LAG(revenue) OVER (ORDER BY month), 1) AS pct
FROM m
ORDER BY month;
```

## Exercise: median without PERCENTILE_CONT

MySQL has no `MEDIAN()` or `PERCENTILE_CONT`. Number the rows, then average the middle one (odd
count) or two (even count). Return one column `median` of `sales.amount`. Hint: with `c` rows,
the middle row numbers are exactly those where `rn * 2` is `c`, `c + 1` or `c + 2`, which
avoids `/` (decimal in MySQL, integer in SQLite).

```sql exercise id=median
SELECT AVG(amount) AS median FROM sales;   -- TODO: this is the mean, not the median
```

```text expect id=median
median
95
```

```sql solution id=median
WITH r AS (
  SELECT amount,
         ROW_NUMBER() OVER (ORDER BY amount) AS rn,
         COUNT(*) OVER () AS c
  FROM sales
)
SELECT AVG(amount) AS median
FROM r
WHERE rn * 2 IN (c, c + 1, c + 2);
```

The six amounts sorted are 50, 90, 90, 100, 120, 300: the middle two are 90 and 100, so the
median is 95 (MySQL prints `95.0000`, since `AVG` of integers is a DECIMAL there), while the mean
the starter prints is 125.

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
