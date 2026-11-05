---
title: Scalar, correlated and derived-table subqueries
description: Nest queries in SELECT, WHERE and FROM, and know when a subquery runs once versus once per row.
minutes: 12
objectives:
  - Use scalar subqueries in SELECT and WHERE
  - Write correlated subqueries and reason about their cost
  - Use derived tables (subqueries in FROM) and ANY/ALL comparisons
---

## Explain it like I'm 10

A subquery is a question inside a question. It can give one value, a list, or a whole little table. Some run once; a correlated one runs again for each row because it uses that row's values.

Think of asking, "Who is taller than the class average?" First you work out the average once, then compare each child. Now ask, "Who is taller than the average of their own team?" You must work out a different average for each child's team. That is correlated.

Tiny example: Ann (Sales, 50), Bob (Sales, 70), Cy (IT, 60). Sales average is 60, so Bob is above his department average. Cy equals IT's average, so he is not.

**Words to know**
- **Scalar subquery**: returns exactly one value.
- **Correlated subquery**: refers to the outer row, so it is evaluated per row.
- **Derived table**: a subquery in FROM, used like a temporary table.
- **ANY / ALL**: compare a value with some, or every, value in a list.

## Three places a subquery can live

```sql setup
CREATE TABLE employees (id int PRIMARY KEY, name text NOT NULL, dept text NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES
  (1, 'Ava', 'Eng', 120), (2, 'Ben', 'Eng', 100), (3, 'Cara', 'Eng', 100),
  (4, 'Dan', 'Sales', 70), (5, 'Eve', 'Sales', 90), (6, 'Finn', 'Ops', 60);
```

| Position | Must return | Example |
|---|---|---|
| `SELECT` list / `WHERE` comparison | exactly one row, one column (scalar) | `salary > (SELECT avg(salary) FROM employees)` |
| `WHERE ... IN / EXISTS / ANY` | a set | `dept IN (SELECT ...)` |
| `FROM` (derived table) | any table; needs an alias in older versions | `FROM (SELECT ...) AS t` |

A **scalar** subquery that returns more than one row is a runtime error; one that returns zero rows yields NULL.

```sql run
SELECT name, salary,
       salary - (SELECT round(avg(salary)) FROM employees) AS vs_company_avg
FROM employees
ORDER BY id;
```

## Correlated subqueries

A **correlated** subquery references the outer row, so conceptually it runs once per outer row.
The planner often rewrites `EXISTS`/`IN` forms into joins, but a correlated scalar subquery in the
SELECT list usually really does execute per row (fine with an index, painful without one).

```sql run
-- Each employee next to their department's average
SELECT e.name, e.dept, e.salary,
       (SELECT round(avg(x.salary), 2) FROM employees x WHERE x.dept = e.dept) AS dept_avg
FROM employees e
ORDER BY e.id;
```

## Derived tables

Aggregate first, then join or filter the result as if it were a table:

```sql run
SELECT d.dept, d.headcount, d.top_salary
FROM (SELECT dept, count(*) AS headcount, max(salary) AS top_salary
      FROM employees GROUP BY dept) AS d
WHERE d.headcount > 1
ORDER BY d.dept;
```

## ANY and ALL

`x > ALL (subquery)` is true when x beats every value; `x = ANY (subquery)` is the same as `IN`.
Beware: `x > ALL (...)` over an empty set is **true**, and if the set contains a NULL the result can be NULL.

```sql run
SELECT name, salary FROM employees
WHERE salary > ALL (SELECT salary FROM employees WHERE dept = 'Sales')
ORDER BY id;
```

## Exercise: above their department average

Return `name` of employees whose salary is strictly greater than the average salary of **their own**
department, ordered by name.

```sql exercise id=above-dept-avg
SELECT e.name
FROM employees e
-- TODO: WHERE with a correlated subquery
ORDER BY e.name;
```

```text expect id=above-dept-avg
name
Ava
Eve
```

```sql solution id=above-dept-avg
SELECT e.name
FROM employees e
WHERE e.salary > (SELECT avg(x.salary) FROM employees x WHERE x.dept = e.dept)
ORDER BY e.name;
```

## Exercise: departments above the company average

Using a derived table, return `dept, avg_salary` (rounded to whole numbers) for departments whose
average salary exceeds the company-wide average, ordered by dept.

```sql exercise id=dept-above-company
SELECT dept, avg_salary
FROM (SELECT dept, round(avg(salary)) AS avg_salary FROM employees GROUP BY dept) AS d
-- TODO: filter with a scalar subquery
ORDER BY dept;
```

```text expect id=dept-above-company
dept	avg_salary
Eng	107
```

```sql solution id=dept-above-company
SELECT dept, avg_salary
FROM (SELECT dept, round(avg(salary)) AS avg_salary FROM employees GROUP BY dept) AS d
WHERE avg_salary > (SELECT avg(salary) FROM employees)
ORDER BY dept;
```

## Interview check

- **What happens if a scalar subquery returns two rows? Zero rows?**
  > Two rows raises "more than one row returned by a subquery used as an expression". Zero rows
  > yields NULL, which then propagates through comparisons.
- **Is a correlated subquery always slow?**
  > No. `EXISTS`/`IN` forms are usually flattened into semi-joins. A correlated scalar subquery in the
  > SELECT list runs per outer row; with an index on the correlation column it is cheap, without one it
  > is O(n*m). Rewriting it as a join to a pre-aggregated derived table or a window function often wins.
- **What is the trap with `NOT IN (subquery)`?**
  > If the subquery returns any NULL, `NOT IN` returns no rows at all (the comparison becomes unknown).
  > Use `NOT EXISTS` instead.
- **`= ANY` vs `IN`?**
  > Equivalent for subqueries. `= ANY` also accepts an array (`id = ANY($1)`), which is how drivers pass
  > a variable-length list as one parameter.
