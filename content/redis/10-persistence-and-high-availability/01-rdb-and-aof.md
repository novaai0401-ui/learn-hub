---
title: Persistence with RDB and AOF
description: Point-in-time snapshots vs an append-only command log, fsync policies, rewrites and how to choose.
minutes: 13
objectives:
  - Explain how RDB snapshots use fork and copy-on-write
  - Compare AOF fsync policies and their data-loss windows
  - Describe AOF rewrite and the hybrid RDB+AOF format
---

## Explain it like I'm 10

Redis keeps data in memory, so a restart would lose it unless Redis saves to disk. It has two ways: snapshots of everything now and then, and a log of every change.

Think of a whiteboard you do not want to lose. RDB is taking a photo of the whole board every so often; quick to restore, but anything written after the last photo is lost. AOF is writing every change in a notebook as it happens; you can rebuild almost everything, but the notebook gets long, so you sometimes rewrite it short.

Tiny example: photos every 5 minutes mean a crash at minute 4 loses up to 4 minutes. AOF with fsync every second loses at most about 1 second.

**Words to know**
- **Persistence**: saving data so it survives restarts.
- **RDB**: a point-in-time snapshot file of all data.
- **AOF (append-only file)**: a log of write commands.
- **fsync**: forcing data from memory onto the disk.
- **appendfsync always / everysec / no**: fsync on every write, once a second, or let the system decide.
- **AOF rewrite**: compacting the log to the shortest commands that rebuild the data.
- **Fork**: copying the Redis process to save in the background.

## RDB snapshots

`SAVE` (blocking) or `BGSAVE`: Redis `fork()`s; the child writes the whole dataset to `dump.rdb` while
the parent keeps serving. Pages the parent modifies are copied (copy-on-write), so memory can spike up to
2x under heavy writes.

```text
save 3600 1 300 100 60 10000   # snapshot if >=1 change in 1h, >=100 in 5m, >=10000 in 1m
```

* Compact, fast to load, great for backups and replica sync.
* You lose everything since the last snapshot (minutes).
* Fork latency grows with memory size (page tables); watch `latest_fork_usec`.

## AOF (append-only file)

Every write command is appended to a log and replayed on start.

| `appendfsync` | Behaviour | Loss on power failure |
|---|---|---|
| `always` | fsync each write | ~none, slowest |
| `everysec` (default) | background fsync once per second | up to ~1 s |
| `no` | OS decides (~30 s) | up to tens of seconds |

**Rewrite**: the log grows with every increment, so `BGREWRITEAOF` forks and writes the minimal commands
to rebuild the current state. A thousand `INCR counter` become one `SET counter 1000`. Since Redis 7
AOF is a **multi-part** set (base file + incremental files + manifest), and the base is an RDB by default
(`aof-use-rdb-preamble yes`) — the hybrid format loads fast and loses little.

```redis run
INCR page:views
INCR page:views
INCR page:views
INCRBY page:views 7
GET page:views
```

An AOF would hold four write commands here; after a rewrite, one `SET page:views 10`.

## Choosing

| Use case | Setting |
|---|---|
| Pure cache, rebuildable | persistence off, or RDB for faster warm restart |
| Sessions, queues, counters you care about | AOF everysec (+ RDB for backups) |
| Must not lose an acknowledged write | Redis alone is not enough: `appendfsync always` plus `WAIT` on replicas, or a database |

`WAIT numreplicas timeout` blocks until that many replicas acknowledged previous writes — it reduces
but does not eliminate loss, because replication is still asynchronous.

## Exercise: what a rewrite keeps

Simulate the commands an AOF would log for a cart: add `sku1` qty 1, increment it by 2, add `sku2` qty 5,
then remove `sku2`. Show the final hash — the only state a rewrite needs to keep.

```redis exercise id=aof-rewrite
# TODO: HSET, HINCRBY, HSET, HDEL, HGETALL
```

```text expect id=aof-rewrite
(integer) 1
(integer) 3
(integer) 1
(integer) 1
1) "sku1"
2) "3"
```

```redis solution id=aof-rewrite
HSET cart:9 sku1 1
HINCRBY cart:9 sku1 2
HSET cart:9 sku2 5
HDEL cart:9 sku2
HGETALL cart:9
```

## Interview check

- **RDB vs AOF?**
  > RDB: periodic compact snapshots via fork; fast restarts, minutes of loss. AOF: logs each write, ~1 s loss with everysec, bigger files and slower replay mitigated by rewrites. Production usually enables both (hybrid AOF with RDB preamble).
- **Why can BGSAVE cause latency or memory spikes?**
  > `fork()` copies page tables (slow on large heaps), and copy-on-write duplicates every page modified during the snapshot — up to double memory on write-heavy workloads. Disable transparent huge pages.
- **What does AOF rewrite do?**
  > Builds a minimal log for the current dataset in a child process, then atomically switches to it, so the file stops growing without bound.
- **Can Redis guarantee no data loss?**
  > Not by itself: even with appendfsync always, asynchronous replication can lose writes on failover. Use WAIT to narrow the window or keep the source of truth in a database.
