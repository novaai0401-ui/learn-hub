---
title: LATERAL joins, USING and NATURAL
description: Run a subquery per row with LATERAL (top-N per group in one pass), and the join shorthands worth knowing.
minutes: 12
objectives:
  - Use LATERAL to reference columns of preceding FROM items
  - Solve "latest N per parent" with LATERAL + LIMIT
  - Know what USING and NATURAL JOIN do and why NATURAL is avoided
---

## Explain it like I'm 10

LATERAL lets a small query run once for each row, using that row's values. It is the neat way to get "the top one or two things per person". USING and NATURAL are shorter ways to write the join condition.

Imagine a teacher walking down the line of students and, for each one, opening that student's own folder to pull out their best drawing. The folder search depends on which student you are standing next to. That is LATERAL.

Tiny example: customers Acme, Globex and Initech. For each, LATERAL finds the single biggest order: Acme 250, Globex 999. Initech has no orders, so LEFT JOIN LATERAL keeps it with an empty (NULL) value. If two tables both have a column called id, USING (id) joins on it and shows id only once.

**Words to know**
- **LATERAL**: lets a subquery in FROM see columns from tables listed before it.
- **Top-N per group**: the best N rows for each group, like each customer's top order.
- **USING**: a join shorthand when both tables have a column with the same name.
- **NATURAL JOIN**: joins automatically on every column with a shared name; risky because adding a column can change the result.

## LATERAL: a for-each loop in FROM

Normally a subquery in `FROM` cannot see other tables in the same `FROM`. `LATERAL` lifts that rule:
the subquery is re-evaluated for every row of the preceding table, like a correlated subquery that
can return several rows and columns.

```sql setup
CREATE TABLE customers (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE orders (id int PRIMARY KEY, customer_id int REFERENCES customers(id), amount numeric(10,2), placed date);
INSERT INTO customers VALUES (1, 'Acme'), (2, 'Globex'), (3, 'Initech');
INSERT INTO orders VALUES
  (100, 1, 250, '2024-01-05'), (101, 1, 80, '2024-02-10'), (102, 1, 130, '2024-03-02'),
  (103, 2, 999, '2024-02-12'), (104, 2, 15, '2024-04-01');
```

```sql run
-- The two most recent orders per customer
SELECT c.name, recent.id AS order_id, recent.placed::text AS placed
FROM customers c
CROSS JOIN LATERAL (
  SELECT o.id, o.placed
  FROM orders o
  WHERE o.customer_id = c.id        -- references c: only legal because of LATERAL
  ORDER BY o.placed DESC
  LIMIT 2
) AS recent
ORDER BY c.id, recent.placed DESC;
```

`CROSS JOIN LATERAL` drops customers with no orders (Initech). Use `LEFT JOIN LATERAL (...) ON true`
to keep them:

```sql run
SELECT c.name, latest.amount
FROM customers c
LEFT JOIN LATERAL (
  SELECT o.amount FROM orders o WHERE o.customer_id = c.id ORDER BY o.placed DESC LIMIT 1
) AS latest ON true
ORDER BY c.id;
```

LATERAL is also how you call set-returning functions per row (`unnest`, `jsonb_array_elements`,
`generate_series`), and it lets you compute an expression once and reuse it:

```sql run
SELECT o.id, calc.net, calc.tax
FROM orders o
CROSS JOIN LATERAL (SELECT o.amount * 0.8 AS net, o.amount * 0.2 AS tax) AS calc
ORDER BY o.id;
```

## USING and NATURAL JOIN

When the join columns share a name, `USING (col)` is shorthand for `ON a.col = b.col` and returns
the column **once**. `NATURAL JOIN` joins on *all* same-named columns — a future `created_at` column
added to both tables silently changes the join, so most teams forbid it.

```sql run
CREATE TABLE a (id int, v text);
CREATE TABLE b (id int, w text);
INSERT INTO a VALUES (1, 'x'), (2, 'y');
INSERT INTO b VALUES (1, 'p'), (3, 'q');
SELECT * FROM a JOIN b USING (id) ORDER BY id;       -- one id column
```

## Exercise: biggest order per customer

Using LATERAL, return `name, biggest` (the largest order amount) for every customer including those
without orders (NULL), ordered by name.

```sql exercise id=biggest
SELECT c.name, NULL::numeric AS biggest -- TODO: LEFT JOIN LATERAL
FROM customers c
ORDER BY c.name;
```

```text expect id=biggest
name	biggest
Acme	250.00
Globex	999.00
Initech	NULL
```

```sql solution id=biggest
SELECT c.name, big.amount AS biggest
FROM customers c
LEFT JOIN LATERAL (
  SELECT o.amount FROM orders o WHERE o.customer_id = c.id ORDER BY o.amount DESC LIMIT 1
) AS big ON true
ORDER BY c.name;
```

## Interview check

- **What does LATERAL add over a normal subquery in FROM?**
  > The subquery may reference columns from FROM items to its left and is evaluated per row,
  > effectively a correlated subquery that can return multiple rows and columns. It is the natural
  > way to express "top N per group" or to call a set-returning function per row.
- **LATERAL vs window function for top-N per group?**
  > Both work. LATERAL with `LIMIT N` can use an index on `(customer_id, placed DESC)` and stop
  > early per group — great when groups are large and N is small. Window functions scan and rank every row.
- **Why avoid NATURAL JOIN?**
  > It joins on every column pair with matching names, so adding a column to either table can
  > silently change the query's meaning. `USING` or explicit `ON` makes the join columns visible.
- **How do you keep rows with no LATERAL match?**
  > `LEFT JOIN LATERAL (...) ON true` — the `ON true` is required syntax because the correlation
  > already lives inside the subquery.
