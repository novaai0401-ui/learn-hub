---
title: Composite and covering indexes, EXPLAIN
description: The leftmost-prefix rule, column order, covering indexes, reading EXPLAIN output, and the reasons MySQL skips an index.
minutes: 15
objectives:
  - Apply the leftmost-prefix rule to a composite index
  - Design covering indexes and recognise "Using index"
  - Read EXPLAIN type/key/rows/Extra and list why an index is not used
---

## Explain it like I'm 10

An index can cover several columns, in a set order. It only helps queries that use the columns from the left of that order. If an index already contains every column a query needs, MySQL can answer from the index alone. EXPLAIN shows the plan MySQL picked, so you can see whether it used your index and why it might not.

Think of a phone book sorted by surname, then first name. It helps find "Smith, Ana" or all Smiths, but not everyone called Ana regardless of surname.

Example: an index on (last_name, first_name). WHERE last_name = 'Lee' uses it. WHERE first_name = 'Ana' cannot use it efficiently. SELECT first_name WHERE last_name = 'Lee' is covered by the index.

**Words to know**
- **Composite index**: an index on several columns.
- **Leftmost prefix rule**: an index helps only when the leading columns are used.
- **Covering index**: an index containing all columns a query needs.
- **EXPLAIN**: shows a query's execution plan.
- **type / key / rows / Extra**: EXPLAIN columns showing access method, index used, estimated rows, and notes.
- **Index skipped**: when functions, type mismatches or low selectivity make MySQL ignore an index.

## Leftmost prefix

A composite index `(a, b, c)` is sorted by `a`, then `b` within `a`, then `c`. It can serve:

| Predicate | Uses index? |
|---|---|
| `a = 1` | yes (prefix a) |
| `a = 1 AND b = 2` | yes (a, b) |
| `a = 1 AND b > 2 AND c = 3` | a, b as a range; `c` cannot seek after a range (may be filtered via ICP) |
| `b = 2` | no seek (leftmost column missing); maybe a full index scan or skip scan in 8.0.13+ |
| `a = 1 ORDER BY b` | yes, and avoids a filesort |

Column-order heuristic: **equality columns first, then the range or sort column**; among
equality columns, order by how the queries are shared rather than raw selectivity.

## Covering index

If every column a query needs is in the index (remember the PK is in every secondary
index), InnoDB never visits the clustered index. EXPLAIN shows `Extra: Using index`.

```sql setup
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  total INTEGER NOT NULL
);
INSERT INTO orders VALUES
  (1,10,'paid','2024-03-01',120),(2,10,'paid','2024-03-09',80),(3,11,'new','2024-03-10',50),
  (4,10,'new','2024-03-12',30),(5,12,'paid','2024-03-15',300),(6,11,'paid','2024-03-20',90);
```

```sql run
CREATE INDEX idx_orders_cust_status_created ON orders (customer_id, status, created_at);
-- served entirely from the index: customer_id, status, created_at, id
SELECT id, created_at FROM orders
WHERE customer_id = 10 AND status = 'paid'
ORDER BY created_at;
```

## Reading EXPLAIN (MySQL)

```sql
EXPLAIN SELECT id, created_at FROM orders
WHERE customer_id = 10 AND status = 'paid' ORDER BY created_at;
-- id select_type table  type key                           key_len ref         rows Extra
-- 1  SIMPLE      orders ref  idx_orders_cust_status_created 86      const,const 2    Using where; Using index
EXPLAIN ANALYZE SELECT ...;     -- 8.0.18+: runs the query, shows actual rows and timings (tree format)
EXPLAIN FORMAT=TREE SELECT ...;
```

| Column | What to look for |
|---|---|
| `type` | best to worst: `system`, `const`, `eq_ref`, `ref`, `range`, `index` (full index scan), `ALL` (full table scan) |
| `key` / `key_len` | which index, and how many bytes of it (how many columns) were used |
| `rows` / `filtered` | estimated rows examined and % surviving the WHERE |
| `Extra` | `Using index` (covering, good); `Using where`; `Using index condition` (ICP); `Using filesort`, `Using temporary` (watch out) |

> **MySQL dialect note.** `EXPLAIN` output is MySQL-specific; SQLite's `EXPLAIN QUERY PLAN`
> prints a different format, so no runnable cell shows a plan. Statistics come from
> `ANALYZE TABLE`; `FORCE INDEX` / `USE INDEX` and 8.0 optimizer hints override choices;
> **invisible indexes** (`ALTER TABLE t ALTER INDEX i INVISIBLE`) let you test dropping one safely.

## Why MySQL ignores your index

1. **Function or expression on the column**: `WHERE DATE(created_at) = ...`, `WHERE id + 1 = 5`
   (8.0.13+ supports functional indexes for this).
2. **Implicit type conversion**: `WHERE phone = 5551234` when `phone` is VARCHAR casts every row.
   Different charsets/collations on join columns do the same.
3. **Leading wildcard**: `LIKE '%son'` cannot seek; `LIKE 'son%'` can.
4. **Leftmost column missing** from a composite index.
5. **OR across different columns** (may become index_merge or a full scan); rewrite as `UNION`.
6. **Low selectivity / cost**: if the predicate matches a large share of the table, a full scan
   beats thousands of random PK lookups.
7. **Stale statistics**: run `ANALYZE TABLE`.
8. `!=` / `NOT IN` usually scan.

## Exercise: rewrite the OR

The OR below spans two columns. Rewrite it as a `UNION` of two index-friendly queries
returning `id`, ordered by id. (Results must match.)

```sql exercise id=or-union
SELECT id FROM orders
WHERE customer_id = 12 OR status = 'new'
ORDER BY id;
```

```text expect id=or-union
id
3
4
5
```

```sql solution id=or-union
SELECT id FROM orders WHERE customer_id = 12
UNION
SELECT id FROM orders WHERE status = 'new'
ORDER BY id;
```

## Exercise: covering top-N

For customer 10, return `created_at` and `total` of their two most recent orders, newest
first.

```sql exercise id=recent-two
SELECT created_at, total FROM orders
WHERE customer_id = 10
ORDER BY created_at;   -- TODO
```

```text expect id=recent-two
created_at	total
2024-03-12	30
2024-03-09	80
```

```sql solution id=recent-two
SELECT created_at, total FROM orders
WHERE customer_id = 10
ORDER BY created_at DESC
LIMIT 2;
```

To make that covering in MySQL you would index `(customer_id, created_at, total)`; the
optimizer then reads two index entries backwards and stops.

## Interview check

- **Index on (a, b): is `WHERE b = 5` indexed?**
  > Not for a seek; leftmost prefix `a` is missing. MySQL 8 may use skip scan if `a` has few distinct values, or a full index scan.
- **What is a covering index and how do you spot it?**
  > An index containing all columns the query needs (PK included implicitly). EXPLAIN shows `Using index`; no clustered-index lookups.
- **What does `Using filesort` mean?**
  > Rows must be sorted after retrieval (in memory or on disk) because no index delivers the ORDER BY order. Not necessarily a disk file.
- **EXPLAIN type ALL vs index vs range?**
  > ALL is a full table scan; index is a full scan of an index tree; range is a bounded index range.
- **Give three reasons the optimizer skips an index.**
  > Function on the column, implicit type/collation conversion, leading wildcard LIKE, missing leftmost column, low selectivity, stale stats.
