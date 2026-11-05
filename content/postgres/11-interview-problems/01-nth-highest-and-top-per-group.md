---
title: Second-highest salary and top earners per department
description: The most-asked SQL puzzles solved three ways each, with the edge cases interviewers probe (ties, NULLs, empty results).
minutes: 14
objectives:
  - Return the Nth highest distinct value, or NULL when it does not exist
  - Return the top earners per department including ties
  - Compare subquery, window and LATERAL solutions
---

## Explain it like I'm 10

Interviewers love a few classic puzzles: "What is the second-highest salary?" and "Who earns the most in each department?" This lesson solves each in several ways and checks the tricky cases.

Think of a sports day. "Who came second?" sounds easy, until two children tie for first. Is the next child second or third? And what if only one child ran? Your answer must say "nobody", not crash.

Tiny example: salaries 100, 100, 80, 60. The second-highest distinct salary is 80. The third is 60. If the table had only one salary, the answer should be empty (NULL), not an error. A department with no staff should still appear in a report.

**Words to know**
- **Nth highest**: the value in position N when sorted from largest.
- **Distinct**: counting equal values only once.
- **Tie**: two rows with the same value.
- **OFFSET**: skip a number of rows before returning results.
- **Window function**: rank or number rows without collapsing them.
- **Top per group**: the best row or rows for each group.
- **Edge case**: an unusual input, like ties, NULLs or empty tables.

## The data

```sql setup
CREATE TABLE departments (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE employees (id int PRIMARY KEY, name text NOT NULL, dept_id int REFERENCES departments(id), salary int NOT NULL);
INSERT INTO departments VALUES (1, 'Eng'), (2, 'Sales'), (3, 'Ops'), (4, 'Legal');
INSERT INTO employees VALUES
  (1, 'Ava', 1, 150), (2, 'Ben', 1, 120), (3, 'Cara', 1, 120), (4, 'Dov', 1, 90),
  (5, 'Eve', 2, 110), (6, 'Fox', 2, 80),
  (7, 'Gus', 3, 70);
```

Note the tie at 120 and that Legal has no employees: both are deliberate edge cases.

## Second-highest salary: three ways

```sql run
-- 1. Max below the max: simple, returns NULL when there is no second value
SELECT max(salary) AS second FROM employees WHERE salary < (SELECT max(salary) FROM employees);

-- 2. DISTINCT + OFFSET: generalizes to N; wrap in a scalar subquery to get NULL instead of no row
SELECT (SELECT DISTINCT salary FROM employees ORDER BY salary DESC OFFSET 1 LIMIT 1) AS second;

-- 3. DENSE_RANK: generalizes and works per group
SELECT DISTINCT salary AS second
FROM (SELECT salary, dense_rank() OVER (ORDER BY salary DESC) AS r FROM employees) t
WHERE r = 2;
```

What the interviewer is checking: do you use **distinct** salaries (the 2nd highest of 150, 120, 120 is 120,
not 120 again from the duplicate), and what you return when it does not exist (NULL, not an empty set).

## Top earners per department

"Highest paid employee(s) per department" with ties:

```sql run
SELECT d.name AS dept, e.name, e.salary
FROM employees e JOIN departments d ON d.id = e.dept_id
WHERE e.salary = (SELECT max(x.salary) FROM employees x WHERE x.dept_id = e.dept_id)
ORDER BY dept, e.name;
```

The window version scales to "top N" and is one pass:

```sql run
SELECT dept, name, salary FROM (
  SELECT d.name AS dept, e.name, e.salary,
         dense_rank() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS r
  FROM employees e JOIN departments d ON d.id = e.dept_id
) t
WHERE r <= 2
ORDER BY dept, salary DESC, name;
```

The LATERAL version (`departments d CROSS JOIN LATERAL (SELECT ... WHERE dept_id = d.id ORDER BY salary DESC LIMIT 2)`)
is fastest with an index on `(dept_id, salary DESC)` and few departments, but does not handle ties.

## Exercise: third-highest distinct salary

Return a single column `third` holding the third-highest **distinct** salary (NULL if it does not exist).

```sql exercise id=third
SELECT NULL::int AS third;  -- TODO
```

```text expect id=third
third
110
```

```sql solution id=third
SELECT (SELECT DISTINCT salary FROM employees ORDER BY salary DESC OFFSET 2 LIMIT 1) AS third;
```

## Exercise: department report with empty departments

For **every** department return `dept, top_salary, top_count` where `top_count` is how many employees earn
the department's maximum. Departments without employees show NULL and 0. Order by dept.

```sql exercise id=dept-top
SELECT d.name AS dept
FROM departments d
-- TODO
ORDER BY dept;
```

```text expect id=dept-top
dept	top_salary	top_count
Eng	150	1
Legal	NULL	0
Ops	70	1
Sales	110	1
```

```sql solution id=dept-top
SELECT d.name AS dept, m.top_salary,
       (SELECT count(*) FROM employees e WHERE e.dept_id = d.id AND e.salary = m.top_salary) AS top_count
FROM departments d
LEFT JOIN LATERAL (SELECT max(salary) AS top_salary FROM employees e WHERE e.dept_id = d.id) m ON true
ORDER BY dept;
```

## Exercise: the department with the most employees

Return `dept, headcount` for the department(s) with the most employees. If departments tie, return all of them,
so do not use `LIMIT 1`. Order by dept.

```sql exercise id=most-employees
SELECT d.name AS dept, count(e.id) AS headcount
FROM departments d LEFT JOIN employees e ON e.dept_id = d.id
GROUP BY d.name
-- TODO: keep only the top headcount, ties included
ORDER BY dept;
```

```text expect id=most-employees
dept	headcount
Eng	4
```

```sql solution id=most-employees
SELECT dept, headcount FROM (
  SELECT d.name AS dept, count(e.id) AS headcount,
         rank() OVER (ORDER BY count(e.id) DESC) AS r
  FROM departments d LEFT JOIN employees e ON e.dept_id = d.id
  GROUP BY d.name
) t
WHERE r = 1
ORDER BY dept;
```

`count(e.id)`, not `count(*)`, so that Legal counts 0 rather than 1 (the LEFT JOIN row). A window over an aggregate
is legal because windows run after GROUP BY. `HAVING count(*) = (SELECT max(n) FROM (...))` works too.

## Interview check

- **"Find the Nth highest salary" — what edge cases do you mention?**
  > Duplicates (use DISTINCT or DENSE_RANK), fewer than N distinct values (return NULL via a scalar
  > subquery), NULL salaries (excluded by max, sorted first with DESC unless `NULLS LAST`).
- **RANK or DENSE_RANK for "top 3 salaries per department"?**
  > DENSE_RANK if it means the three highest distinct amounts; RANK if it means positions; ROW_NUMBER if
  > exactly three people. Ask the interviewer.
- **Why LIMIT/OFFSET is a poor general solution?**
  > OFFSET scans and discards rows (slow for deep pages) and does not work per group; windows or LATERAL do.
- **How would you make "top N per group" fast on a big table?**
  > Index `(group_col, sort_col DESC)` and use LATERAL ... LIMIT N per group from the small groups table.
