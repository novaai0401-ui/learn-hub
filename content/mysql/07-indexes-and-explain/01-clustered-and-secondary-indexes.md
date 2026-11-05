---
title: Clustered and secondary indexes
description: How InnoDB stores rows in the primary-key B+tree, what a secondary index lookup costs, and how to choose a primary key.
minutes: 13
objectives:
  - Explain the InnoDB clustered index and why the PK choice matters
  - Describe a secondary index lookup (and the extra PK lookup it implies)
  - Create single-column and composite indexes
---

## Explain it like I'm 10

An index helps the database find rows without reading the whole table. In InnoDB, the table itself is stored in primary-key order inside a tree structure; that is the clustered index. Other indexes store the indexed column plus the primary key, so using one usually means a second lookup in the main tree. Choosing a good primary key matters a lot.

Think of a dictionary. The words are printed in alphabetical order, so the book itself is the index (clustered). A separate topic index at the back lists "animals: see pages 4, 9", so you look there, then flip to the page (secondary lookup).

Example: find a user by email with an index on email. MySQL finds the email in that index, reads the primary key 42, then fetches row 42 from the clustered index.

**Words to know**
- **Index**: a structure that speeds up lookups.
- **B+tree**: the balanced tree structure InnoDB uses for indexes.
- **Clustered index**: the primary-key index that stores the full rows.
- **Secondary index**: an index on other columns, pointing to the primary key.
- **Random vs sequential primary key**: random keys like UUIDv4 cause scattered inserts.
- **Full-text / spatial index**: indexes for word search / geographic data.

## The table *is* the primary-key index

InnoDB stores every table as a **B+tree keyed by the primary key** (the clustered index). Leaf
pages hold the full rows, in PK order, in 16 KB pages. If you declare no PK, InnoDB uses the
first `NOT NULL UNIQUE` index, else a hidden 6-byte `DB_ROW_ID`.

A **secondary index** is another B+tree whose leaves hold `(indexed columns, primary key)`.
Looking a row up through it is two tree descents: find the PK in the secondary index, then
fetch the row from the clustered index ("bookmark lookup", or *back to table*).

```
secondary idx (email)            clustered idx (id)
  'ana@x' -> id 7   ------------>  id 7 -> {id, email, name, ...}
```

Consequences interviewers probe:

* **Keep the PK short.** It is copied into every secondary index entry.
* **Prefer monotonic PKs** (`BIGINT AUTO_INCREMENT`, UUIDv7, ordered `BINARY(16)`). Random
  UUIDv4 inserts land on random pages, causing page splits, fragmentation and a cold buffer pool.
* Range scans on the PK are sequential reads; ranges on a secondary index can mean many random
  PK lookups, so the optimizer may prefer a full scan.

> **MySQL dialect note.** MyISAM (and SQLite without `WITHOUT ROWID`) use *heap-style*
> storage: indexes point to a row address, not a PK. Index types in MySQL: B+tree (default),
> `FULLTEXT`, `SPATIAL` (R-tree), and the in-memory adaptive hash index (`innodb_adaptive_hash_index`, **OFF by default since 8.4**). `CREATE INDEX` on InnoDB is an
> online operation (`ALGORITHM=INPLACE, LOCK=NONE`) for most cases.

```sql setup
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  country TEXT NOT NULL,
  plan TEXT NOT NULL,
  created_at TEXT NOT NULL
);
INSERT INTO users VALUES
  (1,'ana@x.io','IN','pro','2024-01-05'),(2,'ben@x.io','US','free','2024-01-20'),
  (3,'cy@x.io','IN','free','2024-02-11'),(4,'dee@x.io','DE','pro','2024-02-28'),
  (5,'eve@x.io','IN','pro','2024-03-03'),(6,'fin@x.io','US','pro','2024-03-15');
```

```sql run
CREATE INDEX idx_users_country_plan ON users (country, plan);
SELECT id, email FROM users WHERE country = 'IN' AND plan = 'pro' ORDER BY id;
```

A `UNIQUE` constraint creates a unique index automatically, as does a `PRIMARY KEY`.
Foreign keys in InnoDB require an index on the referencing columns and create one if absent.

```sql
-- MySQL forms
CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  country CHAR(2) NOT NULL,
  UNIQUE KEY uk_email (email),
  KEY idx_country_plan (country, plan)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE users ADD INDEX idx_created (created_at), ALGORITHM=INPLACE, LOCK=NONE;
SHOW INDEX FROM users;
```

## Full-text and spatial indexes

```sql
ALTER TABLE articles ADD FULLTEXT INDEX ft_body (title, body);
SELECT id, MATCH(title, body) AGAINST ('replication lag') AS score
FROM articles WHERE MATCH(title, body) AGAINST ('replication lag')          -- natural language mode
ORDER BY score DESC;
SELECT id FROM articles
WHERE MATCH(title, body) AGAINST ('+mysql -oracle "group replication"' IN BOOLEAN MODE);
CREATE TABLE notes_cjk (body TEXT, FULLTEXT (body) WITH PARSER ngram);       -- CJK text
```

> **MySQL dialect note.** SQLite uses FTS5 virtual tables instead, so these are static. An InnoDB
> FULLTEXT index is an inverted index: `LIKE '%word%'` cannot use a B-tree, `MATCH ... AGAINST` can.
> Words shorter than `innodb_ft_min_token_size` (default 3) and stopwords are not indexed, and natural
> mode ignores words that appear in more than half the rows. The `MATCH` column list must match an
> index exactly. Use the ngram parser for Chinese/Japanese/Korean. For relevance tuning, facets or
> typo tolerance, teams usually move search to Elasticsearch/OpenSearch.
>
> A **SPATIAL** index is an R-tree over `GEOMETRY`/`POINT` columns (NOT NULL, with an SRID), used by
> `ST_Contains`, `ST_Within` and `MBRContains` to find shapes in a bounding box.

## Exercise: sargable date filter

Return the `id` of users created in February 2024. Write the filter as a range on the raw
`created_at` column so an index on it could be used (no functions on the column). Order by id.

```sql exercise id=feb-users
SELECT id FROM users
WHERE substr(created_at, 1, 7) = '2024-02'   -- TODO: rewrite as a range
ORDER BY id;
```

```text expect id=feb-users
id
3
4
```

```sql solution id=feb-users
SELECT id FROM users
WHERE created_at >= '2024-02-01' AND created_at < '2024-03-01'
ORDER BY id;
```

Both versions return the same rows; only the second can seek in a B+tree. The checker only
sees results, so the point is the habit.

## Interview check

- **What is a clustered index in InnoDB?**
  > The primary-key B+tree whose leaf pages contain the full rows. There is exactly one per table.
- **Why is a random UUID a poor InnoDB primary key?**
  > Random inserts split pages all over the tree, bloat every secondary index (PK is stored in each), and destroy buffer-pool locality. Use auto-increment or time-ordered UUIDs stored as BINARY(16).
- **What does a secondary index leaf contain?**
  > The indexed columns plus the primary-key columns, used to fetch the row from the clustered index.
- **What happens if a table has no primary key?**
  > InnoDB picks the first NOT NULL UNIQUE index or creates a hidden 6-byte row id; replication and tools (e.g. Group Replication) often require an explicit PK.
- **Why might an index hurt?**
  > Every write maintains every index (more I/O, page splits, larger buffer pool footprint); unused or duplicate indexes cost writes and memory.
