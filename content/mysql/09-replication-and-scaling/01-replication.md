---
title: Replication and the binlog
description: How a replica applies the primary's binlog, statement vs row vs mixed format, GTIDs, semi-sync and Group Replication, and replica lag.
minutes: 13
objectives:
  - Trace an event from the primary's binlog to the replica's relay log and applier
  - Compare binlog formats and replication modes
  - Explain read-your-writes problems caused by replica lag
---

## The pipeline

```
primary:  commit -> binlog (two-phase commit with redo log)
                       |  binlog dump thread
replica:  I/O (receiver) thread -> relay log -> SQL (applier) threads -> data
```

* **Asynchronous** (default): the primary commits without waiting. A primary crash can lose
  transactions the replica never received.
* **Semi-synchronous**: commit waits until at least one replica has *received* (written to
  relay log) the event (`AFTER_SYNC`, lossless). Adds one network round trip.
* **Group Replication / InnoDB Cluster**: Paxos-based group; a transaction commits when a
  majority certifies it. Single-primary mode by default, automatic failover; MySQL Router
  routes clients.
* **Multi-threaded applier** (`replica_parallel_workers`, `WRITESET` dependency tracking)
  reduces lag from a single-threaded replay.

## Binlog formats

| Format | Logs | Pros | Cons |
|---|---|---|---|
| STATEMENT | the SQL text | small | non-deterministic functions (`UUID()`, `NOW()` is handled, `LIMIT` without ORDER BY) can diverge |
| **ROW** (8.0 default) | before/after row images | deterministic, enables CDC (Debezium) | large for bulk updates (`binlog_row_image=MINIMAL` helps) |
| MIXED | statement, switching to row when unsafe | compromise | harder to reason about |

**GTIDs** (`server_uuid:transaction_number`) identify every transaction globally, so a replica
can auto-position on a new primary after failover instead of tracking file/offset coordinates.

```sql
SHOW BINARY LOG STATUS;              -- 8.2+ (was SHOW MASTER STATUS)
CHANGE REPLICATION SOURCE TO SOURCE_HOST='db1', SOURCE_AUTO_POSITION=1;  -- 8.0.23+
START REPLICA;                       -- 8.0.22+ (was START SLAVE)
SHOW REPLICA STATUS\G                -- 8.0.22+; Seconds_Behind_Source, Last_SQL_Error
```

> **MySQL dialect note.** None of this exists in SQLite. The rename happened in steps:
> `START/STOP REPLICA` and `SHOW REPLICA STATUS` arrived in 8.0.22, `CHANGE REPLICATION SOURCE TO`
> in 8.0.23, and `SHOW BINARY LOG STATUS` in 8.2. The old MASTER/SLAVE spellings were deprecated
> as each replacement arrived and are removed in 8.4 LTS. `Seconds_Behind_Source` is a rough metric; tools like
> pt-heartbeat write a timestamp on the primary and compare on the replica, which the cell below
> imitates.

## Topologies: active-passive, active-active, Group Replication

| Topology | How it works | Main risk |
|---|---|---|
| Source + async replicas (active-passive) | one writer, replicas for reads/failover | lag; data loss on failover without semi-sync |
| Master-master (two writable sources) | each replicates from the other | write conflicts, no conflict detection; needs `auto_increment_increment=2` / `auto_increment_offset=1,2` |
| Group Replication, single-primary | Paxos-based group, majority certifies each commit | losing quorum (majority) blocks writes |
| Group Replication, multi-primary | every member writable, conflicts rejected at certification | more rollbacks, FK/DDL restrictions |
| InnoDB Cluster / ClusterSet | GR + MySQL Router + Shell; ClusterSet links clusters with async replication | operational complexity |

**Why active-passive wins in practice.** Master-master gives you no real write scaling (every row is
still written on both), and two writers updating the same row silently diverge. Most teams keep both
sides replicating but send writes to only one (`super_read_only=ON` on the other).

**Group Replication across data centres.** Every commit waits for a majority round trip, so a GR
group stretched over a WAN pays cross-DC latency on every write, and a network partition leaves the
minority side unable to write (which is the point: no split brain). The usual design is one GR
cluster per DC, linked with asynchronous replication (InnoDB ClusterSet), accepting a small RPO on
DC failover.

**Failover tooling.** Orchestrator (async topologies) or the GR/InnoDB Cluster built-in election
picks the new primary; ProxySQL or MySQL Router moves traffic. **Fencing** matters: the old primary
must be made read-only or cut off, or two primaries take writes (split brain).

## Measuring lag with a heartbeat

```sql setup
CREATE TABLE heartbeat (server TEXT PRIMARY KEY, ts TEXT NOT NULL);
INSERT INTO heartbeat VALUES
  ('primary',  '2024-06-01 12:00:30'),
  ('replica1', '2024-06-01 12:00:29'),
  ('replica2', '2024-06-01 11:58:30');
```

```sql run
SELECT r.server,
       CAST(ROUND((julianday(p.ts) - julianday(r.ts)) * 86400) AS INTEGER) AS lag_seconds
FROM heartbeat r
JOIN heartbeat p ON p.server = 'primary'
WHERE r.server <> 'primary'
ORDER BY r.server;
```

## Replica lag in the application

A user updates a profile (primary), then reloads (replica) and sees the old value. Fixes:
read-your-writes routing (send that user's reads to the primary for a few seconds), wait for
the GTID (`WAIT_FOR_EXECUTED_GTID_SET`), or use synchronous Group Replication with
`group_replication_consistency=AFTER`.

## Exercise: healthy replicas

Using the heartbeat table, return the `server` names of replicas whose lag is at most 5
seconds. Order by server.

```sql exercise id=healthy
SELECT server FROM heartbeat
WHERE server <> 'primary'
ORDER BY server;
```

```text expect id=healthy
server
replica1
```

```sql solution id=healthy
SELECT r.server
FROM heartbeat r JOIN heartbeat p ON p.server = 'primary'
WHERE r.server <> 'primary'
  AND (julianday(p.ts) - julianday(r.ts)) * 86400 <= 5
ORDER BY r.server;
```

## Interview check

- **Statement vs row-based replication?**
  > Statement logs SQL (compact, but unsafe for non-deterministic statements); row logs changed row images (deterministic, needed for CDC, larger). Row is the 8.0 default.
- **What does semi-sync guarantee?**
  > A committed transaction has been received by at least one replica's relay log, so a primary crash does not lose it (with AFTER_SYNC). It does not guarantee the replica applied it.
- **What is a GTID and why does it matter for failover?**
  > A globally unique transaction id; replicas know exactly which transactions they have, so they can re-point to a new primary with auto-positioning.
- **Why do replicas lag?**
  > Single-threaded or dependency-limited apply, large transactions, long DDL, under-provisioned replicas, or heavy reads on the replica. Mitigate with parallel workers, smaller transactions and online DDL tools.
- **How do you avoid stale reads after a write?**
  > Route the session to the primary briefly, wait for the write's GTID on the replica, or use consistent group replication.
