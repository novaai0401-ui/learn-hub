---
title: Window functions
description: OVER with PARTITION BY and ORDER BY, ROW_NUMBER vs RANK vs DENSE_RANK, running totals, frames, and LAG/LEAD.
minutes: 14
objectives:
  - Compute per-row values over a partition without collapsing rows
  - Pick ROW_NUMBER, RANK or DENSE_RANK for top-N problems
  - Use frames for running totals and LAG/LEAD for period-over-period deltas
---

## Explain it like I'm 10

Window functions calculate across a group of related rows but, unlike GROUP BY, keep every row. You can rank rows, number them, keep a running total, or look at the previous or next row. PARTITION BY says which rows belong together and ORDER BY says their order.

Think of a race results board. Every runner keeps their own line, but each line also shows their position in their age group and how far behind the runner ahead they were.

Example: scores 90, 90, 80. ROW_NUMBER gives 1, 2, 3. RANK gives 1, 1, 3. DENSE_RANK gives 1, 1, 2. SUM(amount) OVER (ORDER BY day) gives a running total.

**Words to know**
- **Window function**: a function computed over a set of rows related to the current row.
- **OVER**: the clause defining the window.
- **PARTITION BY**: splits rows into groups for the window.
- **ROW_NUMBER / RANK / DENSE_RANK**: numbering with different tie rules.
- **Frame**: which rows around the current one are included, like ROWS BETWEEN.
- **LAG / LEAD**: values from the previous / next row.

## Aggregates that keep the rows

`GROUP BY` collapses rows; a window function computes over a set of related rows and keeps
every row. Syntax: `fn(...) OVER (PARTITION BY ... ORDER BY ... frame)`. Available in MySQL
**8.0+**.

```sql setup
CREATE TABLE scores (id INTEGER PRIMARY KEY, player TEXT NOT NULL, team TEXT NOT NULL, pts INTEGER NOT NULL);
INSERT INTO scores VALUES
  (1,'ana','red',50),(2,'ben','red',70),(3,'cy','red',70),(4,'dee','red',40),
  (5,'eve','blue',90),(6,'fin','blue',60);
CREATE TABLE daily (d TEXT PRIMARY KEY, revenue INTEGER NOT NULL);
INSERT INTO daily VALUES ('2024-05-01',100),('2024-05-02',150),('2024-05-03',120),('2024-05-04',200);
```

```sql run
SELECT team, player, pts,
       ROW_NUMBER() OVER (PARTITION BY team ORDER BY pts DESC, player) AS rn,
       RANK()       OVER (PARTITION BY team ORDER BY pts DESC) AS rnk,
       DENSE_RANK() OVER (PARTITION BY team ORDER BY pts DESC) AS drnk,
       SUM(pts)     OVER (PARTITION BY team) AS team_total
FROM scores
ORDER BY team, rn;
```

Ties (ben and cy at 70): `ROW_NUMBER` breaks them arbitrarily unless you add a tiebreaker,
`RANK` gives 1,1,3 (gaps), `DENSE_RANK` gives 1,1,2.

## Running totals and frames

With `ORDER BY` in the window, the default frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND
CURRENT ROW`, which treats peers (equal sort keys) together. Spell out `ROWS` when you mean
"physical rows".

```sql run
SELECT d, revenue,
       SUM(revenue) OVER (ORDER BY d ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running,
       SUM(revenue) OVER (ORDER BY d ROWS BETWEEN 1 PRECEDING AND CURRENT ROW)         AS two_day,
       LAG(revenue)  OVER (ORDER BY d) AS prev,
       revenue - LAG(revenue) OVER (ORDER BY d) AS delta,
       LEAD(d)       OVER (ORDER BY d) AS next_day
FROM daily
ORDER BY d;
```

You cannot filter on a window result in `WHERE` (windows run after `WHERE`/`HAVING`). Wrap
in a CTE or derived table and filter outside.

> **MySQL dialect note.** MySQL 8 also supports `NTILE`, `PERCENT_RANK`, `CUME_DIST`,
> `FIRST_VALUE`, `LAST_VALUE`, `NTH_VALUE` and named windows (`WINDOW w AS (...)`). On 5.7
> people emulated ROW_NUMBER with `@rn := @rn + 1` user variables, which is deprecated and
> unreliable.

## Exercise: top 2 per team

Return `team`, `player`, `pts` for the top 2 scorers per team, breaking ties by player name.
Order by team, then pts descending, then player.

```sql exercise id=top2
SELECT team, player, pts FROM scores
ORDER BY team, pts DESC, player;
```

```text expect id=top2
team	player	pts
blue	eve	90
blue	fin	60
red	ben	70
red	cy	70
```

```sql solution id=top2
WITH r AS (
  SELECT team, player, pts,
         ROW_NUMBER() OVER (PARTITION BY team ORDER BY pts DESC, player) AS rn
  FROM scores
)
SELECT team, player, pts FROM r WHERE rn <= 2
ORDER BY team, pts DESC, player;
```

## Exercise: days that beat the previous day

Return `d` and `delta` for days whose revenue grew versus the previous day. Order by d.

```sql exercise id=growth
SELECT d, 0 AS delta FROM daily
ORDER BY d;
```

```text expect id=growth
d	delta
2024-05-02	50
2024-05-04	80
```

```sql solution id=growth
WITH x AS (
  SELECT d, revenue - LAG(revenue) OVER (ORDER BY d) AS delta FROM daily
)
SELECT d, delta FROM x WHERE delta > 0 ORDER BY d;
```

## Interview check

- **ROW_NUMBER vs RANK vs DENSE_RANK?**
  > ROW_NUMBER is always unique; RANK gives ties the same rank and leaves gaps; DENSE_RANK gives ties the same rank without gaps.
- **Why can't I use a window function in WHERE?**
  > Windows are evaluated after WHERE, GROUP BY and HAVING. Compute in a CTE/derived table and filter outside.
- **ROWS vs RANGE frames?**
  > ROWS counts physical rows; RANGE groups rows with equal ORDER BY values as peers. The default with ORDER BY is RANGE ... CURRENT ROW, which can surprise with duplicate keys.
- **How do you get the Nth highest salary?**
  > `DENSE_RANK() OVER (ORDER BY salary DESC)` in a CTE and filter `= N`; or `LIMIT 1 OFFSET N-1` over `DISTINCT salary`.
- **Window function vs GROUP BY?**
  > GROUP BY returns one row per group; a window keeps every row and attaches the group-level value.
