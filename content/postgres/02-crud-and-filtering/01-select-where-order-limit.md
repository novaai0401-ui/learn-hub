---
title: SELECT, WHERE, ORDER BY, LIMIT
description: The anatomy of a query and the logical order in which Postgres evaluates its clauses.
minutes: 12
objectives:
  - Filter rows with WHERE using comparison and boolean operators
  - Sort deterministically with ORDER BY, including NULLS FIRST/LAST
  - Page with LIMIT/OFFSET and know why keyset pagination beats OFFSET
---

## Explain it like I'm 10

SELECT is how you ask the database a question. WHERE picks which rows you want, ORDER BY sorts them, and LIMIT says how many to show. Postgres does these steps in a fixed order, which explains many surprises.

Think of a class sorting picture cards. First you grab the right box, then remove cards that do not fit ("only animals"), then line them up from smallest to biggest, and finally take the first three. You cannot take "the first three" before you have sorted.

Tiny example: from 6 employees, ask for people outside Engineering, highest pay first, top 2. You get Margaret (110,000) and Barbara (82,000).

**Words to know**
- **Query**: a question written in SQL.
- **SELECT**: chooses which columns to show.
- **WHERE**: keeps only rows that pass a test.
- **ORDER BY**: sorts the result; without it, order is not promised.
- **LIMIT / OFFSET**: show only some rows, after skipping some.
- **Logical evaluation order**: the order Postgres conceptually runs the clauses, which is not the order you write them.
- **Keyset pagination**: getting the next page by saying "after the last one I saw" instead of skipping rows, which stays fast on big tables.

## Logical evaluation order

A `SELECT` is written `SELECT ... FROM ... WHERE ... GROUP BY ... HAVING ... ORDER BY ... LIMIT`,
but it is *evaluated* in this order:

```
FROM / JOIN  ->  WHERE  ->  GROUP BY  ->  HAVING  ->  SELECT (expressions, aliases)  ->  DISTINCT  ->  ORDER BY  ->  LIMIT / OFFSET
```

This explains the classic gotchas: you cannot use a `SELECT` alias inside `WHERE` (it does not exist
yet), but you *can* use it in `ORDER BY` (it does by then).

```sql setup
CREATE TABLE employees (
  id       int PRIMARY KEY,
  name     text NOT NULL,
  dept     text NOT NULL,
  salary   numeric(10,2) NOT NULL,
  hired    date NOT NULL,
  manager_id int
);
INSERT INTO employees VALUES
  (1, 'Ada',      'Engineering', 120000, '2019-03-01', NULL),
  (2, 'Grace',    'Engineering',  95000, '2020-07-15', 1),
  (3, 'Linus',    'Sales',        70000, '2021-01-10', NULL),
  (4, 'Margaret', 'Sales',       110000, '2018-11-30', 3),
  (5, 'Dennis',   'Engineering',  95000, '2022-05-20', 1),
  (6, 'Barbara',  'Marketing',    82000, '2023-02-01', NULL);
```

The setup seeds `employees(id, name, dept, salary, hired, manager_id)` with six rows:

```sql run
SELECT id, name, dept, salary, hired::text AS hired, manager_id
FROM employees
ORDER BY id;
```

## WHERE: comparisons and boolean logic

```sql run
SELECT name, dept, salary
FROM employees
WHERE dept = 'Engineering' AND salary >= 95000
ORDER BY salary DESC, name;        -- tie-break on name so order is deterministic
```

`AND` binds tighter than `OR`. Parenthesise anything mixed:

```sql run
SELECT name, dept, salary
FROM employees
WHERE (dept = 'Sales' OR dept = 'Marketing') AND salary > 75000
ORDER BY name;
```

```sql run
-- An alias from SELECT is not visible in WHERE (this errors), but is in ORDER BY
SELECT name, salary * 12 AS annual
FROM employees
WHERE annual > 1000000
ORDER BY annual;
```

## ORDER BY and NULLs

Without `ORDER BY`, row order is **undefined**: it is whatever the executor produced, and it changes
after an UPDATE, a VACUUM, or a different plan. In Postgres, `ASC` puts NULLs **last** and `DESC`
puts them **first**; override with `NULLS FIRST/LAST`.

```sql run
SELECT name, manager_id
FROM employees
ORDER BY manager_id NULLS FIRST, name;
```

## LIMIT and OFFSET

```sql run
SELECT name, salary
FROM employees
ORDER BY salary DESC, id
LIMIT 2 OFFSET 2;      -- page 2 of size 2
```

> **Pitfall:** `OFFSET 100000` still reads and discards 100 000 rows. For deep pagination use
> **keyset pagination**: `WHERE (salary, id) < (:last_salary, :last_id) ORDER BY salary DESC, id DESC LIMIT 20`.
> It uses the index and costs the same for page 1 and page 10 000.

## Exercise: top-paid outside Engineering

Return `name` and `salary` of the two best-paid employees **not** in Engineering, highest first.

```sql exercise id=top2
SELECT name, salary
FROM employees
-- TODO: WHERE / ORDER BY / LIMIT
;
```

```text expect id=top2
name	salary
Margaret	110000.00
Barbara	82000.00
```

```sql solution id=top2
SELECT name, salary
FROM employees
WHERE dept <> 'Engineering'
ORDER BY salary DESC
LIMIT 2;
```

## Exercise: hired between dates, sorted

Return `name` and `hired` (cast to text) for employees hired in 2020 through 2022 inclusive,
oldest hire first.

```sql exercise id=hired
SELECT name, hired::text AS hired
FROM employees
-- TODO
;
```

```text expect id=hired
name	hired
Grace	2020-07-15
Linus	2021-01-10
Dennis	2022-05-20
```

```sql solution id=hired
SELECT name, hired::text AS hired
FROM employees
WHERE hired >= '2020-01-01' AND hired < '2023-01-01'
ORDER BY hired;
```

## Exercise: keyset pagination

Pages are ordered by `salary DESC, id DESC` (id is the unique tie-breaker), two rows per page. The last row the
client saw was Dennis, `(salary, id) = (95000, 5)`. Return the next page (`name, salary`) without OFFSET, using a
row-value comparison.

```sql exercise id=keyset
SELECT name, salary
FROM employees
-- TODO: WHERE (salary, id) ... ORDER BY ... LIMIT 2
;
```

```text expect id=keyset
name	salary
Grace	95000.00
Barbara	82000.00
```

```sql solution id=keyset
SELECT name, salary
FROM employees
WHERE (salary, id) < (95000, 5)
ORDER BY salary DESC, id DESC
LIMIT 2;
```

Grace has the same salary as Dennis but a lower id, so she is still on the next page. Comparing only
`salary < 95000` would skip her. That tie is the bug interviewers look for. An index on `(salary DESC, id DESC)`,
or on `(salary, id)` scanned backward, makes every page cost the same.

## Interview check

- **In what order are SQL clauses logically evaluated?**
  > FROM/JOIN, WHERE, GROUP BY, HAVING, SELECT, DISTINCT, ORDER BY, LIMIT. That is why a SELECT
  > alias cannot be used in WHERE but can in ORDER BY, and why WHERE cannot contain aggregates.
- **Is the result order of a query without ORDER BY stable?**
  > No. It is an implementation detail of the chosen plan and physical layout; it can change after
  > any write or plan change. Always ORDER BY when order matters, with a unique tie-breaker.
- **Why is `OFFSET` pagination slow for deep pages, and what replaces it?**
  > The database must produce and throw away all skipped rows. Keyset (cursor) pagination filters
  > with `WHERE (sort_key, id) > (last_seen...)`, letting an index seek straight to the page.
- **Where do NULLs sort by default in Postgres?**
  > As if larger than any value: last in ASC, first in DESC. Use `NULLS FIRST/LAST` to control it.
