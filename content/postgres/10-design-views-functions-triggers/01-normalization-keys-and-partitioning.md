---
title: Normalization, keys, soft deletes and partitioning
description: Design tables that cannot contradict themselves, choose keys deliberately, and split big tables with declarative partitioning.
minutes: 15
objectives:
  - Apply 1NF, 2NF and 3NF and recognize update anomalies
  - Choose natural vs surrogate keys and model soft deletes safely
  - Create range-partitioned tables and explain partition pruning
---

## Explain it like I'm 10

Good table design stores each fact in one place so it can never disagree with itself. Keys identify rows. Soft deletes hide rows instead of erasing them. Partitioning splits one huge table into smaller pieces.

Think of a class list. If each child's address is written on every homework sheet, changing it means fixing 50 sheets, and you will miss one. Keep the address once on the class list, and homework just refers to the child. Partitioning is like keeping one folder per school year instead of one giant folder.

Tiny example: orders that repeat the customer's name are split into customers and orders. In a measurements table split by month, a January 2024 row automatically lands in the January partition and a February row in the February one, and a query for February only reads that piece.

**Words to know**
- **Normalization**: designing tables so each fact is stored once.
- **Natural key**: an ID from the real world, like an email.
- **Surrogate key**: a made-up ID, like 1, 2, 3.
- **Soft delete**: marking a row as deleted instead of removing it.
- **Partitioning**: splitting a table into child tables by a rule, like date.
- **Partition pruning**: skipping partitions a query cannot need.

## Why normalize

```sql setup
CREATE TABLE orders_flat (
  order_id int PRIMARY KEY, customer_email text, customer_name text, product text, qty int
);
INSERT INTO orders_flat VALUES
  (1, 'a@x.com', 'Ann', 'pen', 2), (2, 'a@x.com', 'Ann', 'pad', 1), (3, 'b@x.com', 'Bob', 'pen', 5);
CREATE TABLE customers (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL
);
CREATE TABLE measurements (taken date NOT NULL, value int NOT NULL) PARTITION BY RANGE (taken);
CREATE TABLE m_2024_01 PARTITION OF measurements FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
CREATE TABLE m_2024_02 PARTITION OF measurements FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');
```

In `orders_flat`, Ann's name is stored once per order. Rename her in one row and the data contradicts
itself (**update anomaly**); you cannot store a customer without an order (**insert anomaly**); deleting
Bob's only order forgets Bob (**delete anomaly**).

| Normal form | Rule | Violation example |
|---|---|---|
| 1NF | atomic values, no repeating groups | `phones = '555-1, 555-2'`, columns `item1, item2, item3` |
| 2NF | 1NF + every non-key column depends on the **whole** key | in `order_items(order_id, product_id, product_name)`, name depends only on product_id |
| 3NF | 2NF + no non-key column depends on another non-key column | `customer_email -> customer_name` inside orders |
| BCNF | every determinant is a candidate key | rare edge cases with overlapping candidate keys |

"The key, the whole key, and nothing but the key." Denormalize deliberately (read models, materialized
views, cached counters) once you measure a need, and keep the normalized source of truth.

## Keys

* **Natural key**: a real-world identifier (email, ISBN). Meaningful, but can change and may be wide.
* **Surrogate key**: identity/UUID with no meaning. Stable and compact. Still put a `UNIQUE` constraint on
  the natural key, or duplicates creep in.
* **Composite keys** fit junction tables: `PRIMARY KEY (post_id, tag_id)`.

## Soft deletes

`deleted_at timestamptz NULL` keeps history and allows undo, at a cost: every query must filter it
(a view helps), unique constraints must become partial unique indexes (`WHERE deleted_at IS NULL`), and
FKs still point at "deleted" rows. Alternatives: move rows to an archive table, or rely on an audit log.

## Declarative partitioning

A partitioned table is a parent with no storage; rows are routed to child partitions by `RANGE`, `LIST`
or `HASH` on the partition key.

```sql run
INSERT INTO measurements VALUES ('2024-01-10', 1), ('2024-02-10', 2);
SELECT tableoid::regclass::text AS partition, taken::text AS taken FROM measurements ORDER BY taken;
EXPLAIN (COSTS OFF) SELECT * FROM measurements WHERE taken >= '2024-02-01';
```

The plan shows only `m_2024_02`: **partition pruning**. Benefits: drop old data instantly with
`DETACH`/`DROP PARTITION` instead of a giant DELETE, smaller per-partition indexes, vacuum per partition.
Costs: the PK/unique constraints must include the partition key, queries without the key scan every
partition, and too many partitions slow planning. Partition when a table is very large (hundreds of GB) or
has time-based retention, not by default.

### Partitioning at scale: pitfalls

* **Global uniqueness**: a PRIMARY KEY or UNIQUE constraint on a partitioned table must **include the partition key**,
  because each partition enforces it with its own local index. `UNIQUE (id)` alone fails; `UNIQUE (id, taken)` works.
  For truly global ids use identity/sequences or UUIDs: uniqueness then comes from generation, not from an index.
* **Partition-wise join/aggregate** (`enable_partitionwise_join`, `enable_partitionwise_aggregate`, both off by default):
  two tables partitioned identically can be joined partition by partition.
* **Retention**: `ALTER TABLE ... DETACH PARTITION ... CONCURRENTLY` (PG14+) then DROP: instant, no vacuum debt.
* A `DEFAULT` partition catches out-of-range rows, but keep it small: attaching a new partition must scan it.
* Pruning needs the key in the WHERE clause with constants or parameters; a function on the key column defeats it.
* Tooling: `pg_partman` creates future partitions and drops old ones on a schedule.

```sql run
DROP TABLE IF EXISTS ev;
CREATE TABLE ev (id bigint NOT NULL, taken date NOT NULL, PRIMARY KEY (id, taken)) PARTITION BY RANGE (taken);
CREATE TABLE ev_2024 PARTITION OF ev FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
CREATE TABLE ev_default PARTITION OF ev DEFAULT;
INSERT INTO ev VALUES (1, '2024-05-01'), (2, '1999-01-01');
SELECT tableoid::regclass::text AS partition, id FROM ev ORDER BY id;
DROP TABLE ev;
```

Trying `CREATE TABLE ev (id bigint PRIMARY KEY, taken date) PARTITION BY RANGE (taken)` fails with
`unique constraint on partitioned table must include all partitioning columns` (sample output).

## Exercise: extract customers

Populate `customers (email, name)` with one row per distinct customer from `orders_flat`, in email order
so ids are deterministic, then list them.

```sql exercise id=normalize
-- TODO: INSERT INTO customers (email, name) SELECT DISTINCT ...
SELECT id, email, name FROM customers ORDER BY id;
```

```text expect id=normalize
OK, 2 rows affected
id	email	name
1	a@x.com	Ann
2	b@x.com	Bob
```

```sql solution id=normalize
INSERT INTO customers (email, name)
SELECT DISTINCT customer_email, customer_name FROM orders_flat ORDER BY customer_email;
SELECT id, email, name FROM customers ORDER BY id;
```

## Exercise: route rows to partitions

Insert measurements for `2024-01-05`, `2024-01-20` and `2024-02-03` (any values), then return
`partition, rows` counting rows per partition, ordered by partition.

```sql exercise id=partitions
-- TODO: INSERT three rows
SELECT tableoid::regclass::text AS partition, count(*) AS rows
FROM measurements GROUP BY 1 ORDER BY 1;
```

```text expect id=partitions
OK, 3 rows affected
partition	rows
m_2024_01	2
m_2024_02	1
```

```sql solution id=partitions
INSERT INTO measurements VALUES ('2024-01-05', 1), ('2024-01-20', 2), ('2024-02-03', 3);
SELECT tableoid::regclass::text AS partition, count(*) AS rows
FROM measurements GROUP BY 1 ORDER BY 1;
```

## Interview check

- **Explain 1NF, 2NF and 3NF in one sentence each.**
  > 1NF: atomic columns, no repeating groups. 2NF: no partial dependency on part of a composite key.
  > 3NF: no transitive dependency between non-key columns.
- **When would you denormalize?**
  > For measured read-heavy hot paths (reporting, counters, search documents), keeping a normalized source
  > of truth and a refresh mechanism (trigger, materialized view, CDC).
- **Surrogate or natural primary key?**
  > Usually surrogate for stability and narrow FKs, plus a unique constraint on the natural key.
- **What are the pitfalls of soft deletes?**
  > Every query must filter, uniqueness needs partial indexes, FKs reference dead rows, tables grow forever.
- **What does partitioning buy you, and what does it not?**
  > Pruning, cheap retention (drop a partition), smaller indexes and per-partition maintenance. It does not
  > speed up queries that do not filter by the key, and adds planning overhead and key constraints.
