---
title: Partial, expression and GIN indexes
description: Index only the rows you query, index computed values, and index the inside of arrays and JSONB.
minutes: 13
objectives:
  - Create partial indexes, including partial unique indexes for soft deletes
  - Create expression indexes and match them exactly in queries
  - Pick GIN, GiST, BRIN or hash for non-B-tree workloads
---

## Explain it like I'm 10

Not every index has to cover every row or a plain column. A partial index covers only some rows, an expression index stores a computed value, and a GIN index looks inside lists and documents.

Think of a library. A partial index is a list of only the books currently on loan. An expression index is a list sorted by titles written in lower case, so "Cat" and "cat" sit together. A GIN index is like the back-of-book index that lists every word and which pages contain it.

Tiny example: only live users need unique emails, so make a unique index on lower(email) where deleted_at is empty (NULL). Then "Ann@x.com" and "ann@x.com" clash, but a soft-deleted account with the same email does not.

**Words to know**
- **Partial index**: an index with a WHERE condition, covering only some rows.
- **Expression index**: an index on the result of a calculation, like lower(email).
- **GIN**: an index type that maps each element inside a value to the rows containing it.
- **GiST / BRIN**: other index types, for shapes and ranges, and for huge naturally ordered tables.
- **Cost of indexes**: each index slows writes and uses disk.

## Partial indexes

```sql setup
CREATE TABLE users (id int PRIMARY KEY, email text NOT NULL, deleted_at date);
INSERT INTO users VALUES (1, 'ann@x.com', NULL), (2, 'bob@x.com', '2024-01-01');
CREATE TABLE articles (id int PRIMARY KEY, tags text[] NOT NULL, attrs jsonb NOT NULL);
INSERT INTO articles VALUES
  (1, '{pg,sql}', '{"lang": "en", "draft": false}'),
  (2, '{js}', '{"lang": "de", "draft": true}'),
  (3, '{pg,perf}', '{"lang": "en", "draft": true}');
```

A partial index has a `WHERE` clause and only contains matching rows. It is smaller and cheaper to
maintain, and is used when the query's predicate implies the index predicate.

```sql
CREATE INDEX orders_open_idx ON orders (created_at) WHERE status = 'open';   -- 2% of rows, not 100%
```

The killer use is a **partial unique index**: "email must be unique among non-deleted users".

```sql run
CREATE UNIQUE INDEX users_email_live_uq ON users (email) WHERE deleted_at IS NULL;
INSERT INTO users VALUES (3, 'bob@x.com', NULL);       -- fine: the other bob is soft-deleted
SELECT id, email, deleted_at::text AS deleted_at FROM users ORDER BY id;
```

## Expression indexes

An index on `email` does not help `WHERE lower(email) = ...`. Index the expression itself; the query
must use the **same** expression.

```sql run
CREATE INDEX users_lower_email_idx ON users (lower(email));
SELECT id FROM users WHERE lower(email) = 'ann@x.com' ORDER BY id;
```

Expressions must be IMMUTABLE (no `now()`, no timezone-dependent casts).

## Beyond B-tree

| Type | Good for | Operators |
|---|---|---|
| **GIN** | "contains" queries on composite values: arrays, JSONB, full-text `tsvector`, trigrams | `@>`, `<@`, `&&`, `?`, `@@` |
| **GiST** | geometry, ranges, nearest-neighbour, exclusion constraints | `&&`, `<->`, `@>` |
| **BRIN** | huge append-only tables where values correlate with physical order (timestamps) | ranges; tiny index |
| **Hash** | equality only | `=` |

```sql run
CREATE INDEX articles_tags_gin ON articles USING gin (tags);
CREATE INDEX articles_attrs_gin ON articles USING gin (attrs jsonb_path_ops);
SELECT id FROM articles WHERE tags @> ARRAY['pg'] ORDER BY id;
SELECT id FROM articles WHERE attrs @> '{"lang": "en", "draft": true}' ORDER BY id;
```

GIN indexes are slower to update (Postgres buffers inserts in a pending list); `jsonb_path_ops` is smaller
and faster for `@>` but does not support key-existence `?`.

## The cost of indexes

* **Write amplification**: every INSERT, and every non-HOT UPDATE, adds an entry to **every** index. Ten indexes can make
  writes several times slower and multiply WAL. An indexed, frequently updated column also prevents HOT updates.
* **Unused indexes**: `pg_stat_user_indexes.idx_scan = 0` over a full business cycle (check replicas too: stats are per node).
  `(a)` is redundant next to `(a, b)`.
* **Index bloat**: B-trees do not shrink after mass deletes. Rebuild online with `REINDEX INDEX CONCURRENTLY idx` (PG12+), which
  builds a new copy and swaps it, instead of plain REINDEX which blocks writes.
* **Building online**: `CREATE INDEX CONCURRENTLY` scans twice and waits for older transactions; it cannot run inside a
  transaction block, and if it fails it leaves an `INVALID` index (`pg_index.indisvalid = false`) to drop and retry.
* **Hash**: equality only, crash-safe since PG10, sometimes smaller for long keys; B-tree is still the usual choice.
* **SP-GiST**: space-partitioned trees (quad-trees, k-d trees, radix tries) for points, `inet` ranges, text prefixes.
* **BRIN**: block-range min/max summaries, kilobytes for terabytes, only when values follow physical order (`pg_stats.correlation` near 1).

```sql run
CREATE INDEX users_email_idx ON users (email);
SELECT indexrelid::regclass::text AS index_name, indisvalid, indisunique
FROM pg_index WHERE indrelid = 'users'::regclass ORDER BY 1;
REINDEX INDEX users_email_idx;
DROP INDEX users_email_idx;
```

## Exercise: case-insensitive unique email for live users

Create a unique index `users_email_ci_uq` on `lower(email)` that ignores soft-deleted users. Then insert
`(3, 'BOB@x.com', NULL)` (allowed, because the existing bob is deleted) and show the index definition.

```sql exercise id=partial-unique
-- TODO: CREATE UNIQUE INDEX ... WHERE ...
INSERT INTO users VALUES (3, 'BOB@x.com', NULL);
SELECT indexdef FROM pg_indexes WHERE indexname = 'users_email_ci_uq';
```

```text expect id=partial-unique
OK
OK, 1 row affected
indexdef
CREATE UNIQUE INDEX users_email_ci_uq ON public.users USING btree (lower(email)) WHERE (deleted_at IS NULL)
```

```sql solution id=partial-unique
CREATE UNIQUE INDEX users_email_ci_uq ON users (lower(email)) WHERE deleted_at IS NULL;
INSERT INTO users VALUES (3, 'BOB@x.com', NULL);
SELECT indexdef FROM pg_indexes WHERE indexname = 'users_email_ci_uq';
```

## Exercise: GIN for array overlap

Create a GIN index `articles_tags_idx` on `tags`, then return ids of articles having **any** of the tags
`perf` or `js` (array overlap `&&`), ordered by id.

```sql exercise id=gin-overlap
-- TODO: CREATE INDEX ... USING gin ...
SELECT id FROM articles WHERE false ORDER BY id;
```

```text expect id=gin-overlap
OK
id
2
3
```

```sql solution id=gin-overlap
CREATE INDEX articles_tags_idx ON articles USING gin (tags);
SELECT id FROM articles WHERE tags && ARRAY['perf', 'js'] ORDER BY id;
```

## Interview check

- **How do you enforce unique emails with soft deletes?**
  > A partial unique index: `CREATE UNIQUE INDEX ... ON users (lower(email)) WHERE deleted_at IS NULL`.
  > A plain unique constraint would block re-registration after deletion.
- **Why is my index on `email` unused for `lower(email) = ?`**
  > The index stores raw values; the planner can only use an index on the exact expression. Create an
  > expression index or use the `citext` type.
- **When would you choose GIN, GiST or BRIN?**
  > GIN for containment in arrays/JSONB/full-text; GiST for ranges, geometry, KNN and exclusion constraints;
  > BRIN for very large naturally ordered tables like time-series logs.
- **What does CREATE INDEX CONCURRENTLY do?**
  > Builds without blocking writes (takes two table scans, cannot run in a transaction block). If it fails it
  > leaves an INVALID index to drop and retry.
