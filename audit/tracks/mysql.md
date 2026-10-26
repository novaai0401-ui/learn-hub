# MySQL track audit (2026-10-26)

Auditor: independent pass under `original-audit-brief.md`, track `mysql`. Runnable cells execute on SQLite 3.54 (sql.js); MySQL claims were checked against MySQL 8.4 docs. Verify: `npm run verify:content -- mysql --run-cells`.

## Hands-on score

| Round | Tasks | Covered | Partial | Missing | % Covered |
|---|---|---|---|---|---|
| 0, author's list as given (10) | 10 | 6 | 3 | 1 | 60.0% |
| 1, after adding 5 tasks from sources (before fill) | 15 | 9 | 4 | 2 | 60.0% |
| 2, after fill and re-grade | 15 | 15 | 0 | 0 | 100% |

Added tasks came from these sources: techinterview.org's SQL Interview Questions (2026) and its SQL patterns post, datadriven.io's SQL cheat sheet (2026), and the AlgoMaster and Educative gaps-and-islands pages. The added tasks are running totals and moving windows, month-over-month growth with LAG, median without PERCENTILE_CONT, gaps and islands, and recursive hierarchy.

## Per-task grades

| # | Task | Round 0/1 | Final | Evidence |
|---|---|---|---|---|
| 1 | Nth highest / top-N per group (window and correlated) | C | C | 10/01 `second-per-dept`, 05/03 `top2`, 05/02 correlated exercise |
| 2 | Find and delete duplicates keeping one | C | C | 10/01 `dedupe` (solution now MySQL-safe, see below) |
| 3 | GROUP BY/HAVING, GROUP_CONCAT, pivot | P (GROUP_CONCAT static only, pivot only in a run cell) | C | 05/01 `avg-settled`, new `pivot-concat` |
| 4 | EXPLAIN and composite/covering index order | C | C | 07/02 two exercises, 07/03 digest exercise |
| 5 | Keyset pagination | C | C | 10/02 run cells and `page3` |
| 6 | Upsert (ODKU) | C | C | 06/01 portable merge exercise (ODKU itself is static because SQLite rejects it) |
| 7 | Audit trigger; procedure with a cursor/loop | P (static syntax only) | C | 06/02 new `audit-trigger` (trigger body logic) and `cursor-loop` (cursor loop as a recursive CTE), plus a new static cursor procedure |
| 8 | Deadlock and SHOW ENGINE INNODB STATUS | P (sample read, no exercise) | C | 08/02 sample walkthrough plus new `deadlock-cycle` |
| 9 | Replica and SHOW REPLICA STATUS | M (heartbeat lag only) | C | 09/01 `healthy` plus new `replica-status` (NULL Seconds_Behind_Source trap) |
| 10 | Chunked delete | C | C | 02/05 batch exercise |
| 11 | Running total / moving window (added) | C | C | 05/03 run cell (ROWS frames) |
| 12 | Month-over-month growth (added) | P (day delta only) | C | 10/02 new `mom-growth` |
| 13 | Median without PERCENTILE_CONT (added) | M | C | 10/02 new `median` |
| 14 | Gaps and islands (added) | C | C | 10/01 `longest-streak` |
| 15 | Recursive hierarchy (added) | C | C | 05/02 "everyone under Mia" |

Round 0 is 6 C, 3 P, 1 M. Round 1 adds 3 C, 1 P and 1 M.

## Run-cell check

All 61 `run` cells in the dump were read against their prose. Mismatches fixed:

1. **10/02 keyset pagination (a real bug):** the prose and cell used the cursor `(2024-08-03, 4)`, but page 1 ends at id 5. The seek skipped row 4 ('d'), so page 2 printed 3, 2, 1. Both now use `(2024-08-03, 5)`, and page 2 is 4, 3, 2. Re-dump confirmed, and the exercise's "last row of page 2 is (2024-08-01, 2)" is now true.
2. **02/02 float drift:** the comment said "0.9999999999999999 style drift", but the output is `1` (0.1+0.2+0.7 rounds back to exactly 1.0). The cell now also shows `0.1+0.2 = 0.3` → `0`, with a paragraph explaining it. A new dialect note says a bare literal `0.1` is DECIMAL in MySQL, so `SELECT 0.1+0.2=0.3` gives 1 there.
3. **06/01 REPLACE:** the cell shows `OK, 1 row affected` (SQLite). Added a note that MySQL reports 2 (delete plus insert) when the key existed.
4. **05/02 CTE cell:** `CAST(156.67 AS INTEGER)` prints 156 in SQLite. Added a note that MySQL needs `AS SIGNED`, which rounds to 157.

## Hand-checked exercises (12 existing plus 7 new)

Existing ones, worked out by hand: `avg-settled` (150/250), `rollup` (470/600/1070), `activity-view`, `optimistic`, `healthy`, `page3`, `second-per-dept`, `dedupe`, `longest-streak`, `top2`, `growth`, `stop-pos`, `skip-bad`. All expects were right.

One solution was wrong for real MySQL. **`dedupe`** ran `DELETE FROM signups WHERE id NOT IN (SELECT MIN(id) FROM signups ...)`, which raises error 1093 in MySQL. The solution now uses the derived-table wrapper, which works in both engines, and the interview answer explains why.

The new exercises were predicted by hand before running, and all matched: `pivot-concat`, `audit-trigger`, `cursor-loop`, `deadlock-cycle`, `replica-status`, `mom-growth`, `median`.

## Fact corrections

- **`CAST(x AS INTEGER)`** is used in about 20 places, but it is not MySQL syntax. The MySQL 8.4 cast-functions page lists only `SIGNED [INTEGER]` and `UNSIGNED [INTEGER]`. The two engines also differ: MySQL rounds, SQLite truncates. Added a row to the portability table and a dialect note in 01/01, plus a note at the 05/02 cell.
- **Adaptive hash index** (07/01): marked OFF by default since 8.4.
- **GROUP_CONCAT note** (05/01): it claimed SQLite has no ordered group_concat. SQLite 3.44+ supports `group_concat(x, sep ORDER BY ...)`, and this runtime is 3.54.
- Checked and correct: CHECK 8.0.16, functional index 8.0.13, multi-valued 8.0.17, EXPLAIN ANALYZE 8.0.18, skip scan 8.0.13, REPLICA statements 8.0.22/8.0.23, SHOW BINARY LOG STATUS 8.2, MASTER/SLAVE removed in 8.4, mysqlpump removed in 8.4, mysql_native_password disabled in 8.4 and removed in 9.0, row alias for ODKU 8.0.19, `innodb_autoinc_lock_mode=2` default, `cte_max_recursion_depth` 1000, `innodb_lock_wait_timeout` 50, `innodb_redo_log_capacity` 8.0.30, INSTANT drop column 8.0.29.

## Final verify

`31 lessons, 48 exercises, 48 passed, 0 failed, 0 structural problems, 0 run-cell warnings`
