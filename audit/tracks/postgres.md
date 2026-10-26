# PostgreSQL track audit (2026-10-26)

Auditor: independent finishing pass under `original-audit-brief.md`. Runtime: PostgreSQL 17 via PGlite, one connection.
Verify: `npm run verify:content -- postgres --run-cells`.

Final verify line: `46 lessons, 100 exercises, 100 passed, 0 failed, 0 structural problems, 8 run-cell warnings`.
The 8 warnings are the deliberate error demos that were already there: 01/02 run#1-4, 01/03 run#2, 01/04 run#2, 02/01 run#4 and 04/01 run#2. Their prose matches the errors they print.

## Hands-on score

| Round | Tasks | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| 0, author's list of 10 | 10 | 7 | 3 (2, 3, 7) | 0 | 70.0% |
| 1, after adding 4 tasks from sources | 14 | 9 | 3 | 2 (11, 12) | 64.3% |
| 2, after fill | 14 | 14 | 0 | 0 | 100% |

Sources for the added tasks: interviewquery.com PostgreSQL questions, datacamp.com PostgreSQL interview questions, pgMustard and postgres.ai on EXPLAIN (ANALYZE, BUFFERS), the postgresql.org SlowQueryQuestions wiki, the chat2db keyset pagination guide, and the betterstack and devart guides to exclusion constraints and temporal constraints.

## Per-task grades (final)

| # | Task | Round 0 | Final | Evidence |
|---|---|---|---|---|
| 1 | Window functions: top-N, running totals, gaps/islands | C | C | 06/01 `top2`, `dense-rank`; 06/02 `running`, `dod`; 06/03 `longest-streak`, `three-day` |
| 2 | Anti-join; department with most employees | P (anti-join practised, "most employees" not) | C | 03/03 `anti`; **new** 11/01 `most-employees` (ties kept, `count(e.id)` for empty departments) |
| 3 | Read EXPLAIN ANALYZE, propose an index, verify with BUFFERS | P (BUFFERS only in static text) | C | 08/03 `plan-to-index`; **new** 08/03 `buffers` (setup helper `plan_buffers` reads `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`: 11 buffers before, 3 after) |
| 4 | Composite / partial index design | C | C | 08/01 `composite`, `covering`; 08/02 `partial-unique` |
| 5 | Recursive CTE | C | C | 05/03 `reports-of-bob`, `chain-up` |
| 6 | Upsert `ON CONFLICT DO UPDATE` | C | C | 07/02 `upsert-add`, `merge-sync` |
| 7 | PL/pgSQL function/trigger with exception handling, audit trail | P (audit trigger practised; no exception block anywhere) | C | 10/04 `audit`, `before-trigger`; **new** 10/03 `exception` (`EXCEPTION WHEN check_violation`, `SQLERRM`) |
| 8 | Query and index jsonb (`@>`, `->>`, GIN) | C | C | 09/02 `sku-qty`, `jsonb-set`; 08/02 run#3 (GIN `jsonb_path_ops` + `@>`) |
| 9 | Job queue `FOR UPDATE SKIP LOCKED` | C | C | 07/04 `claim-job` |
| 10 | Zero-downtime schema change | C | C | 01/04 `migrate` (NOT NULL column with constant default); 12/06 `index-lock`, `lock-timeout` |
| 11 | *Added:* keyset pagination with tie-breaker | M (prose only) | C | **new** 02/01 `keyset` (row-value `(salary, id) < (95000, 5)`) |
| 12 | *Added:* prevent double booking with an exclusion constraint | M (static block only) | C | **new** 09/03 `exclude` (`EXCLUDE USING gist (during WITH &&)`, ON CONFLICT DO NOTHING; btree_gist absent in PGlite, noted) |
| 13 | *Added:* delete duplicates keeping one, then add a constraint | C | C | 11/02 `dedupe` |
| 14 | *Added:* pivot rows to columns | C | C | 11/02 `pivot` |

## Run cells against prose

I read every one of the 155 `run` cells in the dump (`dump-postgres.md` in the scratchpad), then re-dumped after the fixes and confirmed each one.

| Cell | Mismatch | Fix |
|---|---|---|
| 05/02 run#2 | Under "Data-modifying CTEs" (moving rows atomically), the cell was a read-only SELECT CTE | The cell now runs `WITH moved AS (DELETE ... RETURNING) INSERT INTO orders_archive ...`. Output: 5 live orders and order 6 archived. It then restores the data. A prose line states the result. |
| 07/03 run#3 | Printed raw xids (`1216`), which depend on the engine, while the next paragraph says "xids are compared, not printed" | The cell now prints `xmin > 0 AS has_xmin` and `xmax` (0) |
| 12/02 run#7, 12/06 run#1 | Filtered `backend_type = 'client backend'`, but PGlite's only backend is a `standalone backend` (12/01 says so), so both printed an empty table under prose describing rows | Filter is now `IN ('client backend', 'standalone backend')`. Output: one row, `true active` |
| 02/04 run#3 | The comment "rounds, does not truncate" used 123.456, where rounding and truncation both give 123 | Changed to 123.5: `::int` gives 124 and `trunc` gives 123 |
| 10/03 prose | Said cells are split on `;` so `$$` bodies must live in the setup. The runner's `splitSql` keeps dollar-quoted bodies intact | Prose corrected. The new `exception` exercise defines a PL/pgSQL function in a cell |

All other cells matched their prose. Examples I checked: NOT IN returning zero rows when the list holds a NULL; the ROLLUP and GROUPING SETS totals (2400 grand total); rank ties in 06/01; the islands 2024-01-01..03 and 01-05..06; MERGE leaving A 10, B 8, C 7; the RLS insert rejected and the update hitting 0 rows; HOT 10 of 11 updates; fillfactor 70; shared_buffers 16384 x 8kB = 128 MB; work_mem 4MB, then 64MB, then 1GB, then back to 64MB.

## Hand-checked exercises (21)

I worked each expected result out from the data and from Postgres semantics, then compared it with the `expect` block. All 21 matched, and no solution encoded wrong behaviour.

11/01 `third` (distinct 150,120,110 gives 110), 11/01 `dept-top` (Legal shows NULL/0), 10/03 `plpgsql-call` (50 + 20% = 60), 10/03 `sql-fn` (120.00), 10/04 `audit` (audit ids 1 and 2, because the setup rows predate the trigger), 10/04 `before-trigger`, 09/02 `sku-qty` (A 7, B 1), 09/03 `overdue` (16 days, with February 2024 at 29 days), 09/03 `overlap` (1 and 3, room 102 excluded), 08/03 `reltuples` (2000), 12/06 `index-lock` (CREATE INDEX takes ShareLock), 12/06 `lock-timeout`, 03/03 `anti` (order 103), 07/04 `claim-job` (id 2: priority 5, lower id), 07/02 `upsert-add` (A 15, D 1), 11/03 `union` (5 and 3), 06/01 `dense-rank`, 06/02 `dod` (-5 on day 3), 06/02 `running`, 06/03 `longest-streak` (3/4/1), 11/02 `dedupe` (3 deleted; 1, 2, 4 kept). The 5 new exercises were also worked out by hand before running them (keyset Grace/Barbara; most-employees Eng 4; exception Cy 55; exclude 1 and 2 kept, 3 skipped; buffers 11 and 3, measured).

## Fact corrections

| Location | Was | Now | Source |
|---|---|---|---|
| 12/04 logical vs streaming table | "sequences (until PG18 tooling)" not replicated | Sequence sync (`FOR ALL SEQUENCES`, `ALTER SUBSCRIPTION ... REFRESH SEQUENCES`) arrives in PG19; up to 18 you copy them at cutover | postgresql.org docs/19 "Replicating Sequences"; bytebase and pgEdge PG19 previews |
| 11/03 version table | Stopped at 18 with no release status | Notes that 18 (Sep 2025) is current and that 19 was at RC in Oct 2026 with GA planned for Nov 19, 2026 | postgresql.org news: 19 Beta 4, 19 RC 1 |
| 10/03 runner note | "cells are split on `;`" | Cells keep `$$` bodies | `src/runners/sqlite.ts` splitSql |

Spot-checked and correct: B-tree skip scan, `uuidv7()`, `WITHOUT OVERLAPS` and `effective_io_concurrency` default 16 (PG18); `pg_stat_checkpointer`, `MERGE ... RETURNING` and `WHEN NOT MATCHED BY SOURCE`, `JSON_TABLE` and incremental backup (17); `EXPLAIN (GENERIC_PLAN)` and `pg_stat_io` (16); MERGE, `NULLS NOT DISTINCT` and the public-schema change (15); `DETACH ... CONCURRENTLY`, CYCLE/SEARCH and the vacuum failsafe (14); `gen_random_uuid()` and insert-triggered autovacuum (13); PgBouncer 1.21 `max_prepared_statements`; the wraparound warning at 40M and refusal at 3M; the `synchronous_commit=off` loss window of 3 x wal_writer_delay; and the default settings table.
