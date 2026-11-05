---
title: GROUPING SETS, ROLLUP and CUBE
description: Produce subtotals and grand totals in a single query instead of UNION ALL-ing several GROUP BYs.
minutes: 12
objectives:
  - Generate multi-level subtotals with ROLLUP and arbitrary combinations with GROUPING SETS
  - Distinguish a real NULL from a subtotal row with GROUPING()
  - Know when CUBE is overkill
---

## Explain it like I'm 10

Reports often need subtotals and a grand total. Instead of writing several queries and stacking them, GROUPING SETS, ROLLUP and CUBE make all of them in one go.

Think of a school fair. You want sales per stall per day, then the total for each stall, then the total for the whole fair. ROLLUP produces all three levels like nested boxes. CUBE also gives the total per day across all stalls, so every combination appears.

Tiny example: lemonade sold 5 on Monday and 3 on Tuesday; cookies sold 2 on Monday. ROLLUP gives each line, lemonade 8, cookies 2, and grand total 10. In a subtotal row the missing column shows NULL, and GROUPING() tells you it is a subtotal, not real missing data.

**Words to know**
- **Subtotal**: a total for one part of the data.
- **Grand total**: the total for everything.
- **GROUPING SETS**: list exactly which groupings you want.
- **ROLLUP**: groupings from most detailed down to the grand total, step by step.
- **CUBE**: every possible combination of the chosen columns.
- **GROUPING()**: returns 1 when a NULL in that row means "rolled up here".

## The problem: a report with subtotals

```sql setup
CREATE TABLE sales (
  id int PRIMARY KEY, region text NOT NULL, product text NOT NULL, revenue numeric(10,2) NOT NULL
);
INSERT INTO sales VALUES
  (1, 'EMEA', 'Keyboard', 500), (2, 'EMEA', 'Monitor', 400), (3, 'EMEA', 'Keyboard', 250),
  (4, 'AMER', 'Monitor', 800), (5, 'AMER', 'Cable', 400),
  (6, 'APAC', 'Keyboard', 50);
```

Without grouping sets you would `UNION ALL` three queries (per region+product, per region, total),
each scanning the table. `ROLLUP` does it in one pass.

```sql run
SELECT region, product, sum(revenue) AS revenue
FROM sales
GROUP BY ROLLUP (region, product)
ORDER BY region NULLS LAST, product NULLS LAST;
```

`ROLLUP (a, b)` = grouping sets `(a, b)`, `(a)`, `()`: a hierarchy from detail to grand total.
NULL in a column marks "all values" for that level.

## Real NULL or subtotal? GROUPING()

If the data itself contains NULLs you cannot tell a subtotal row from a NULL group. `GROUPING(col)`
returns 1 when the column is rolled up in that row.

```sql run
SELECT CASE WHEN GROUPING(region) = 1 THEN 'ALL' ELSE region END AS region,
       CASE WHEN GROUPING(product) = 1 THEN 'ALL' ELSE product END AS product,
       sum(revenue) AS revenue
FROM sales
GROUP BY ROLLUP (region, product)
ORDER BY GROUPING(region), region, GROUPING(product), product;
```

## GROUPING SETS: pick exactly the combinations you want

```sql run
-- Totals per region AND totals per product (but not the cross), plus the grand total
SELECT region, product, sum(revenue) AS revenue
FROM sales
GROUP BY GROUPING SETS ((region), (product), ())
ORDER BY region NULLS LAST, product NULLS LAST;
```

`CUBE (a, b)` produces every subset: `(a,b)`, `(a)`, `(b)`, `()` — 2^n sets, so it explodes quickly
for more than three columns. Use GROUPING SETS to list only what the report needs.

## Exercise: product totals with a grand total

Return `product, revenue` per product plus one final row with product `TOTAL`, ordered so the total
comes last (products alphabetical before it).

```sql exercise id=rollup
SELECT product, sum(revenue) AS revenue
FROM sales
-- TODO: GROUP BY ROLLUP + a CASE/coalesce for the label + ORDER BY with GROUPING
;
```

```text expect id=rollup
product	revenue
Cable	400.00
Keyboard	800.00
Monitor	1200.00
TOTAL	2400.00
```

```sql solution id=rollup
SELECT coalesce(product, 'TOTAL') AS product, sum(revenue) AS revenue
FROM sales
GROUP BY ROLLUP (product)
ORDER BY GROUPING(product), product;
```

## Interview check

- **What does `GROUP BY ROLLUP (a, b)` produce?**
  > Three grouping levels in one result: (a, b) detail rows, (a) subtotals and the () grand total,
  > with NULLs in the rolled-up columns.
- **How do you distinguish a subtotal NULL from a genuine NULL value?**
  > `GROUPING(col)` is 1 for rolled-up rows and 0 for real groups (including real NULL groups).
- **ROLLUP vs CUBE vs GROUPING SETS?**
  > ROLLUP is hierarchical (n+1 sets), CUBE is every combination (2^n sets), GROUPING SETS is the
  > general form where you enumerate exactly the sets you want; the other two are shorthand for it.
- **Why not just UNION ALL several GROUP BY queries?**
  > Each UNION branch rescans the base data; grouping sets compute all levels from a single scan
  > (Postgres uses MixedAggregate / sorted re-aggregation).
