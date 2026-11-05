---
title: Monitoring, slow queries and lock diagnosis
description: Use pg_stat_activity, pg_locks with pg_blocking_pids, pg_stat_statements and the slow query log to find what is slow or stuck, and debug plans (work_mem spills, JIT, parallel query).
minutes: 18
objectives:
  - Read pg_stat_activity states and find long or idle-in-transaction sessions
  - Build a blocking tree with pg_locks and pg_blocking_pids
  - Run the slow-query workflow with pg_stat_statements, logging and EXPLAIN
  - Detect work_mem spills and know when JIT or parallel query hurt
  - Use lock_timeout and statement_timeout defensively
---

## Explain it like I'm 10

When the database is slow or stuck, you need to see what it is doing. Postgres has views that show active queries, who is blocking whom, and which queries cost the most over time.

Think of a traffic control room. One screen shows every car on the road right now (pg_stat_activity). Another shows which car is blocking a junction (pg_locks). A daily report lists the roads with the worst jams overall (pg_stat_statements).

Tiny example: query A has been "waiting" for 5 minutes. pg_blocking_pids shows query B holds the lock. Setting lock_timeout to 2 seconds makes a migration fail fast instead of queueing behind B and blocking everyone after it.

**Words to know**
- **pg_stat_activity**: one row per connection, showing its state and query.
- **pg_locks**: lists locks held and wanted.
- **pg_blocking_pids**: returns which processes are blocking a given one.
- **pg_stat_statements**: an extension that totals time and calls per query shape.
- **Slow query log**: logging queries that take longer than a limit.
- **Spill**: a sort or hash too big for work_mem, written to disk.
- **JIT / parallel query**: compiling expressions at runtime, and splitting a query across workers.
- **lock_timeout**: give up waiting for a lock after a set time.

## pg_stat_activity: who is doing what

```sql setup
CREATE TABLE orders (id int PRIMARY KEY, customer_id int NOT NULL, status text NOT NULL, note text);
INSERT INTO orders SELECT g, g % 500, CASE WHEN g % 10 = 0 THEN 'open' ELSE 'done' END, md5(g::text)
FROM generate_series(1, 20000) AS g;
ANALYZE orders;
CREATE OR REPLACE FUNCTION plan_contains(q text, needle text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE line text;
BEGIN
  FOR line IN EXECUTE 'EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF) ' || q LOOP
    IF line LIKE '%' || needle || '%' THEN RETURN true; END IF;
  END LOOP;
  RETURN false;
END $$;
```

One row per backend. The columns that matter:

| Column | Use |
|---|---|
| `state` | `active`, `idle`, **`idle in transaction`** (holding locks and the xmin horizon, doing nothing), `idle in transaction (aborted)` |
| `xact_start`, `query_start`, `state_change` | how long the transaction / query / state has lasted |
| `wait_event_type`, `wait_event` | what it is waiting on: `Lock`, `LWLock`, `IO`, `Client`, `IPC` |
| `backend_xmin` | the snapshot it holds (blocks vacuum) |
| `query` | current or last statement (truncated at `track_activity_query_size`) |

```sql run
SELECT pid = pg_backend_pid() AS is_me, state, wait_event_type, left(query, 30) AS query
FROM pg_stat_activity WHERE backend_type IN ('client backend', 'standalone backend') ORDER BY pid;
```

The query you will run in every incident (sample output from a busy server):

```text
SELECT pid, usename, state, now() - xact_start AS xact_age, wait_event_type, wait_event, left(query, 40) AS query
FROM pg_stat_activity
WHERE state <> 'idle' AND backend_type = 'client backend'
ORDER BY xact_start NULLS LAST;
  pid  | usename |        state        | xact_age | wait_event_type |  wait_event   |                 query
-------+---------+---------------------+----------+-----------------+---------------+---------------------------------------
 40211 | app     | idle in transaction | 02:13:44 | Client          | ClientRead    | UPDATE accounts SET balance = balance
 40377 | app     | active              | 00:04:12 | Lock            | transactionid | UPDATE accounts SET balance = balance
 40390 | migrate | active              | 00:04:02 | Lock            | relation      | ALTER TABLE accounts ADD COLUMN note
 40412 | app     | active              | 00:03:58 | Lock            | relation      | SELECT * FROM accounts WHERE id = $1
```

Read it: 40211 forgot to commit two hours ago; 40377 waits for its row lock; the migration waits for 40377's lock
**and**, because lock requests queue, every plain SELECT (40412) now waits behind the ALTER. That cascade is how a
"harmless" `ALTER TABLE` takes production down.

## pg_locks and pg_blocking_pids

`pg_locks` lists every held or awaited lock (`granted = false` means waiting). `pg_blocking_pids(pid)` returns the
pids blocking a given backend, resolving the queue for you.

```sql run
BEGIN;
LOCK TABLE orders IN SHARE ROW EXCLUSIVE MODE;
SELECT locktype, relation::regclass::text AS rel, mode, granted
FROM pg_locks WHERE relation = 'orders'::regclass ORDER BY mode;
SELECT cardinality(pg_blocking_pids(pg_backend_pid())) AS my_blockers;
COMMIT;
```

The blocking tree on a real server (sample output):

```text
SELECT a.pid, pg_blocking_pids(a.pid) AS blocked_by, a.state, left(a.query, 40) AS query
FROM pg_stat_activity a
WHERE cardinality(pg_blocking_pids(a.pid)) > 0;
  pid  | blocked_by | state  |                  query
-------+------------+--------+------------------------------------------
 40377 | {40211}    | active | UPDATE accounts SET balance = balance
 40390 | {40377}    | active | ALTER TABLE accounts ADD COLUMN note
 40412 | {40390}    | active | SELECT * FROM accounts WHERE id = $1
```

Root blocker: 40211. Fix: `SELECT pg_terminate_backend(40211);` (cancel with `pg_cancel_backend` first if it is
active). Then prevent recurrence:

* `idle_in_transaction_session_timeout = '60s'` for app roles.
* Migrations: `SET lock_timeout = '3s'` and retry, so a DDL that cannot get its lock fails fast instead of queuing
  everyone behind it. Use `CREATE INDEX CONCURRENTLY`, `ADD CONSTRAINT ... NOT VALID` then `VALIDATE`.
* `statement_timeout` per role as a safety net; `log_lock_waits = on` logs waits longer than `deadlock_timeout` (1 s).

### Lock modes you must know

| Statement | Lock | Blocks |
|---|---|---|
| SELECT | ACCESS SHARE | only ACCESS EXCLUSIVE |
| INSERT/UPDATE/DELETE | ROW EXCLUSIVE (+ row locks) | SHARE and stronger (e.g. CREATE INDEX without CONCURRENTLY) |
| CREATE INDEX | SHARE | writes |
| CREATE INDEX CONCURRENTLY, VACUUM, ANALYZE | SHARE UPDATE EXCLUSIVE | other DDL/vacuum, not reads or writes |
| ALTER TABLE (most), DROP, TRUNCATE, VACUUM FULL | **ACCESS EXCLUSIVE** | everything, including SELECT |

Row-level waits show as `wait_event = 'transactionid'`: you wait for the **transaction** holding the row to end.

## pg_stat_statements: what is slow overall

Single slow queries show up in logs; the **sum** of a fast query run a million times shows up only in
`pg_stat_statements` (needs `shared_preload_libraries = 'pg_stat_statements'` and a restart, then
`CREATE EXTENSION pg_stat_statements`; it is not available in this browser engine). It normalizes queries
(`WHERE id = $1`) and aggregates calls, time, rows and buffers.

```text
SELECT queryid, calls, round(total_exec_time) AS total_ms, round(mean_exec_time, 2) AS mean_ms,
       rows, shared_blks_read, temp_blks_written, left(query, 50) AS query
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 4;        -- sample output
 queryid  |  calls   | total_ms | mean_ms |   rows   | shared_blks_read | temp_blks_written |                  query
----------+----------+----------+---------+----------+------------------+-------------------+--------------------------------------------------
 -8812... | 48210333 |  9120443 |    0.19 | 48210333 |            12034 |                 0 | SELECT * FROM users WHERE id = $1
  4410... |     3120 |  6201220 | 1987.57 |   312000 |         92003411 |                 0 | SELECT * FROM orders WHERE lower(email) = $1
  1203... |      288 |  1903320 | 6608.75 |      288 |            30112 |           8812034 | SELECT customer_id, sum(total) FROM orders GROUP
 -3301... |   901222 |   880021 |    0.98 |   901222 |                0 |                 0 | UPDATE sessions SET last_seen = now() WHERE id =
```

Row 2: high reads, seq scan on a function: missing **expression index** on `lower(email)`. Row 3: temp blocks: **work_mem
spill**. Row 1: fast but hot: cache it or batch it. Reset with `pg_stat_statements_reset()` after a fix to compare.

## The slow-query workflow

1. **Find**: pg_stat_statements by `total_exec_time` (load) and `mean_exec_time` (latency); `log_min_duration_statement = '500ms'`
   for individual slow statements; `auto_explain` (`auto_explain.log_min_duration`, `log_analyze`) logs the plan of slow queries
   as they actually ran, which catches parameter-dependent plans.
2. **Reproduce**: `EXPLAIN (ANALYZE, BUFFERS, SETTINGS)` with real parameters (wrap DML in BEGIN/ROLLBACK).
3. **Diagnose**: estimated vs actual rows, `Rows Removed by Filter`, `Heap Fetches`, `shared read` vs `hit`, disk sorts, loops.
4. **Fix**: index (composite order, partial, expression, covering), rewrite (sargable predicates, EXISTS vs IN, avoid OFFSET pagination),
   statistics (`ANALYZE`, `SET STATISTICS`, `CREATE STATISTICS`), memory (`work_mem` for that role), or schema.
5. **Verify** with the same EXPLAIN and with pg_stat_statements after a reset.

### Detecting a work_mem spill

The helper `plan_contains` in this lesson's setup runs `EXPLAIN ANALYZE` and searches the plan text, so we can
check plan details deterministically:

```sql run
SET work_mem = '64kB';
SELECT plan_contains('SELECT * FROM orders ORDER BY note', 'external merge') AS sort_spilled_to_disk;
SET work_mem = '32MB';
SELECT plan_contains('SELECT * FROM orders ORDER BY note', 'quicksort') AS sort_in_memory;
RESET work_mem;
```

In a full plan you would see `Sort Method: external merge  Disk: 1432kB` vs `Sort Method: quicksort  Memory: 2900kB`;
for hashes, `Batches: 8` (more than 1 means spilled). `log_temp_files = 0` logs every temp file.

### Plan debugging beyond indexes

* **JIT** (`jit = on`, kicks in above `jit_above_cost`): compiling expressions with LLVM can add 50-500 ms to a query
  that runs 20 ms. Shows as a `JIT:` block in EXPLAIN ANALYZE. Many OLTP shops set `jit = off`.
* **Parallel query**: `Gather` / `Parallel Seq Scan` nodes with `Workers Planned/Launched`. Fewer launched than planned
  means `max_parallel_workers` is exhausted. Great for big scans, wasteful under high OLTP concurrency.
* **Plan instability**: prepared statements switch from custom to a **generic plan** after 5 executions; a skewed value
  can then get a terrible plan. Check with `EXPLAIN (GENERIC_PLAN)` (PG16+) or force `plan_cache_mode = force_custom_plan`.
* **Forcing plans**: Postgres has no built-in hints. For diagnosis, `SET enable_seqscan = off` / `enable_nestloop = off`
  in a session; in production the `pg_hint_plan` extension exists, but fixing statistics is the better answer.
* `random_page_cost = 1.1` on SSDs makes index scans fairly priced.

## Table-level health: pg_stat_user_tables and friends

```sql run
SELECT pg_stat_force_next_flush();
SELECT relname, seq_scan > 0 AS seq_scanned, n_live_tup, n_dead_tup
FROM pg_stat_user_tables WHERE relname = 'orders';
```

| View | Answers |
|---|---|
| `pg_stat_user_tables` | seq vs index scans per table (a big table with huge `seq_tup_read` needs an index), dead tuples, last (auto)vacuum/analyze |
| `pg_stat_user_indexes` | `idx_scan = 0` for weeks: unused index, pure write cost, drop it |
| `pg_statio_user_tables` | heap/index blocks hit vs read: cache hit ratio (aim > 99% for OLTP) |
| `pg_stat_database` | commits, rollbacks, deadlocks, temp_bytes, conflicts per database |
| `pg_stat_checkpointer` / `pg_stat_bgwriter` | requested vs timed checkpoints, backend writes |
| `pg_stat_io` (PG16+) | I/O by backend type and context |
| `pg_stat_progress_vacuum` / `_create_index` | progress of long maintenance |

## Exercise: catch the spill

Using the setup's `plan_contains`, return two boolean columns: `small_spills` (with `work_mem = '64kB'`, the plan of
`SELECT * FROM orders ORDER BY note` contains `external merge`) and `large_spills` (same check with `work_mem = '32MB'`).
Reset `work_mem` at the end.

```sql exercise id=spill
SET work_mem = '64kB';
-- TODO: capture both checks into one row
SELECT false AS small_spills, false AS large_spills;
RESET work_mem;
```

```text expect id=spill
OK
OK
OK
OK
OK
OK
small_spills	large_spills
true	false
```

```sql solution id=spill
DROP TABLE IF EXISTS spill_check;
SET work_mem = '64kB';
CREATE TEMP TABLE spill_check AS SELECT plan_contains('SELECT * FROM orders ORDER BY note', 'external merge') AS small_spills;
SET work_mem = '32MB';
SELECT small_spills, plan_contains('SELECT * FROM orders ORDER BY note', 'external merge') AS large_spills FROM spill_check;
RESET work_mem;
DROP TABLE spill_check;
```

## Exercise: which lock does CREATE INDEX take?

In a transaction, run `CREATE INDEX orders_status_idx ON orders (status)`, then list the `mode` of the locks you
hold on `orders` from `pg_locks` (sorted), then ROLLBACK so the index is not kept.

```sql exercise id=index-lock
BEGIN;
-- TODO: CREATE INDEX ... then query pg_locks for relation = 'orders'::regclass
ROLLBACK;
```

```text expect id=index-lock
OK
OK
OK
mode
ShareLock
```

```sql solution id=index-lock
BEGIN;
CREATE INDEX orders_status_idx ON orders (status);
SELECT mode FROM pg_locks WHERE relation = 'orders'::regclass ORDER BY mode;
ROLLBACK;
```

## Exercise: fail fast instead of queueing

Set `lock_timeout` to `3s` for the current transaction only, show it, commit, and show it again (back to `0`).

```sql exercise id=lock-timeout
BEGIN;
-- TODO: SET LOCAL lock_timeout
SHOW lock_timeout;
COMMIT;
SHOW lock_timeout;
```

```text expect id=lock-timeout
OK
OK
OK
lock_timeout
3s
lock_timeout
0
```

```sql solution id=lock-timeout
BEGIN;
SET LOCAL lock_timeout = '3s';
SHOW lock_timeout;
COMMIT;
SHOW lock_timeout;
```

## Interview check

- **The app is timing out right now. What do you run first?**
  > `pg_stat_activity` for non-idle sessions ordered by xact_start, with wait_event; then `pg_blocking_pids` to find the
  > root blocker (often an idle-in-transaction session or a DDL waiting for a lock). Terminate the root, then look at CPU/IO
  > and pg_stat_statements for a runaway query.
- **How do you find the queries that cost the most?**
  > pg_stat_statements ordered by total_exec_time for load and mean_exec_time for latency, plus shared_blks_read and
  > temp_blks_written for I/O and spills. Then EXPLAIN (ANALYZE, BUFFERS) the top ones; auto_explain for plans as they ran.
- **Why can an ALTER TABLE ADD COLUMN take the site down even though it is instant?**
  > It needs ACCESS EXCLUSIVE. If any transaction holds even ACCESS SHARE, the ALTER waits, and every later query queues
  > behind it. Always set lock_timeout for migrations and retry.
- **How do you detect that work_mem is too small?**
  > EXPLAIN ANALYZE shows `external merge Disk` sorts or hash `Batches > 1`; pg_stat_statements temp_blks_written and
  > pg_stat_database temp_bytes grow; log_temp_files logs them. Raise work_mem for that role or query, not globally.
- **A query is fast in psql and slow from the app. Why?**
  > Often the app uses prepared statements, and after 5 runs a generic plan is chosen that is bad for skewed values; or
  > different settings (search_path, work_mem), or the app holds a transaction open. Compare with auto_explain output,
  > EXPLAIN (GENERIC_PLAN), and plan_cache_mode.
