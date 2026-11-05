---
title: Inner, outer and self joins
description: How INNER and LEFT JOIN differ, where to put filters, row multiplication, and self joins.
minutes: 12
objectives:
  - Choose INNER vs LEFT JOIN from the question being asked
  - Know why a WHERE filter on the right table turns a LEFT JOIN into an INNER JOIN
  - Predict join cardinality and avoid accidental row multiplication
---

## Explain it like I'm 10

A join combines rows from two tables that are related, like pupils and their classes. An inner join keeps only pairs that match. A left join keeps every row from the first table, filling in blanks when there is no match. Where you put a filter matters, and joining can multiply rows. A table can also be joined to itself.

Think of matching pupils to lockers. Inner join: list only pupils who have a locker. Left join: list every pupil, writing "none" if they have no locker.

Example: pupils Ana (class 1), Leo (no class). Inner join with classes returns only Ana. Left join returns Ana with class 1 and Leo with NULL. A self join on employees finds each person's manager.

**Words to know**
- **JOIN**: combining rows from tables on a condition.
- **INNER JOIN**: only matching rows.
- **LEFT (OUTER) JOIN**: all left rows plus matches, NULL if none.
- **ON vs WHERE**: in an outer join, ON filters before keeping unmatched rows; WHERE filters after.
- **Cardinality**: how many rows match; one-to-many joins multiply rows.
- **Self join**: joining a table to itself.

## The model

A join pairs rows from two tables that satisfy the `ON` condition. **INNER JOIN** keeps only
matched pairs. **LEFT JOIN** keeps every left row; when nothing matches, the right-side
columns are `NULL`. `RIGHT JOIN` is the mirror image (rarely used; swap the tables instead).

```sql setup
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  amount INTEGER NOT NULL,
  status TEXT NOT NULL
);
CREATE TABLE staff (id INTEGER PRIMARY KEY, name TEXT NOT NULL, manager_id INTEGER);
INSERT INTO customers VALUES (1,'Ana','Pune'),(2,'Ben','Delhi'),(3,'Cleo','Pune'),(4,'Dev',NULL);
INSERT INTO orders VALUES
  (10,1,250,'paid'),(11,1,100,'refunded'),(12,2,400,'paid'),(13,3,75,'paid'),(14,NULL,60,'paid');
INSERT INTO staff VALUES (1,'Root',NULL),(2,'Mia',1),(3,'Noah',1),(4,'Ola',2);
```

```sql run
SELECT c.name, o.id AS order_id, o.amount
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
ORDER BY c.id, o.id;
```

Dev has no orders, so he appears once with `NULL`s. Order 14 has no customer and is absent
(it would appear with a `RIGHT JOIN`, or a `FULL OUTER JOIN` which MySQL does **not** have).

> **MySQL dialect note.** MySQL has no `FULL OUTER JOIN`. Emulate it with
> `LEFT JOIN ... UNION ... RIGHT JOIN` (or `UNION ALL` plus an anti-join on the second half).
> MySQL also treats `JOIN`, `INNER JOIN` and `CROSS JOIN` as synonyms; `JOIN` without `ON`
> is a Cartesian product.

## ON vs WHERE in an outer join

The `ON` clause decides *which right rows match*; `WHERE` filters the *result*. Putting a
right-table condition in `WHERE` discards the NULL-extended rows, silently making the join
inner:

```sql run
-- paid orders per customer, keeping customers with none
SELECT c.name, COUNT(o.id) AS paid_orders
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'
GROUP BY c.id, c.name
ORDER BY c.id;
```

Move `o.status = 'paid'` to `WHERE` and Dev vanishes. Note `COUNT(o.id)` rather than
`COUNT(*)`: `COUNT(*)` would count Dev's NULL-extended row as 1.

## Cardinality

Joining one customer to *n* orders yields *n* rows. Join two independent one-to-many
children (orders and addresses) on the same parent and you get *n x m* rows, so `SUM`s
double-count. Aggregate each child in a subquery first, then join.

## Self join

A table joined to itself, typically for hierarchies stored as `parent_id`:

```sql run
SELECT e.name AS employee, m.name AS manager
FROM staff e
LEFT JOIN staff m ON m.id = e.manager_id
ORDER BY e.id;
```

## Exercise: revenue per city

Return `city` and `revenue` (sum of **paid** order amounts) for every city that has at least
one customer, including cities whose customers have no paid orders (revenue `0`). Skip
customers with a NULL city. Order by city.

```sql exercise id=city-revenue
SELECT c.city, 0 AS revenue
FROM customers c
-- TODO: join paid orders and aggregate
WHERE c.city IS NOT NULL
GROUP BY c.city
ORDER BY c.city;
```

```text expect id=city-revenue
city	revenue
Delhi	400
Pune	325
```

```sql solution id=city-revenue
SELECT c.city, COALESCE(SUM(o.amount), 0) AS revenue
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid'
WHERE c.city IS NOT NULL
GROUP BY c.city
ORDER BY c.city;
```

## Exercise: staff with reports

List each manager's `name` and the number of direct `reports`, only for staff who manage
someone. Order by name.

```sql exercise id=reports
SELECT m.name, 0 AS reports
FROM staff m
-- TODO
GROUP BY m.id, m.name
ORDER BY m.name;
```

```text expect id=reports
name	reports
Mia	1
Root	2
```

```sql solution id=reports
SELECT m.name, COUNT(*) AS reports
FROM staff m
JOIN staff e ON e.manager_id = m.id
GROUP BY m.id, m.name
ORDER BY m.name;
```

## Interview check

- **Your LEFT JOIN returns the same rows as an INNER JOIN. Why?**
  > A `WHERE` predicate on a right-table column (other than `IS NULL`) rejects the NULL-extended rows. Move it into `ON`.
- **How do you do a FULL OUTER JOIN in MySQL?**
  > `SELECT ... FROM a LEFT JOIN b ... UNION SELECT ... FROM a RIGHT JOIN b ...`; MySQL has no native FULL JOIN.
- **Why might SUM be inflated after a join?**
  > Fan-out: joining a parent to two one-to-many children multiplies rows. Pre-aggregate each child, then join.
- **COUNT(*) vs COUNT(col) after a LEFT JOIN?**
  > `COUNT(*)` counts rows, including the NULL-extended one; `COUNT(right.col)` skips NULLs and gives 0 for unmatched parents.
- **Which join algorithms does MySQL use?**
  > Nested-loop join (with index lookups on the inner table) and, since 8.0.18, hash join for equi-joins without a usable index. There is no sort-merge join.
