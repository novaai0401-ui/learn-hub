---
title: B-tree, composite and covering indexes
description: How a B-tree index is used, why column order in a composite index decides which queries it serves, and index-only scans.
minutes: 15
objectives:
  - Explain what a B-tree index can and cannot accelerate
  - Order composite index columns with the leftmost-prefix rule
  - Build covering indexes with INCLUDE for index-only scans
---

## Explain it like I'm 10

An index is a sorted shortcut that helps Postgres find rows without reading the whole table. A composite index sorts by several columns, and the order of those columns decides which questions it can answer fast.

Think of a phone book sorted by surname, then first name. Finding "Smith, Ann" is quick. Finding everyone called "Ann" is not, because first names are only sorted inside each surname. That is the leftmost-prefix rule.

Tiny example: an index on (city, age). "People in Leeds aged 10" is fast. "People in Leeds" is fast. "People aged 10 anywhere" cannot use it well. If the index also holds the name column, Postgres can answer from the index alone.

**Words to know**
- **Index**: an extra sorted structure for fast lookups.
- **B-tree**: the default index type, a balanced sorted tree.
- **Composite index**: an index on more than one column.
- **Leftmost prefix**: an index helps queries that use its first columns in order.
- **Covering index**: an index that contains every column a query needs.
- **INCLUDE**: adds extra columns to an index without sorting by them.
- **Index-only scan**: answering a query from the index without visiting the table.

## What an index is

```sql setup
CREATE TABLE orders (
  id int PRIMARY KEY,
  customer_id int NOT NULL,
  status text NOT NULL,
  created_at date NOT NULL,
  total int NOT NULL
);
INSERT INTO orders
SELECT g, g % 100, CASE WHEN g % 10 = 0 THEN 'open' ELSE 'closed' END,
       DATE '2024-01-01' + (g % 365), (g * 7) % 500
FROM generate_series(1, 5000) AS g;
ANALYZE orders;
```

A B-tree is a sorted, balanced tree of `(key, row pointer)` entries. It is the default index type and
accelerates `=`, `<`, `<=`, `>`, `>=`, `BETWEEN`, `IN`, `IS NULL`, prefix `LIKE 'abc%'` (with the
right collation or `text_pattern_ops`) and `ORDER BY` on the key. Each index costs disk space and slows
every INSERT/UPDATE/DELETE, so index for real query patterns, not for every column.

Primary keys and unique constraints create a B-tree automatically. Foreign keys do **not**; index the
referencing column yourself if you join on it or delete parents.

```sql run
CREATE INDEX orders_customer_idx ON orders (customer_id);
SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'orders' ORDER BY indexname;
```

## Composite indexes and the leftmost prefix

An index on `(customer_id, created_at)` is sorted by customer, then by date within each customer,
like a phone book sorted by last name then first name.

| Query | Uses (customer_id, created_at)? |
|---|---|
| `WHERE customer_id = 7` | yes (leftmost column) |
| `WHERE customer_id = 7 AND created_at >= '2024-06-01'` | yes, both columns: a tight range |
| `WHERE customer_id = 7 ORDER BY created_at DESC LIMIT 10` | yes, and no sort step |
| `WHERE created_at >= '2024-06-01'` | not efficiently (skip scan arrives only in Postgres 18) |

Rule of thumb: **equality columns first, then the range or sort column**. Among equality columns, put
the one used by the most queries first.

```sql run
CREATE INDEX orders_cust_created_idx ON orders (customer_id, created_at);
EXPLAIN (COSTS OFF)
SELECT id FROM orders WHERE customer_id = 7 ORDER BY created_at DESC LIMIT 5;
```

## Covering indexes and index-only scans

If every column a query needs is in the index, Postgres can answer from the index alone (**Index Only
Scan**), skipping the heap, provided the visibility map says the pages are all-visible (VACUUM keeps it
current). `INCLUDE` adds payload columns to the leaf entries without making them part of the key:

```sql
CREATE INDEX orders_cust_inc ON orders (customer_id) INCLUDE (total);
-- SELECT customer_id, sum(total) FROM orders WHERE customer_id = 7 GROUP BY 1;  -> index only
```

INCLUDE columns do not affect uniqueness and cannot be used for searching or sorting.

## Exercise: create the right composite index

Queries filter `status = 'open'` and sort by `created_at`. Create an index named `orders_status_created_idx`
with the columns in the right order, then show its definition.

```sql exercise id=composite
-- TODO: CREATE INDEX ...
SELECT indexdef FROM pg_indexes WHERE indexname = 'orders_status_created_idx';
```

```text expect id=composite
OK
indexdef
CREATE INDEX orders_status_created_idx ON public.orders USING btree (status, created_at)
```

```sql solution id=composite
CREATE INDEX orders_status_created_idx ON orders (status, created_at);
SELECT indexdef FROM pg_indexes WHERE indexname = 'orders_status_created_idx';
```

## Exercise: a covering index

Create `orders_cust_cover_idx` on `customer_id` that also carries `total` as a non-key column,
then show its definition.

```sql exercise id=covering
-- TODO: CREATE INDEX ... INCLUDE (...)
SELECT indexdef FROM pg_indexes WHERE indexname = 'orders_cust_cover_idx';
```

```text expect id=covering
OK
indexdef
CREATE INDEX orders_cust_cover_idx ON public.orders USING btree (customer_id) INCLUDE (total)
```

```sql solution id=covering
CREATE INDEX orders_cust_cover_idx ON orders (customer_id) INCLUDE (total);
SELECT indexdef FROM pg_indexes WHERE indexname = 'orders_cust_cover_idx';
```

## Interview check

- **You have an index on (a, b). Does `WHERE b = 5` use it?**
  > Not efficiently: entries are ordered by a first, so b values are scattered. Postgres may do a full
  > index scan if it is smaller than the table, but normally you need an index leading with b.
- **Why might Postgres ignore your index?**
  > Low selectivity (most rows match, so a sequential scan is cheaper), stale statistics, a function or
  > cast on the column (`lower(email)`, `col::text`), a type mismatch, leading-wildcard `LIKE '%x'`, or a tiny table.
- **What is an index-only scan and what does it depend on?**
  > Answering from the index without visiting the heap. Requires all needed columns in the index (key or
  > INCLUDE) and all-visible pages in the visibility map, which VACUUM maintains.
- **Are foreign keys indexed automatically?**
  > No, only the referenced side (it must be a PK/unique). Unindexed FK columns make parent deletes and
  > joins slow and can cause lock contention.
- **Cost of too many indexes?**
  > Slower writes (each index updated), more WAL, more memory pressure, fewer HOT updates, more vacuum work.
