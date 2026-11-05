---
title: Finding and fixing slow queries
description: The slow query log, performance_schema digests and the sys schema, pt-query-digest, EXPLAIN and EXPLAIN ANALYZE before and after an index, fixing filesort and temporary tables, histograms and hints.
minutes: 15
objectives:
  - Turn on the slow query log and rank queries by total cost
  - Read performance_schema digests and sys schema views
  - Compare EXPLAIN ANALYZE before and after adding an index
  - Remove Using filesort / Using temporary with the right index
---

## Explain it like I'm 10

Fixing slow databases starts with finding which queries are slow. MySQL can log slow queries, and built-in performance tables summarise which query shapes cost the most. Then you look at the plan with EXPLAIN, and EXPLAIN ANALYZE actually runs the query and times each step. You add or change an index and measure again.

Think of a traffic jam. First find which road is jammed (slow log), then watch where cars actually stop (EXPLAIN ANALYZE), then add a lane (index) and check traffic flows.

Example: finding customer 7's latest 10 orders takes 412 ms, because MySQL scans 1 million rows and then sorts them ("Using filesort"). After adding an index on (customer_id, created_at), it reads just 10 rows already in order and takes 0.09 ms.

**Words to know**
- **Slow query log**: a log of queries slower than a threshold.
- **performance_schema / sys schema**: built-in instrumentation and friendly views on it.
- **Digest**: a query shape with literal values removed.
- **pt-query-digest**: a tool that summarises query logs.
- **EXPLAIN ANALYZE**: runs a query and reports actual timings per step.
- **Using filesort / Using temporary**: extra sorting / temporary table steps.
- **Histogram / hint**: column value statistics / directives to steer the optimiser.

## The workflow

1. **Find** the queries that cost the most in total (frequency x latency), not just the slowest one.
2. **Explain** the worst one: `EXPLAIN`, then `EXPLAIN ANALYZE` for real row counts and timings.
3. **Fix**: an index, a rewrite, or a schema change.
4. **Verify**: explain again, then watch the digest numbers drop in production.

## Step 1a: the slow query log

```sql
SET GLOBAL slow_query_log = ON;
SET GLOBAL long_query_time = 0.2;                 -- seconds; 0 logs everything (use briefly)
SET GLOBAL log_queries_not_using_indexes = ON;    -- noisy; pair with log_throttle_queries_not_using_indexes
SET GLOBAL min_examined_row_limit = 1000;
SHOW VARIABLES LIKE 'slow_query_log_file';
```

Then aggregate the file, because reading it raw is hopeless:

```
pt-query-digest /var/lib/mysql/db1-slow.log > digest.txt     # Percona Toolkit
mysqldumpslow -s t -t 10 /var/lib/mysql/db1-slow.log          # ships with MySQL, cruder
```

pt-query-digest **normalises** each statement into a fingerprint (literals replaced by `?`) and ranks
fingerprints by total response time, with count, p95 and rows examined vs sent.

## Step 1b: performance_schema and the sys schema

performance_schema is on by default in 8.0 and already keeps the same digest aggregation in memory,
with no log file to parse:

```sql
SELECT DIGEST_TEXT, COUNT_STAR,
       ROUND(SUM_TIMER_WAIT / 1e12, 2)  AS total_s,      -- timers are picoseconds
       ROUND(AVG_TIMER_WAIT / 1e9, 2)   AS avg_ms,
       SUM_ROWS_EXAMINED, SUM_ROWS_SENT, SUM_NO_INDEX_USED
FROM performance_schema.events_statements_summary_by_digest
ORDER BY SUM_TIMER_WAIT DESC LIMIT 10;

-- the sys schema wraps it in readable views
SELECT * FROM sys.statement_analysis LIMIT 10;                -- ranked by total latency
SELECT * FROM sys.statements_with_full_table_scans LIMIT 10;
SELECT * FROM sys.statements_with_sorting LIMIT 10;
SELECT * FROM sys.schema_unused_indexes;                       -- drop candidates (check replicas too)
SELECT * FROM sys.schema_redundant_indexes;
```

> **MySQL dialect note.** performance_schema, sys and the slow log are MySQL server features with no
> SQLite equivalent. The `digest` table below is a simplified copy of the summary-by-digest table.

```sql setup
CREATE TABLE digest (
  digest_text VARCHAR(200) PRIMARY KEY,
  count_star INTEGER, sum_ms INTEGER, rows_examined INTEGER, rows_sent INTEGER
);
INSERT INTO digest VALUES
  ('SELECT * FROM orders WHERE customer_id = ?',          90000, 450000, 90000000, 270000),
  ('SELECT * FROM orders WHERE id = ?',                   500000, 50000,    500000, 500000),
  ('SELECT status, COUNT(*) FROM orders GROUP BY status',     12, 96000,  12000000,     60),
  ('UPDATE stock SET qty = qty - ? WHERE sku = ?',         40000, 80000,     40000,      0),
  ('SELECT * FROM report_daily WHERE day >= ?',               3, 30000,   3000000,  21000);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, status VARCHAR(10), created_at VARCHAR(19));
INSERT INTO orders VALUES
  (1, 7, 'paid', '2024-05-01 10:00:00'), (2, 7, 'shipped', '2024-05-03 09:00:00'),
  (3, 9, 'paid', '2024-05-02 11:00:00'), (4, 7, 'paid', '2024-05-04 08:00:00');
```

The slowest single statement is not the biggest problem. Rank by **total** time and check how many
rows each query examines per row it returns:

```sql run
SELECT digest_text, count_star, sum_ms,
       ROUND(sum_ms * 1.0 / count_star, 1) AS avg_ms,
       ROUND(rows_examined * 1.0 / NULLIF(rows_sent, 0), 1) AS examined_per_sent
FROM digest
ORDER BY sum_ms DESC;
```

The customer lookup runs fast each time (5 ms) but examines 333 rows per row returned, 90,000 times:
it is the missing index worth fixing first.

## Step 2-4: EXPLAIN ANALYZE before and after

```sql
EXPLAIN ANALYZE
SELECT * FROM orders WHERE customer_id = 7 ORDER BY created_at DESC LIMIT 10;
```

```
-- BEFORE (no index on customer_id)
-> Limit: 10 row(s)  (actual time=412..412 rows=10 loops=1)
    -> Sort: orders.created_at DESC, limit input to 10 row(s) per chunk  (actual time=412..412 rows=10 loops=1)
        -> Filter: (orders.customer_id = 7)  (cost=101234 rows=99820) (actual time=0.9..409 rows=1003 loops=1)
            -> Table scan on orders  (cost=101234 rows=998200) (actual time=0.8..371 rows=1000000 loops=1)
```

Read it inside out: a full **table scan** of 1M rows, a filter that keeps 1,003, then a sort
(`Using filesort` in classic EXPLAIN). Estimated rows (`rows=99820`) vs actual (`rows=1003`) also
shows the optimizer guessed badly.

```sql
ALTER TABLE orders ADD INDEX idx_cust_created (customer_id, created_at);
EXPLAIN ANALYZE
SELECT * FROM orders WHERE customer_id = 7 ORDER BY created_at DESC LIMIT 10;
```

```
-- AFTER
-> Limit: 10 row(s)  (cost=350 rows=10) (actual time=0.05..0.09 rows=10 loops=1)
    -> Index lookup on orders using idx_cust_created (customer_id=7; iterate backwards)  (cost=350 rows=1003) (actual time=0.05..0.09 rows=10 loops=1)
```

The equality column comes first, the sort column second, so rows come out of the index already in
order (read backwards for DESC): no sort, and the `LIMIT` stops after 10 rows. 412 ms became 0.09 ms.

> **MySQL dialect note.** `EXPLAIN ANALYZE` (8.0.18+) actually runs the query; do not use it on a
> slow UPDATE in production. `EXPLAIN FORMAT=TREE` shows the same plan without running it, and
> `EXPLAIN FORMAT=JSON` adds cost details. SQLite has `EXPLAIN QUERY PLAN` instead.

The result of that query is the same with or without the index; only the plan changes:

```sql run
SELECT id, created_at FROM orders WHERE customer_id = 7 ORDER BY created_at DESC LIMIT 2;
```

## Fixing Using filesort and Using temporary

| Symptom | Cause | Fix |
|---|---|---|
| `Using filesort` | ORDER BY columns not readable in index order | index `(equality cols..., sort cols...)` |
| filesort despite index | range condition before the sort column, e.g. `WHERE a > 5 ORDER BY b` | accept it, or reorder as `(b, a)` if the sort matters more |
| filesort with mixed directions | `ORDER BY a ASC, b DESC` on an `(a, b)` index | 8.0 descending index `(a ASC, b DESC)` |
| `Using temporary` | GROUP BY / DISTINCT on non-indexed columns, or GROUP BY and ORDER BY differ | index on the GROUP BY columns; make ORDER BY match GROUP BY |

Filesort is not always bad: sorting 50 rows is cheap. It hurts when it sorts many rows to return
a few, or spills to disk (`Sort_merge_passes` rising).

## Other optimizer tools

* **Histograms** (8.0): `ANALYZE TABLE orders UPDATE HISTOGRAM ON status WITH 16 BUCKETS;` gives the
  optimizer value distribution for non-indexed columns, fixing bad join orders without an index.
  `ANALYZE TABLE orders;` refreshes index statistics.
* **Hints**: `SELECT /*+ INDEX(o idx_cust_created) JOIN_ORDER(c, o) */ ...` or `FORCE INDEX`. A last
  resort: hints freeze a plan that may be wrong once data changes.
* **Index merge**: `WHERE a = 1 OR b = 2` can union two indexes (`index_merge`, `Using union`); often a
  `UNION ALL` rewrite or a composite index is faster.
* **SELECT \***: drags every column, so a covering index can never be used and more bytes cross the
  network. Select the columns you need.
* **Invisible indexes**: `ALTER TABLE t ALTER INDEX idx INVISIBLE` to test dropping an index safely.

## Exercise: what to fix first

From `digest`, return the two digests with the highest **total** time whose rows examined per row sent
is greater than 10. Columns: `digest_text, sum_ms`, highest total first.

```sql exercise id=fix-first
-- TODO: filter on the examined/sent ratio, rank by total time
SELECT digest_text, sum_ms FROM digest ORDER BY digest_text;
```

```text expect id=fix-first
digest_text	sum_ms
SELECT * FROM orders WHERE customer_id = ?	450000
SELECT status, COUNT(*) FROM orders GROUP BY status	96000
```

```sql solution id=fix-first
SELECT digest_text, sum_ms
FROM digest
WHERE rows_sent > 0 AND rows_examined > 10 * rows_sent
ORDER BY sum_ms DESC
LIMIT 2;
```

## Interview check

- **How do you find the slow queries on a production MySQL?**
  > Slow query log (`long_query_time`, then pt-query-digest) or `performance_schema.events_statements_summary_by_digest` / `sys.statement_analysis`. Rank by total time (count x avg), look at rows examined vs sent, then EXPLAIN the top ones.
- **EXPLAIN vs EXPLAIN ANALYZE?**
  > EXPLAIN shows the estimated plan without running it. EXPLAIN ANALYZE (8.0.18+) runs the query and prints actual time, rows and loops per iterator, so you can spot bad estimates. It executes the statement, so be careful with writes and very slow queries.
- **How do you get rid of Using filesort for `WHERE customer_id = ? ORDER BY created_at`?**
  > Composite index `(customer_id, created_at)`: equality first, then the sort column, so rows are read in order and LIMIT can stop early. A range on an earlier column, or mixed ASC/DESC without a descending index, brings the sort back.
- **What causes Using temporary?**
  > GROUP BY or DISTINCT that cannot use an index, or GROUP BY and ORDER BY on different columns, so MySQL builds an internal temp table. Index the grouping columns or align ORDER BY with GROUP BY.
- **When would you use a histogram instead of an index?**
  > When a non-indexed column has skewed values and the optimizer picks a bad plan or join order. A histogram fixes the estimate without the write cost of an index; it is not used for lookups.
