---
title: Semi and anti joins — EXISTS, NOT EXISTS and the NOT IN trap
description: Find rows that have a match, and rows that have none, without duplicating or losing data.
minutes: 12
objectives:
  - Express semi joins with EXISTS / IN and anti joins with NOT EXISTS / LEFT JOIN ... IS NULL
  - Explain why NOT IN breaks in the presence of NULL
  - Choose the right form for readability and performance
---

## Explain it like I'm 10

Sometimes you only need to know whether a match exists, not see it. A semi join finds rows that have at least one partner. An anti join finds rows that have none. Both avoid duplicate rows that a normal join can create.

Think of a class register. "Which children brought at least one library book?" is a semi join; you tick each child once, even if they brought five books. "Which children brought no book?" is an anti join.

Tiny example: customers Ana, Bo and Cy. Ana has 3 orders, Bo has 1, Cy has 0. EXISTS returns Ana and Bo once each. NOT EXISTS returns Cy. NOT IN can go wrong: if any order has an empty customer id, it returns nobody.

**Words to know**
- **Semi join**: keep rows that have at least one match, each shown once.
- **Anti join**: keep rows that have no match at all.
- **EXISTS**: true if a small inner query finds any row.
- **NOT EXISTS**: true if the inner query finds nothing.
- **Subquery**: a query inside another query.
- **NOT IN trap**: a single NULL in the list makes NOT IN return no rows.

## Semi join: "customers who have at least one order"

```sql setup
CREATE TABLE customers (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE orders (id int PRIMARY KEY, customer_id int, amount numeric(10,2) NOT NULL);
INSERT INTO customers VALUES (1, 'Acme'), (2, 'Globex'), (3, 'Initech'), (4, 'Umbrella');
INSERT INTO orders VALUES (100, 1, 250), (101, 1, 80), (102, 2, 999), (103, NULL, 42);
```

A plain JOIN would repeat Acme twice (two orders). A semi join returns each customer at most once
and never adds columns from the other table.

```sql run
SELECT c.name
FROM customers c
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)
ORDER BY c.name;

-- Equivalent with IN
SELECT c.name FROM customers c
WHERE c.id IN (SELECT customer_id FROM orders)
ORDER BY c.name;
```

`SELECT 1` inside EXISTS is a convention: the planner stops at the first matching row and ignores
the select list.

## Anti join: "customers with no orders"

Three ways. Two are correct; one is a trap.

```sql run
-- 1. NOT EXISTS (preferred: NULL-safe, optimises well)
SELECT c.name FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)
ORDER BY c.name;

-- 2. LEFT JOIN ... IS NULL (works, slightly noisier)
SELECT c.name FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.id IS NULL
ORDER BY c.name;

-- 3. NOT IN: returns NOTHING because orders.customer_id contains a NULL
SELECT c.name FROM customers c
WHERE c.id NOT IN (SELECT customer_id FROM orders)
ORDER BY c.name;
```

Why does 3 fail? `c.id NOT IN (1, 1, 2, NULL)` means `c.id <> 1 AND c.id <> 1 AND c.id <> 2 AND c.id <> NULL`.
The last comparison is unknown, so the conjunction is at best unknown, never true, and WHERE drops every row.
It "works" until the first NULL appears in production data.

```sql run
-- NOT IN only becomes safe if you exclude NULLs explicitly
SELECT c.name FROM customers c
WHERE c.id NOT IN (SELECT customer_id FROM orders WHERE customer_id IS NOT NULL)
ORDER BY c.name;
```

## Exercise: customers with an order over 200

Return names of customers that have at least one order with `amount > 200`, each once, ordered by name.
Use `EXISTS`.

```sql exercise id=semi
SELECT c.name FROM customers c
-- TODO
ORDER BY c.name;
```

```text expect id=semi
name
Acme
Globex
```

```sql solution id=semi
SELECT c.name FROM customers c
WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id AND o.amount > 200)
ORDER BY c.name;
```

## Exercise: orders without a customer

Return `id, amount` of orders whose `customer_id` does not match any customer (including NULL),
using `NOT EXISTS`, ordered by id.

```sql exercise id=anti
SELECT o.id, o.amount FROM orders o
-- TODO
ORDER BY o.id;
```

```text expect id=anti
id	amount
103	42.00
```

```sql solution id=anti
SELECT o.id, o.amount FROM orders o
WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.id = o.customer_id)
ORDER BY o.id;
```

## Interview check

- **`IN` vs `EXISTS` — which is faster?**
  > In modern Postgres both are usually planned as the same semi join (hash or merge), so
  > performance is equal; choose for readability. `EXISTS` is the safe default for correlated checks
  > with multiple columns.
- **Why is `NOT IN (subquery)` dangerous?**
  > If the subquery returns any NULL, the predicate can never be true, so the query returns zero
  > rows with no error. It also optimises worse (no anti-join plan) than `NOT EXISTS`.
- **How does a semi join differ from an inner join?**
  > A semi join returns each outer row at most once and exposes no columns from the inner table;
  > an inner join repeats the outer row per match and exposes both sides.
- **Write "find departments with no employees" in two correct ways.**
  > `NOT EXISTS (SELECT 1 FROM employees e WHERE e.dept_id = d.id)` and
  > `LEFT JOIN employees e ON e.dept_id = d.id WHERE e.id IS NULL`.
