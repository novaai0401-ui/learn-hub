---
title: Enums, UUIDs and full-text search basics
description: Constrain values with enums or lookup tables, generate UUID keys, and search text with tsvector and tsquery.
minutes: 13
objectives:
  - Create and evolve enum types and know their trade-offs
  - Choose between UUID and bigint identity keys
  - Run stemmed full-text queries, rank them and index them with GIN
  - Know the common extensions (pg_stat_statements, pg_trgm, pgcrypto, PostGIS) and how CREATE EXTENSION works
---

## Explain it like I'm 10

This lesson has three handy tools. Enums limit a column to a fixed set of words. UUIDs are long random IDs that are safe to create anywhere. Full-text search finds documents by meaning-ish words, not exact letters.

- **Enums**: like a traffic light that can only be red, amber or green, in that order.
- **UUIDs**: like giving each sticker a code so long that two people making codes at once will practically never clash.
- **Full-text search**: like a librarian who knows "running", "runs" and "ran" are all about "run".

Tiny example: searching posts for "cats" also finds "cat", and results are ranked so the post mentioning cats three times comes first.

**Words to know**
- **Enum**: a custom type with a fixed, ordered list of allowed values.
- **Lookup table**: a small table of allowed values, easier to change than an enum.
- **UUID**: a 128-bit identifier, usually random.
- **tsvector**: a document broken into normalised search words.
- **tsquery**: a search question made of words and operators.
- **Stemming**: reducing words to a root form.
- **Extension**: an add-on package of features for Postgres.

## Enums

```sql setup
CREATE TYPE ticket_status AS ENUM ('open', 'in_progress', 'closed');
CREATE TABLE tickets (id int PRIMARY KEY, title text NOT NULL, status ticket_status NOT NULL DEFAULT 'open');
INSERT INTO tickets VALUES (1, 'Login bug', 'closed'), (2, 'Slow page', 'open'), (3, 'Typo', 'in_progress'), (4, 'Crash', 'open');
CREATE TABLE docs (id int PRIMARY KEY, body text NOT NULL);
INSERT INTO docs VALUES
  (1, 'Indexes make queries fast'),
  (2, 'Postgres supports full text search'),
  (3, 'A fast index scan avoids sorting');
```

An enum is a type with a fixed, **ordered** list of labels. It is 4 bytes, validated on input, and sorts in
declaration order, not alphabetically:

```sql run
SELECT id, status FROM tickets ORDER BY status, id;
SELECT enum_range(NULL::ticket_status)::text AS labels;
```

Trade-offs: `ALTER TYPE ... ADD VALUE` is cheap, but **removing or renaming** values is awkward (rename is
supported; removal requires a new type and a column rewrite). If values change often or carry attributes
(display name, sort order, active flag), use a lookup table with a foreign key, or a `text` column with a
`CHECK (status IN (...))`.

## UUIDs

```sql run
SELECT gen_random_uuid() AS random_v4;   -- built in since Postgres 13 (different on every run)
```

| | bigint identity | UUID |
|---|---|---|
| Size | 8 bytes | 16 bytes |
| Generated | by the database, sequential | anywhere (client, offline, other services) |
| Guessable / leaks volume | yes | no |
| Index locality | excellent (append to right edge) | v4 is random: page splits, cache misses, WAL bloat |

UUIDv7 (time-ordered; `uuidv7()` is built in from Postgres 18, or generate it in the app) gives global uniqueness
with near-sequential insert locality. A common compromise: bigint internal PK plus a UUID public id.

## Full-text search

`LIKE '%word%'` cannot use a B-tree, ignores word forms and has no ranking. Full-text search converts
text into a `tsvector` of normalized lexemes (stemmed, stop words removed) and matches a `tsquery`:

```sql run
SELECT to_tsvector('english', 'Indexes make queries fast')::text AS vector,
       to_tsquery('english', 'indexing & fast')::text AS query;
SELECT id FROM docs
WHERE to_tsvector('english', body) @@ websearch_to_tsquery('english', 'full text -mysql')
ORDER BY id;
```

* `&` and, `|` or, `!` not, `<->` followed by; `websearch_to_tsquery` accepts Google-style input safely.
* Rank with `ts_rank(vector, query)`; highlight with `ts_headline`.
* Index it: a stored generated column
  `search tsvector GENERATED ALWAYS AS (to_tsvector('english', body)) STORED` plus `CREATE INDEX ... USING gin (search)`.
  For fuzzy/substring matching use the `pg_trgm` extension with a GIN trigram index.

### Ranking results

`ts_rank` scores how well a document matches (more matching lexemes, closer together, higher weight = higher score).
Weights `A`-`D` let a title count more than a body: `setweight(to_tsvector(title), 'A') || setweight(to_tsvector(body), 'B')`.

```sql run
SELECT id, round(ts_rank(to_tsvector('english', body), to_tsquery('english', 'index | queries'))::numeric, 4) AS rank
FROM docs
WHERE to_tsvector('english', body) @@ to_tsquery('english', 'index | queries')
ORDER BY rank DESC, id;
```

## Extensions in one page

Postgres is built to be extended: new types, operators, index methods, functions and background workers ship as
**extensions**. `CREATE EXTENSION name;` installs one into the current database (the files must exist on the server;
some also need `shared_preload_libraries` and a restart). List them with `pg_available_extensions` / `\dx`.

```sql run
SELECT extname FROM pg_extension ORDER BY extname;
```

This in-browser engine ships only `plpgsql`; on a real server you would commonly see (sample output):

```text
SELECT extname, extversion FROM pg_extension ORDER BY extname;
      extname       | extversion
--------------------+------------
 btree_gist         | 1.7
 pg_stat_statements | 1.11
 pg_trgm            | 1.6
 pgcrypto           | 1.3
 plpgsql            | 1.0
 postgis            | 3.5.0
```

| Extension | What for |
|---|---|
| `pg_stat_statements` | per-query execution statistics; the first thing to install (needs preload) |
| `pg_trgm` | trigram similarity, fast `ILIKE '%x%'` and fuzzy search with GIN/GiST |
| `pgcrypto` | `crypt()`/`gen_salt('bf')` password hashing, `pgp_sym_encrypt` column encryption (`gen_random_uuid()` is core since PG13) |
| `PostGIS` | geometry/geography types, spatial indexes (GiST), `ST_DWithin`, `ST_Intersects` |
| `btree_gist` | B-tree operators in GiST, e.g. `EXCLUDE USING gist (room WITH =, during WITH &&)` |
| `postgres_fdw` | query tables on other Postgres servers |
| `pg_partman`, `pg_cron`, `pgvector`, `timescaledb`, `citus` | partition maintenance, scheduled jobs, vector similarity search, time series, sharding |

Managed services (RDS, Cloud SQL, Azure) allow only an approved list, which is worth checking before you design
around an extension.

## Exercise: rank the matches

Return the ids of docs matching `index | queries`, ordered by `ts_rank` descending (ties by id).
Only return the `id` column.

```sql exercise id=fts-rank
SELECT id FROM docs
WHERE to_tsvector('english', body) @@ to_tsquery('english', 'index | queries')
ORDER BY id;  -- TODO: order by rank, best first
```

```text expect id=fts-rank
id
1
3
```

```sql solution id=fts-rank
SELECT id FROM docs
WHERE to_tsvector('english', body) @@ to_tsquery('english', 'index | queries')
ORDER BY ts_rank(to_tsvector('english', body), to_tsquery('english', 'index | queries')) DESC, id;
```

## Exercise: workflow order

Return `status, tickets` (count per status) ordered by the enum's workflow order.

```sql exercise id=enum-order
SELECT status FROM tickets
-- TODO: GROUP BY and ORDER BY status
;
```

```text expect id=enum-order
status	tickets
open	2
in_progress	1
closed	1
```

```sql solution id=enum-order
SELECT status, count(*) AS tickets FROM tickets GROUP BY status ORDER BY status;
```

## Exercise: stemmed search

Return ids of docs matching both `fast` and `index` using English full-text search (so "Indexes"
matches "index"), ordered by id.

```sql exercise id=fts
SELECT id FROM docs
WHERE body LIKE '%index%'   -- TODO: replace with full-text search
ORDER BY id;
```

```text expect id=fts
id
1
3
```

```sql solution id=fts
SELECT id FROM docs
WHERE to_tsvector('english', body) @@ to_tsquery('english', 'fast & index')
ORDER BY id;
```

## Interview check

- **Enum vs lookup table vs CHECK constraint?**
  > Enum: compact, ordered, type-safe, but hard to remove values. Lookup table: flexible, can hold
  > attributes, joinable, needs an FK. CHECK on text: simple, easy to change by replacing the constraint.
- **UUID or bigint primary key?**
  > bigint is smaller and index-friendly; UUID allows decentralized generation and hides counts. Random
  > UUIDv4 hurts B-tree locality; prefer UUIDv7 if you need UUIDs.
- **Why is `LIKE '%term%'` not enough for search?**
  > No index use (except trigram GIN), no stemming or stop words, no ranking. Full-text search with a GIN
  > index on a tsvector fixes all three.
- **How do you keep a tsvector up to date?**
  > A generated stored column (Postgres 12+) or a trigger; index it with GIN.
