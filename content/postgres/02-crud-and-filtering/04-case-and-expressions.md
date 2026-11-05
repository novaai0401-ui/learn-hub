---
title: CASE, expressions and type casts
description: Conditional logic inside queries, string and math functions, and how Postgres casts between types.
minutes: 12
objectives:
  - Use searched and simple CASE expressions
  - Apply common string, numeric and conditional functions
  - Cast explicitly and understand integer division
---

## Explain it like I'm 10

CASE lets a query make choices: "if this, show that". Expressions do small sums and text changes inside a query, and casts turn one type into another, like text into a number.

Think of a teacher putting stickers on homework: over 90 gets a gold star, over 70 gets silver, everyone else gets a smiley. That rule, applied row by row, is CASE.

Tiny example: orders of 20, 150 and 600 coins get labels "small", "medium" and "large". Next, 7 divided by 2 gives 3 in Postgres when both are whole numbers, because whole-number division throws away the remainder. Casting one side to numeric first gives 3.5.

**Words to know**
- **CASE**: an if-then-else that produces a value inside a query.
- **Expression**: anything that works out to a value, like price times 2.
- **Cast**: converting a value to another type, written with :: in Postgres.
- **Integer division**: dividing two whole numbers, which drops the fraction.
- **Conditional aggregation**: adding up only the rows that match a condition, side by side in one query.
- **String functions**: built-in helpers for text, like upper, length or trimming spaces.

## CASE is an expression, not a statement

It returns a value anywhere an expression is allowed: in SELECT, WHERE, ORDER BY, even inside
aggregates. Without `ELSE`, unmatched rows give NULL.

```sql setup
CREATE TABLE orders (
  id int PRIMARY KEY, customer text NOT NULL, amount numeric(10,2) NOT NULL, status text NOT NULL, items int NOT NULL
);
INSERT INTO orders VALUES
  (1, 'acme',   120.00, 'paid',      3),
  (2, 'acme',    35.50, 'cancelled', 1),
  (3, 'globex', 980.00, 'paid',      12),
  (4, 'initech', 15.00, 'new',       1),
  (5, 'globex', 410.00, 'paid',      5);
```

```sql run
SELECT id, amount,
       CASE
         WHEN amount >= 500 THEN 'large'
         WHEN amount >= 100 THEN 'medium'
         ELSE 'small'
       END AS size,
       CASE status WHEN 'paid' THEN 1 ELSE 0 END AS is_paid    -- "simple" CASE compares one value
FROM orders
ORDER BY id;
```

CASE stops at the first true branch, so order the branches from most specific to least.

## Conditional aggregation (pivot-lite)

```sql run
SELECT customer,
       sum(CASE WHEN status = 'paid' THEN amount ELSE 0 END)      AS paid_total,
       count(CASE WHEN status = 'cancelled' THEN 1 END)           AS cancelled_count,   -- count ignores NULL
       sum(amount) FILTER (WHERE status = 'paid')                 AS paid_total_filter  -- Postgres: cleaner
FROM orders
GROUP BY customer
ORDER BY customer;
```

## Casts and integer division

`::type` is the Postgres cast shorthand; `CAST(x AS type)` is the standard. Integer `/` integer is
**integer division** (truncated toward zero).

```sql run
SELECT 7 / 2            AS int_div,
       7 / 2.0          AS numeric_div,
       7::numeric / 2   AS cast_div,
       7 % 2            AS remainder,
       round(7 / 2.0, 1) AS rounded,
       '42'::int + 1    AS parsed,
       123.5::int       AS to_int,          -- rounds (half away from zero), does not truncate
       trunc(123.5)     AS truncated;
```

## Useful string functions

```sql run
SELECT upper('abc') AS up, length('hello') AS len,
       substring('2024-03-05' from 1 for 4) AS year_part,
       split_part('a.b.c', '.', 2) AS second,
       trim('  x  ') AS trimmed,
       lpad('7', 3, '0') AS padded,
       replace('a-b-c', '-', '/') AS replaced,
       concat_ws(', ', 'Ada', NULL, 'Lovelace') AS joined,   -- skips NULLs
       'Ada' || ' ' || 'Lovelace' AS concatenated,
       position('b' in 'abc') AS pos,
       left('Postgres', 4) AS first4,
       initcap('hello world') AS title;
```

## Exercise: label orders

Return `id, label` ordered by id where `label` is `'VIP'` when amount is over 400, `'cancelled'`
when the status is cancelled, otherwise `'regular'`. Note the branch order: a cancelled 35.50 order
must be `'cancelled'`, and a paid 980 order `'VIP'`.

```sql exercise id=label
SELECT id,
       'regular' AS label -- TODO: CASE
FROM orders
ORDER BY id;
```

```text expect id=label
id	label
1	regular
2	cancelled
3	VIP
4	regular
5	VIP
```

```sql solution id=label
SELECT id,
       CASE
         WHEN amount > 400 THEN 'VIP'
         WHEN status = 'cancelled' THEN 'cancelled'
         ELSE 'regular'
       END AS label
FROM orders
ORDER BY id;
```

## Exercise: average item price, correctly

Return `id, per_item` = amount divided by items, rounded to 2 decimals, ordered by id. `amount` is
numeric so the division is already exact — but write it so it would stay correct if both were integers.

```sql exercise id=peritem
SELECT id, amount AS per_item -- TODO
FROM orders ORDER BY id;
```

```text expect id=peritem
id	per_item
1	40.00
2	35.50
3	81.67
4	15.00
5	82.00
```

```sql solution id=peritem
SELECT id, round(amount::numeric / items, 2) AS per_item
FROM orders ORDER BY id;
```

## Interview check

- **What does `SELECT 5 / 2` return in Postgres?**
  > `2`. Both operands are integers so the result is integer division. Cast one side
  > (`5 / 2.0` or `5::numeric / 2`) for `2.5`.
- **Difference between `count(*)`, `count(1)` and `count(CASE WHEN ... THEN 1 END)`?**
  > `count(*)` and `count(1)` are identical (count every row). The CASE form counts only rows where
  > the condition holds because the ELSE branch is NULL and count skips NULL — the classic
  > conditional-count trick, replaced in Postgres by `count(*) FILTER (WHERE ...)`.
- **Can `CASE` be used in `ORDER BY`?**
  > Yes, to define custom sort orders, e.g. `ORDER BY CASE status WHEN 'new' THEN 1 WHEN 'paid' THEN 2 ELSE 3 END`.
- **Does `CASE` short-circuit?**
  > Yes, branches are evaluated in order and evaluation stops at the first match, so a guard like
  > `CASE WHEN d <> 0 THEN n / d END` avoids division by zero.
