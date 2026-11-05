---
title: Reading EXPLAIN ANALYZE, VACUUM and ANALYZE
description: Read a query plan node by node, spot bad estimates, and understand how statistics and vacuuming keep plans good.
minutes: 15
objectives:
  - Read plan nodes, estimated vs actual rows, loops and buffers
  - Recognize scan and join strategies and when each is chosen
  - Explain what VACUUM, ANALYZE and autovacuum do and what bloat is
---

## Explain it like I'm 10

EXPLAIN shows Postgres's plan for running a query. EXPLAIN ANALYZE actually runs it and shows real times and row counts. VACUUM and ANALYZE are housekeeping that keep plans good and tables tidy.

Think of planning a route to school. EXPLAIN is the map with the path drawn on it and a guess of how long it will take. EXPLAIN ANALYZE is walking it with a stopwatch. If the guess said 5 minutes but it took 40, the map was out of date. ANALYZE redraws the map; VACUUM sweeps up leftover litter.

Tiny example: the plan guesses 40 rows but finds 4,000. A guess that far off (100 times) is the usual reason for a slow plan. In the lesson, counting one user's events reads 11 pages with a full scan, and only 3 after adding an index; BUFFERS shows those page counts.

**Words to know**
- **Query plan**: the steps Postgres chose to answer a query.
- **Seq scan / index scan**: reading the whole table, or using an index.
- **Nested loop, hash join, merge join**: three ways to combine tables.
- **Estimate**: the planner's guess of how many rows a step returns.
- **Statistics**: summaries of column values the planner uses to guess.
- **VACUUM**: cleans up dead row versions.
- **Bloat**: wasted space from dead rows.
- **BUFFERS**: shows how many data pages a query touched.

## EXPLAIN vs EXPLAIN ANALYZE

```sql setup
CREATE TABLE events (id int PRIMARY KEY, kind text NOT NULL, user_id int NOT NULL);
INSERT INTO events SELECT g, CASE WHEN g % 50 = 0 THEN 'purchase' ELSE 'view' END, g % 200
FROM generate_series(1, 2000) AS g;
ANALYZE events;

-- Helper: run EXPLAIN (ANALYZE, BUFFERS) and return the shared blocks (hit + read) of the top plan node
CREATE FUNCTION plan_buffers(q text) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
  p json;
BEGIN
  EXECUTE 'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' || q INTO p;
  RETURN (p -> 0 -> 'Plan' ->> 'Shared Hit Blocks')::bigint + (p -> 0 -> 'Plan' ->> 'Shared Read Blocks')::bigint;
END;
$$;
```

* `EXPLAIN` shows the plan the optimizer **would** use with **estimated** costs and row counts.
* `EXPLAIN ANALYZE` actually **executes** the query (careful with DML: wrap in `BEGIN ... ROLLBACK`) and
  adds actual time, rows and loops. Add `BUFFERS` to see cache hits vs reads.

`COSTS OFF` hides the machine-dependent numbers so you can focus on shape:

```sql run
EXPLAIN (COSTS OFF) SELECT * FROM events WHERE id = 42;
EXPLAIN (COSTS OFF) SELECT kind, count(*) FROM events GROUP BY kind ORDER BY kind;
```

A real `EXPLAIN (ANALYZE, BUFFERS)` line looks like this (static example):

```text
Hash Join  (cost=12.50..48.20 rows=40 width=16) (actual time=0.21..0.95 rows=4000 loops=1)
  Hash Cond: (e.user_id = u.id)
  Buffers: shared hit=31
  ->  Seq Scan on events e  (cost=0.00..31.00 rows=2000 width=12) (actual time=0.01..0.30 rows=2000 loops=1)
  ->  Hash  (cost=10.00..10.00 rows=200 width=8) (actual time=0.15..0.15 rows=200 loops=1)
        ->  Seq Scan on users u ...
```

How to read it:

1. **Inside out, bottom up**: children (`->`) feed parents. Total time is the top node's.
2. `cost=startup..total` is in arbitrary planner units; compare plans, not milliseconds.
3. **Estimated `rows=40` vs actual `rows=4000`**: a 100x misestimate is the number-one cause of bad plans
   (wrong join type, wrong order). Fix with `ANALYZE`, higher `default_statistics_target`, or extended
   statistics (`CREATE STATISTICS`) for correlated columns.
4. `loops=N`: per-loop numbers; multiply actual rows/time by loops (common under Nested Loop).
5. `Rows Removed by Filter` large: a missing or unusable index. `Sort Method: external merge Disk`:
   raise `work_mem` or add an index that provides order.

## Scan and join strategies

| Node | Chosen when |
|---|---|
| Seq Scan | large fraction of rows, or small table |
| Index Scan | few rows, by an index; heap visit per row |
| Index Only Scan | all columns in index and pages all-visible |
| Bitmap Index/Heap Scan | medium selectivity, or combining indexes with AND/OR |
| Nested Loop | small outer side, indexed inner side |
| Hash Join | large unsorted equi-joins; builds a hash on the smaller side |
| Merge Join | both inputs already sorted on the key |

## Statistics, VACUUM and bloat

* **ANALYZE** samples the table and stores per-column statistics (null fraction, distinct count, most common
  values, histogram) in `pg_statistic` (readable through `pg_stats`). The planner's row estimates come from here.
* **VACUUM** reclaims dead row versions left by UPDATE/DELETE for reuse, updates the visibility map
  (enabling index-only scans) and freezes old transaction ids to prevent **xid wraparound**.
  It does not shrink the file; `VACUUM FULL` (or pg_repack) rewrites the table under an exclusive lock.
* **Autovacuum** runs both automatically based on dead-tuple thresholds. Long-running transactions hold
  back the xmin horizon so nothing newer can be cleaned: the usual cause of runaway bloat.

```sql run
SELECT attname, n_distinct, most_common_vals::text AS mcv
FROM pg_stats WHERE tablename = 'events' AND attname = 'kind';
```

## Exercise: read planner statistics

After the setup's `ANALYZE`, return the planner's row estimate for `events` from `pg_class.reltuples`
as an integer column named `estimated_rows`.

```sql exercise id=reltuples
SELECT relname FROM pg_class WHERE relname = 'events';
-- TODO: select reltuples cast to int as estimated_rows
```

```text expect id=reltuples
estimated_rows
2000
```

```sql solution id=reltuples
SELECT reltuples::int AS estimated_rows FROM pg_class WHERE relname = 'events';
```

## Exercise: prove the index with BUFFERS

The setup defines `plan_buffers(query)`: it runs `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` and returns the shared
buffers (hit + read) of the top plan node, the same number you read off `Buffers: shared hit=N read=M`.

For `SELECT count(*) FROM events WHERE user_id = 7`: save the buffer count in a temp table `before_idx`, create
an index `events_user_cnt_idx` on `events (user_id)`, run `VACUUM ANALYZE events` (VACUUM sets the visibility map,
so the count can be an Index Only Scan), then return `before`, `after` and `fewer` (after < before).

```sql exercise id=buffers
SELECT plan_buffers('SELECT count(*) FROM events WHERE user_id = 7') AS before;
-- TODO: save it, create the index, VACUUM ANALYZE, measure again
```

```text expect id=buffers
OK
OK
OK
before	after	fewer
11	3	true
```

```sql solution id=buffers
CREATE TEMP TABLE before_idx AS SELECT plan_buffers('SELECT count(*) FROM events WHERE user_id = 7') AS b;
CREATE INDEX events_user_cnt_idx ON events (user_id);
VACUUM ANALYZE events;
SELECT b AS before, plan_buffers('SELECT count(*) FROM events WHERE user_id = 7') AS after,
       plan_buffers('SELECT count(*) FROM events WHERE user_id = 7') < b AS fewer
FROM before_idx;
```

The Seq Scan reads all 11 heap pages; the Index Only Scan touches 3 index pages. Measure, do not assume:
`SELECT id FROM events WHERE user_id = 7` with the same index costs **12** buffers here, more than the Seq Scan,
because the 10 matching rows sit on 10 different heap pages (`pg_stats.correlation` near 0) and `id` is not in
the index. A covering index `(user_id) INCLUDE (id)` would fix that.

> Deeper coverage: autovacuum thresholds, HOT, bloat and wraparound are in **Internals & operations: MVCC deep dive**;
> pg_stat_activity, pg_locks and pg_stat_statements are in **Monitoring, slow queries and lock diagnosis**.

## Exercise: from plan to index

`SELECT id FROM events WHERE user_id = 7` does a Seq Scan. Create an index on `events (user_id)`, run `ANALYZE events`,
then show the new plan with `EXPLAIN (COSTS OFF)`. With 10 matching rows out of 2000 the planner picks a bitmap scan;
in a real task you would confirm the win with `EXPLAIN (ANALYZE, BUFFERS)` (fewer shared buffers touched).

```sql exercise id=plan-to-index
EXPLAIN (COSTS OFF) SELECT id FROM events WHERE user_id = 7;
-- TODO: create the index and ANALYZE first
```

```text expect id=plan-to-index
OK
OK
QUERY PLAN
Bitmap Heap Scan on events
  Recheck Cond: (user_id = 7)
  ->  Bitmap Index Scan on events_user_idx
        Index Cond: (user_id = 7)
```

```sql solution id=plan-to-index
CREATE INDEX events_user_idx ON events (user_id);
ANALYZE events;
EXPLAIN (COSTS OFF) SELECT id FROM events WHERE user_id = 7;
```

## Interview check

- **A query got slow overnight with no code change. What do you check?**
  > `EXPLAIN (ANALYZE, BUFFERS)` and compare estimated vs actual rows; stale statistics (run ANALYZE),
  > data growth flipping the plan, bloat from blocked vacuum (long transactions, idle-in-transaction sessions),
  > lock waits (`pg_stat_activity`, `pg_locks`), and `pg_stat_statements` for regressions.
- **EXPLAIN vs EXPLAIN ANALYZE?**
  > EXPLAIN only plans and shows estimates; ANALYZE executes and shows actuals. Use ROLLBACK around DML.
- **What does VACUUM do, and how is it different from VACUUM FULL?**
  > VACUUM marks dead tuples' space reusable, updates the visibility and free-space maps and freezes xids,
  > without blocking reads or writes. VACUUM FULL rewrites the table compactly but takes an ACCESS EXCLUSIVE lock.
- **What is transaction id wraparound?**
  > xids are 32-bit; rows must be frozen before 2 billion transactions pass or they would appear to be in the
  > future. Autovacuum's anti-wraparound vacuum prevents it; ignoring it forces a shutdown.
- **Why does the planner choose a Seq Scan even though an index exists?**
  > The estimated fraction of rows is high enough that sequential I/O is cheaper than random heap visits
  > (governed by `random_page_cost` vs `seq_page_cost`).
