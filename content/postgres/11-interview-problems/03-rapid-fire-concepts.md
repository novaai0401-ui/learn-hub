---
title: Rapid-fire concept questions
description: Crisp, senior-level answers to the conceptual questions every Postgres interview includes, each backed by a runnable demo.
minutes: 15
objectives:
  - Answer WHERE vs HAVING, UNION vs UNION ALL, DELETE vs TRUNCATE and CTE vs subquery precisely
  - Summarize index types and when to use each
  - Contrast OLTP and OLAP workloads and what that means for Postgres
---

## Explain it like I'm 10

Interviews include quick "what's the difference?" questions. This lesson gives short, solid answers, each with a tiny demo you can run.

Think of a quiz show lightning round. You need clear one-line answers: WHERE removes rows before grouping, HAVING removes groups after. UNION removes duplicates; UNION ALL keeps them and is faster. DELETE removes chosen rows, TRUNCATE empties the table fast, DROP throws the whole table away.

Tiny example: UNION of {1, 2} and {2, 3} gives 1, 2, 3. UNION ALL gives 1, 2, 2, 3.

**Words to know**
- **UNION / UNION ALL**: stack two results, with or without removing duplicates.
- **DELETE / TRUNCATE / DROP**: remove some rows, all rows, or the table itself.
- **CTE vs subquery vs temp table**: a named step, an inline query, or a real short-lived table.
- **OLTP**: many small, fast transactions, like a shop's checkout.
- **OLAP**: big analysis queries over lots of data, like yearly reports.
- **InnoDB**: MySQL's main storage engine, used here for comparison.
- **Index types**: B-tree, hash, GIN, GiST, BRIN, each good for different searches.

## WHERE vs HAVING, UNION vs UNION ALL

```sql setup
CREATE TABLE a (x int);
CREATE TABLE b (x int);
INSERT INTO a VALUES (1), (2), (2);
INSERT INTO b VALUES (2), (3);
CREATE TABLE orders (customer text NOT NULL, amount int NOT NULL);
INSERT INTO orders VALUES ('acme', 10), ('acme', 100), ('acme', 5), ('globex', 60), ('globex', 50), ('initech', 200);
```

**WHERE** filters rows before grouping (cannot reference aggregates, can use indexes); **HAVING** filters
groups after aggregation. Put every non-aggregate condition in WHERE: it shrinks the input to GROUP BY.

```sql run
SELECT customer, sum(amount) AS total
FROM orders
WHERE amount >= 20          -- row filter
GROUP BY customer
HAVING sum(amount) > 100    -- group filter
ORDER BY customer;
```

**UNION** removes duplicates across (and within) both inputs, which costs a sort or hash; **UNION ALL**
just appends. Use UNION ALL unless you need deduplication. `INTERSECT` and `EXCEPT` have `ALL` variants too.

```sql run
SELECT x FROM a UNION SELECT x FROM b ORDER BY x;
SELECT x FROM a UNION ALL SELECT x FROM b ORDER BY x;
SELECT x FROM a EXCEPT SELECT x FROM b ORDER BY x;
```

## DELETE vs TRUNCATE vs DROP

| | DELETE | TRUNCATE | DROP |
|---|---|---|---|
| Removes | chosen rows (WHERE) | all rows | the table itself |
| Speed | row by row, writes WAL per row, leaves dead tuples for VACUUM | instant: new empty file | instant |
| Triggers | row triggers fire | only TRUNCATE triggers | none |
| Transactional in Postgres | yes | **yes** (can ROLLBACK) | yes |
| Locks | row locks | ACCESS EXCLUSIVE | ACCESS EXCLUSIVE |
| Identity | unchanged | reset with `RESTART IDENTITY` | gone |
| FKs | checked per row / cascades | fails if referenced unless `CASCADE` | needs CASCADE |

## CTE vs subquery vs temp table

* Since Postgres 12 a single-reference, side-effect-free CTE is inlined: same plan as the subquery.
  `MATERIALIZED` forces one evaluation; recursive and data-modifying CTEs are always materialized.
* CTEs win for readability, reuse within a statement, recursion and data-modifying pipelines.
* A temp table persists across statements in the session, can be indexed and ANALYZEd: use it for big
  intermediate results reused by several queries.

## Index types in one table

| Type | Use |
|---|---|
| B-tree (default) | equality, ranges, sorting, uniqueness, prefix LIKE |
| Hash | equality only; rarely better than B-tree |
| GIN | contains / overlaps on arrays, JSONB, full-text, trigrams |
| GiST | ranges, geometry, nearest neighbour, exclusion constraints |
| SP-GiST | partitioned spaces: quadtrees, IP prefixes, text tries |
| BRIN | huge, physically ordered tables (time series); tiny and lossy |

Plus modifiers: composite, partial (`WHERE`), expression (`lower(email)`), covering (`INCLUDE`), unique,
and `CREATE INDEX CONCURRENTLY` for production.

## OLTP vs OLAP

* **OLTP**: many short transactions touching few rows by key (orders, payments). Normalized schema, B-tree
  indexes, row storage, high concurrency, latency in milliseconds. Postgres's home turf.
* **OLAP**: few long queries scanning and aggregating millions of rows (reporting, BI). Denormalized star
  schemas, columnar storage, parallelism, partitioning. Postgres can do moderate OLAP (parallel query, BRIN,
  partitioning, materialized views, extensions like Citus or columnar stores); at scale, replicate into a
  warehouse (Snowflake, BigQuery, ClickHouse) rather than running analytics on the primary.

## More quick ones

* **COUNT(*) vs COUNT(col)**: `count(*)` counts rows; `count(col)` skips NULLs; `count(DISTINCT col)` dedups.
* **Why is `count(*)` slow on a big table?** MVCC: each row's visibility must be checked; there is no
  stored row count. Use `pg_class.reltuples` for an estimate.
* **Clustered index?** Postgres has none: tables are heaps; `CLUSTER` reorders once and is not maintained.
* **Connection pooling?** Each connection is a process (~several MB); use PgBouncer in transaction mode for
  many short-lived app connections.
* **Replication?** Streaming (physical, whole cluster, read replicas, failover) vs logical (per table, across
  versions, CDC). Deep dive: Internals & operations module (replication, pooling, WAL and backups lessons).

## PostgreSQL vs MySQL (InnoDB)

| | PostgreSQL | MySQL / InnoDB |
|---|---|---|
| MVCC | old and new versions both live in the heap; VACUUM cleans up | updates in place, old versions in the **undo log**; purge thread cleans up |
| Table storage | heap; every index points at the tuple (ctid) | clustered by primary key; secondary indexes store the PK |
| Default isolation | READ COMMITTED; true SERIALIZABLE (SSI) | REPEATABLE READ with gap/next-key locks |
| Process model | process per connection | thread per connection |
| Types, extensibility | jsonb + GIN, arrays, ranges, custom types, extensions (PostGIS, pgvector) | JSON, fewer types, pluggable storage engines |
| SQL features | writable CTEs, MERGE, partial and expression indexes, **transactional DDL** | CTEs/window functions since 8.0; no partial indexes, DDL not transactional |
| Replication | WAL streaming (physical) and logical pub/sub | binlog based (row/statement), group replication |

Postgres for complex queries, strict integrity, rich types and extensions; MySQL is common for simpler read-heavy web
workloads with a large ecosystem (Vitess for sharding).

## What changed in recent versions

| Version | Headline features |
|---|---|
| 13 | incremental sort, B-tree deduplication, parallel vacuum of indexes, `gen_random_uuid()` in core |
| 14 | multirange types, vacuum failsafe, `DETACH PARTITION CONCURRENTLY`, libpq pipeline mode |
| 15 | `MERGE`, logical replication row filters and column lists, `security_invoker` views, `public` schema no longer writable by all |
| 16 | `pg_stat_io`, logical replication from standbys, SQL/JSON constructors, `EXPLAIN (GENERIC_PLAN)` |
| 17 | incremental `pg_basebackup`, `JSON_TABLE`, failover slots, `MERGE ... RETURNING`, `pg_stat_checkpointer` |
| 18 | asynchronous I/O, `uuidv7()`, virtual generated columns as default, B-tree skip scan, OAuth auth, `OLD`/`NEW` in RETURNING |

PostgreSQL 18 (September 2025) is the current major release. 19 was at release candidate stage in October 2026, with GA planned for November 2026; one feature it adds for upgrades is sequence synchronization in logical replication.

## Exercise: UNION vs UNION ALL

Return one row with `all_rows` (row count of `a UNION ALL b`) and `distinct_rows` (row count of `a UNION b`).

```sql exercise id=union
SELECT 0 AS all_rows, 0 AS distinct_rows;  -- TODO
```

```text expect id=union
all_rows	distinct_rows
5	3
```

```sql solution id=union
SELECT (SELECT count(*) FROM (SELECT x FROM a UNION ALL SELECT x FROM b) t) AS all_rows,
       (SELECT count(*) FROM (SELECT x FROM a UNION SELECT x FROM b) t) AS distinct_rows;
```

## Exercise: WHERE and HAVING together

Ignoring orders under 20, return `customer, total` for customers whose total exceeds 100, ordered by customer.

```sql exercise id=where-having
SELECT customer, sum(amount) AS total
FROM orders
GROUP BY customer
-- TODO: add the row filter and the group filter in the right clauses
ORDER BY customer;
```

```text expect id=where-having
customer	total
globex	110
initech	200
```

```sql solution id=where-having
SELECT customer, sum(amount) AS total
FROM orders
WHERE amount >= 20
GROUP BY customer
HAVING sum(amount) > 100
ORDER BY customer;
```

## Interview check

- **WHERE vs HAVING?**
  > WHERE filters rows before aggregation and cannot use aggregates; HAVING filters groups after. Push
  > everything you can into WHERE.
- **UNION vs UNION ALL?**
  > UNION deduplicates (sort/hash cost); UNION ALL concatenates. Default to UNION ALL.
- **DELETE vs TRUNCATE?**
  > DELETE is row-by-row, filterable, fires row triggers, leaves dead tuples. TRUNCATE empties the table
  > instantly with an exclusive lock, is transactional in Postgres, and can reset identities.
- **CTE vs subquery?**
  > Same plan for simple CTEs since Postgres 12; choose by readability. MATERIALIZED, recursion and
  > data-modifying CTEs are where they differ.
- **OLTP vs OLAP?**
  > Many small keyed transactions vs few large scans and aggregates; normalized row store vs denormalized
  > columnar. Postgres excels at OLTP and handles moderate OLAP; offload heavy analytics.
