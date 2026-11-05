---
title: Subqueries and CTEs (including recursive)
description: Scalar, correlated and derived-table subqueries, WITH clauses, and walking hierarchies with WITH RECURSIVE.
minutes: 13
objectives:
  - Use scalar, correlated and derived-table subqueries
  - Refactor nested subqueries into readable CTEs
  - Walk a tree and generate series with WITH RECURSIVE
---

## Explain it like I'm 10

A subquery is a query inside another query. It can return one value, a list, or a whole temporary table. A correlated subquery refers to the outer query's row and runs per row. CTEs, written with WITH, give a subquery a name so the main query is easier to read. Recursive CTEs can walk through trees, like an org chart.

Think of a family tree. A recursive CTE starts with grandma, then finds her children, then their children, and keeps going until there are no more.

Example: WITH dept_avg AS (SELECT dept, AVG(salary) AS avg_sal FROM emp GROUP BY dept) names the department averages so the main query can join to them. A recursive CTE starting at Root (who has no manager) lists every employee under them with a depth: 0 for Root, 1 for Mia and Pia, 2 for their reports.

**Words to know**
- **Subquery**: a query nested inside another.
- **Scalar subquery**: returns exactly one value.
- **Correlated subquery**: references columns from the outer query.
- **Derived table**: a subquery used in FROM.
- **CTE (Common Table Expression)**: a named subquery defined with WITH.
- **WITH RECURSIVE**: a CTE that refers to itself to walk hierarchies.

## Kinds of subquery

```sql setup
CREATE TABLE emp (id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL,
                  salary INTEGER NOT NULL, manager_id INTEGER);
INSERT INTO emp VALUES
  (1,'Root','exec',300,NULL),(2,'Mia','eng',200,1),(3,'Noah','eng',150,2),
  (4,'Ola','eng',120,2),(5,'Pia','sales',180,1),(6,'Quin','sales',90,5);
```

| Kind | Example | Notes |
|---|---|---|
| Scalar | `(SELECT MAX(salary) FROM emp)` | must return one row, one column |
| Correlated | `WHERE salary > (SELECT AVG(salary) FROM emp i WHERE i.dept = o.dept)` | references the outer row; conceptually re-run per row |
| Derived table | `FROM (SELECT dept, AVG(salary) a FROM emp GROUP BY dept) d` | needs an alias in MySQL |
| IN / EXISTS | see the joins module | semi/anti-joins |

```sql run
-- earning above their department average (correlated)
SELECT o.name, o.dept, o.salary
FROM emp o
WHERE o.salary > (SELECT AVG(i.salary) FROM emp i WHERE i.dept = o.dept)
ORDER BY o.name;
```

## CTEs

A `WITH` clause names a subquery so you can read top-down and reference it more than once.
MySQL supports CTEs from **8.0** (5.7 does not).

```sql run
WITH dept_avg AS (
  SELECT dept, AVG(salary) AS avg_sal FROM emp GROUP BY dept
)
SELECT e.name, e.salary, CAST(d.avg_sal AS INTEGER) AS dept_avg
FROM emp e JOIN dept_avg d ON d.dept = e.dept
WHERE e.salary > d.avg_sal
ORDER BY e.name;
```

The eng average is 470 / 3 = 156.67; SQLite's `CAST(... AS INTEGER)` truncates it to 156. In
MySQL write `CAST(d.avg_sal AS SIGNED)`, which **rounds** and prints 157, or `FLOOR(d.avg_sal)`
for 156.

> **MySQL dialect note.** MySQL may *merge* a CTE/derived table into the outer query or
> *materialize* it into an internal temp table; `EXPLAIN` shows `<derived2>` for the latter.
> Hints `MERGE` / `NO_MERGE` control it.

## WITH RECURSIVE

An anchor member, `UNION ALL`, and a recursive member that references the CTE. Recursion
stops when the recursive member returns no rows.

```sql run
WITH RECURSIVE chain AS (
  SELECT id, name, manager_id, 0 AS depth FROM emp WHERE manager_id IS NULL
  UNION ALL
  SELECT e.id, e.name, e.manager_id, c.depth + 1
  FROM emp e JOIN chain c ON e.manager_id = c.id
)
SELECT name, depth FROM chain ORDER BY depth, name;
```

```sql run
WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 5)
SELECT x FROM n ORDER BY x;
```

> **MySQL dialect note.** `cte_max_recursion_depth` (default 1000) aborts runaway
> recursion with an error. A cycle in the data (A manages B manages A) loops until that limit;
> guard with a depth column or a path string.

## Exercise: everyone under Mia

Return `name` of every employee who reports to Mia directly or indirectly (not Mia
herself). Order by name.

```sql exercise id=under-mia
WITH RECURSIVE sub AS (
  SELECT id, name FROM emp WHERE name = 'Mia'
  -- TODO: UNION ALL the recursive step
)
SELECT name FROM sub WHERE name <> 'Mia' ORDER BY name;
```

```text expect id=under-mia
name
Noah
Ola
```

```sql solution id=under-mia
WITH RECURSIVE sub AS (
  SELECT id, name FROM emp WHERE name = 'Mia'
  UNION ALL
  SELECT e.id, e.name FROM emp e JOIN sub s ON e.manager_id = s.id
)
SELECT name FROM sub WHERE name <> 'Mia' ORDER BY name;
```

## Exercise: top earner per department

Return `dept`, `name`, `salary` of the highest-paid person in each department using a
subquery (no window functions). Order by dept.

```sql exercise id=top-per-dept
SELECT dept, name, salary FROM emp
ORDER BY dept;
```

```text expect id=top-per-dept
dept	name	salary
eng	Mia	200
exec	Root	300
sales	Pia	180
```

```sql solution id=top-per-dept
SELECT e.dept, e.name, e.salary
FROM emp e
JOIN (SELECT dept, MAX(salary) AS m FROM emp GROUP BY dept) x
  ON x.dept = e.dept AND x.m = e.salary
ORDER BY e.dept;
```

## Interview check

- **Correlated vs non-correlated subquery?**
  > A correlated subquery references outer columns and is logically evaluated per outer row; a non-correlated one runs once. The optimizer may decorrelate either.
- **CTE vs derived table vs view?**
  > CTE: named, query-scoped, referenceable several times and recursive. Derived table: inline, single use. View: stored definition reusable across queries.
- **Which MySQL version added CTEs and window functions?**
  > 8.0. On 5.7 you emulate with derived tables and user variables.
- **How do you stop an infinite recursive CTE?**
  > A termination predicate in the recursive member; MySQL also stops at `cte_max_recursion_depth` with an error.
