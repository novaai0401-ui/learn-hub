---
title: Common table expressions (WITH)
description: Name intermediate results, chain them step by step, control materialization, and modify data inside a WITH.
minutes: 12
objectives:
  - Write readable multi-step queries with WITH
  - Explain MATERIALIZED vs NOT MATERIALIZED and the Postgres 12 change
  - Use data-modifying CTEs to move rows atomically
---

## Explain it like I'm 10

A CTE gives a name to a step of your query, written with WITH at the top. You can build a big answer step by step, like a recipe, and even change data inside one.

Think of baking: "Step 1: mix the batter. Step 2: pour into cups. Step 3: bake." Each step has a name you can refer to later. Without names, you would cram everything into one long, confusing sentence.

Tiny example: WITH totals AS (each customer's spending), avg AS (the average of those totals), then select customers whose total beats the average. Another CTE deletes small orders and puts them into an archive table in one safe move.

**Words to know**
- **CTE (common table expression)**: a named, temporary result defined with WITH.
- **Materialization**: working out a CTE's result once and storing it, instead of folding it into the main query.
- **Optimization fence**: a barrier that stops the planner from rearranging work across it.
- **MATERIALIZED / NOT MATERIALIZED**: hints telling Postgres whether to store a CTE.
- **Data-modifying CTE**: a WITH step that inserts, updates or deletes rows.
- **Atomic**: all steps succeed together or none happen.

## WITH: named subqueries

```sql setup
CREATE TABLE orders (id int PRIMARY KEY, customer text NOT NULL, amount int NOT NULL);
CREATE TABLE orders_archive (id int PRIMARY KEY, customer text NOT NULL, amount int NOT NULL);
INSERT INTO orders VALUES
  (1, 'acme', 100), (2, 'acme', 300), (3, 'globex', 50),
  (4, 'initech', 200), (5, 'initech', 250), (6, 'umbrella', 20);
```

A CTE is a subquery with a name, declared before the main query. Later CTEs can reference earlier
ones, so a complex report reads top to bottom like a pipeline.

```sql run
WITH totals AS (
  SELECT customer, sum(amount) AS total FROM orders GROUP BY customer
), ranked AS (
  SELECT customer, total, total * 100 / (SELECT sum(total) FROM totals) AS pct
  FROM totals
)
SELECT customer, total, pct FROM ranked ORDER BY total DESC;
```

## Materialization: optimization fence or not?

Before Postgres 12 every CTE was **materialized**: computed once into a temp result and never had
outer predicates pushed into it (an "optimization fence"). Since 12, a CTE that is non-recursive,
side-effect free and referenced **once** is inlined like a subquery. You can force either behaviour:

```sql
WITH t AS MATERIALIZED (SELECT ...)      -- compute once, reuse; blocks predicate pushdown
WITH t AS NOT MATERIALIZED (SELECT ...)  -- inline even if referenced several times
```

Use `MATERIALIZED` when an expensive CTE is referenced several times or when you deliberately want
to stop the planner from choosing a bad plan; otherwise let it inline.

## Data-modifying CTEs

`INSERT`, `UPDATE` and `DELETE` with `RETURNING` can appear in `WITH`. All sub-statements run against
the **same snapshot** and commit together, which makes "move rows" a single atomic statement.

```sql run
-- Move umbrella's orders to the archive in one atomic statement, then put them back
WITH moved AS (
  DELETE FROM orders WHERE customer = 'umbrella' RETURNING id, customer, amount
)
INSERT INTO orders_archive SELECT id, customer, amount FROM moved;
SELECT count(*) AS live_orders FROM orders;
SELECT id, customer, amount FROM orders_archive ORDER BY id;
INSERT INTO orders SELECT * FROM orders_archive;
DELETE FROM orders_archive;
```

The DELETE's `RETURNING` rows feed the INSERT; if either part fails, neither happens. Order 6 moved: 5 live orders remain.

> Sub-statements in one WITH cannot see each other's changes to the table; they only communicate
> through RETURNING. Do not update the same row twice in one statement.

## Exercise: customers above the average customer

Using a CTE of per-customer totals, return `customer, total` for customers whose total exceeds the
average of all customer totals, ordered by customer.

```sql exercise id=cte-above-avg
WITH totals AS (
  SELECT customer, sum(amount) AS total FROM orders GROUP BY customer
)
SELECT customer, total FROM totals
-- TODO
ORDER BY customer;
```

```text expect id=cte-above-avg
customer	total
acme	400
initech	450
```

```sql solution id=cte-above-avg
WITH totals AS (
  SELECT customer, sum(amount) AS total FROM orders GROUP BY customer
)
SELECT customer, total FROM totals
WHERE total > (SELECT avg(total) FROM totals)
ORDER BY customer;
```

## Exercise: archive small orders atomically

In one statement, delete orders with `amount < 60` and insert them into `orders_archive`
(use a data-modifying CTE with `RETURNING`). Then select `id, customer` from the archive ordered by id.

```sql exercise id=cte-archive
-- TODO: WITH moved AS (DELETE ... RETURNING *) INSERT INTO orders_archive ...
SELECT id, customer FROM orders_archive ORDER BY id;
```

```text expect id=cte-archive
OK
id	customer
3	globex
6	umbrella
```

```sql solution id=cte-archive
WITH moved AS (
  DELETE FROM orders WHERE amount < 60 RETURNING *
)
INSERT INTO orders_archive SELECT * FROM moved;
SELECT id, customer FROM orders_archive ORDER BY id;
```

## Interview check

- **CTE vs subquery: which is faster?**
  > Since Postgres 12 usually neither: a single-reference CTE is inlined and planned identically. CTEs
  > win on readability and reuse; `MATERIALIZED` changes the plan deliberately.
- **What was the "optimization fence"?**
  > Pre-12 CTEs were always materialized, so `WHERE` conditions in the outer query could not be pushed
  > into them, sometimes forcing full scans. It was also used as a hack to pin plans.
- **Can a CTE modify data?**
  > Yes: `WITH d AS (DELETE ... RETURNING *) INSERT ... SELECT FROM d`. All parts see the same snapshot
  > and are atomic; data-modifying CTEs always execute exactly once even if not referenced.
- **Is a CTE's result cached across queries?**
  > No. It lives only for the statement. For reuse across queries use a view, materialized view or
  > temp table.
