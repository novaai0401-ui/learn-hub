---
title: WAL, checkpoints, durability and backups
description: How write-ahead logging makes commits durable, what checkpoints cost, the synchronous_commit trade-off, and pg_dump vs pg_basebackup vs point-in-time recovery.
minutes: 18
objectives:
  - Explain the WAL rule and how crash recovery replays from the last checkpoint
  - Tune checkpoints with max_wal_size, checkpoint_timeout and checkpoint_completion_target
  - Explain fsync, full_page_writes and synchronous_commit and their trade-offs
  - Choose between logical (pg_dump) and physical (pg_basebackup + WAL archive) backups and describe a PITR restore
---

## Explain it like I'm 10

Before Postgres changes data files, it writes a note of the change to a log on disk. If power fails, it replays the log and nothing committed is lost. Checkpoints flush data files so the log can be trimmed. Backups protect against bigger disasters.

Think of a diary you write in pen before rearranging your room. If you get interrupted, you read the diary and finish the job exactly. Now and then you tidy fully and tear out old diary pages (checkpoint).

Tiny example: you commit "Ana pays 10". The note hits the log on disk first. A crash a second later still keeps the payment. Point-in-time recovery lets you rebuild the database as it was at 10:59, just before a mistake at 11:00.

**Words to know**
- **WAL (write-ahead log)**: the log of changes written before data files.
- **Checkpoint**: a moment when all changed pages are written to data files.
- **Durability**: committed data survives crashes.
- **synchronous_commit**: whether a commit waits for the log to reach disk.
- **pg_dump**: a logical backup, as SQL or an archive.
- **pg_basebackup**: a physical copy of the data files.
- **PITR**: restoring to any chosen moment by replaying archived WAL.

## The write-ahead rule

```sql setup
CREATE TABLE payments (id int PRIMARY KEY, amount numeric NOT NULL);
INSERT INTO payments SELECT g, g FROM generate_series(1, 100) AS g;
```

**Before a changed data page may be written to disk, the WAL record describing the change must be on disk.**

A commit therefore only has to `fsync` the **sequential** WAL (in `pg_wal/`, 16 MB segment files), not the
randomly scattered data pages. Data pages are modified in `shared_buffers` and written later by the
background writer and checkpointer. After a crash, Postgres starts from the last **checkpoint** and **replays**
WAL (redo) to bring the pages up to date. The same WAL stream feeds replication and point-in-time recovery.

Every position in WAL is an **LSN** (log sequence number, e.g. `0/16B3748`), a byte offset:

```sql run
SELECT pg_current_wal_lsn() IS NOT NULL AS has_lsn, pg_walfile_name(pg_current_wal_lsn()) IS NOT NULL AS has_segment;
```

You can measure how much WAL a statement generates by diffing LSNs:

```sql run
DROP TABLE IF EXISTS lsn_mark;
CREATE TEMP TABLE lsn_mark AS SELECT pg_current_wal_lsn() AS lsn;
UPDATE payments SET amount = amount + 1;
SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), lsn) > 0 AS wrote_wal FROM lsn_mark;
DROP TABLE lsn_mark;
```

On a real server, `EXPLAIN (ANALYZE, WAL)` prints `WAL: records=100 fpi=1 bytes=9500` per node, and `pg_stat_wal`
shows totals (sample output):

```text
SELECT wal_records, wal_fpi, pg_size_pretty(wal_bytes) FROM pg_stat_wal;
 wal_records | wal_fpi | pg_size_pretty
-------------+---------+----------------
   912345678 | 4123456 | 512 GB
```

## Checkpoints

A checkpoint flushes **all** dirty buffers and records "redo starts here". Triggered by
`checkpoint_timeout` (default 5 min) or by WAL volume reaching `max_wal_size` (default 1 GB), or manually with `CHECKPOINT`.

The trade-off:

* **Frequent checkpoints**: short crash recovery, but more I/O, and more **full-page images**: with
  `full_page_writes = on` (default; protects against torn 8 kB pages on 4 kB-sector disks) the **first** change to
  each page after a checkpoint logs the whole page. WAL volume explodes when checkpoints are close together.
* **Rare checkpoints**: less WAL and I/O, longer recovery.

Production tuning: raise `max_wal_size` (8-32 GB) so checkpoints are **timed, not requested**; set
`checkpoint_timeout` to 10-15 min; keep `checkpoint_completion_target = 0.9` to spread writes. Warning sign
in the log: `checkpoints are occurring too frequently`; in `pg_stat_checkpointer` (PG17+, earlier `pg_stat_bgwriter`)
`num_requested` much larger than `num_timed`.

```sql run
CHECKPOINT;
SELECT name, setting, unit FROM pg_settings
WHERE name IN ('checkpoint_timeout', 'max_wal_size', 'checkpoint_completion_target', 'full_page_writes')
ORDER BY name;
```

## Durability knobs

| Setting | What it does | Turning it down |
|---|---|---|
| `fsync` | Actually force WAL/data to disk | **Never off in production**: a crash can corrupt the cluster (it is off in this in-browser engine) |
| `full_page_writes` | Log full page images after each checkpoint | Off only on filesystems that guarantee atomic 8 kB writes (e.g. ZFS) |
| `synchronous_commit` | When COMMIT returns | `off`: commit returns before the WAL flush. A crash can **lose the last ~3 x wal_writer_delay (about 600 ms)** of commits, but **never corrupts** data. Safe per transaction for low-value writes |
| `wal_level` | `minimal` / `replica` (default) / `logical` | `logical` is needed for logical replication and CDC |

`synchronous_commit` also controls replication waits: `remote_write`, `on` (standby flushed),
`remote_apply` (standby applied, read-your-writes on replicas). It can be set per transaction:

```sql run
BEGIN;
SET LOCAL synchronous_commit = off;   -- e.g. clickstream insert: speed over the last few ms of durability
INSERT INTO payments VALUES (1001, 9.99);
SHOW synchronous_commit;
COMMIT;
SHOW synchronous_commit;
DELETE FROM payments WHERE id = 1001;
```

Related: **unlogged tables** (`CREATE UNLOGGED TABLE`) write no WAL at all: fast, but truncated after a crash and
not replicated. Good for staging/ETL scratch tables, never for source-of-truth data.

## Backups: logical vs physical

| | `pg_dump` / `pg_dumpall` (logical) | `pg_basebackup` + WAL archive (physical) |
|---|---|---|
| Output | SQL or custom/directory format (`-Fc`, `-Fd -j 8`) | Byte copy of the whole cluster's data directory |
| Scope | One database, or selected tables/schemas; `pg_dumpall` for roles/tablespaces | Entire cluster only |
| Consistency | One snapshot (REPEATABLE READ), runs online | Consistent once WAL up to the backup end is replayed |
| Restore speed | Slow on big DBs: rebuilds indexes, re-checks constraints | Fast: copy files and replay WAL |
| Cross-version | Yes: the standard way to move across major versions or platforms | No: same major version and architecture |
| Point-in-time recovery | No: only the moment of the dump | **Yes**, with continuous WAL archiving |

```text
# Logical: one DB, parallel custom format, then selective restore
pg_dump -Fd -j 8 -f /backups/shop_2026-10-25 shop
pg_restore -d shop_restore -j 8 --table=orders /backups/shop_2026-10-25

# Physical base backup, streaming the WAL needed to make it consistent
pg_basebackup -h primary -U replicator -D /backups/base_2026-10-25 -Ft -z -X stream -P
```

Production practice is a tool such as **pgBackRest**, **Barman** or **WAL-G**: scheduled full plus
incremental/differential base backups (PG17 also has native `pg_basebackup --incremental`),
continuous WAL archiving to object storage, retention, checksums, and **regular restore tests**. A backup you
have not restored is a hope, not a backup. Replicas are not backups: a `DROP TABLE` replicates instantly.

## Point-in-time recovery (PITR)

Setup on the primary:

```text
# postgresql.conf
wal_level = replica
archive_mode = on
archive_command = 'pgbackrest --stanza=main archive-push %p'   # or test ! -f /archive/%f && cp %p /archive/%f
```

Restore flow after "someone ran `DELETE FROM orders` at 14:03":

1. Stop the broken server (or restore to a new host). Restore the latest **base backup taken before 14:03**.
2. Configure recovery:
   ```text
   restore_command = 'cp /archive/%f %p'
   recovery_target_time = '2026-10-25 14:02:00+00'
   recovery_target_action = 'promote'      # or 'pause' to inspect first
   ```
3. Create an empty `recovery.signal` file in the data directory (PG12+; previously `recovery.conf`) and start.
4. Postgres replays archived WAL up to the target and promotes on a **new timeline**.
5. Verify, then either switch the app over or copy the lost rows back into production.

RPO is bounded by how often WAL segments reach the archive (`archive_timeout`, or stream WAL with
`pg_receivewal`); RTO by base backup size plus the amount of WAL to replay, so take base backups often enough.

## Exercise: per-transaction synchronous_commit

Inside one transaction set `synchronous_commit` to `off` **only for that transaction**, insert payment
`(500, 5)` and show the setting. After COMMIT, show it again (it must be back to `on`).

```sql exercise id=sync-local
BEGIN;
-- TODO: SET LOCAL synchronous_commit = off; then the INSERT
SHOW synchronous_commit;
COMMIT;
SHOW synchronous_commit;
```

```text expect id=sync-local
OK
OK
OK, 1 row affected
OK
synchronous_commit
off
synchronous_commit
on
```

```sql solution id=sync-local
BEGIN;
SET LOCAL synchronous_commit = off;
INSERT INTO payments VALUES (500, 5);
SHOW synchronous_commit;
COMMIT;
SHOW synchronous_commit;
```

## Exercise: does a bigger write produce more WAL?

Record the LSN, update **one** payment, record the LSN again, then update **all** payments and record it once
more. Return one boolean `bulk_bigger` that is true when the second update generated more WAL than the first.
Use a temp table `marks(step int, lsn pg_lsn)`.

```sql exercise id=wal-volume
DROP TABLE IF EXISTS marks;
CREATE TEMP TABLE marks (step int, lsn pg_lsn);
INSERT INTO marks VALUES (0, pg_current_wal_lsn());
-- TODO: update id 1, mark step 1, update all rows, mark step 2, compare the two diffs
SELECT true AS bulk_bigger;
```

```text expect id=wal-volume
OK
OK
OK, 1 row affected
OK, 1 row affected
OK, 1 row affected
OK, 100 rows affected
OK, 1 row affected
bulk_bigger
true
```

```sql solution id=wal-volume
DROP TABLE IF EXISTS marks;
CREATE TEMP TABLE marks (step int, lsn pg_lsn);
INSERT INTO marks VALUES (0, pg_current_wal_lsn());
UPDATE payments SET amount = amount + 1 WHERE id = 1;
INSERT INTO marks VALUES (1, pg_current_wal_lsn());
UPDATE payments SET amount = amount + 1;
INSERT INTO marks VALUES (2, pg_current_wal_lsn());
SELECT pg_wal_lsn_diff(m2.lsn, m1.lsn) > pg_wal_lsn_diff(m1.lsn, m0.lsn) AS bulk_bigger
FROM marks m0, marks m1, marks m2
WHERE m0.step = 0 AND m1.step = 1 AND m2.step = 2;
```

## Interview check

- **What is WAL and why does it make Postgres both fast and durable?**
  > Every change is first described in a sequential log that is fsynced at commit; data pages are written lazily.
  > Sequential flushes are cheap, and after a crash redo replays WAL from the last checkpoint. WAL also drives
  > replication and PITR.
- **What does a checkpoint do and what happens if they are too frequent?**
  > It writes all dirty buffers and marks the redo start point. Too frequent means heavy I/O and many full-page images,
  > so WAL volume and replication traffic jump. Raise max_wal_size so checkpoints are timed, and spread them with
  > checkpoint_completion_target 0.9.
- **synchronous_commit = off vs fsync = off?**
  > synchronous_commit off risks losing the last fraction of a second of acknowledged commits after a crash but keeps the
  > database consistent; it can be set per transaction. fsync off can leave the cluster corrupted after a power loss and
  > is never acceptable for real data.
- **pg_dump or pg_basebackup?**
  > pg_dump is logical, per database, portable across versions, slow to restore and has no PITR. pg_basebackup is a
  > physical cluster copy, fast to restore, same major version only, and with WAL archiving enables PITR. Large production
  > systems use physical backups via pgBackRest/WAL-G plus occasional logical dumps.
- **Walk me through recovering from an accidental DELETE an hour ago.**
  > Restore the last base backup before the incident to a separate host, set restore_command and recovery_target_time a
  > minute before the DELETE, touch recovery.signal, start with recovery_target_action pause, verify the rows, then copy
  > them back (or promote and fail over). RPO depends on WAL archiving lag, RTO on base backup age.
