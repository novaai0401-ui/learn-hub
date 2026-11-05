---
title: CASE, string and date functions
description: Searched vs simple CASE, the common string functions, and date arithmetic in MySQL versus SQLite.
minutes: 12
objectives:
  - Bucket and pivot values with CASE
  - Use CONCAT, SUBSTR, TRIM, REPLACE, INSTR, UPPER/LOWER portably
  - Translate MySQL date functions to their SQLite equivalents and back
---

## Explain it like I'm 10

CASE lets a query choose a value based on conditions, like an if/else. SQL also has functions for working with text, such as joining or cutting it, and for dates, such as adding days or finding the month. MySQL and SQLite spell some of these differently.

Think of a teacher marking tests. If the score is 90 or more, write "A"; if 70 or more, "B"; otherwise "C". That is CASE.

Example: CASE WHEN score >= 90 THEN 'A' WHEN score >= 70 THEN 'B' ELSE 'C' END. CONCAT('Ana', ' ', 'Lee') gives "Ana Lee". In MySQL, DATE_ADD('2024-01-30', INTERVAL 2 DAY) gives 2024-02-01.

**Words to know**
- **Searched CASE**: CASE WHEN condition THEN value.
- **Simple CASE**: CASE column WHEN value THEN result.
- **String function**: like CONCAT, SUBSTRING, UPPER, TRIM.
- **Date function**: like DATE_ADD, DATEDIFF, DATE_FORMAT.
- **Dialect**: database-specific SQL spelling, here MySQL versus SQLite.

## CASE

`CASE` is an expression, so it works anywhere a value does: `SELECT`, `WHERE`, `ORDER BY`,
inside aggregates. Two forms:

```sql setup
CREATE TABLE tickets (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  priority INTEGER NOT NULL,          -- 1 (highest) .. 4
  opened_at TEXT NOT NULL,            -- DATETIME in MySQL
  closed_at TEXT,                     -- NULL while open
  assignee TEXT
);
INSERT INTO tickets VALUES
  (1, 'Login fails on Safari',  1, '2024-04-01 09:15:00', '2024-04-01 17:40:00', 'ana'),
  (2, 'Typo on pricing page',   4, '2024-04-02 11:00:00', '2024-04-05 10:00:00', 'ben'),
  (3, 'Slow dashboard query',   2, '2024-04-03 08:30:00', NULL, 'ana'),
  (4, 'Export CSV broken',      2, '2024-04-10 14:00:00', NULL, NULL),
  (5, 'Dark mode contrast',     3, '2024-04-12 16:45:00', '2024-04-20 09:00:00', 'cleo');
```

```sql run
SELECT id, title,
       CASE priority                       -- simple CASE: equality on one expression
         WHEN 1 THEN 'critical'
         WHEN 2 THEN 'high'
         ELSE 'normal'
       END AS level,
       CASE                                -- searched CASE: arbitrary predicates
         WHEN closed_at IS NOT NULL THEN 'closed'
         WHEN assignee IS NULL THEN 'unassigned'
         ELSE 'in progress'
       END AS state
FROM tickets
ORDER BY id;
```

Without `ELSE`, a non-matching row yields `NULL`. `CASE` short-circuits in order, so put the
most specific condition first. The pivot idiom is `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`; it
reappears in the aggregation module.

## String functions

| Need | MySQL | SQLite | Portable here? |
|---|---|---|---|
| concatenate | `CONCAT(a, b)`, `CONCAT_WS('-', a, b)` | `a \|\| b` | SQLite also has `CONCAT` since 3.44; use `\|\|` here |
| length | `CHAR_LENGTH(s)` (chars), `LENGTH(s)` (bytes) | `LENGTH(s)` (chars) | `LENGTH` |
| substring | `SUBSTRING(s, pos, len)` / `SUBSTR` | `SUBSTR(s, pos, len)` | `SUBSTR` |
| position | `INSTR(s, sub)`, `LOCATE(sub, s)` | `INSTR(s, sub)` | `INSTR` |
| case | `UPPER`, `LOWER` | same | yes |
| trim | `TRIM`, `LTRIM`, `RTRIM` | same | yes |
| replace | `REPLACE(s, from, to)` | same | yes |
| pad | `LPAD(s, n, c)` | none built in | MySQL only |
| left/right | `LEFT(s, n)`, `RIGHT(s, n)` | `SUBSTR(s, 1, n)`, `SUBSTR(s, -n)` | `SUBSTR` |

> **MySQL dialect note.** In MySQL, `||` is the logical **OR** unless `sql_mode` includes
> `PIPES_AS_CONCAT`. Use `CONCAT()` there. Also `CONCAT` returns NULL if *any* argument is
> NULL; `CONCAT_WS` skips NULLs.

```sql run
SELECT id,
       UPPER(SUBSTR(title, 1, 1)) || LOWER(SUBSTR(title, 2)) AS sentence_case,
       LENGTH(title) AS len,
       INSTR(title, ' ') AS first_space,
       SUBSTR(title, 1, INSTR(title, ' ') - 1) AS first_word,
       REPLACE(title, ' ', '_') AS slug,
       COALESCE(UPPER(assignee), '-') AS who
FROM tickets
ORDER BY id;
```

## Date functions

| Need | MySQL | SQLite |
|---|---|---|
| now | `NOW()`, `CURRENT_TIMESTAMP`, `UTC_TIMESTAMP()` | `datetime('now')`, `CURRENT_TIMESTAMP` |
| format | `DATE_FORMAT(d, '%Y-%m-%d')` | `strftime('%Y-%m-%d', d)` |
| extract | `YEAR(d)`, `MONTH(d)`, `DAYOFWEEK(d)`, `EXTRACT(HOUR FROM d)` | `strftime('%Y', d)`, `'%m'`, `'%w'`, `'%H'` (as text) |
| add | `DATE_ADD(d, INTERVAL 3 DAY)`, `d + INTERVAL 1 MONTH` | `date(d, '+3 days')`, `datetime(d, '+1 month')` |
| diff | `DATEDIFF(a, b)` (days), `TIMESTAMPDIFF(HOUR, b, a)` | `julianday(a) - julianday(b)` (fractional days) |
| truncate | `DATE(d)`, `LAST_DAY(d)` | `date(d)`, `date(d, 'start of month', '+1 month', '-1 day')` |

```sql run
SELECT id,
       date(opened_at)                                   AS opened_day,
       strftime('%Y-%m', opened_at)                      AS month,
       CAST(strftime('%w', opened_at) AS INTEGER)        AS weekday_0_sun,
       date(opened_at, '+7 days')                        AS sla_deadline,
       ROUND((julianday(closed_at) - julianday(opened_at)) * 24, 1) AS hours_to_close
FROM tickets
ORDER BY id;
```

The MySQL equivalent of that query:

```sql
SELECT id,
       DATE(opened_at)                                  AS opened_day,
       DATE_FORMAT(opened_at, '%Y-%m')                  AS month,
       DAYOFWEEK(opened_at) - 1                         AS weekday_0_sun,
       DATE_ADD(opened_at, INTERVAL 7 DAY)              AS sla_deadline,
       ROUND(TIMESTAMPDIFF(MINUTE, opened_at, closed_at) / 60, 1) AS hours_to_close
FROM tickets
ORDER BY id;
```

> **Index warning (both engines).** `WHERE DATE(opened_at) = '2024-04-03'` applies a function
> to the column and cannot use an index on `opened_at`. Write
> `WHERE opened_at >= '2024-04-03' AND opened_at < '2024-04-04'` instead.

## Exercise: age bucket and open-days

For every **open** ticket (no `closed_at`), return `id`, a `label` that is `'urgent'` for
priority 1-2 and `'later'` otherwise, and `days_open` as the whole number of days between
`opened_at` and `'2024-04-15 00:00:00'` (use `CAST(... AS INTEGER)` on the `julianday`
difference). Order by id.

```sql exercise id=open-tickets
SELECT id,
       'todo' AS label,
       0 AS days_open
FROM tickets
-- TODO: only open tickets
ORDER BY id;
```

```text expect id=open-tickets
id	label	days_open
3	urgent	11
4	urgent	4
```

```sql solution id=open-tickets
SELECT id,
       CASE WHEN priority <= 2 THEN 'urgent' ELSE 'later' END AS label,
       CAST(julianday('2024-04-15 00:00:00') - julianday(opened_at) AS INTEGER) AS days_open
FROM tickets
WHERE closed_at IS NULL
ORDER BY id;
```

## Interview check

- **Simple vs searched CASE?**
  > Simple CASE compares one expression against values with equality (`CASE x WHEN 1`); searched CASE evaluates arbitrary boolean conditions (`CASE WHEN x > 1`). Simple CASE cannot test for NULL because `x = NULL` is never true.
- **What does `CONCAT('a', NULL)` return in MySQL, and how do you avoid it?**
  > NULL. Use `CONCAT_WS` (skips NULLs) or `COALESCE` each argument.
- **Why does `WHERE YEAR(created_at) = 2024` not use the index?**
  > The function is applied to every row's column before comparison, so the B-tree order of `created_at` is useless. Rewrite as a range on the raw column.
- **`DATEDIFF` vs `TIMESTAMPDIFF` in MySQL?**
  > `DATEDIFF(a, b)` returns whole days between dates (a - b). `TIMESTAMPDIFF(unit, b, a)` returns the difference in a chosen unit (note the reversed argument order).
- **Does `||` concatenate in MySQL?**
  > Only with `sql_mode=PIPES_AS_CONCAT`; by default it is logical OR and silently produces 0/1. Use `CONCAT()`.
