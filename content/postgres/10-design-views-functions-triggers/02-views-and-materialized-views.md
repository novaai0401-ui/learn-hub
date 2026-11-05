---
title: Views and materialized views
description: Encapsulate queries as views, understand updatable views and security, and cache expensive results with materialized views.
minutes: 12
objectives:
  - Create views and explain that they store a query, not data
  - Use WITH CHECK OPTION and security_barrier / security_invoker views
  - Create, query and refresh materialized views, including CONCURRENTLY
---

## Explain it like I'm 10

A view is a saved query you can use like a table. A materialized view saves the answer too, so it is fast to read but can become out of date until refreshed.

Think of a recipe card versus a cake. A view is the recipe: every time you read it, you bake fresh, so it is always current but takes effort. A materialized view is a cake baked this morning: quick to grab, but if new ingredients arrive, it is still this morning's cake until you bake again.

Tiny example: a view of sales totals per region always reflects new sales. A materialized view counting sales says 3; you add a fourth sale and it still says 3 until you run REFRESH, then 4.

**Words to know**
- **View**: a named query that runs each time you select from it.
- **Updatable view**: a simple view you can insert or update through.
- **security_barrier / security_invoker**: options controlling whose permissions a view uses and how safely it filters.
- **Materialized view**: a view whose results are stored on disk.
- **REFRESH MATERIALIZED VIEW**: recomputes the stored results.
- **CONCURRENTLY**: refreshes without blocking readers, needing a unique index.
- **Stale**: out of date.

## Views

```sql setup
CREATE TABLE sales (id int PRIMARY KEY, region text NOT NULL, amount int NOT NULL, deleted boolean NOT NULL DEFAULT false);
INSERT INTO sales (id, region, amount) VALUES (1, 'EU', 100), (2, 'EU', 50), (3, 'US', 70);
```

A view is a named query. Selecting from it substitutes the definition into your query (the planner
can push predicates through it), so it costs nothing extra and always shows current data.

```sql run
CREATE VIEW live_sales AS SELECT id, region, amount FROM sales WHERE NOT deleted;
UPDATE sales SET deleted = true WHERE id = 2;
SELECT id, region, amount FROM live_sales ORDER BY id;
```

Uses: hide complexity (joins, soft-delete filters), present a stable interface while tables change,
and restrict access (grant on the view, not the table).

**Updatable views:** a simple view over one table (no aggregates, DISTINCT, GROUP BY, set operations)
accepts INSERT/UPDATE/DELETE automatically. `WITH CHECK OPTION` rejects writes that would produce rows
the view cannot see. Complex views can be made writable with `INSTEAD OF` triggers.

`SELECT *` in a view is expanded at creation time: columns added to the table later do not appear.
You cannot drop a column a view depends on without `CASCADE`.

## Materialized views

A materialized view stores the result. Reads are as fast as a table (and it can be indexed), but data is
only as fresh as the last `REFRESH`.

```sql run
CREATE MATERIALIZED VIEW region_mv AS
  SELECT region, sum(amount) AS total FROM sales GROUP BY region;
CREATE UNIQUE INDEX ON region_mv (region);          -- required for REFRESH ... CONCURRENTLY
SELECT region, total FROM region_mv ORDER BY region;
```

* `REFRESH MATERIALIZED VIEW region_mv` recomputes and takes an exclusive lock: readers block.
* `REFRESH MATERIALIZED VIEW CONCURRENTLY region_mv` diffs old and new results so readers keep reading;
  it needs a unique index and is slower overall.
* There is no built-in incremental refresh; schedule refreshes (pg_cron, job runner) or maintain a summary
  table with triggers if you need real-time aggregates.

## Exercise: a reporting view

Create a view `region_totals (region, total)` summing `amount` per region over all sales, then select from
it ordered by region.

```sql exercise id=view
-- TODO: CREATE VIEW region_totals AS ...
SELECT region, sum(amount) AS total FROM sales GROUP BY region ORDER BY region;
```

```text expect id=view
OK
region	total
EU	150
US	70
```

```sql solution id=view
CREATE VIEW region_totals AS SELECT region, sum(amount) AS total FROM sales GROUP BY region;
SELECT region, total FROM region_totals ORDER BY region;
```

## Exercise: staleness and refresh

Create a materialized view `sales_count` as `SELECT count(*) AS n FROM sales`, insert a new sale
`(4, 'US', 10)`, select `n`, refresh the view, and select `n` again.

```sql exercise id=matview
-- TODO: CREATE MATERIALIZED VIEW ..., INSERT, SELECT, REFRESH, SELECT
SELECT count(*) AS n FROM sales;
```

```text expect id=matview
OK
OK, 1 row affected
OK
n
3
n
4
```

```sql solution id=matview
CREATE MATERIALIZED VIEW sales_count AS SELECT count(*) AS n FROM sales;
INSERT INTO sales (id, region, amount) VALUES (4, 'US', 10);
SELECT n FROM sales_count;
REFRESH MATERIALIZED VIEW sales_count;
SELECT n FROM sales_count;
```

## Interview check

- **View vs materialized view?**
  > A view stores the query and runs it on every access (always fresh, no storage). A materialized view
  > stores the result (fast, indexable) and is stale until refreshed.
- **Does a view hurt performance?**
  > Not inherently; it is inlined into the query and optimized together. Stacked views over views can hide
  > expensive joins, though.
- **How do you refresh a materialized view without blocking readers?**
  > `REFRESH MATERIALIZED VIEW CONCURRENTLY`, which requires a unique index on the view.
- **Can you update through a view?**
  > Yes for simple single-table views (auto-updatable); `WITH CHECK OPTION` keeps writes within the view's
  > filter; otherwise use INSTEAD OF triggers.
