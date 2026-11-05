---
title: Duplicates, consecutive logins and pivots
description: Find and remove duplicate rows, detect consecutive-day activity, and turn rows into columns.
minutes: 14
objectives:
  - Find duplicates with GROUP BY / HAVING and remove them keeping one row
  - Detect consecutive events with LAG or self-joins
  - Pivot with FILTER (and know crosstab exists)
---

## Explain it like I'm 10

Three more interview favourites: find and remove duplicate rows, find people who logged in on days in a row, and turn rows into columns for a report.

- **Duplicates**: like finding two identical stickers in your album and keeping just one.
- **Streaks**: like checking a calendar for kids who came to swimming two days in a row.
- **Pivots**: like turning a long list "Q1: 5, Q2: 7" into one line with columns Q1 and Q2.

Tiny example: emails ann@x, ann@x, bo@x. Keep the row with the smallest id for each email and delete the other ann. Logins on 1 and 2 March count as consecutive. Sales per quarter become one row per region: EU shows q1 100 and q2 150, and APAC shows q1 0 because it sold nothing then.

**Words to know**
- **Duplicate**: rows that are the same on the columns you care about.
- **ctid / id**: a way to tell otherwise identical rows apart.
- **Consecutive days**: one day straight after another.
- **LAG**: looks at the previous row's value.
- **Pivot**: turning row values into column headings.
- **FILTER**: lets each column sum only its own rows.

## Duplicates

```sql setup
CREATE TABLE contacts (id int PRIMARY KEY, email text NOT NULL);
INSERT INTO contacts VALUES (1, 'a@x.com'), (2, 'b@x.com'), (3, 'a@x.com'), (4, 'c@x.com'), (5, 'b@x.com'), (6, 'a@x.com');
CREATE TABLE logins (user_id int NOT NULL, day date NOT NULL);
INSERT INTO logins VALUES
  (1, '2024-01-01'), (1, '2024-01-02'), (2, '2024-01-01'), (2, '2024-01-03'),
  (3, '2024-01-05'), (3, '2024-01-06'), (3, '2024-01-07');
CREATE TABLE sales (region text NOT NULL, quarter int NOT NULL, amount int NOT NULL);
INSERT INTO sales VALUES ('EU', 1, 100), ('EU', 2, 150), ('US', 1, 80), ('US', 1, 20), ('APAC', 2, 40);
```

```sql run
-- Which values are duplicated, how often, and which ids?
SELECT email, count(*) AS n, array_agg(id ORDER BY id)::text AS ids
FROM contacts GROUP BY email HAVING count(*) > 1 ORDER BY email;
```

Ways to delete all but one (keep the lowest id):

```sql
-- a) self-join DELETE USING
DELETE FROM contacts a USING contacts b WHERE a.email = b.email AND a.id > b.id;
-- b) window function
DELETE FROM contacts WHERE id IN (
  SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY email ORDER BY id) AS rn FROM contacts) t
  WHERE rn > 1);
-- c) no primary key at all? use the physical row id: ... a.ctid > b.ctid
```

Then add a `UNIQUE` constraint so it cannot happen again. That is the part candidates forget.

## Consecutive logins

```sql run
SELECT user_id, day::text AS day, lag(day) OVER (PARTITION BY user_id ORDER BY day)::text AS prev_day
FROM logins ORDER BY user_id, day;
```

A row whose `day - prev_day = 1` continues a streak. For "N consecutive days", use the gaps-and-islands
trick (`day - row_number()` grouping) from the window functions module, or compare with
`lag(day, N-1)`: if `day - lag(day, 2) = 2` (with distinct days), the user has three in a row ending today.

## Pivots: rows to columns

```sql run
SELECT region,
       coalesce(sum(amount) FILTER (WHERE quarter = 1), 0) AS q1,
       coalesce(sum(amount) FILTER (WHERE quarter = 2), 0) AS q2,
       sum(amount) AS total
FROM sales GROUP BY region ORDER BY region;
```

`FILTER` (or `sum(CASE WHEN ... THEN amount END)` in other databases) is the portable pivot. The
`tablefunc` extension's `crosstab()` exists but needs the output columns declared up front; SQL cannot
produce a dynamic number of columns without dynamic SQL, so dynamic pivots usually happen in the app or as JSON
(`jsonb_object_agg(quarter, amount)`).

## Exercise: deduplicate

Delete duplicate contacts keeping the lowest id for each email, then list remaining ids.

```sql exercise id=dedupe
-- TODO: DELETE ...
SELECT id FROM contacts ORDER BY id;
```

```text expect id=dedupe
OK, 3 rows affected
id
1
2
4
```

```sql solution id=dedupe
DELETE FROM contacts a USING contacts b WHERE a.email = b.email AND a.id > b.id;
SELECT id FROM contacts ORDER BY id;
```

## Exercise: logged in on consecutive days

Return `user_id` of users who logged in on at least two consecutive days, ordered by user_id.

```sql exercise id=consecutive
SELECT DISTINCT user_id FROM logins
-- TODO
ORDER BY user_id;
```

```text expect id=consecutive
user_id
1
3
```

```sql solution id=consecutive
SELECT DISTINCT user_id
FROM (SELECT user_id, day, lag(day) OVER (PARTITION BY user_id ORDER BY day) AS prev FROM logins) t
WHERE day - prev = 1
ORDER BY user_id;
```

## Exercise: quarterly pivot

Return `region, q1, q2` with quarterly totals as columns (0 when there were no sales), ordered by region.

```sql exercise id=pivot
SELECT region FROM sales GROUP BY region ORDER BY region;  -- TODO: add q1 and q2
```

```text expect id=pivot
region	q1	q2
APAC	0	40
EU	100	150
US	100	0
```

```sql solution id=pivot
SELECT region,
       coalesce(sum(amount) FILTER (WHERE quarter = 1), 0) AS q1,
       coalesce(sum(amount) FILTER (WHERE quarter = 2), 0) AS q2
FROM sales GROUP BY region ORDER BY region;
```

## Interview check

- **How do you find duplicate rows?**
  > `GROUP BY` the columns that define "duplicate" `HAVING count(*) > 1`; use `array_agg(id)` or a window
  > `count(*) OVER (PARTITION BY ...)` to see the individual rows.
- **How do you delete duplicates in a table with no primary key?**
  > Use the system column `ctid` (physical location): `DELETE FROM t a USING t b WHERE a.ctid > b.ctid AND a.cols = b.cols`,
  > or rebuild with `CREATE TABLE new AS SELECT DISTINCT ...`. Then add a constraint.
- **How do you pivot in Postgres?**
  > Conditional aggregation with `FILTER` or CASE, or `crosstab` from tablefunc. Columns must be known at query time.
- **Users with logins on three consecutive days?**
  > Deduplicate per day, then gaps-and-islands (`day - row_number()`) with `HAVING count(*) >= 3`, or
  > `day - lag(day, 2) = 2`.
