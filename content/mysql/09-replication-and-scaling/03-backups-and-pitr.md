---
title: Backups and point-in-time recovery
description: Logical vs physical backups, mysqldump --single-transaction, MySQL Shell dumps, XtraBackup, binlog-based point-in-time recovery, durability settings, RPO/RTO and restore testing.
minutes: 14
objectives:
  - Choose between logical and physical backups
  - Walk through a point-in-time recovery with mysqlbinlog
  - Explain sync_binlog and innodb_flush_log_at_trx_commit trade-offs
---

## Explain it like I'm 10

Backups let you get data back after a mistake or disaster. A logical backup saves SQL statements that recreate the data; a physical backup copies the actual data files, which is faster for big databases. Combining a backup with the binary log lets you restore to any moment, such as just before someone dropped a table. A backup only counts if you have tested restoring it.

Think of saving a video game. A full save is your backup. The log of every move since then lets you replay to the exact second before you fell off the cliff.

Example: a nightly backup at 01:00 and a bad DELETE at 14:32. Restore the backup, then replay the binlog up to 14:31:59.

**Words to know**
- **Logical backup**: SQL statements, from tools like mysqldump or MySQL Shell.
- **Physical backup**: a copy of data files, from tools like XtraBackup.
- **--single-transaction**: makes mysqldump take a consistent InnoDB snapshot without locking.
- **PITR (point-in-time recovery)**: restoring a backup plus binlogs to a chosen moment.
- **RPO / RTO**: how much data you may lose / how long recovery may take.
- **Durability settings**: options like innodb_flush_log_at_trx_commit and sync_binlog.

## Logical vs physical

| Tool | Type | Notes |
|---|---|---|
| `mysqldump --single-transaction` | logical (SQL text) | consistent InnoDB snapshot without locking writes; slow restore (re-inserts and rebuilds indexes) |
| MySQL Shell `util.dumpInstance()` / `loadDump()` | logical, parallel, chunked | the modern replacement for mysqlpump; much faster dump and load |
| `mysqlpump` | logical, parallel | **deprecated in 8.0.34, removed in 8.4**: do not choose it for new work |
| Percona XtraBackup / MySQL Enterprise Backup | physical (copies data files + redo) | hot, fast restore of large data, incremental backups |
| Volume / cloud snapshots (EBS, LVM) | physical | fast; must be crash-consistent (InnoDB recovers like after a crash) |
| A delayed replica (`SOURCE_DELAY=3600`) | not a backup, a safety net | lets you stop before a bad `DROP` replicates |

A replica is **not** a backup: a `DROP TABLE` or bad `UPDATE` replicates within milliseconds.

```
mysqldump --single-transaction --routines --triggers --events \
          --source-data=2 --set-gtid-purged=ON shop > shop-full.sql
xtrabackup --backup --target-dir=/backups/full && xtrabackup --prepare --target-dir=/backups/full
```

`--single-transaction` opens a REPEATABLE READ snapshot, so InnoDB tables are consistent while writes
continue. It does not protect MyISAM tables, and a concurrent DDL can break the dump.
`--source-data=2` (8.0.26+, was `--master-data`) records the binlog coordinates as a comment: the
starting point for PITR.

## Point-in-time recovery (PITR)

Binlogs record every committed change after the backup. To undo a mistake at 14:03:
1. Find the bad event: `mysqlbinlog --base64-output=decode-rows -v binlog.000042 | less`.
2. Restore the last full backup onto a new server.
3. Replay binlogs from the backup's position up to **just before** the bad event:

```
mysqlbinlog --start-position=157 --stop-position=98213 binlog.000041 binlog.000042 | mysql
# or by time / GTID
mysqlbinlog --stop-datetime="2024-06-01 14:02:59" ...
mysqlbinlog --exclude-gtids='3E11FA47-...:5021' ...
```

4. Verify, then switch the application over (or copy the lost table back).

> **MySQL dialect note.** Binlogs, `mysqlbinlog` and `SOURCE_DELAY` are MySQL server features with no
> SQLite equivalent. Below, a `binlog` table stands in for the log so you can reason about what a
> replay up to a stop position produces.

```sql setup
CREATE TABLE backup_accounts (id INTEGER PRIMARY KEY, balance INTEGER);
INSERT INTO backup_accounts VALUES (1, 100), (2, 50), (3, 75);
CREATE TABLE binlog (pos INTEGER PRIMARY KEY, ts VARCHAR(19), account_id INTEGER, delta INTEGER, stmt VARCHAR(60));
INSERT INTO binlog VALUES
  (200, '2024-06-01 13:10:00', 1, -30, 'UPDATE accounts SET balance=balance-30 WHERE id=1'),
  (310, '2024-06-01 13:40:00', 2, 20, 'UPDATE accounts SET balance=balance+20 WHERE id=2'),
  (420, '2024-06-01 14:03:10', NULL, NULL, 'DELETE FROM accounts'),
  (530, '2024-06-01 14:20:00', 3, 5, 'UPDATE accounts SET balance=balance+5 WHERE id=3');
```

Replaying every event before the bad `DELETE` (position 420) on top of the backup:

```sql run
SELECT b.id,
       b.balance + COALESCE(SUM(l.delta), 0) AS balance_after_replay
FROM backup_accounts b
LEFT JOIN binlog l ON l.account_id = b.id AND l.pos < 420
GROUP BY b.id, b.balance
ORDER BY b.id;
```

Event 530 happened **after** the mistake. Stopping at 420 loses it; the usual fix is to skip only the
bad event (`--exclude-gtids`, or two replays: up to 420, then from 530), and it is why PITR needs
someone who reads the binlog carefully.

## Durability settings that decide what a backup can recover

| Setting | Safe value | Relaxed value and risk |
|---|---|---|
| `innodb_flush_log_at_trx_commit` | `1`: redo fsync at every commit | `2`: OS crash loses about 1 s; `0`: even a mysqld crash loses about 1 s |
| `sync_binlog` | `1`: binlog fsync at every commit | `0` or `N`: binlog can miss committed transactions, replicas and PITR diverge |
| `innodb_redo_log_capacity` (8.0.30+) | big enough for 1 h of writes | too small forces aggressive checkpoints and write stalls |
| `innodb_buffer_pool_size` / `_instances` | about 50-75% of RAM on a dedicated host; several instances on large pools reduce mutex contention | too large swaps |

The "double 1" (`1` / `1`) is the default and right for a primary. Relaxed values are sometimes used on
replicas that can be rebuilt, or during a bulk load.

## RPO, RTO and testing

* **RPO** (how much data you may lose) is set by binlog shipping: copy binlogs off the host continuously
  (`mysqlbinlog --read-from-remote-server --raw --stop-never`) and RPO is seconds.
* **RTO** (how long recovery takes) is set by restore speed: physical restores of 1 TB take far less
  time than replaying a 1 TB SQL dump.
* **Test restores** on a schedule, automatically, and time them. An untested backup is a hope.
* Encrypt backups, keep copies in another region and account, and keep binlogs at least as long as the
  oldest backup you might restore (`binlog_expire_logs_seconds`).

## Exercise: find the stop position

The PITR stop position is the position of the first destructive event (here, the first `DELETE` or
`DROP` statement). Return it as one column `stop_position`.

```sql exercise id=stop-pos
-- TODO: the earliest destructive statement in the binlog
SELECT 0 AS stop_position;
```

```text expect id=stop-pos
stop_position
420
```

```sql solution id=stop-pos
SELECT MIN(pos) AS stop_position
FROM binlog
WHERE stmt LIKE 'DELETE%' OR stmt LIKE 'DROP%';
```

## Exercise: balances after the full recovery

Recover correctly: replay every event except the bad one at 420 (so event 530 is kept). Return
`id, balance` ordered by id.

```sql exercise id=skip-bad
-- TODO: backup + all non-destructive events
SELECT id, balance FROM backup_accounts ORDER BY id;
```

```text expect id=skip-bad
id	balance
1	70
2	70
3	80
```

```sql solution id=skip-bad
SELECT b.id, b.balance + COALESCE(SUM(l.delta), 0) AS balance
FROM backup_accounts b
LEFT JOIN binlog l ON l.account_id = b.id AND l.pos <> 420
GROUP BY b.id, b.balance
ORDER BY b.id;
```

## Interview check

- **How would you back up a 2 TB MySQL database?**
  > Physical backups (XtraBackup or MEB, or consistent snapshots) taken from a replica, incrementals between fulls, plus continuous binlog shipping for PITR. Logical dumps are too slow to restore at that size; use MySQL Shell dump for logical copies if needed.
- **Walk me through point-in-time recovery.**
  > Restore the last full backup to a new server, find the bad event in the binlog with mysqlbinlog, then replay binlogs from the backup's recorded position up to just before it (stop position, stop datetime, or exclude that GTID), verify, and cut over or copy the data back.
- **What does --single-transaction do and what does it not cover?**
  > It dumps from one consistent REPEATABLE READ snapshot, so InnoDB data is consistent without blocking writes. It does not make MyISAM tables consistent and concurrent DDL can break it.
- **Is a replica a backup?**
  > No. Mistakes replicate immediately. A delayed replica helps you catch them, but you still need real backups and binlogs.
- **What do innodb_flush_log_at_trx_commit=1 and sync_binlog=1 buy you?**
  > Every committed transaction is durable in the redo log and the binlog after a crash, so the server, its replicas and PITR agree. Relaxing them trades up to about a second of commits for throughput.
