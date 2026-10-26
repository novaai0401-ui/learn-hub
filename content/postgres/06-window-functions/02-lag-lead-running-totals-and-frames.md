---
title: LAG/LEAD, running totals and frames
description: Compare a row with its neighbours, accumulate values, and control exactly which rows a window aggregate sees.
minutes: 14
objectives:
  - Use LAG, LEAD, FIRST_VALUE and LAST_VALUE
  - Build running totals and moving averages
  - Explain the default frame and the ROWS vs RANGE difference
---

## Looking at neighbours

```sql setup
CREATE TABLE daily_sales (day date NOT NULL, store text NOT NULL, amount int NOT NULL, PRIMARY KEY (store, day));
INSERT INTO daily_sales VALUES
  ('2024-01-01', 'A', 10), ('2024-01-02', 'A', 20), ('2024-01-03', 'A', 15), ('2024-01-04', 'A', 30),
  ('2024-01-01', 'B', 5),  ('2024-01-02', 'B', 5),  ('2024-01-03', 'B', 50);
```

`lag(expr, offset = 1, default = NULL)` reads a previous row of the window, `lead` a following one.

```sql run
SELECT store, day::text AS day, amount,
       lag(amount)  OVER (PARTITION BY store ORDER BY day) AS prev,
       lead(amount) OVER (PARTITION BY store ORDER BY day) AS next,
       lag(amount, 1, 0) OVER (PARTITION BY store ORDER BY day) AS prev_or_zero
FROM daily_sales
ORDER BY store, day;
```

## Running totals and the default frame

An aggregate with `ORDER BY` in its window becomes **cumulative**. That is because the default frame is
`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`.

```sql run
SELECT store, day::text AS day, amount,
       sum(amount) OVER (PARTITION BY store ORDER BY day) AS running,
       round(avg(amount) OVER (PARTITION BY store ORDER BY day
                               ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), 1) AS moving_avg_2
FROM daily_sales
ORDER BY store, day;
```

### ROWS vs RANGE vs GROUPS

* `ROWS`: physical rows. `ROWS BETWEEN 2 PRECEDING AND CURRENT ROW` is exactly three rows.
* `RANGE`: logical value range of the ORDER BY key. Rows with the **same** key (peers) are all included
  together, so a running sum with duplicate dates jumps by the whole tie group.
* `GROUPS`: counts peer groups.

The classic surprise is `last_value()`:

```sql run
SELECT store, day::text AS day, amount,
       last_value(amount) OVER (PARTITION BY store ORDER BY day) AS last_default,
       last_value(amount) OVER (PARTITION BY store ORDER BY day
                                ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS last_real
FROM daily_sales
ORDER BY store, day;
```

With the default frame the window ends at the current row, so `last_value` is just the current row.
Extend the frame to `UNBOUNDED FOLLOWING` (or use `first_value` with a reversed order).

## Exercise: day-over-day change

For store A, return `day` (as text), `amount`, and `change` = amount minus the previous day's amount
(NULL for the first day). Order by day.

```sql exercise id=dod
SELECT day::text AS day, amount
       -- TODO: , amount - lag(...) OVER (...) AS change
FROM daily_sales
WHERE store = 'A'
ORDER BY day;
```

```text expect id=dod
day	amount	change
2024-01-01	10	NULL
2024-01-02	20	10
2024-01-03	15	-5
2024-01-04	30	15
```

```sql solution id=dod
SELECT day::text AS day, amount,
       amount - lag(amount) OVER (ORDER BY day) AS change
FROM daily_sales
WHERE store = 'A'
ORDER BY day;
```

## Exercise: running total per store

Return `store, day, running` where `running` is the cumulative sum of amount per store, ordered by
store and day.

```sql exercise id=running
SELECT store, day::text AS day
       -- TODO: , sum(...) OVER (...) AS running
FROM daily_sales
ORDER BY store, day;
```

```text expect id=running
store	day	running
A	2024-01-01	10
A	2024-01-02	30
A	2024-01-03	45
A	2024-01-04	75
B	2024-01-01	5
B	2024-01-02	10
B	2024-01-03	60
```

```sql solution id=running
SELECT store, day::text AS day,
       sum(amount) OVER (PARTITION BY store ORDER BY day) AS running
FROM daily_sales
ORDER BY store, day;
```

## Interview check

- **What is the default window frame?**
  > With ORDER BY: `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` (includes peers of the current row).
  > Without ORDER BY: the whole partition.
- **Why does `last_value()` seem broken?**
  > Because the default frame stops at the current row. Specify
  > `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.
- **ROWS vs RANGE?**
  > ROWS counts physical rows; RANGE uses the ORDER BY value, so ties are processed together and
  > offsets can be values or intervals (`RANGE BETWEEN INTERVAL '7 days' PRECEDING AND CURRENT ROW`).
- **How would you compute a 7-day moving average when some days are missing?**
  > `RANGE` with an interval offset on a date key handles gaps correctly; `ROWS 6 PRECEDING` would
  > silently span more than seven calendar days. Alternatively, fill gaps with `generate_series` first.
