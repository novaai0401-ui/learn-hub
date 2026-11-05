---
title: Window basics and ranking functions
description: Compute per-row results over a set of related rows without collapsing them, and rank within groups.
minutes: 13
objectives:
  - Explain OVER, PARTITION BY and ORDER BY in a window
  - Choose between ROW_NUMBER, RANK, DENSE_RANK and NTILE
  - Solve top-N per group with a ranked subquery
---

## Explain it like I'm 10

A window function looks at a group of related rows but, unlike GROUP BY, keeps every row. You can put a rank or a total next to each row without squashing them.

Think of a running race in each year group. Every child keeps their own result card, and you simply write "1st", "2nd", "3rd" on it, counted only among their own year. Nobody's card disappears.

Tiny example: in Sales, Ann earns 90, Bob 90, Cy 70. row_number gives 1, 2, 3. rank gives 1, 1, 3 (it skips 2 after a tie). dense_rank gives 1, 1, 2. To get exactly two people per department, filter row_number up to 2 (with a tie-breaker); rank up to 2 could return more when people tie.

**Words to know**
- **Window function**: a calculation over related rows that keeps every row.
- **OVER**: the clause that defines the window.
- **PARTITION BY**: splits rows into groups for the window, like year groups.
- **row_number**: numbers rows 1, 2, 3 with no ties.
- **rank**: equal values share a rank, and the next rank is skipped.
- **dense_rank**: equal values share a rank, with no gaps after.

## GROUP BY collapses; windows do not

```sql setup
CREATE TABLE employees (id int PRIMARY KEY, name text NOT NULL, dept text NOT NULL, salary int NOT NULL);
INSERT INTO employees VALUES
  (1, 'Ava', 'Eng', 120), (2, 'Ben', 'Eng', 100), (3, 'Cara', 'Eng', 100),
  (4, 'Dan', 'Sales', 70), (5, 'Eve', 'Sales', 90), (6, 'Finn', 'Ops', 60), (7, 'Gus', 'Sales', 90);
```

A window function computes a value for **each row** from a "window" of related rows defined by
`OVER (PARTITION BY ... ORDER BY ...)`. Rows stay in the output.

```sql run
SELECT name, dept, salary,
       sum(salary) OVER (PARTITION BY dept) AS dept_total,
       round(100.0 * salary / sum(salary) OVER (PARTITION BY dept)) AS pct_of_dept
FROM employees
ORDER BY dept, salary DESC, name;
```

Windows are evaluated **after** WHERE, GROUP BY and HAVING but before the final ORDER BY / LIMIT.
That is why you cannot put a window function in `WHERE`: wrap the query and filter outside.

## The ranking family

```sql run
SELECT dept, name, salary,
       row_number() OVER w AS row_number,
       rank()       OVER w AS rank,
       dense_rank() OVER w AS dense_rank,
       ntile(2)     OVER w AS half
FROM employees
WINDOW w AS (PARTITION BY dept ORDER BY salary DESC)
ORDER BY dept, salary DESC, name;
```

| Function | Ties (100, 100, 90) |
|---|---|
| `row_number()` | 1, 2, 3: unique, arbitrary among ties unless you add a tie-breaker |
| `rank()` | 1, 1, 3: gaps after ties (Olympic ranking) |
| `dense_rank()` | 1, 1, 2: no gaps |
| `ntile(n)` | splits the partition into n roughly equal buckets |

The `WINDOW w AS (...)` clause names a window definition so several functions can share it.

## Exercise: dense rank within department

Return `dept, name, rnk` where `rnk` is the dense rank of salary (highest = 1) inside each department.
Order by dept, rnk, name.

```sql exercise id=dense-rank
SELECT dept, name
       -- TODO: , dense_rank() OVER (...) AS rnk
FROM employees
ORDER BY dept, name;
```

```text expect id=dense-rank
dept	name	rnk
Eng	Ava	1
Eng	Ben	2
Eng	Cara	2
Ops	Finn	1
Sales	Eve	1
Sales	Gus	1
Sales	Dan	2
```

```sql solution id=dense-rank
SELECT dept, name, dense_rank() OVER (PARTITION BY dept ORDER BY salary DESC) AS rnk
FROM employees
ORDER BY dept, rnk, name;
```

## Exercise: top two per department

Return exactly two people per department (fewer if the department is smaller): highest salary first,
ties broken by lower `id`. Output `dept, name` ordered by dept and then that ranking.

```sql exercise id=top2
SELECT dept, name
FROM (
  SELECT dept, name, salary, id
         -- TODO: add row_number() AS rn
  FROM employees
) t
-- TODO: WHERE rn <= 2
ORDER BY dept, name;
```

```text expect id=top2
dept	name
Eng	Ava
Eng	Ben
Ops	Finn
Sales	Eve
Sales	Gus
```

```sql solution id=top2
SELECT dept, name
FROM (
  SELECT dept, name,
         row_number() OVER (PARTITION BY dept ORDER BY salary DESC, id) AS rn
  FROM employees
) t
WHERE rn <= 2
ORDER BY dept, rn;
```

## Interview check

- **ROW_NUMBER vs RANK vs DENSE_RANK?**
  > All number rows by the window order. ROW_NUMBER is always unique; RANK gives ties the same number
  > and leaves gaps; DENSE_RANK gives ties the same number with no gaps.
- **Why can't you use a window function in WHERE?**
  > WHERE is evaluated before windows are computed. Put the window in a subquery or CTE and filter the
  > outer query (or use `QUALIFY` in engines that have it; Postgres does not).
- **"Top 3 salaries per department, including ties" — which function?**
  > `dense_rank() <= 3` if "top 3 distinct salaries", `rank() <= 3` if "people in the top 3 positions",
  > `row_number() <= 3` if exactly three rows per department.
- **Window function vs GROUP BY?**
  > GROUP BY returns one row per group; a window keeps every row and attaches the group-level value,
  > so you can compare each row to its group (salary vs department average) in one pass.
