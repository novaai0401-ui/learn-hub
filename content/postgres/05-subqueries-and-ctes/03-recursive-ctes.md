---
title: Recursive CTEs for hierarchies and series
description: Walk trees and graphs of unknown depth with WITH RECURSIVE, track depth and paths, and stop cycles.
minutes: 14
objectives:
  - Explain the anchor + recursive member execution model
  - Traverse an org chart down (reports) and up (management chain)
  - Guard against cycles with a path array or the CYCLE clause
---

## Explain it like I'm 10

Some data is shaped like a tree: bosses and their teams, folders inside folders. You do not know how deep it goes. A recursive CTE walks the tree one level at a time until there is nothing left.

Think of a chain of phone calls at school. The head teacher calls two teachers, each teacher calls their class helpers, and so on. You start with one person and keep adding "whoever they called" until no new names appear.

Tiny example: Bob manages Cy and Di; Di manages Ed. Starting at Bob, round 1 finds Cy and Di, round 2 finds Ed, round 3 finds nobody, so it stops. You can also track depth (1, 2) and the path "Bob > Di > Ed".

**Words to know**
- **Recursive CTE**: a WITH RECURSIVE query that refers to itself.
- **Anchor**: the starting rows.
- **Recursive part**: the step that finds the next level from the previous one.
- **Hierarchy**: data where items have parents, like an org chart.
- **Cycle**: a loop, such as A manages B and B manages A, which can make recursion run forever unless you stop it.
- **Path**: the list of steps taken to reach a row.

## How WITH RECURSIVE executes

```sql setup
CREATE TABLE staff (id int PRIMARY KEY, name text NOT NULL, manager_id int REFERENCES staff(id));
INSERT INTO staff VALUES
  (1, 'Ada', NULL), (2, 'Bob', 1), (3, 'Cy', 1),
  (4, 'Dee', 2), (5, 'Eli', 2), (6, 'Fay', 4);
```

```sql
WITH RECURSIVE t AS (
  <anchor query>          -- runs once: the starting rows
  UNION ALL
  <recursive query>       -- references t = rows produced by the PREVIOUS iteration only
)
```

Postgres runs the anchor, then repeatedly runs the recursive part against the rows produced in the
last step (the "working table") until a step produces no rows. It is iteration, not true recursion.

```sql run
WITH RECURSIVE n AS (
  SELECT 1 AS i
  UNION ALL
  SELECT i + 1 FROM n WHERE i < 5     -- the WHERE is the termination condition
)
SELECT i FROM n ORDER BY i;
```

## Walking an org chart down

```sql run
WITH RECURSIVE tree AS (
  SELECT id, name, manager_id, 0 AS depth, name::text AS path
  FROM staff WHERE manager_id IS NULL
  UNION ALL
  SELECT s.id, s.name, s.manager_id, t.depth + 1, t.path || ' > ' || s.name
  FROM staff s JOIN tree t ON s.manager_id = t.id
)
SELECT repeat('  ', depth) || name AS org, depth, path
FROM tree
ORDER BY path;
```

Ordering by the materialized `path` gives a depth-first, indented listing.

## Cycles

Bad data (A manages B, B manages A) makes the recursion loop forever. Two defenses:

* Keep a visited array: `ARRAY[id]` in the anchor, `path || s.id` and `WHERE s.id <> ALL(path)` in the
  recursive part.
* Postgres 14+ syntax: `CYCLE id SET is_cycle USING path` after the CTE body, plus `SEARCH DEPTH FIRST BY id SET ord`
  for ordering.

`UNION` (instead of `UNION ALL`) also discards duplicate rows each iteration, which stops some cycles,
but costs a hash of every row.

## Exercise: everyone under Bob

Return `name, depth` for all direct and indirect reports of Bob (id 2), where Bob's direct reports have
depth 1. Order by depth, then name.

```sql exercise id=reports-of-bob
WITH RECURSIVE r AS (
  SELECT id, name, 1 AS depth FROM staff WHERE manager_id = 2
  -- TODO: UNION ALL the next level
)
SELECT name, depth FROM r ORDER BY depth, name;
```

```text expect id=reports-of-bob
name	depth
Dee	1
Eli	1
Fay	2
```

```sql solution id=reports-of-bob
WITH RECURSIVE r AS (
  SELECT id, name, 1 AS depth FROM staff WHERE manager_id = 2
  UNION ALL
  SELECT s.id, s.name, r.depth + 1 FROM staff s JOIN r ON s.manager_id = r.id
)
SELECT name, depth FROM r ORDER BY depth, name;
```

## Exercise: the management chain

Walk **up** from Fay (id 6) to the root and return a single column `chain` with the value
`Fay > Dee > Bob > Ada`.

```sql exercise id=chain-up
WITH RECURSIVE up AS (
  SELECT id, name, manager_id, 0 AS lvl FROM staff WHERE id = 6
  -- TODO: UNION ALL the manager of the previous row
)
SELECT string_agg(name, ' > ' ORDER BY lvl) AS chain FROM up;
```

```text expect id=chain-up
chain
Fay > Dee > Bob > Ada
```

```sql solution id=chain-up
WITH RECURSIVE up AS (
  SELECT id, name, manager_id, 0 AS lvl FROM staff WHERE id = 6
  UNION ALL
  SELECT s.id, s.name, s.manager_id, up.lvl + 1 FROM staff s JOIN up ON s.id = up.manager_id
)
SELECT string_agg(name, ' > ' ORDER BY lvl) AS chain FROM up;
```

## Interview check

- **Describe how a recursive CTE is evaluated.**
  > Anchor runs once into a working table; the recursive term runs against only the latest working
  > table, its output is appended to the result and becomes the next working table; stop when empty.
- **How do you prevent infinite recursion?**
  > A termination predicate (depth limit), a visited-path array with `<> ALL(path)`, `UNION` to drop
  > duplicates, or the `CYCLE` clause in Postgres 14+.
- **Adjacency list vs other tree models?**
  > Adjacency list (`parent_id`) is simple to update and queried with recursive CTEs. Materialized path
  > (`ltree`) and nested sets make subtree reads fast but writes expensive. Closure tables store every
  > ancestor pair: fast reads, more storage.
- **UNION vs UNION ALL inside a recursive CTE?**
  > `UNION ALL` is faster and keeps every row; `UNION` deduplicates against everything produced so far,
  > which can terminate cycles in graphs but adds hashing cost.
