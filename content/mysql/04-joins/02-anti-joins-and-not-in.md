---
title: Semi-joins, anti-joins and the NOT IN trap
description: EXISTS vs IN, three ways to find rows with no match, and why NOT IN with a NULL returns nothing.
minutes: 11
objectives:
  - Write semi-joins with EXISTS / IN
  - Write anti-joins with NOT EXISTS and LEFT JOIN ... IS NULL
  - Explain why NOT IN over a nullable column returns no rows
---

## Explain it like I'm 10

A semi-join asks "which rows have at least one match?" An anti-join asks "which rows have no match at all?" There are several ways to write them. One common way, NOT IN with a list that contains NULL, quietly returns no rows at all, which surprises many people.

Think of finding pupils who did not hand in homework. You compare the class list with the pile of homework. If one homework sheet has no name on it (NULL), NOT IN says "I can't be sure about anyone", and lists nobody.

Example: customers 1, 2, 3; orders by customers 1 and NULL. WHERE id NOT IN (SELECT customer_id FROM orders) returns nothing. NOT EXISTS, or a LEFT JOIN with IS NULL, correctly returns 2 and 3.

**Words to know**
- **Semi-join**: rows with at least one match, often EXISTS or IN.
- **Anti-join**: rows with no match.
- **EXISTS / NOT EXISTS**: tests whether a subquery returns any row.
- **NOT IN trap**: any NULL in the list makes the condition unknown for all rows.
- **LEFT JOIN ... IS NULL**: another anti-join pattern.

## Semi-join: "has at least one"

```sql setup
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE sales (id INTEGER PRIMARY KEY, product_id INTEGER, qty INTEGER NOT NULL);
INSERT INTO products VALUES (1,'Pen'),(2,'Ink'),(3,'Pad'),(4,'Clip');
INSERT INTO sales VALUES (1,1,5),(2,1,2),(3,3,1),(4,NULL,9);
```

```sql run
SELECT p.id, p.name
FROM products p
WHERE EXISTS (SELECT 1 FROM sales s WHERE s.product_id = p.id)
ORDER BY p.id;
```

A plain `JOIN` would return Pen twice (two sales). `EXISTS` / `IN` return each left row
once. MySQL 8 rewrites both into semi-join strategies (FirstMatch, LooseScan, Materialization,
DuplicateWeedout) so they are usually equally fast.

## Anti-join: "has none"

Two safe forms:

```sql run
SELECT p.name FROM products p
WHERE NOT EXISTS (SELECT 1 FROM sales s WHERE s.product_id = p.id)
ORDER BY p.name;
```

```sql run
SELECT p.name FROM products p
LEFT JOIN sales s ON s.product_id = p.id
WHERE s.id IS NULL           -- test a NOT NULL column of the right table
ORDER BY p.name;
```

## The NOT IN trap

`x NOT IN (a, b, NULL)` means `x <> a AND x <> b AND x <> NULL`. The last comparison is
UNKNOWN, so the whole predicate is never TRUE and **no rows come back**:

```sql run
SELECT p.name FROM products p
WHERE p.id NOT IN (SELECT product_id FROM sales)
ORDER BY p.name;
```

Empty result: sale 4 has `product_id = NULL`. Fix it with `NOT EXISTS`, or filter
`WHERE product_id IS NOT NULL` inside the subquery. `IN` (positive) is not affected,
because one TRUE is enough.

## Exercise: fix the report

The query below should list the names of products never sold but returns nothing. Fix it
while keeping `NOT IN`.

```sql exercise id=fix-not-in
SELECT name FROM products
WHERE id NOT IN (SELECT product_id FROM sales)
ORDER BY name;
```

```text expect id=fix-not-in
name
Clip
Ink
```

```sql solution id=fix-not-in
SELECT name FROM products
WHERE id NOT IN (SELECT product_id FROM sales WHERE product_id IS NOT NULL)
ORDER BY name;
```

## Exercise: orphan sales

Return the `id` of every sale whose product does not exist in `products` (including NULL
product ids). Order by id.

```sql exercise id=orphans
SELECT s.id FROM sales s
-- TODO
ORDER BY s.id;
```

```text expect id=orphans
id
4
```

```sql solution id=orphans
SELECT s.id FROM sales s
LEFT JOIN products p ON p.id = s.product_id
WHERE p.id IS NULL
ORDER BY s.id;
```

## Interview check

- **Why does `NOT IN (subquery)` return zero rows?**
  > The subquery produced a NULL; `x <> NULL` is UNKNOWN, so the AND chain is never TRUE. Use `NOT EXISTS`.
- **EXISTS vs IN: which is faster in MySQL?**
  > In MySQL 8 the optimizer converts both to semi-joins, so usually the same. Prefer `EXISTS`/`NOT EXISTS` for correlated, NULL-safe logic.
- **In the LEFT JOIN anti-join, which column do you test for NULL?**
  > The join key or primary key of the right table (a NOT NULL column), never a nullable data column.
- **What is a semi-join?**
  > A join that returns each left row at most once if any match exists, without exposing right columns.
