---
title: Partitioning and sharding
description: RANGE/LIST/HASH partitioning and pruning, its constraints, and when to scale out with sharding instead.
minutes: 12
objectives:
  - Declare a RANGE-partitioned table and explain partition pruning
  - Know the partitioning constraints (unique keys must include the partition key)
  - Compare vertical scaling, read replicas, partitioning and sharding
---

## Explain it like I'm 10

When a table gets very big, you can split it. Partitioning splits one table into pieces inside the same server, by ranges, lists or a hash, and queries that filter on the split column only read the relevant pieces. Sharding splits data across different servers, which handles far more load but is much harder to run.

Think of a big library. Partitioning is putting books on different floors by year, in the same building. Sharding is opening branch libraries across town, each holding some of the books.

Example: an events table partitioned by month. WHERE created_at >= '2024-02-10' reads only the February partition and the catch-all partition for later dates, skipping January. Dropping January's partition purges it instantly. Sharding by customer_id sends customer 7 to server A and customer 8 to server B.

**Words to know**
- **Partitioning**: splitting a table into physical pieces on one server.
- **RANGE / LIST / HASH partitioning**: by value ranges / value lists / a hash.
- **Partition pruning**: skipping partitions a query does not need.
- **Sharding**: splitting data across multiple database servers.
- **Shard key**: the column that decides which shard holds a row.
- **Scale up vs scale out**: a bigger server versus more servers.

## Partitioning: one table, many physical pieces

```sql
CREATE TABLE events (
  id BIGINT NOT NULL AUTO_INCREMENT,
  created_at DATETIME NOT NULL,
  payload JSON,
  PRIMARY KEY (id, created_at)              -- every unique key must include the partition column
) ENGINE=InnoDB
PARTITION BY RANGE COLUMNS (created_at) (
  PARTITION p2024_01 VALUES LESS THAN ('2024-02-01'),
  PARTITION p2024_02 VALUES LESS THAN ('2024-03-01'),
  PARTITION pmax     VALUES LESS THAN (MAXVALUE)
);
EXPLAIN SELECT COUNT(*) FROM events WHERE created_at >= '2024-02-10';  -- partitions: p2024_02,pmax
ALTER TABLE events DROP PARTITION p2024_01;   -- instant purge, no row-by-row DELETE
```

Types: `RANGE` / `RANGE COLUMNS` (time series), `LIST` (region codes), `HASH` / `KEY` (spread
evenly). **Pruning** means the optimizer skips partitions the WHERE excludes, but only when
the predicate is on the partition column.

Constraints and caveats: every PRIMARY/UNIQUE key must contain the partition columns; no
foreign keys on partitioned InnoDB tables; queries without the partition key touch every
partition (often *slower* than one table). Partitioning is mainly a **data-lifecycle** tool,
not a speed-up.

> **MySQL dialect note.** SQLite has no partitioning. The runnable cells below model
> partitions as separate tables joined with `UNION ALL`, which is how pre-partitioning
> "manual sharding by month" looked, and show pruning as simply not querying a table.

```sql setup
CREATE TABLE events_2024_01 (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, kind TEXT NOT NULL);
CREATE TABLE events_2024_02 (id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, kind TEXT NOT NULL);
INSERT INTO events_2024_01 VALUES (1,'2024-01-03','login'),(2,'2024-01-20','click'),(3,'2024-01-31','login');
INSERT INTO events_2024_02 VALUES (4,'2024-02-02','login'),(5,'2024-02-14','click'),(6,'2024-02-25','click');
CREATE VIEW events AS
  SELECT id, created_at, kind FROM events_2024_01
  UNION ALL
  SELECT id, created_at, kind FROM events_2024_02;
```

```sql run
SELECT kind, COUNT(*) AS n FROM events GROUP BY kind ORDER BY kind;
```

## Scaling options, in the order you usually reach for them

1. **Fix queries and indexes**; add a cache (Redis) for hot reads.
2. **Scale up**: more RAM so the working set fits the buffer pool, faster disks.
3. **Read replicas** for read-heavy load (accept lag).
4. **Partitioning** for large time-series tables you purge by age.
5. **Functional split**: separate databases per service/domain.
6. **Sharding**: split one table's rows across servers by a shard key (user id, tenant id).
   Costs: cross-shard joins and transactions disappear, resharding is hard, global unique ids
   need a scheme (Snowflake, UUIDv7). Tools: Vitess (YouTube, PlanetScale), ProxySQL routing.

Choosing a shard key: high cardinality, even distribution, present in nearly every query,
and keeps related data together (all of a tenant's rows on one shard).

## Exercise: query only one "partition"

Count `click` events in February 2024. Query only the partition that can contain them
(manual pruning) and return a single column `clicks`.

```sql exercise id=prune
SELECT COUNT(*) AS clicks FROM events WHERE kind = 'click';   -- TODO: prune
```

```text expect id=prune
clicks
2
```

```sql solution id=prune
SELECT COUNT(*) AS clicks FROM events_2024_02 WHERE kind = 'click';
```

## Interview check

- **Does partitioning make queries faster?**
  > Only when queries filter on the partition key (pruning) or when you drop old partitions instead of deleting rows. Otherwise it adds overhead.
- **Why must the primary key include the partition column?**
  > MySQL enforces uniqueness per partition only; including the partition key makes per-partition uniqueness equal global uniqueness.
- **Partitioning vs sharding?**
  > Partitioning splits a table within one server; sharding spreads rows across servers. Sharding scales writes and storage but loses cross-shard joins/transactions.
- **How would you pick a shard key for a SaaS app?**
  > Tenant id: present in almost every query, keeps a tenant's data together, and distributes well once large tenants are handled (dedicated shards).
- **What is Vitess?**
  > A sharding middleware for MySQL that provides query routing, resharding and connection pooling behind a MySQL-compatible endpoint.
