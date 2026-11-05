---
title: Replication, failover, CDC and sharding
description: Streaming vs logical replication, sync vs async, replication slots, lag, failover with Patroni, split-brain, CDC with Debezium, and how Postgres scales out with Citus or FDWs.
minutes: 18
objectives:
  - Configure streaming replication and explain hot standby, sync vs async and replication slots
  - Measure and explain replication lag
  - Use logical replication (publications and subscriptions) for upgrades and CDC
  - Describe automated failover, fencing and split-brain prevention
  - Compare sharding options (Citus, application-level sharding, postgres_fdw)
---

## Explain it like I'm 10

Replication keeps copies of a database on other servers, for safety and to share reading work. Failover means switching to a copy when the main one dies. Sharding splits data across many servers when one is not enough.

Think of a class with one teacher writing notes on the board and helpers copying them into their own notebooks. If the teacher falls ill, a helper with the latest notes takes over. Split-brain is when two people both think they are the teacher and write different things.

Tiny example: the primary sends its log to a replica, which is 2 MB behind (lag). Logical replication can send only the orders table to a reporting server.

**Words to know**
- **Primary / replica**: the server taking writes, and a copy following it.
- **Streaming (physical) replication**: copies the WAL byte for byte.
- **Logical replication**: copies row changes for chosen tables.
- **Sync vs async**: wait for the replica to confirm, or not.
- **Replication slot**: makes the primary keep WAL until a replica has used it.
- **Lag**: how far behind a replica is.
- **Patroni**: a tool that manages automatic failover.
- **CDC**: change data capture, streaming changes to other systems, for example with Debezium.
- **Sharding / Citus / FDW**: splitting data across servers, or querying remote tables.

## Physical (streaming) replication

```sql setup
CREATE TABLE orders (id int PRIMARY KEY, customer_id int NOT NULL, total numeric NOT NULL);
CREATE TABLE customers (id int PRIMARY KEY, name text NOT NULL);
INSERT INTO customers VALUES (1, 'Ada'), (2, 'Linus');
INSERT INTO orders VALUES (1, 1, 10), (2, 2, 20);
DROP PUBLICATION IF EXISTS cdc_pub;
DROP PUBLICATION IF EXISTS all_pub;
```

A standby receives the primary's **WAL byte stream** (walsender -> walreceiver) and replays it. The result is
a block-for-block copy of the **whole cluster**: all databases, same major version, read-only.

```text
# primary: postgresql.conf
wal_level = replica
max_wal_senders = 10
# primary: pg_hba.conf
host  replication  replicator  10.0.0.0/24  scram-sha-256

# standby: clone and auto-configure (writes primary_conninfo and standby.signal)
pg_basebackup -h primary -U replicator -D /var/lib/postgresql/data -R -X stream -C -S standby1
```

* **Hot standby** (`hot_standby = on`, default): the standby serves read-only queries while replaying.
  A long query on the standby can conflict with replay of a vacuum cleanup; Postgres either delays replay
  (`max_standby_streaming_delay`) or cancels the query. `hot_standby_feedback = on` avoids cancellations but makes
  the primary keep dead rows (bloat).
* **Replication slots** make the primary retain WAL until the standby confirms it. Without a slot, a lagging standby
  can fall off (`requested WAL segment has already been removed`). With a slot, an **abandoned** standby makes `pg_wal`
  grow until the disk fills: cap with `max_slot_wal_keep_size` and alert on inactive slots.

### Sync vs async

| Mode | Commit waits for | Data loss on primary crash | Cost |
|---|---|---|---|
| async (default) | local WAL flush only | up to the replication lag | none |
| `synchronous_commit = remote_write` | standby received and wrote (not fsynced) | only if both fail at once | 1 network RTT |
| `on` with `synchronous_standby_names` | standby **flushed** WAL | zero (RPO 0) | RTT + standby fsync |
| `remote_apply` | standby **applied** it | zero, and reads on standby see the commit | slowest |

`synchronous_standby_names = 'ANY 1 (s1, s2, s3)'` (quorum) avoids blocking all writes when a single standby dies.
With exactly one sync standby and no quorum, losing it **stops every commit** on the primary.

### Monitoring lag

```text
-- on the primary (sample output)
SELECT application_name, state, sync_state,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn)) AS replay_lag_bytes,
       replay_lag
FROM pg_stat_replication;
 application_name |   state   | sync_state | replay_lag_bytes |   replay_lag
------------------+-----------+------------+------------------+-----------------
 standby1         | streaming | sync       | 0 bytes          | 00:00:00.000412
 standby2         | streaming | async      | 48 MB            | 00:00:03.812
-- on a standby
SELECT now() - pg_last_xact_replay_timestamp() AS lag;
```

Common lag causes: network bandwidth, a standby with slow disks, long queries on the standby blocking replay,
huge write bursts (bulk loads, index builds) and full-page-image spikes after checkpoints. **Read-your-writes**:
an app that writes to the primary and immediately reads from an async replica can miss its own write; route
that read to the primary, or use `remote_apply`, or wait until the replica's LSN passes the commit LSN.

This in-browser engine is a single node, so the replication views are simply empty:

```sql run
SELECT pg_is_in_recovery() AS is_standby;
SELECT count(*) AS replicas FROM pg_stat_replication;
SELECT count(*) AS slots FROM pg_replication_slots;
```

## Logical replication

Logical replication decodes WAL into **row changes** (INSERT/UPDATE/DELETE per table) and applies them on a
subscriber, which is a normal writable database. Needs `wal_level = logical`.

```sql run
CREATE PUBLICATION cdc_pub FOR TABLE orders, customers;
SELECT pubname, tablename FROM pg_publication_tables ORDER BY pubname, tablename;
DROP PUBLICATION cdc_pub;
```

```text
-- on the subscriber (tables must already exist there)
CREATE SUBSCRIPTION orders_sub
  CONNECTION 'host=primary dbname=shop user=replicator'
  PUBLICATION cdc_pub;      -- copies existing rows, then streams changes via a logical slot
```

| | Streaming (physical) | Logical |
|---|---|---|
| Granularity | whole cluster | chosen tables (PG15+: row filters and column lists) |
| Versions | same major | across major versions: the classic **near-zero-downtime upgrade** |
| Subscriber | read-only | writable, can have extra indexes and tables |
| Not replicated | nothing | DDL, sequences (PG19 adds `FOR ALL SEQUENCES` and `REFRESH SEQUENCES`; up to 18, copy them at cutover), large objects |
| Needs | nothing on tables | a primary key or `REPLICA IDENTITY` for UPDATE/DELETE |

**CDC**: Debezium (via Kafka Connect) creates a logical slot with the `pgoutput` plugin and publishes every row change
to Kafka topics. Gotchas: a stopped connector holds its slot and `pg_wal` grows; slots historically did not survive
failover (PG17 adds failover slots synchronized to standbys); use the **outbox pattern** for reliable domain events.

## Failover and split-brain

Postgres itself only provides `pg_promote()` / `pg_ctl promote`. Automated HA is done by **Patroni** (most common;
uses etcd/Consul/Kubernetes as the distributed lock), repmgr, or the operators **CloudNativePG** / Crunchy PGO on Kubernetes.

Patroni flow: the leader keeps renewing a key with a TTL in the DCS. If it stops (crash, network partition), a
healthy replica with the least lag acquires the key, promotes itself, and the others follow it. The old primary,
if alive but partitioned, **demotes itself** when it cannot renew the leader key.

**Split-brain** (two writable primaries) is prevented by: a consensus store (never decide leadership by "I can't see
the other node"), fencing/STONITH of the old primary, a watchdog that reboots a node that lost the lock, and routing
clients through the leader only (HAProxy health checks on Patroni's REST API, or a Kubernetes service).
After failover the old primary must be rewound with **pg_rewind** (or re-cloned) before rejoining, because it may
have WAL the new primary never saw. With async replication, those last transactions are **lost**: that is the RPO you
accepted.

## Scaling out: sharding and FDW

Replicas scale **reads**. For **writes** or data beyond one machine:

| Option | How | Trade-offs |
|---|---|---|
| Vertical scaling + partitioning | bigger box, partitions for maintenance | simplest; one node is surprisingly far (tens of TB, 100k+ TPS) |
| **Citus** (extension) | distributed tables sharded by a distribution column, coordinator routes queries, co-located joins, reference tables | cross-shard transactions and joins on non-distribution keys cost more; choose the key (tenant_id) carefully |
| **Application-level sharding** | app picks the database by tenant or hash; directory/lookup service | full control; cross-shard queries, rebalancing and global uniqueness are your problem |
| **postgres_fdw** | foreign tables pointing at other servers; queries pushed down | great for federation/migrations; not a performant sharding layer by itself |
| Distributed SQL (YugabyteDB, CockroachDB, Aurora Limitless) | Postgres-compatible wire protocol, auto-sharding | not all Postgres features; different performance profile |

```text
CREATE EXTENSION postgres_fdw;
CREATE SERVER archive FOREIGN DATA WRAPPER postgres_fdw OPTIONS (host 'archive-db', dbname 'shop');
CREATE USER MAPPING FOR app SERVER archive OPTIONS (user 'reader', password '...');
IMPORT FOREIGN SCHEMA public LIMIT TO (orders_2019) FROM SERVER archive INTO archive_schema;
```

Global uniqueness across shards: use UUIDs (v7 for index locality) or include the shard key in every unique key;
sequences per shard with distinct ranges also work.

## Exercise: publish a subset of tables

Create a publication `all_pub` for **only** the `orders` table, then list `pubname, tablename` from
`pg_publication_tables` for it. Drop the publication at the end so the cell can be re-run.

```sql exercise id=publication
-- TODO: CREATE PUBLICATION all_pub FOR TABLE ...
SELECT pubname, tablename FROM pg_publication_tables WHERE pubname = 'all_pub' ORDER BY tablename;
DROP PUBLICATION IF EXISTS all_pub;
```

```text expect id=publication
OK
OK
pubname	tablename
all_pub	orders
```

```sql solution id=publication
CREATE PUBLICATION all_pub FOR TABLE orders;
SELECT pubname, tablename FROM pg_publication_tables WHERE pubname = 'all_pub' ORDER BY tablename;
DROP PUBLICATION IF EXISTS all_pub;
```

## Exercise: lag in bytes

Replication lag in bytes is `pg_wal_lsn_diff(sent_or_current, replay)`. Given a primary at LSN `0/5000000` and a
standby replayed up to `0/3000000`, return the lag in MB as an integer column `lag_mb`.

```sql exercise id=lag-mb
SELECT 0 AS lag_mb;  -- TODO: pg_wal_lsn_diff('0/5000000', '0/3000000') / 1024 / 1024
```

```text expect id=lag-mb
lag_mb
32
```

```sql solution id=lag-mb
SELECT (pg_wal_lsn_diff('0/5000000', '0/3000000') / 1024 / 1024)::int AS lag_mb;
```

## Interview check

- **How do you set up a read replica and what does "hot standby" mean?**
  > wal_level replica, a replication role in pg_hba.conf, `pg_basebackup -R -X stream -S slot` on the standby, start it.
  > Hot standby means it answers read-only queries while replaying WAL; replay conflicts can cancel long standby queries.
- **Sync vs async replication: which would you choose for payments?**
  > Async risks losing the last lagging transactions on failover; sync (`synchronous_commit = on` plus
  > `synchronous_standby_names`) gives RPO 0 at the cost of a round trip per commit. For payments, quorum sync with
  > at least two candidates so one standby failure does not halt writes.
- **What are replication slots and what is their failure mode?**
  > They make the primary keep WAL (and for logical slots, catalog rows) until the consumer confirms it. An inactive slot
  > fills the disk and holds back vacuum. Monitor `pg_replication_slots.active` and retained WAL; set max_slot_wal_keep_size.
- **How do you upgrade a 5 TB database from PG13 to PG17 with minimal downtime?**
  > Logical replication: build a PG17 cluster with the schema, create a publication on 13 and a subscription on 17,
  > let it catch up, sync sequences, cut over the app during a short write pause. Alternatively `pg_upgrade --link` with
  > minutes of downtime.
- **How does Patroni prevent split-brain?**
  > Leadership is a TTL key in a consensus store (etcd/Consul/K8s). Only the key holder is primary; a primary that cannot
  > renew the key demotes itself, a watchdog can fence it, and clients connect only through the leader endpoint.
  > The old primary rejoins with pg_rewind.
