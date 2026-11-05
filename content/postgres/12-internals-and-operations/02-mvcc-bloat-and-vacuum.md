---
title: "MVCC deep dive: tuple versions, HOT, bloat and wraparound"
description: See xmin, xmax and ctid change under UPDATE, count dead tuples, understand HOT and fillfactor, tune autovacuum per table, and handle a vacuum or wraparound crisis.
minutes: 20
objectives:
  - Explain a tuple version's xmin, xmax and ctid and how a snapshot decides visibility
  - Show that an UPDATE writes a new version and leaves a dead one
  - Explain HOT updates, fillfactor and the visibility map
  - Compute when autovacuum fires and tune it per table
  - Explain xid wraparound, freezing and what holds back the xmin horizon
---

## Explain it like I'm 10

In Postgres an update does not overwrite a row. It writes a new version and marks the old one as dead. Readers can keep using the old one meanwhile. Later, VACUUM cleans up the dead versions.

Think of correcting a whiteboard by writing the new answer underneath and crossing out the old one. Anyone mid-reading can still see the old answer. But if nobody ever wipes the crossed-out bits, the board fills with clutter (bloat).

Tiny example: update account 1's balance three times, and the table holds 1 live version plus 3 dead ones until cleanup (VACUUM, or quick page pruning) removes them. A HOT update puts the new version on the same page and skips updating indexes, which only works when no indexed column changed.

**Words to know**
- **Tuple**: one stored version of a row.
- **xmin / xmax**: the transaction that created a version, and the one that ended it.
- **ctid**: the physical location of a row version.
- **Dead tuple**: an old version no transaction can see any more.
- **HOT update**: an update that stays on the same page without touching indexes.
- **fillfactor**: how full to pack pages, leaving room for HOT.
- **Autovacuum**: the background cleaner.
- **Wraparound**: transaction IDs running out and needing freezing.
- **Visibility map**: marks pages where every row is visible to everyone.

## Every UPDATE is an INSERT plus a delete-mark

```sql setup
CREATE TABLE accounts (id int PRIMARY KEY, owner text NOT NULL, balance int NOT NULL, note text)
  WITH (fillfactor = 70);
CREATE INDEX accounts_owner_idx ON accounts (owner);
INSERT INTO accounts SELECT g, 'user' || g, 100, NULL FROM generate_series(1, 50) AS g;
```

Each row version (**tuple**) in the heap carries hidden system columns:

| Column | Meaning |
|---|---|
| `xmin` | id of the transaction that **created** this version |
| `xmax` | id of the transaction that **deleted or replaced** it (0 if none, or set by a locker/aborted txn) |
| `ctid` | physical address `(page, item)` of this version |

An UPDATE never overwrites: it writes a **new version** (new `ctid`, `xmin` = current txn) and stamps the old
version's `xmax`. The old one becomes a **dead tuple** once no snapshot can still see it.

Transaction ids are not deterministic, so the cells compare them inside SQL instead of printing them:

```sql run
DROP TABLE IF EXISTS before_update;
CREATE TEMP TABLE before_update AS
  SELECT id, ctid::text AS old_ctid, xmin::text::bigint AS old_xmin FROM accounts WHERE id IN (1, 2);
UPDATE accounts SET balance = balance - 10 WHERE id = 1;
SELECT a.id,
       a.ctid::text <> b.old_ctid      AS new_physical_version,
       a.xmin::text::bigint > b.old_xmin AS created_by_newer_txn,
       a.xmax::text = '0'              AS live_version
FROM accounts a JOIN before_update b USING (id)
ORDER BY a.id;
DROP TABLE before_update;
```

Row 1 has a new ctid and a newer xmin; row 2 is untouched. The old version of row 1 is still on the page
until vacuum or page pruning removes it.

### Visibility in one rule

A snapshot sees a tuple when **xmin committed before the snapshot** and **xmax is 0, aborted, or not yet
committed as of the snapshot**. Commit status lives in the CLOG (`pg_xact`); hint bits on the tuple cache it.
That is why readers never block writers: an old snapshot simply keeps reading the old version.

A rolled-back UPDATE leaves `xmax` set on the surviving version, pointing at the aborted transaction. Visibility
checks see "aborted" and ignore it:

```sql run
BEGIN;
UPDATE accounts SET balance = 0 WHERE id = 3;
SELECT xmax::text = '0' AS new_version_has_no_xmax FROM accounts WHERE id = 3;
ROLLBACK;
SELECT balance, xmax::text <> '0' AS old_version_xmax_points_to_aborted_txn FROM accounts WHERE id = 3;
```

## Dead tuples and the stats view

`pg_stat_user_tables` counts inserts, updates, HOT updates and dead tuples per table (autovacuum reads these).
Stats are flushed lazily; `pg_stat_force_next_flush()` makes this single-session demo up to date.

```sql run
UPDATE accounts SET note = 'touched' WHERE id <= 10;
SELECT pg_stat_force_next_flush();
SELECT n_tup_upd >= 10 AS updates_counted, n_tup_hot_upd > 0 AS some_hot, n_dead_tup > 0 AS has_dead
FROM pg_stat_user_tables WHERE relname = 'accounts';
VACUUM accounts;
SELECT pg_stat_force_next_flush();
SELECT n_dead_tup AS dead_after_vacuum, last_vacuum IS NOT NULL AS vacuumed
FROM pg_stat_user_tables WHERE relname = 'accounts';
```

## HOT updates and fillfactor

Normally every new version needs a new entry in **every index**, even if no indexed column changed: that is
Postgres's **write amplification**. A **HOT (heap-only tuple) update** avoids it when:

1. no column used by any index changed, and
2. the new version fits on the **same heap page**.

The old version then points to the new one inside the page (a HOT chain), indexes are untouched, and page
pruning can reclaim the dead version without a full VACUUM. `fillfactor` (default 100 for tables) leaves free
space on each page for exactly this; 70-90 is common for update-heavy tables.

```sql run
UPDATE accounts SET balance = balance + 1 WHERE id BETWEEN 20 AND 29;  -- balance not indexed: HOT candidates
UPDATE accounts SET owner = 'renamed' WHERE id = 30;                   -- owner is indexed: never HOT
SELECT pg_stat_force_next_flush();
SELECT n_tup_upd, n_tup_hot_upd FROM pg_stat_user_tables WHERE relname = 'accounts';
SELECT reloptions::text FROM pg_class WHERE relname = 'accounts';
```

**Design consequences:** do not index a column you update constantly (a `last_seen_at` index kills HOT);
`n_tup_hot_upd / n_tup_upd` is the metric to watch.

## The visibility map and index-only scans

Each table has a **visibility map** (2 bits per page): *all-visible* (every tuple visible to everyone) and
*all-frozen*. VACUUM sets them. An **Index Only Scan** skips the heap only for all-visible pages; on a freshly
updated table it still visits the heap (`Heap Fetches: N` in EXPLAIN ANALYZE). So vacuum frequency directly
affects index-only scan speed.

## Autovacuum: when does it fire?

A table is vacuumed when

```text
n_dead_tup > autovacuum_vacuum_threshold + autovacuum_vacuum_scale_factor * reltuples
             (default 50)                  (default 0.2)
```

and analyzed when changes exceed `autovacuum_analyze_threshold (50) + autovacuum_analyze_scale_factor (0.1) * reltuples`.
PG13+ also vacuums insert-only tables (`autovacuum_vacuum_insert_threshold/scale_factor`) so they get frozen and all-visible.

The 20% default is fine for small tables and terrible for a 500 M-row table (100 M dead rows before vacuum starts).
Tune **per table** with storage parameters:

```sql run
ALTER TABLE accounts SET (autovacuum_vacuum_scale_factor = 0.01, autovacuum_vacuum_threshold = 1000,
                          autovacuum_analyze_scale_factor = 0.02);
SELECT reloptions::text FROM pg_class WHERE relname = 'accounts';
ALTER TABLE accounts RESET (autovacuum_vacuum_scale_factor, autovacuum_vacuum_threshold, autovacuum_analyze_scale_factor);
```

Other knobs: `autovacuum_max_workers` (3), `autovacuum_naptime` (1 min), and the throttle
`autovacuum_vacuum_cost_limit` / `cost_delay`. A vacuum that "never finishes" on a big table is often just
throttled: raise the cost limit before adding workers (workers share the same limit).

## Bloat: detect and fix

Bloat is space held by dead tuples (or empty space) that VACUUM made reusable but did not return to the OS.

* **Detect:** `n_dead_tup` vs `n_live_tup`; table size vs expected (`pg_total_relation_size`); the `pgstattuple`
  extension gives exact `dead_tuple_percent` / `free_percent` (it scans the table); bloat-estimation queries use pg_stats.
* **Prevent:** keep autovacuum ahead (per-table tuning), avoid long transactions, use HOT-friendly design.
* **Fix:** plain VACUUM makes space reusable; to shrink the file use `VACUUM FULL` (ACCESS EXCLUSIVE lock, full rewrite,
  needs 2x space) or **pg_repack** / `pg_squeeze` (online rewrite with only brief locks). Index bloat: `REINDEX INDEX CONCURRENTLY`.

```text
-- pgstattuple on a production table (sample output)
SELECT table_len, tuple_percent, dead_tuple_percent, free_percent FROM pgstattuple('orders');
 table_len   | tuple_percent | dead_tuple_percent | free_percent
-------------+---------------+--------------------+--------------
 21474836480 |         38.20 |              41.70 |        17.10
```

## Transaction id wraparound and freezing

Xids are **32-bit** and compared modulo 2^32: each transaction sees ~2 billion xids as "past" and ~2 billion as
"future". A tuple whose xmin becomes more than 2 billion old would suddenly look like it is in the future, i.e.
**invisible**: silent data loss. Prevention is **freezing**: VACUUM marks old tuples frozen ("visible to everyone,
forever").

* `vacuum_freeze_min_age` (50 M): tuples older than this get frozen when vacuum touches their page.
* `autovacuum_freeze_max_age` (200 M): when a table's `age(relfrozenxid)` exceeds it, an **anti-wraparound
  autovacuum** runs even if autovacuum is off, and it cannot be cancelled by lock conflicts.
* At ~40 M xids before wraparound Postgres warns; at 3 M it **refuses new xids** (read-only until you vacuum).

```sql run
SELECT datname, age(datfrozenxid) < 200000000 AS below_freeze_max_age
FROM pg_database ORDER BY datname;
SELECT relname, age(relfrozenxid) < 200000000 AS below_freeze_max_age
FROM pg_class WHERE relname = 'accounts';
```

The production monitoring query (sample output):

```text
SELECT relname, age(relfrozenxid) AS xid_age, pg_size_pretty(pg_total_relation_size(oid)) AS size
FROM pg_class WHERE relkind = 'r' ORDER BY age(relfrozenxid) DESC LIMIT 3;
 relname  |  xid_age   | size
----------+------------+--------
 events   | 1450032112 | 2.1 TB
 orders   |  201234567 | 300 GB
 users    |   12034567 | 4 GB
```

Alert when the max age passes ~50% of 2^31 (about 1 billion).

## Incident playbook: vacuum cannot keep up

Vacuum can only remove tuples older than the **xmin horizon**: the oldest snapshot anything still needs. These hold it back:

| Culprit | Find it | Fix |
|---|---|---|
| Long-running or **idle in transaction** session | `pg_stat_activity` ordered by `xact_start`, `backend_xmin` | `pg_terminate_backend(pid)`; set `idle_in_transaction_session_timeout` |
| Abandoned **replication slot** | `pg_replication_slots` where `active = false`, large `xmin`/`catalog_xmin` | drop the slot; `max_slot_wal_keep_size` |
| Forgotten **prepared transaction** (2PC) | `pg_prepared_xacts` | `ROLLBACK PREPARED 'gid'` |
| Standby with `hot_standby_feedback = on` running long queries | `pg_stat_replication.backend_xmin` | cap query time on the standby |

```sql run
SELECT pid = pg_backend_pid() AS is_me, state, backend_xmin IS NOT NULL AS holds_snapshot
FROM pg_stat_activity WHERE backend_type IN ('client backend', 'standalone backend') ORDER BY xact_start;
SELECT count(*) AS prepared_xacts FROM pg_prepared_xacts;
SELECT count(*) AS replication_slots FROM pg_replication_slots;
```

Then: run a manual `VACUUM (VERBOSE)` on the worst tables (it reports "dead row versions cannot be removed yet,
oldest xmin: ..." if something still holds the horizon), raise the cost limit, and for wraparound emergencies
`VACUUM (FREEZE)` the oldest tables first (PG14+ adds a failsafe that skips index cleanup to finish faster).

## Exercise: prove an UPDATE moved the row

Snapshot `ctid` of account 5 into a temp table, update its balance to 500, then return one boolean column
`moved` that is true when the current ctid differs from the saved one.

```sql exercise id=ctid-moved
DROP TABLE IF EXISTS saved;
CREATE TEMP TABLE saved AS SELECT ctid::text AS c FROM accounts WHERE id = 5;
-- TODO: update account 5 and compare ctid::text with saved.c
SELECT true AS moved;
DROP TABLE saved;
```

```text expect id=ctid-moved
OK
OK
OK, 1 row affected
OK
moved
true
```

```sql solution id=ctid-moved
DROP TABLE IF EXISTS saved;
CREATE TEMP TABLE saved AS SELECT ctid::text AS c FROM accounts WHERE id = 5;
UPDATE accounts SET balance = 500 WHERE id = 5;
SELECT a.ctid::text <> s.c AS moved FROM accounts a, saved s WHERE a.id = 5;
DROP TABLE saved;
```

## Exercise: HOT or not?

Reset the table's counters with `pg_stat_reset_single_table_counters`, then update `balance` for ids 1-5 (not indexed) and `owner` for id 6 (indexed). After `pg_stat_force_next_flush()`,
return `n_tup_upd` and `n_tup_hot_upd` for `accounts`. Expect 6 updates of which 5 are HOT.

```sql exercise id=hot
SELECT pg_stat_reset_single_table_counters('accounts'::regclass);
-- TODO: two UPDATEs, flush stats, then query pg_stat_user_tables
SELECT 0 AS n_tup_upd, 0 AS n_tup_hot_upd;
```

```text expect id=hot
OK, 5 rows affected
OK, 1 row affected
pg_stat_reset_single_table_counters
pg_stat_force_next_flush
n_tup_upd	n_tup_hot_upd
6	5
```

```sql solution id=hot
SELECT pg_stat_reset_single_table_counters('accounts'::regclass);
UPDATE accounts SET balance = balance + 1 WHERE id BETWEEN 1 AND 5;
UPDATE accounts SET owner = 'changed' WHERE id = 6;
SELECT pg_stat_force_next_flush();
SELECT n_tup_upd, n_tup_hot_upd FROM pg_stat_user_tables WHERE relname = 'accounts';
```

## Exercise: when will autovacuum fire?

With default settings (threshold 50, scale factor 0.2), compute the dead-tuple trigger point for a table of
10,000,000 rows, and for the same table after setting scale factor 0.01 and threshold 1000.
Return integer columns `default_trigger` and `tuned_trigger`.

```sql exercise id=av-threshold
SELECT 0 AS default_trigger, 0 AS tuned_trigger;  -- TODO: threshold + scale_factor * reltuples
```

```text expect id=av-threshold
default_trigger	tuned_trigger
2000050	101000
```

```sql solution id=av-threshold
SELECT (50 + 0.2 * 10000000)::int AS default_trigger, (1000 + 0.01 * 10000000)::int AS tuned_trigger;
```

## Interview check

- **Explain MVCC in Postgres concretely.**
  > Each tuple carries xmin/xmax. UPDATE writes a new version and sets xmax on the old one; DELETE only sets xmax.
  > A snapshot (list of in-progress xids) decides which version each transaction sees, so readers and writers do not
  > block each other. The cost: dead tuples that VACUUM must remove, and xids that must be frozen.
- **What is a HOT update and how do you get more of them?**
  > An update that changes no indexed column and fits on the same page: no index entries are written and the dead
  > version can be pruned in-page. Get more by lowering fillfactor on update-heavy tables and not indexing frequently
  > updated columns. Monitor `n_tup_hot_upd / n_tup_upd`.
- **A 1 TB table is bloated by 60%. What do you do?**
  > Find why autovacuum fell behind (long transactions, slots, throttling, scale factor too high), fix that first,
  > tune per-table autovacuum, then reclaim space online with pg_repack (not VACUUM FULL, which locks the table for
  > the whole rewrite) and REINDEX CONCURRENTLY bloated indexes.
- **What is xid wraparound and how do you prevent an outage?**
  > 32-bit xids wrap after ~2 billion; unfrozen tuples would become invisible, so Postgres stops assigning xids near the
  > limit. Prevent with healthy autovacuum and freezing, monitor `age(datfrozenxid)`/`age(relfrozenxid)`, remove
  > horizon holders, and run `VACUUM (FREEZE)` on the oldest tables before the 200 M anti-wraparound vacuums pile up.
- **Dead tuples keep growing although autovacuum runs constantly. Why?**
  > Something holds back the xmin horizon: an idle-in-transaction session, a long report, an inactive replication slot,
  > a prepared transaction or hot_standby_feedback from a replica. VACUUM VERBOSE says "cannot be removed yet". Kill or fix
  > the holder; vacuum then catches up.
