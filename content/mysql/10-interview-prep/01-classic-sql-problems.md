---
title: Classic SQL interview problems
description: Nth highest value, duplicates, deleting duplicates, gaps and islands, and month-over-month retention.
minutes: 15
objectives:
  - Solve Nth-highest with DENSE_RANK and with LIMIT/OFFSET
  - Find and remove duplicates keeping one row
  - Detect consecutive streaks with the gaps-and-islands trick
---

## Explain it like I'm 10

Interviews often include the same SQL puzzles: find the second or Nth highest value, find and delete duplicate rows, and find streaks of consecutive days. Each has a neat pattern worth knowing.

Think of a class sports chart. Who came second? Who is on the list twice by mistake? Which children ran on three days in a row?

Example: salaries 100, 90, 90, 80. The second highest distinct salary is 90. DENSE_RANK gives 100 rank 1, 90 rank 2, 80 rank 3, so filter rank = 2. For streaks, subtract a row number from each date; consecutive days get the same result, forming one "island".

**Words to know**
- **Nth highest**: often solved with DENSE_RANK or LIMIT with OFFSET.
- **Duplicate rows**: rows sharing the same key values.
- **Gaps and islands**: finding runs of consecutive values.
- **DENSE_RANK**: ranks rows so ties share a rank and no numbers are skipped.
- **Window function**: a calculation across related rows, keeping each row.

```sql setup
CREATE TABLE emp (id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL, salary INTEGER NOT NULL);
INSERT INTO emp VALUES
  (1,'ana','eng',200),(2,'ben','eng',150),(3,'cy','eng',200),(4,'dee','ops',120),
  (5,'eve','ops',110),(6,'fin','ops',90);
CREATE TABLE signups (id INTEGER PRIMARY KEY, email TEXT NOT NULL);
INSERT INTO signups VALUES (1,'a@x'),(2,'b@x'),(3,'a@x'),(4,'c@x'),(5,'b@x'),(6,'a@x');
CREATE TABLE logins (user_id INTEGER NOT NULL, d TEXT NOT NULL, PRIMARY KEY (user_id, d));
INSERT INTO logins VALUES
  (1,'2024-07-01'),(1,'2024-07-02'),(1,'2024-07-03'),(1,'2024-07-05'),
  (2,'2024-07-01'),(2,'2024-07-03'),(2,'2024-07-04');
```

## 1. Second (Nth) highest salary

Clarify first: distinct values? what if it does not exist (return NULL)?

```sql run
SELECT (SELECT DISTINCT salary FROM emp ORDER BY salary DESC LIMIT 1 OFFSET 1) AS second_highest;
```

Wrapping in a scalar subquery returns `NULL` instead of no rows when there is no second
value. Per group, use `DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC)`.

## 2. Duplicates

```sql run
SELECT email, COUNT(*) AS n FROM signups GROUP BY email HAVING COUNT(*) > 1 ORDER BY email;
```

Delete duplicates keeping the lowest id:

```sql
-- MySQL (the derived table avoids error 1093)
DELETE s FROM signups s
JOIN (SELECT email, MIN(id) AS keep_id FROM signups GROUP BY email) k
  ON k.email = s.email AND s.id <> k.keep_id;
-- then prevent recurrence
ALTER TABLE signups ADD UNIQUE KEY uk_email (email);
```

## 3. Gaps and islands (streaks)

For consecutive dates, `date - ROW_NUMBER()` is constant within a streak. Group by it:

```sql run
WITH g AS (
  SELECT user_id, d,
         julianday(d) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY d) AS grp
  FROM logins
)
SELECT user_id, MIN(d) AS start_d, MAX(d) AS end_d, COUNT(*) AS days
FROM g GROUP BY user_id, grp
ORDER BY user_id, start_d;
```

> **MySQL dialect note.** In MySQL write the key as
> `DATE_SUB(d, INTERVAL ROW_NUMBER() OVER (...) DAY)` or
> `TO_DAYS(d) - ROW_NUMBER() OVER (...)`.

## Exercise: Nth highest per department

Return `dept`, `name`, `salary` for everyone earning the **second-highest distinct** salary in
their department. Order by dept, name.

```sql exercise id=second-per-dept
SELECT dept, name, salary FROM emp
ORDER BY dept, name;
```

```text expect id=second-per-dept
dept	name	salary
eng	ben	150
ops	eve	110
```

```sql solution id=second-per-dept
WITH r AS (
  SELECT dept, name, salary,
         DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS dr
  FROM emp
)
SELECT dept, name, salary FROM r WHERE dr = 2 ORDER BY dept, name;
```

## Exercise: delete duplicates portably

Delete duplicate signups keeping the lowest `id` per email (use a subquery, not a join), then
show the remaining rows ordered by id.

```sql exercise id=dedupe
-- TODO: DELETE ...
SELECT id, email FROM signups ORDER BY id;
```

```text expect id=dedupe
OK, 3 rows affected
id	email
1	a@x
2	b@x
4	c@x
```

```sql solution id=dedupe
DELETE FROM signups
WHERE id NOT IN (
  SELECT keep_id FROM (SELECT MIN(id) AS keep_id FROM signups GROUP BY email) k  -- wrapper: MySQL error 1093 without it
);
SELECT id, email FROM signups ORDER BY id;
```

## Exercise: longest streak

Return `user_id` and `longest` (length of the longest run of consecutive login days) per
user. Order by user_id.

```sql exercise id=longest-streak
SELECT user_id, COUNT(*) AS longest FROM logins
GROUP BY user_id
ORDER BY user_id;
```

```text expect id=longest-streak
user_id	longest
1	3
2	2
```

```sql solution id=longest-streak
WITH g AS (
  SELECT user_id, julianday(d) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY d) AS grp
  FROM logins
), runs AS (
  SELECT user_id, COUNT(*) AS len FROM g GROUP BY user_id, grp
)
SELECT user_id, MAX(len) AS longest FROM runs GROUP BY user_id ORDER BY user_id;
```

## Interview check

- **Second highest salary when there is a tie at the top?**
  > Use DISTINCT values or DENSE_RANK; ROW_NUMBER would return the tied top earner. Return NULL if no second value exists.
- **Why is the solution's `NOT IN (SELECT MIN(id) ...)` safe here?**
  > `MIN(id)` over a NOT NULL primary key never yields NULL, so the NOT IN NULL trap cannot occur. MySQL also needs the derived-table wrapper the solution uses: a bare `SELECT ... FROM signups` inside a `DELETE FROM signups` raises error 1093. The grouped derived table is materialized first, so the delete no longer reads the table it is changing.
- **Explain gaps and islands.**
  > Subtract a per-partition ROW_NUMBER from a sequential value; consecutive rows share the difference, so grouping by it yields each island.
- **How do you stop duplicates from coming back?**
  > Add a UNIQUE constraint and use an upsert (`ON DUPLICATE KEY UPDATE`) in the write path.
