---
title: "JSON columns: generated columns, functional and multi-valued indexes"
description: Store semi-structured data in JSON, then make it searchable with indexed generated columns, functional indexes and multi-valued indexes, and know when to normalize instead.
minutes: 15
objectives:
  - Use the JSON type with -> and ->> path operators
  - Choose VIRTUAL or STORED generated columns and index them
  - Write functional indexes (8.0.13+) and multi-valued indexes (8.0.17+)
  - Decide when JSON is the wrong tool and a child table is better
---

## Explain it like I'm 10

MySQL can store JSON, which is handy for data whose shape varies. But searching inside JSON is slow unless you help. A generated column is a column calculated from others, for example a value pulled out of the JSON, and it can be indexed. You can also index an expression directly, or index every value of a JSON list. Sometimes plain tables are still the better choice.

Think of a scrapbook where each page is different. To find all pages about dogs quickly, you add a tab on the edge saying "dog", worked out from the page, and sort by tabs.

Example: a products table with attrs JSON like {"size": 42, "tags": [1, 5]}. A generated column size from attrs->>'$.size' with an index makes WHERE size BETWEEN 40 AND 50 fast. A plain WHERE on the JSON path would read every row.

**Words to know**
- **JSON column**: a column storing validated JSON documents.
- **Generated column**: a column computed from an expression.
- **VIRTUAL / STORED**: computed when read / saved on disk.
- **Functional index**: an index on an expression.
- **Multi-valued index**: an index on each element of a JSON array.
- **->> operator**: extracts a JSON value as text.

## The JSON type

MySQL 5.7.8+ has a native `JSON` type. It validates documents on write and stores them in a
binary format, so path lookups skip re-parsing the text. A document is limited by
`max_allowed_packet`.

```sql
CREATE TABLE products (
  id    BIGINT PRIMARY KEY,
  name  VARCHAR(100) NOT NULL,
  attrs JSON NOT NULL
);
INSERT INTO products VALUES
  (1, 'Tee',   '{"size": 42, "color": "red",  "tags": [1, 5]}');

SELECT attrs->'$.color'      AS quoted,    -- JSON_EXTRACT: returns "red" (a JSON string)
       attrs->>'$.color'     AS unquoted,  -- JSON_UNQUOTE(JSON_EXTRACT(...)): returns red
       JSON_EXTRACT(attrs, '$.tags[0]') AS first_tag
FROM products;
```

- `col->'$.path'` is shorthand for `JSON_EXTRACT(col, '$.path')` and returns JSON, so strings keep their quotes.
- `col->>'$.path'` also unquotes the result. Use it for comparisons and display.
- A plain `WHERE attrs->>'$.color' = 'red'` is a **full table scan**. Nothing indexes the inside of
  a JSON column automatically. That is the problem the rest of this lesson solves.

> **MySQL dialect note.** SQLite stores JSON as `TEXT` and provides `json_extract()`. SQLite
> 3.38+ also has `->` and `->>`, but sql.js builds vary, and for strings `json_extract` returns
> different things in the two engines (quoted JSON in MySQL, a plain string in SQLite). The
> runnable cells therefore use `json_extract` on **numeric** fields only, where both engines
> agree.

```sql setup
CREATE TABLE products (
  id    INTEGER PRIMARY KEY,
  name  VARCHAR(100) NOT NULL,
  attrs TEXT NOT NULL,
  size  INT GENERATED ALWAYS AS (json_extract(attrs, '$.size')) VIRTUAL
);
CREATE INDEX idx_products_size ON products (size);
INSERT INTO products (id, name, attrs) VALUES
  (1, 'Tee',     '{"size": 42, "stock": 10, "tags": [1, 5]}'),
  (2, 'Hoodie',  '{"size": 38, "stock": 0,  "tags": [2]}'),
  (3, 'Jacket',  '{"size": 46, "stock": 3,  "tags": [1, 2, 7]}'),
  (4, 'Sock',    '{"stock": 50, "tags": []}');
```

```sql run
SELECT id, name,
       json_extract(attrs, '$.size')  AS size_from_json,
       size                           AS generated_size,
       json_extract(attrs, '$.stock') AS stock
FROM products
ORDER BY id;
```

The `Sock` row has no `size` key, so the path yields `NULL`, and so does the generated column.

## Generated columns: VIRTUAL vs STORED

```sql
ALTER TABLE products
  ADD COLUMN size  INT GENERATED ALWAYS AS (attrs->>'$.size') VIRTUAL,
  ADD COLUMN color VARCHAR(20) GENERATED ALWAYS AS (attrs->>'$.color') STORED;
```

| | VIRTUAL (default) | STORED |
|---|---|---|
| Disk | nothing in the row; computed on read | materialized in the row |
| Add column | **instant** metadata change in 8.0 | full table rebuild |
| Write cost | none, unless indexed | computed on every insert/update |
| Secondary index | yes (the index stores the value) | yes |
| Can be part of the PK | no | yes |

The rule of thumb is to use **VIRTUAL + a secondary index**. The index materializes the value
anyway, so STORED buys you little except PK eligibility or an expensive expression read without
an index. The expression must be **deterministic**: no `NOW()`, `RAND()` or user variables.

## Indexing a generated column

Once the generated column is indexed, the optimizer can use the index, and in MySQL it also
**rewrites matching expressions**. `WHERE attrs->>'$.size' = 42` uses `idx_size` if the
expression matches the column definition exactly (including type).

```sql
CREATE INDEX idx_size ON products (size);
EXPLAIN SELECT id FROM products WHERE size BETWEEN 40 AND 50;  -- type: range, key: idx_size
```

The same idea runs here in SQLite. `EXPLAIN QUERY PLAN` is SQLite's equivalent of `EXPLAIN`.
Look for `USING INDEX idx_products_size` in the `detail` column instead of `SCAN products`.

```sql run
EXPLAIN QUERY PLAN
SELECT id FROM products WHERE size BETWEEN 40 AND 50;
```

## Functional indexes (8.0.13+)

From 8.0.13 you can skip the named column and index the expression directly. MySQL creates a
hidden virtual generated column for you. Note the **double parentheses** and the explicit
`CAST`, because `->>` returns `LONGTEXT`, which cannot be indexed without a length:

```sql
CREATE INDEX idx_color ON products ((CAST(attrs->>'$.color' AS CHAR(20)) COLLATE utf8mb4_bin));
-- The query must use the SAME expression to hit the index:
SELECT id FROM products
WHERE CAST(attrs->>'$.color' AS CHAR(20)) COLLATE utf8mb4_bin = 'red';
```

Functional indexes also serve non-JSON cases, such as `INDEX ((LOWER(email)))` or
`INDEX ((DATE(created_at)))`. The pitfall is that the query must match the indexed expression
exactly, so a named generated column is often clearer for application developers.

SQLite supports expression indexes as well (portable):

```sql run
CREATE INDEX idx_products_stock ON products (json_extract(attrs, '$.stock'));
EXPLAIN QUERY PLAN
SELECT id FROM products WHERE json_extract(attrs, '$.stock') > 5;
```

## Multi-valued indexes (8.0.17+)

A normal index holds one entry per row. A **multi-valued index** holds one entry **per array
element**, so "products tagged 2" becomes an index lookup instead of a scan:

```sql
ALTER TABLE products
  ADD INDEX idx_tags ((CAST(attrs->'$.tags' AS UNSIGNED ARRAY)));

-- All three of these can use idx_tags:
SELECT id FROM products WHERE 2 MEMBER OF (attrs->'$.tags');
SELECT id FROM products WHERE JSON_CONTAINS(attrs->'$.tags', CAST('[1,2]' AS JSON));  -- has ALL
SELECT id FROM products WHERE JSON_OVERLAPS(attrs->'$.tags', CAST('[5,7]' AS JSON));  -- has ANY
```

Limits worth knowing:
- Only `MEMBER OF`, `JSON_CONTAINS` and `JSON_OVERLAPS` in the `WHERE` clause use it.
- One multi-valued key part per index. It can be combined with normal columns in a composite
  index.
- `CAST(... AS type ARRAY)` supports types such as `UNSIGNED`, `SIGNED`, `CHAR(n)`, `DATE` and
  `DECIMAL`.
- It cannot be a covering index or a primary key, and an online DDL build of it is restricted.

> **MySQL dialect note.** SQLite has no multi-valued indexes. The portable equivalent is
> `json_each`, which unnests the array at query time (a scan) and works in SQLite only. The
> normalized design below works everywhere.

## When to normalize instead

JSON earns its place for **sparse, schema-varying attributes that are read as a whole**: product
specs that differ per category, webhook payloads, user preferences, audit snapshots.

Prefer real columns or a child table when:
- You **filter, join, sort or aggregate** on the field regularly. A column with a normal index is
  simpler, typed and fully understood by the optimizer.
- You need **constraints**: `NOT NULL`, foreign keys, uniqueness across rows. JSON paths cannot
  be foreign keys.
- You **update fields in place** often. A partial update is optimized only for `JSON_SET` /
  `JSON_REPLACE` / `JSON_REMOVE` that do not grow the document, and the binlog may still log a lot.
- The array is a **many-to-many relationship** (tags, categories). A `product_tags(product_id,
  tag_id)` table with a composite PK beats a multi-valued index for joins, counts and integrity.

```sql run
CREATE TABLE product_tags (product_id INT, tag_id INT, PRIMARY KEY (tag_id, product_id));
INSERT INTO product_tags VALUES (1,1),(1,5),(2,2),(3,1),(3,2),(3,7);
SELECT tag_id, COUNT(*) AS products FROM product_tags GROUP BY tag_id ORDER BY tag_id;
```

## Exercises

Using the indexed generated column `size`, return the `name` of every product with a size from
40 to 50 inclusive, ordered by size.

```sql exercise id=json-size-range
-- TODO: filter on the generated column
SELECT name FROM products WHERE 1 = 0 ORDER BY size;
```

```text expect id=json-size-range
name
Tee
Jacket
```

```sql solution id=json-size-range
SELECT name FROM products WHERE size BETWEEN 40 AND 50 ORDER BY size;
```

Return `id` and the JSON `stock` value for products that are in stock (stock > 0), ordered by
stock descending. Extract it with `json_extract`.

```sql exercise id=json-stock
-- TODO: json_extract(attrs, '$.stock')
SELECT id FROM products WHERE 1 = 0;
```

```text expect id=json-stock
id	stock
4	50
1	10
3	3
```

```sql solution id=json-stock
SELECT id, json_extract(attrs, '$.stock') AS stock
FROM products
WHERE json_extract(attrs, '$.stock') > 0
ORDER BY stock DESC;
```

## Interview check

- **What is the difference between `->` and `->>`?**
  > `->` is `JSON_EXTRACT` and returns a JSON value, so strings stay quoted. `->>` adds
  > `JSON_UNQUOTE` and returns plain text. Use `->>` for comparisons and output.
- **How do you index a field inside a JSON column?**
  > Add a generated column from the path (usually VIRTUAL) and put a secondary index on it, or
  > from 8.0.13 use a functional index on `(CAST(col->>'$.f' AS CHAR(n)))`. The query must use
  > the column or the identical expression.
- **VIRTUAL or STORED?**
  > VIRTUAL computes on read, adds instantly and costs nothing until indexed. The index
  > materializes it anyway. STORED is written into the row and needs a rebuild to add. Use it
  > when the column must be part of the PK or is expensive and read unindexed.
- **What is a multi-valued index and which predicates use it?**
  > An 8.0.17+ index with one entry per array element, declared with
  > `CAST(col->'$.arr' AS UNSIGNED ARRAY)`. Only `MEMBER OF`, `JSON_CONTAINS` (has all) and
  > `JSON_OVERLAPS` (has any) can use it.
- **When would you refuse to put data in JSON?**
  > When it is filtered, joined, aggregated or constrained regularly, or is really a relationship.
  > Then use typed columns or a child table with FKs. JSON suits sparse, varying attributes read
  > as a whole.
