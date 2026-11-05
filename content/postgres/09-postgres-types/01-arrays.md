---
title: Arrays
description: Store small lists in a column, query them with ANY, containment and overlap, and explode them with unnest.
minutes: 11
objectives:
  - Create, index into and slice arrays (1-based)
  - Query with = ANY, @>, <@ and &&
  - Convert between rows and arrays with unnest and array_agg
---

## Explain it like I'm 10

An array lets one column hold a small list, like the tags on a blog post. Postgres can search inside the list and turn it back into rows.

Think of a lunchbox with compartments. One box, but inside are an apple, a sandwich and a biscuit. You can ask "does this lunchbox have an apple?" or "does it have both apple and biscuit?" without opening a separate box for each food.

Tiny example: post 1 has tags {pg, sql}, post 2 has {pg}, post 3 has {js}. Asking which posts contain pg returns 1 and 2. Unnesting the tags and counting gives pg 2, sql 1, js 1.

**Words to know**
- **Array**: an ordered list of values of the same type in one column.
- **ANY**: true if a value equals any element of the array.
- **Containment (@>)**: true if one array holds all elements of another.
- **Overlap (&&)**: true if two arrays share at least one element.
- **unnest**: turns array elements into separate rows.
- **array_agg**: the opposite, gathering rows into an array.
- Where the picture stops working: real lunchboxes can mix anything, but a Postgres array holds only one type.

## Array basics

```sql setup
CREATE TABLE posts (id int PRIMARY KEY, title text NOT NULL, tags text[] NOT NULL DEFAULT '{}');
INSERT INTO posts VALUES
  (1, 'Intro', '{sql,pg}'), (2, 'Perf', '{pg,index,perf}'), (3, 'JS', ARRAY['js']);
```

Any type can be an array: `int[]`, `text[]`. Literals are `'{a,b}'` or `ARRAY['a','b']`. Arrays are
**1-based**; out-of-range subscripts return NULL rather than erroring.

```sql run
SELECT id, tags[1] AS first, tags[2:3]::text AS slice, cardinality(tags) AS n,
       array_position(tags, 'pg') AS pg_pos, tags::text AS as_text
FROM posts
ORDER BY id;
```

> Results show arrays cast `::text` so you see Postgres's `{a,b}` notation.

## Searching arrays

| Expression | Meaning |
|---|---|
| `'pg' = ANY (tags)` | tags contains 'pg' (cannot use a GIN index) |
| `tags @> ARRAY['pg']` | contains all of (GIN-indexable) |
| `tags <@ ARRAY['pg','sql','js']` | is contained by |
| `tags && ARRAY['js','perf']` | overlaps: any element in common (GIN-indexable) |

```sql run
SELECT id, title FROM posts WHERE tags @> ARRAY['pg'] ORDER BY id;
SELECT id, (tags || 'new'::text)::text AS appended, array_remove(tags, 'pg')::text AS removed FROM posts ORDER BY id;
```

## unnest and array_agg

`unnest` turns an array into rows (one per element; `WITH ORDINALITY` adds the position). `array_agg`
does the reverse.

```sql run
SELECT p.id, t.tag, t.pos
FROM posts p CROSS JOIN LATERAL unnest(p.tags) WITH ORDINALITY AS t(tag, pos)
ORDER BY p.id, t.pos;
```

**When not to use arrays:** if you need foreign keys on elements, per-element attributes, or you frequently
query "all posts with tag X" at scale, a junction table (`post_tags(post_id, tag)`) is the normalized,
more flexible design. Arrays shine for small, read-mostly lists owned by the row.

## Exercise: tag counts

Return `tag, posts` (number of posts with that tag) for every tag, ordered by tag.

```sql exercise id=tag-counts
SELECT id, tags::text FROM posts ORDER BY id;
-- TODO: unnest and group
```

```text expect id=tag-counts
tag	posts
index	1
js	1
perf	1
pg	2
sql	1
```

```sql solution id=tag-counts
SELECT tag, count(*) AS posts
FROM posts CROSS JOIN LATERAL unnest(tags) AS tag
GROUP BY tag
ORDER BY tag;
```

## Exercise: multi-tag posts about pg

Return `id, first_tag` for posts that contain `pg` and have at least two tags, ordered by id.

```sql exercise id=pg-multi
SELECT id, tags[1] AS first_tag FROM posts
-- TODO: WHERE ...
ORDER BY id;
```

```text expect id=pg-multi
id	first_tag
1	sql
2	pg
```

```sql solution id=pg-multi
SELECT id, tags[1] AS first_tag FROM posts
WHERE 'pg' = ANY (tags) AND cardinality(tags) >= 2
ORDER BY id;
```

## Interview check

- **Array column or junction table?**
  > Junction table when elements are entities (need FKs, attributes, or heavy filtering and joins);
  > arrays for small, self-contained lists. Arrays also cannot enforce element uniqueness or referential integrity.
- **Which array operators can use an index?**
  > With a GIN index: `@>`, `<@`, `&&` and `=`. `x = ANY(col)` cannot; rewrite as `col @> ARRAY[x]`.
- **Are Postgres arrays 0- or 1-based?**
  > 1-based by default, and out-of-bounds access returns NULL.
- **How do you pass a list of ids as one query parameter?**
  > `WHERE id = ANY($1::int[])` with an array parameter: one prepared statement regardless of list length.
