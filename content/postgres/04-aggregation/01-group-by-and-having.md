---
title: GROUP BY and HAVING
description: Collapse rows into groups, filter groups with HAVING, and understand the "must appear in GROUP BY" rule.
minutes: 12
objectives:
  - Aggregate with count, sum, avg, min, max over groups
  - Filter groups with HAVING and rows with WHERE, and know the difference
  - Explain the functional-dependency rule for non-aggregated columns
---

## Explain it like I'm 10

GROUP BY squashes many rows into groups so you can count or add them up. HAVING then keeps only the groups you care about.

Think of sorting a big pile of coloured pencils into cups by colour, then counting each cup. WHERE is throwing away broken pencils before sorting. HAVING is saying "only show me cups with more than 5 pencils" after counting.

Tiny example: sales of apples 3, apples 4, pears 1. GROUP BY fruit gives apples 7 and pears 1. HAVING sum above 2 keeps only apples. The rule "a column must be in GROUP BY" exists because a group of apples has no single price to show unless you summarise it.

**Words to know**
- **GROUP BY**: makes one result row per distinct value of the chosen columns.
- **Aggregate**: a function like count, sum, avg, min or max that summarises a group.
- **HAVING**: a filter on groups, used after aggregation.
- **WHERE**: a filter on individual rows, used before grouping.
- **Grouping by an expression**: grouping by something computed, like the month of a date.

## From rows to groups

```sql setup
CREATE TABLE sales (
  id int PRIMARY KEY, region text NOT NULL, rep text NOT NULL, product text NOT NULL,
  qty int NOT NULL, unit_price numeric(10,2) NOT NULL, sold_on date NOT NULL
);
INSERT INTO sales VALUES
  (1, 'EMEA', 'Ada',   'Keyboard', 10,  50.00, '2024-01-10'),
  (2, 'EMEA', 'Ada',   'Monitor',   2, 200.00, '2024-01-15'),
  (3, 'EMEA', 'Grace', 'Keyboard',  5,  50.00, '2024-02-03'),
  (4, 'AMER', 'Linus', 'Monitor',   4, 200.00, '2024-02-20'),
  (5, 'AMER', 'Linus', 'Cable',    40,  10.00, '2024-03-01'),
  (6, 'APAC', 'Dennis','Keyboard',  1,  50.00, '2024-03-05'),
  (7, 'AMER', 'Barbara','Monitor',  3, 200.00, '2024-03-18');
```

```sql run
SELECT region,
       count(*)                 AS deals,
       sum(qty)                 AS units,
       sum(qty * unit_price)    AS revenue,
       round(avg(qty * unit_price), 2) AS avg_deal,
       min(sold_on)::text       AS first_sale,
       max(sold_on)::text       AS last_sale
FROM sales
GROUP BY region
ORDER BY revenue DESC;
```

Every column in the SELECT list must be either inside an aggregate or listed in `GROUP BY`
(or functionally dependent on a grouped primary key). Otherwise Postgres asks "which `rep` do you
mean for region EMEA?" and errors:

```sql run
SELECT region, rep, sum(qty) AS units FROM sales GROUP BY region ORDER BY region;
```

## WHERE filters rows, HAVING filters groups

`WHERE` runs before grouping and cannot contain aggregates. `HAVING` runs after grouping and
usually does. Put as much as possible in `WHERE` — fewer rows to group.

```sql run
SELECT rep, sum(qty * unit_price) AS revenue
FROM sales
WHERE product <> 'Cable'                    -- row filter first
GROUP BY rep
HAVING sum(qty * unit_price) >= 500         -- then group filter
ORDER BY revenue DESC, rep;
```

## Grouping by expressions

```sql run
SELECT to_char(sold_on, 'YYYY-MM') AS month, count(*) AS deals, sum(qty * unit_price) AS revenue
FROM sales
GROUP BY 1                     -- ordinal: refers to the first SELECT column (convenient, less readable)
ORDER BY month;
```

## Exercise: products worth selling

Return `product, units, revenue` for each product with total revenue of at least 600, highest
revenue first.

```sql exercise id=products
SELECT product, sum(qty) AS units, sum(qty * unit_price) AS revenue
FROM sales
-- TODO: GROUP BY / HAVING / ORDER BY
;
```

```text expect id=products
product	units	revenue
Monitor	9	1800.00
Keyboard	16	800.00
```

```sql solution id=products
SELECT product, sum(qty) AS units, sum(qty * unit_price) AS revenue
FROM sales
GROUP BY product
HAVING sum(qty * unit_price) >= 600
ORDER BY revenue DESC;
```

## Exercise: reps with more than one deal in Q1 before March

Count deals per rep for sales before `2024-03-01`; return `rep, deals` only for reps with at least 2
deals, ordered by rep.

```sql exercise id=reps
SELECT rep, count(*) AS deals
FROM sales
-- TODO
;
```

```text expect id=reps
rep	deals
Ada	2
```

```sql solution id=reps
SELECT rep, count(*) AS deals
FROM sales
WHERE sold_on < '2024-03-01'
GROUP BY rep
HAVING count(*) >= 2
ORDER BY rep;
```

## Interview check

- **WHERE vs HAVING?**
  > WHERE filters individual rows before grouping and cannot reference aggregates; HAVING filters
  > groups after aggregation. Conditions that do not need aggregates belong in WHERE for performance.
- **Why does `SELECT dept, name, max(salary) ... GROUP BY dept` fail?**
  > `name` is neither aggregated nor grouped, so each group has many candidate names. Postgres only
  > allows it when `name` is functionally dependent on a grouped primary key (`GROUP BY employees.id`).
- **`count(*)` vs `count(col)` vs `count(DISTINCT col)`?**
  > All rows / non-NULL values / distinct non-NULL values.
- **Does `GROUP BY` sort the output?**
  > No. Postgres may use HashAggregate, which returns groups in arbitrary order. Always add ORDER BY.
