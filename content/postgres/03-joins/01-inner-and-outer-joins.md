---
title: INNER, LEFT, RIGHT and FULL joins
description: How each join treats unmatched rows, and the ON vs WHERE distinction that trips up most candidates.
minutes: 14
objectives:
  - Write INNER, LEFT, RIGHT and FULL OUTER joins
  - Predict row counts for each join type
  - Explain why filtering the right table in WHERE turns a LEFT JOIN into an INNER JOIN
---

## Explain it like I'm 10

Data is split across tables, so you often need to match rows from two tables, like customers and their orders. A join does the matching. The join type decides what happens to rows that have no partner.

Think of a school dance. INNER JOIN shows only pairs who found a partner. LEFT JOIN shows every child from the left line, even those standing alone. RIGHT keeps the right line, and FULL keeps everyone.

Tiny example: customers Ana, Bo and Cy; only Ana and Bo have orders. INNER JOIN gives 2 people. LEFT JOIN gives 3, with Cy showing an empty order. Putting a filter in WHERE instead of ON can quietly throw Cy away again.

**Words to know**
- **Join**: combining rows from two tables that match on some column.
- **INNER JOIN**: keeps only rows that matched on both sides.
- **LEFT JOIN**: keeps every row from the left table; missing partners become NULL.
- **RIGHT / FULL JOIN**: keep every row from the right table, or from both.
- **ON**: the matching rule used while joining.
- **WHERE vs ON**: WHERE filters after the join, so it can remove the unmatched rows a LEFT JOIN kept.

## The data

```sql setup
CREATE TABLE customers (id int PRIMARY KEY, name text NOT NULL, country text NOT NULL);
CREATE TABLE orders (
  id int PRIMARY KEY, customer_id int REFERENCES customers(id), amount numeric(10,2) NOT NULL, placed date NOT NULL
);
INSERT INTO customers VALUES
  (1, 'Acme',    'US'),
  (2, 'Globex',  'DE'),
  (3, 'Initech', 'US'),
  (4, 'Umbrella','UK');
INSERT INTO orders VALUES
  (100, 1, 250.00, '2024-01-05'),
  (101, 1,  80.00, '2024-02-10'),
  (102, 2, 999.00, '2024-02-12'),
  (103, NULL, 42.00, '2024-03-01');   -- guest checkout: no customer
```

Four customers; `Initech` and `Umbrella` never ordered, and order 103 has no customer (guest checkout).

```sql run
SELECT id, name, country FROM customers ORDER BY id;
SELECT id, customer_id, amount FROM orders ORDER BY id;
```

## INNER JOIN: only matches

```sql run
SELECT c.name, o.id AS order_id, o.amount
FROM customers c
JOIN orders o ON o.customer_id = c.id
ORDER BY o.id;
```

## LEFT JOIN: keep every left row

Unmatched left rows get NULLs for the right-hand columns. This is the join for "all customers, with
their orders if any".

```sql run
SELECT c.name, o.id AS order_id, o.amount
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
ORDER BY c.id, o.id;
```

## RIGHT and FULL

`RIGHT JOIN` is a `LEFT JOIN` with the tables swapped; most teams rewrite it as LEFT for readability.
`FULL OUTER JOIN` keeps unmatched rows from **both** sides.

```sql run
SELECT c.name, o.id AS order_id, o.amount
FROM customers c
FULL JOIN orders o ON o.customer_id = c.id
ORDER BY c.id NULLS LAST, o.id;
```

## ON vs WHERE: the interview classic

With a LEFT JOIN, a condition on the right table belongs in `ON`. Put it in `WHERE` and the NULLs
produced for unmatched rows fail the test, silently turning your outer join into an inner join.

```sql run
-- Intention: all customers, and their orders from February (if any)
SELECT c.name, o.id AS order_id
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.placed >= '2024-02-01' AND o.placed < '2024-03-01'
ORDER BY c.id, o.id;
```

```sql run
-- Same condition in WHERE: customers without February orders disappear
SELECT c.name, o.id AS order_id
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.placed >= '2024-02-01' AND o.placed < '2024-03-01'
ORDER BY c.id, o.id;
```

## Exercise: order totals including zero

Return `name` and `total` (sum of order amounts, `0` for customers with no orders) for every
customer, ordered by name.

```sql exercise id=totals
SELECT c.name, 0 AS total -- TODO
FROM customers c
ORDER BY c.name;
```

```text expect id=totals
name	total
Acme	330.00
Globex	999.00
Initech	0
Umbrella	0
```

```sql solution id=totals
SELECT c.name, coalesce(sum(o.amount), 0) AS total
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY c.name;
```

## Exercise: US customers with orders over 100

Return `name, order_id` for US customers, showing orders over 100 if they have any and NULL
otherwise. Every US customer must appear. Order by name.

```sql exercise id=usbig
SELECT c.name, o.id AS order_id
FROM customers c
-- TODO: LEFT JOIN with the amount condition in the right place, and the country filter in the right place
ORDER BY c.name;
```

```text expect id=usbig
name	order_id
Acme	100
Initech	NULL
```

```sql solution id=usbig
SELECT c.name, o.id AS order_id
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.amount > 100
WHERE c.country = 'US'
ORDER BY c.name;
```

## Interview check

- **What is the difference between putting a predicate in `ON` versus `WHERE`?**
  > For INNER joins, none (the planner treats them identically). For OUTER joins, `ON` decides which
  > rows *match* (unmatched left rows survive with NULLs); `WHERE` filters the joined result, so a
  > condition on the nullable side removes the unmatched rows and makes the join effectively inner.
- **A LEFT JOIN returns more rows than the left table has. Why?**
  > One-to-many matches: each left row is repeated once per matching right row. Aggregating after
  > the join (or joining to a pre-aggregated subquery) fixes inflated sums.
- **When do you need a FULL OUTER JOIN?**
  > Reconciliation: comparing two sources and showing rows present in only one of them, e.g.
  > ledger vs bank statement, with `WHERE a.id IS NULL OR b.id IS NULL` to show mismatches only.
- **Do `JOIN` and `INNER JOIN` differ? What about `a, b` in FROM?**
  > No; `JOIN` defaults to inner. Comma joins with the condition in WHERE are equivalent for inner
  > joins but cannot express outer joins and are easy to turn into accidental cross joins.
