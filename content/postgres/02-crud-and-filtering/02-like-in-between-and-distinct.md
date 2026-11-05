---
title: LIKE, ILIKE, IN, BETWEEN, DISTINCT
description: Pattern matching, set membership and range tests — plus the index implications of each.
minutes: 12
objectives:
  - Match patterns with LIKE/ILIKE and regex operators
  - Use IN, BETWEEN and DISTINCT correctly
  - Know which predicates can use a B-tree index
---

## Explain it like I'm 10

These are handy ways to filter. LIKE finds text that matches a pattern, IN checks if a value is in a list, BETWEEN checks a range, and DISTINCT removes repeated rows.

Imagine a toy box. "Find every toy whose name starts with 'Ro'" is LIKE (robot, rocket). "Find toys that are red, blue or green" is IN. "Find toys that cost from 2 to 5 coins" is BETWEEN. "Tell me each colour once, not once per toy" is DISTINCT.

Tiny example: from products, pick names containing "cable" or "keyboard" that cost under 60. Then, for each category, show only the single most expensive product using DISTINCT ON.

**Words to know**
- **Pattern**: a text shape where % means "anything here" and _ means "exactly one character".
- **LIKE / ILIKE**: pattern match; ILIKE ignores upper and lower case.
- **IN**: true if the value equals any item in a list.
- **BETWEEN**: true if the value lies within a range, including both ends.
- **DISTINCT**: drops duplicate rows.
- **DISTINCT ON**: a Postgres extra that keeps the first row for each group, after sorting.
- **Index**: a lookup shortcut; some patterns, like a leading %, cannot use a normal one.

## Pattern matching

`%` matches any sequence, `_` matches one character. `ILIKE` is case-insensitive. `~` is a POSIX
regex match (`~*` case-insensitive).

```sql setup
CREATE TABLE products (
  id int PRIMARY KEY, sku text NOT NULL, name text NOT NULL, category text NOT NULL, price numeric(10,2) NOT NULL
);
INSERT INTO products VALUES
  (1, 'KB-100', 'Mechanical Keyboard', 'peripherals', 89.00),
  (2, 'KB-200', 'Compact keyboard',    'peripherals', 49.00),
  (3, 'MN-270', 'Monitor 27in',        'displays',    199.00),
  (4, 'MN-320', 'Monitor 32in',        'displays',    349.00),
  (5, 'CB-001', 'USB-C Cable',         'cables',      12.50),
  (6, 'CB-002', 'HDMI Cable',          'cables',      9.99),
  (7, 'HS-010', 'Headset',             'audio',       59.00);
```

```sql run
SELECT sku, name FROM products WHERE name LIKE '%Keyboard%'  ORDER BY sku;   -- case-sensitive: 1 row
SELECT sku, name FROM products WHERE name ILIKE '%keyboard%' ORDER BY sku;   -- 2 rows
SELECT sku, name FROM products WHERE sku LIKE 'MN-___'       ORDER BY sku;   -- exactly 3 chars after MN-
SELECT sku, name FROM products WHERE name ~ '^[A-Z]{4}'      ORDER BY sku;   -- regex: starts with 4 capitals
```

> **Index note:** a B-tree can serve `LIKE 'KB-%'` (anchored prefix, with the `text_pattern_ops`
> opclass or the C collation), but never `LIKE '%board%'`. For contains-searches use a trigram GIN
> index (`pg_trgm`) or full-text search.

## IN and BETWEEN

```sql run
SELECT sku, category, price
FROM products
WHERE category IN ('cables', 'audio')
ORDER BY price;

SELECT sku, price
FROM products
WHERE price BETWEEN 49 AND 199       -- inclusive on both ends
ORDER BY price;
```

`BETWEEN` is inclusive, which bites with timestamps: `BETWEEN '2024-01-01' AND '2024-01-31'` misses
everything on Jan 31 after midnight. Prefer half-open ranges: `>= '2024-01-01' AND < '2024-02-01'`.

## DISTINCT and DISTINCT ON

```sql run
SELECT DISTINCT category FROM products ORDER BY category;

-- Postgres-only: the cheapest product per category (first row of each group by the ORDER BY)
SELECT DISTINCT ON (category) category, sku, price
FROM products
ORDER BY category, price;
```

`DISTINCT ON (cols)` keeps the first row of each group as defined by `ORDER BY`, so the ORDER BY
must start with the same columns. It is a concise "top-1 per group" — window functions handle "top-N".

## Exercise: cables and keyboards under 60

Return `sku, name, price` of products whose name contains `cable` or `keyboard` (any case) and cost
less than 60, cheapest first.

```sql exercise id=cheap
SELECT sku, name, price
FROM products
-- TODO
;
```

```text expect id=cheap
sku	name	price
CB-002	HDMI Cable	9.99
CB-001	USB-C Cable	12.50
KB-200	Compact keyboard	49.00
```

```sql solution id=cheap
SELECT sku, name, price
FROM products
WHERE (name ILIKE '%cable%' OR name ILIKE '%keyboard%') AND price < 60
ORDER BY price;
```

## Exercise: most expensive per category

Using `DISTINCT ON`, return `category, sku, price` of the priciest product in each category, ordered
by category.

```sql exercise id=priciest
SELECT DISTINCT ON (category) category, sku, price
FROM products
-- TODO: ORDER BY ...
;
```

```text expect id=priciest
category	sku	price
audio	HS-010	59.00
cables	CB-001	12.50
displays	MN-320	349.00
peripherals	KB-100	89.00
```

```sql solution id=priciest
SELECT DISTINCT ON (category) category, sku, price
FROM products
ORDER BY category, price DESC;
```

## Interview check

- **Can an index speed up `WHERE name LIKE '%foo%'`?**
  > Not a B-tree: there is no prefix to seek to. Use a GIN trigram index (`pg_trgm`) or full-text
  > search. Anchored prefixes (`'foo%'`) can use a B-tree with `text_pattern_ops`.
- **Is `BETWEEN` inclusive? Why is that a problem with timestamps?**
  > Inclusive on both ends. `BETWEEN '2024-01-01' AND '2024-01-31'` with a timestamp column stops at
  > Jan 31 00:00:00, dropping that whole day. Use `>= start AND < next_start`.
- **How does `x IN (1, 2, 3)` behave when the list contains NULL?**
  > `x IN (1, NULL)` is `true` if x = 1, otherwise `NULL` (unknown), never false — so
  > `NOT IN (…, NULL)` returns no rows at all. Covered in the NULL lesson.
- **What is `DISTINCT ON` and what must the ORDER BY look like?**
  > A Postgres extension returning the first row per distinct value of the listed expressions; the
  > ORDER BY must begin with those expressions so "first" is well-defined.
