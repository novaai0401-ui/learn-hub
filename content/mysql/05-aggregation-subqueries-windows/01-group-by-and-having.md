---
title: GROUP BY, HAVING and ONLY_FULL_GROUP_BY
description: Aggregates and NULLs, WHERE vs HAVING, conditional aggregation, and the MySQL GROUP BY rules.
minutes: 12
objectives:
  - Aggregate with COUNT/SUM/AVG/MIN/MAX and know how they treat NULL
  - Choose WHERE vs HAVING
  - Explain ONLY_FULL_GROUP_BY and use GROUP_CONCAT / WITH ROLLUP in MySQL
---

## Explain it like I'm 10

Aggregation means summarising many rows into one, like counting or averaging. GROUP BY splits rows into groups first, so you get one summary per group. WHERE filters rows before grouping; HAVING filters the groups after. MySQL has a setting that stops you selecting columns that are not grouped or summarised.

Think of sorting a bag of sweets by colour and counting each pile. WHERE is throwing out broken sweets before sorting. HAVING is only reporting piles with more than 5.

Example: SELECT class, COUNT(*) FROM pupils GROUP BY class HAVING COUNT(*) > 20 lists big classes. COUNT(phone) skips NULLs, while COUNT(*) counts every row.

**Words to know**
- **Aggregate function**: COUNT, SUM, AVG, MIN, MAX.
- **GROUP BY**: forms groups of rows sharing values.
- **HAVING**: filters groups after aggregation.
- **ONLY_FULL_GROUP_BY**: a mode requiring selected columns to be grouped or aggregated.
- **Conditional aggregation**: like SUM(CASE WHEN ... THEN 1 ELSE 0 END).
- **GROUP_CONCAT / WITH ROLLUP**: join group values into a string / add subtotal rows.

## Aggregates and NULL

```sql setup
CREATE TABLE payments (
  id INTEGER PRIMARY KEY,
  user_name TEXT NOT NULL,
  country TEXT NOT NULL,
  amount INTEGER,            -- NULL = pending
  method TEXT NOT NULL
);
INSERT INTO payments VALUES
  (1,'ana','IN',100,'card'),(2,'ana','IN',200,'upi'),(3,'ben','IN',NULL,'card'),
  (4,'cleo','US',300,'card'),(5,'cleo','US',50,'card'),(6,'dev','US',400,'upi'),
  (7,'eve','DE',20,'card');
```

All aggregates except `COUNT(*)` ignore NULL. `AVG(amount)` divides by the non-NULL count.

```sql run
SELECT country,
       COUNT(*)      AS rows_,
       COUNT(amount) AS settled,
       SUM(amount)   AS total,
       MAX(amount)   AS biggest,
       SUM(CASE WHEN method = 'card' THEN 1 ELSE 0 END) AS card_payments
FROM payments
GROUP BY country
ORDER BY country;
```

## WHERE vs HAVING

`WHERE` filters rows **before** grouping (and can use indexes); `HAVING` filters groups
**after** aggregation. Put non-aggregate conditions in `WHERE`.

```sql run
SELECT user_name, SUM(amount) AS total
FROM payments
WHERE method = 'card'
GROUP BY user_name
HAVING SUM(amount) >= 100
ORDER BY user_name;
```

Logical order: `FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY -> LIMIT`. That is
why a `SELECT` alias cannot be used in `WHERE` (MySQL does allow aliases in `HAVING` and
`ORDER BY`).

## ONLY_FULL_GROUP_BY

```sql
-- MySQL 5.6 accepted this and returned an arbitrary user_name per country
SELECT country, user_name, SUM(amount) FROM payments GROUP BY country;
-- MySQL 5.7.5+ / 8.0 (default sql_mode includes ONLY_FULL_GROUP_BY):
-- ERROR 1055: Expression #2 of SELECT list is not in GROUP BY clause and contains
-- nonaggregated column 'payments.user_name' ...
SELECT country, ANY_VALUE(user_name), SUM(amount) FROM payments GROUP BY country;
```

> **MySQL dialect note.** With `ONLY_FULL_GROUP_BY` every selected column must be grouped,
> aggregated, or *functionally dependent* on the group key (e.g. grouping by a primary key
> lets you select other columns of that row). `ANY_VALUE()` opts out explicitly. SQLite, like
> old MySQL, silently picks a value, so do not rely on it here either.

## GROUP_CONCAT and WITH ROLLUP

```sql
SELECT country,
       GROUP_CONCAT(DISTINCT user_name ORDER BY user_name SEPARATOR ', ') AS users
FROM payments GROUP BY country;
-- truncated silently at group_concat_max_len (default 1024 bytes)!

SELECT country, method, SUM(amount)
FROM payments GROUP BY country, method WITH ROLLUP;   -- adds subtotal and grand-total rows
-- GROUPING(country) = 1 marks the super-aggregate rows (8.0+)
```

> **MySQL dialect note.** `GROUP_CONCAT(... SEPARATOR ...)` and `WITH ROLLUP` are MySQL
> syntax. SQLite spells an ordered list `group_concat(x, ',' ORDER BY x)` (SQLite 3.44+; this
> runtime is newer), without `SEPARATOR`; without the inner `ORDER BY` the order is not
> guaranteed in either engine. A portable ROLLUP is a `UNION ALL` of the detail and total queries.

## Exercise: high-value countries

Return `country` and `avg_settled` (integer average of non-NULL amounts, use
`CAST(AVG(amount) AS INTEGER)`) for countries with at least 2 settled payments. Order by
country.

```sql exercise id=avg-settled
SELECT country, 0 AS avg_settled
FROM payments
GROUP BY country
ORDER BY country;
```

```text expect id=avg-settled
country	avg_settled
IN	150
US	250
```

```sql solution id=avg-settled
SELECT country, CAST(AVG(amount) AS INTEGER) AS avg_settled
FROM payments
GROUP BY country
HAVING COUNT(amount) >= 2
ORDER BY country;
```

## Exercise: portable rollup

Produce totals per `method` plus a final row with method `'ALL'` (sum of everything). Order
so `'ALL'` comes last.

```sql exercise id=rollup
SELECT method, SUM(amount) AS total
FROM payments
GROUP BY method
ORDER BY method;
```

```text expect id=rollup
method	total
card	470
upi	600
ALL	1070
```

```sql solution id=rollup
SELECT method, total FROM (
  SELECT method, SUM(amount) AS total, 0 AS k FROM payments GROUP BY method
  UNION ALL
  SELECT 'ALL', SUM(amount), 1 FROM payments
) t
ORDER BY k, method;
```

## Exercise: pivot with an id list

One row per country with the settled `card` and `upi` totals as columns (0 when there is none) and
`ids`, the payment ids in ascending order joined by commas. Order by country.
(In MySQL the list is `GROUP_CONCAT(id ORDER BY id SEPARATOR ',')`.)

```sql exercise id=pivot-concat
SELECT country, 0 AS card, 0 AS upi, '' AS ids
FROM payments
GROUP BY country
ORDER BY country;
```

```text expect id=pivot-concat
country	card	upi	ids
DE	20	0	7
IN	100	200	1,2,3
US	350	400	4,5,6
```

```sql solution id=pivot-concat
SELECT country,
       SUM(CASE WHEN method = 'card' THEN amount ELSE 0 END) AS card,
       SUM(CASE WHEN method = 'upi'  THEN amount ELSE 0 END) AS upi,
       group_concat(id, ',' ORDER BY id) AS ids
FROM payments
GROUP BY country
ORDER BY country;
```

## Interview check

- **WHERE vs HAVING?**
  > WHERE filters rows before grouping and can use indexes; HAVING filters aggregated groups. Use HAVING only for aggregate conditions.
- **What is ONLY_FULL_GROUP_BY?**
  > A default sql_mode in 5.7+ that rejects selecting non-aggregated columns that are not in GROUP BY or functionally dependent on it, preventing arbitrary values.
- **What does `SUM` return over zero rows or all-NULL rows?**
  > NULL, not 0. Wrap with `COALESCE(SUM(x), 0)`. `COUNT` returns 0.
- **A GROUP_CONCAT result is cut off. Why?**
  > `group_concat_max_len` (default 1024) truncates silently with a warning; raise it per session.
- **How does WITH ROLLUP mark total rows?**
  > The rolled-up columns are NULL; use `GROUPING(col)` in 8.0 to distinguish from real NULLs.
