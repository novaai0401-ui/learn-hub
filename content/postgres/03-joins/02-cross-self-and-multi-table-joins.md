---
title: CROSS joins, self joins and joining many tables
description: Generate combinations, relate a table to itself (org charts, pairs), and chain joins without fan-out.
minutes: 12
objectives:
  - Use CROSS JOIN deliberately and recognise accidental cartesian products
  - Write self joins for hierarchies and pairs
  - Join three or more tables and reason about fan-out
---

## Explain it like I'm 10

Joins can do more than match customers to orders. A cross join makes every possible combination. A self join compares a table with itself, like workers and their bosses who live in the same table. And joining many tables needs care so rows do not multiply.

Imagine an ice cream shop with 3 flavours and 2 cones: every combination gives 6 choices. That is a cross join. A family tree where each person lists their parent from the same list is a self join.

Tiny example: employees Ann (boss: none), Bob (boss: Ann), Cat (boss: Bob). A self join shows "Bob reports to Ann". Joining again finds Cat's skip-level manager: Ann.

**Words to know**
- **CROSS JOIN**: every row of one table paired with every row of the other.
- **Self join**: joining a table to itself using two different nicknames.
- **Alias**: a short nickname for a table inside a query.
- **Fan-out**: when one row matches many rows and totals get counted too many times.
- **Multi-table join**: chaining several joins together in one query.

## CROSS JOIN: every combination

```sql setup
CREATE TABLE employees (
  id int PRIMARY KEY, name text NOT NULL, dept text NOT NULL, salary int NOT NULL, manager_id int REFERENCES employees(id)
);
INSERT INTO employees VALUES
  (1, 'Ada',      'Engineering', 120000, NULL),
  (2, 'Grace',    'Engineering',  95000, 1),
  (3, 'Dennis',   'Engineering',  95000, 2),
  (4, 'Margaret', 'Sales',       110000, 1),
  (5, 'Linus',    'Sales',        70000, 4);
CREATE TABLE sizes (size text PRIMARY KEY);
CREATE TABLE colors (color text PRIMARY KEY);
INSERT INTO sizes VALUES ('S'), ('M');
INSERT INTO colors VALUES ('red'), ('blue'), ('green');
```

```sql run
SELECT s.size, c.color
FROM sizes s
CROSS JOIN colors c
ORDER BY s.size, c.color;        -- 2 x 3 = 6 rows: a product variant matrix
```

A join with a condition that is always true (or a forgotten `ON`) is the same thing. If a query
suddenly returns millions of rows, look for a missing join condition first.

## Self join: who reports to whom

A hierarchy stored in one table (`manager_id` references `employees.id`) is read by joining the table
to itself with two aliases.

```sql run
SELECT e.name AS employee, m.name AS manager
FROM employees e
LEFT JOIN employees m ON m.id = e.manager_id     -- LEFT keeps the CEO (no manager)
ORDER BY e.id;
```

```sql run
-- Employees who earn at least as much as their manager
SELECT e.name, e.salary, m.name AS manager, m.salary AS manager_salary
FROM employees e
JOIN employees m ON m.id = e.manager_id
WHERE e.salary >= m.salary
ORDER BY e.id;
```

## Self join for pairs

To list each pair once, use `a.id < b.id` instead of `<>`, which would give both (A,B) and (B,A).

```sql run
SELECT a.name AS one, b.name AS other
FROM employees a
JOIN employees b ON a.dept = b.dept AND a.id < b.id
ORDER BY a.id, b.id;
```

## Joining three tables and fan-out

Each additional one-to-many join multiplies rows. Aggregate per table **before** joining if you need
sums from more than one child table.

```sql run
CREATE TABLE projects (id int PRIMARY KEY, name text, lead_id int REFERENCES employees(id));
CREATE TABLE tasks (id int PRIMARY KEY, project_id int REFERENCES projects(id), hours int);
INSERT INTO projects VALUES (1, 'Billing', 1), (2, 'Search', 2);
INSERT INTO tasks VALUES (1, 1, 5), (2, 1, 3), (3, 2, 8);

SELECT p.name AS project, e.name AS lead, sum(t.hours) AS hours
FROM projects p
JOIN employees e ON e.id = p.lead_id
LEFT JOIN tasks t ON t.project_id = p.id
GROUP BY p.id, p.name, e.name
ORDER BY p.id;
```

## Exercise: same salary, different people

List pairs of employees with identical salaries, each pair once, as `first_name, second_name`
(the lower id first), ordered by first_name.

```sql exercise id=pairs
SELECT a.name AS first_name, b.name AS second_name
FROM employees a
-- TODO: JOIN employees b ON ...
ORDER BY a.name;
```

```text expect id=pairs
first_name	second_name
Grace	Dennis
```

```sql solution id=pairs
SELECT a.name AS first_name, b.name AS second_name
FROM employees a
JOIN employees b ON a.salary = b.salary AND a.id < b.id
ORDER BY a.name;
```

## Exercise: skip-level manager

Return `employee, grand_manager` for every employee whose manager has a manager, ordered by employee.

```sql exercise id=skiplevel
SELECT e.name AS employee, e.name AS grand_manager -- TODO: two self joins
FROM employees e
ORDER BY e.name;
```

```text expect id=skiplevel
employee	grand_manager
Dennis	Ada
Linus	Ada
```

```sql solution id=skiplevel
SELECT e.name AS employee, gm.name AS grand_manager
FROM employees e
JOIN employees m  ON m.id  = e.manager_id
JOIN employees gm ON gm.id = m.manager_id
ORDER BY e.name;
```

## Interview check

- **How do you list each pair of rows exactly once in a self join?**
  > Join on `a.id < b.id` rather than `a.id <> b.id`; the strict inequality removes mirrored pairs
  > and self-pairs in one go.
- **A report sums `orders.amount` and `payments.amount` after joining both to customers; totals are too high. Why?**
  > Fan-out: joining two one-to-many tables multiplies rows (each order is repeated per payment).
  > Aggregate each child in its own subquery/CTE, then join the aggregates.
- **When is a CROSS JOIN legitimate?**
  > Generating combinations (size x color, dates x regions for a dense report grid), or joining to a
  > single-row parameters table. Otherwise it is usually a bug.
- **How deep a hierarchy can a self join handle?**
  > Only a fixed depth (one join per level). For arbitrary depth you need a recursive CTE.
