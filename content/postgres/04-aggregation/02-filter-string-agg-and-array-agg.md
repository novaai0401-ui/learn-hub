---
title: FILTER, string_agg, array_agg and ordered aggregates
description: Conditional aggregation without CASE, collapsing groups into lists, and statistical aggregates.
minutes: 12
objectives:
  - Use the FILTER clause for conditional aggregates
  - Build delimited strings and arrays per group with ORDER BY inside the aggregate
  - Use bool_and/bool_or, percentile_cont and mode
---

## Explain it like I'm 10

Once rows are grouped, you often want several different counts at once, or a list of names joined together. FILTER counts only the rows that match a condition. string_agg and array_agg collect values into one text or one list.

Picture a class tally sheet. In one walk around the room you count "children with pets" and "children with bikes" in separate columns. That is FILTER. Then you write every child's name on one line, separated by commas: that is string_agg.

Tiny example: team web has tickets 1, 2 and 3, which are open, closed and closed. One query gives total 3, open 1, and the line "1,2,3". A median, the middle value, comes from percentile_cont.

**Words to know**
- **FILTER**: a clause that limits one aggregate to rows matching a condition.
- **string_agg**: joins text values from a group into one string.
- **array_agg**: gathers values from a group into an array (a list).
- **Ordered aggregate**: an aggregate told what order to collect values in.
- **bool_and / bool_or**: true if all, or any, rows in the group are true.
- **Median / percentile_cont**: the middle value of a sorted set.

## FILTER: one scan, many conditional aggregates

```sql setup
CREATE TABLE tickets (
  id int PRIMARY KEY, team text NOT NULL, status text NOT NULL, priority text NOT NULL, hours numeric(5,1) NOT NULL
);
INSERT INTO tickets VALUES
  (1, 'web',  'open',   'high',   3.0),
  (2, 'web',  'closed', 'low',    1.5),
  (3, 'web',  'closed', 'high',   8.0),
  (4, 'api',  'open',   'medium', 2.0),
  (5, 'api',  'open',   'high',   5.5),
  (6, 'data', 'closed', 'low',    0.5);
```

```sql run
SELECT team,
       count(*)                                   AS total,
       count(*) FILTER (WHERE status = 'open')    AS open_count,
       count(*) FILTER (WHERE priority = 'high')  AS high_count,
       sum(hours) FILTER (WHERE status = 'closed') AS closed_hours
FROM tickets
GROUP BY team
ORDER BY team;
```

`FILTER` is standard SQL, supported by Postgres since 9.4, and reads better than
`sum(CASE WHEN ... THEN hours ELSE 0 END)`. It works with every aggregate, including `array_agg`.

## string_agg and array_agg

These collapse a group into a string or an array. The `ORDER BY` **inside** the aggregate controls
element order — without it, the order is arbitrary.

```sql run
SELECT team,
       string_agg(id::text, ',' ORDER BY id)                       AS ids,
       string_agg(priority, ' > ' ORDER BY hours DESC)             AS by_effort,
       array_agg(status ORDER BY id)                               AS statuses,
       array_agg(DISTINCT priority ORDER BY priority)              AS priorities
FROM tickets
GROUP BY team
ORDER BY team;
```

Arrays print in JSON-like form here (`["open","closed"]`). Postgres itself renders them as
`{open,closed}` in psql.

## Boolean and statistical aggregates

```sql run
SELECT team,
       bool_and(status = 'closed') AS all_closed,
       bool_or(priority = 'high')  AS any_high,
       max(hours) - min(hours)     AS hours_spread,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY hours) AS median_hours,
       mode() WITHIN GROUP (ORDER BY priority)            AS most_common_priority
FROM tickets
GROUP BY team
ORDER BY team;
```

`percentile_cont` interpolates (true median), `percentile_disc` returns an actual value from the
set. These "ordered-set" aggregates use `WITHIN GROUP (ORDER BY ...)`.

## Exercise: team summary line

Return one row per team with `team`, `open_high` (number of open high-priority tickets) and `ticket_list`
(ticket ids as a comma-separated string in ascending id order), ordered by team.

```sql exercise id=summary
SELECT team,
       0 AS open_high,          -- TODO: FILTER
       '' AS ticket_list        -- TODO: string_agg
FROM tickets
GROUP BY team
ORDER BY team;
```

```text expect id=summary
team	open_high	ticket_list
api	1	4,5
data	0	6
web	1	1,2,3
```

```sql solution id=summary
SELECT team,
       count(*) FILTER (WHERE status = 'open' AND priority = 'high') AS open_high,
       string_agg(id::text, ',' ORDER BY id) AS ticket_list
FROM tickets
GROUP BY team
ORDER BY team;
```

## Exercise: overall median and share of open

Return a single row with `median_hours` (continuous median over all tickets) and `open_ratio` =
open tickets divided by all tickets, rounded to 2 decimals.

```sql exercise id=median
SELECT 0 AS median_hours, 0 AS open_ratio -- TODO
FROM tickets;
```

```text expect id=median
median_hours	open_ratio
2.5	0.50
```

```sql solution id=median
SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY hours) AS median_hours,
       round(count(*) FILTER (WHERE status = 'open')::numeric / count(*), 2) AS open_ratio
FROM tickets;
```

## Interview check

- **How do you compute several conditional counts in one pass?**
  > `count(*) FILTER (WHERE cond)` per column, or the portable `sum(CASE WHEN cond THEN 1 ELSE 0 END)`.
  > One scan, many aggregates — far cheaper than one query per condition.
- **Is the element order of `string_agg` guaranteed?**
  > Only if you put `ORDER BY` inside the aggregate call: `string_agg(x, ',' ORDER BY x)`. An
  > outer ORDER BY does not control it.
- **How do you get a median in Postgres?**
  > `percentile_cont(0.5) WITHIN GROUP (ORDER BY col)`. There is no `median()` built in.
- **`array_agg` on a group with no matching rows after FILTER returns what?**
  > NULL, not an empty array. Wrap with `coalesce(array_agg(...) FILTER (...), '{}')` if you need `[]`.
