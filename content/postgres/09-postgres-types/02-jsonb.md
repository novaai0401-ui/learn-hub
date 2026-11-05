---
title: JSONB operators, functions and indexing
description: Query, unnest, modify and index semi-structured documents with JSONB, and know when a real column is better.
minutes: 15
objectives:
  - Navigate documents with ->, ->>, #> and #>>
  - Filter with @>, ? and jsonpath; expand arrays with jsonb_array_elements
  - Modify with jsonb_set, || and -, and index with GIN or expression indexes
---

## Explain it like I'm 10

JSONB lets a column hold a flexible document, with nested fields and lists, like a little form that can have different boxes for each row. Postgres can search, change and index those documents.

Think of a set of recipe cards. Most have a title and ingredients, but some also have "tips" or "oven temperature". Instead of a column for every possible box, each card carries its own boxes.

Tiny example: two purchase events have items [{sku: "A", qty: 2}, {sku: "B", qty: 1}] and [{sku: "A", qty: 5}]. You expand the items lists into rows and sum quantity per SKU: A 7, B 1. jsonb_set can change just one nested field, like the user's country, without rewriting the document by hand.

**Words to know**
- **JSON**: a text format for nested data with keys and values.
- **json vs jsonb**: json stores the exact text; jsonb stores a parsed binary form that is faster to query.
- **-> and ->>**: get a field as JSON, or as text.
- **jsonb_array_elements**: turns a JSON list into rows.
- **jsonb_set**: returns a copy of a document with one path changed.
- **GIN index**: speeds up searches inside JSONB.
- **Real column**: often better than JSONB for fields you always filter on.

## json vs jsonb

```sql setup
CREATE TABLE events (id int PRIMARY KEY, payload jsonb NOT NULL);
INSERT INTO events VALUES
  (1, '{"type": "signup",   "user": {"id": 10, "country": "US"}, "items": []}'),
  (2, '{"type": "purchase", "user": {"id": 11, "country": "DE"}, "items": [{"sku": "A", "qty": 2}, {"sku": "B", "qty": 1}]}'),
  (3, '{"type": "purchase", "user": {"id": 10, "country": "US"}, "items": [{"sku": "A", "qty": 5}]}');
```

`json` stores the text verbatim (keeps whitespace, key order and duplicate keys) and reparses on every
access. `jsonb` stores a decomposed binary form: duplicate keys collapse (last wins), key order is not
preserved, and it supports indexing and containment. Use **jsonb** unless you must preserve the exact text.

## Navigating

| Operator | Returns | Example |
|---|---|---|
| `->` | jsonb | `payload -> 'user'` |
| `->>` | text | `payload ->> 'type'` |
| `#>` / `#>>` | jsonb / text at a path | `payload #>> '{user,country}'` |
| `@>` | contains | `payload @> '{"type": "purchase"}'` |
| `?` / `?|` / `?&` | key exists / any / all | `payload ? 'items'` |
| `@?` / `@@` | jsonpath | `payload @? '$.items[*] ? (@.qty > 3)'` |

```sql run
SELECT id,
       payload ->> 'type' AS type,
       (payload -> 'user' ->> 'id')::int AS user_id,
       payload #>> '{user,country}' AS country,
       jsonb_array_length(payload -> 'items') AS n_items
FROM events
WHERE payload @> '{"type": "purchase"}'
ORDER BY id;
```

`->>` always returns text: cast before comparing numbers (`(payload->>'qty')::int > 3`), otherwise
`'10' < '9'` as strings.

## Expanding arrays and building JSON

```sql run
SELECT e.id, item ->> 'sku' AS sku, (item ->> 'qty')::int AS qty
FROM events e CROSS JOIN LATERAL jsonb_array_elements(e.payload -> 'items') AS item
ORDER BY e.id, sku;
SELECT jsonb_build_object('id', id, 'type', payload ->> 'type')::text AS doc FROM events ORDER BY id;
```

`jsonb_agg` and `jsonb_object_agg` aggregate rows into JSON, which is how APIs build nested responses
in one query.

## Modifying

```sql run
SELECT (payload || '{"source": "web"}')::text AS merged,      -- shallow merge, right side wins
       (payload - 'items')::text AS without_items,
       jsonb_set(payload, '{user,country}', '"FR"')::text AS changed
FROM events WHERE id = 1;
```

Every update rewrites the whole jsonb value (and row version), so huge, frequently-patched documents
are expensive.

## Indexing

```sql
CREATE INDEX ON events USING gin (payload);                 -- supports @>, ?, ?|, ?&, @?
CREATE INDEX ON events USING gin (payload jsonb_path_ops);  -- smaller/faster, supports @> and @? only
CREATE INDEX ON events ((payload ->> 'type'));              -- B-tree on one hot key: =, <, ORDER BY
```

A GIN index helps `payload @> '{"type":"purchase"}'` but **not** `payload->>'type' = 'purchase'`;
that needs the expression index.

## Exercise: quantity per SKU

Sum the `qty` of all purchased items per `sku` across events. Return `sku, total_qty` ordered by sku.

```sql exercise id=sku-qty
SELECT e.id, item
FROM events e CROSS JOIN LATERAL jsonb_array_elements(e.payload -> 'items') AS item
-- TODO: group by sku and sum qty
ORDER BY e.id;
```

```text expect id=sku-qty
sku	total_qty
A	7
B	1
```

```sql solution id=sku-qty
SELECT item ->> 'sku' AS sku, sum((item ->> 'qty')::int) AS total_qty
FROM events e CROSS JOIN LATERAL jsonb_array_elements(e.payload -> 'items') AS item
GROUP BY item ->> 'sku'
ORDER BY sku;
```

## Exercise: patch a nested field

Set the country of event 1's user to `CA` with `jsonb_set`, returning `id` and the new country as text.

```sql exercise id=jsonb-set
UPDATE events SET payload = payload   -- TODO: jsonb_set(...)
WHERE id = 1
RETURNING id, payload #>> '{user,country}' AS country;
```

```text expect id=jsonb-set
id	country
1	CA
```

```sql solution id=jsonb-set
UPDATE events SET payload = jsonb_set(payload, '{user,country}', '"CA"')
WHERE id = 1
RETURNING id, payload #>> '{user,country}' AS country;
```

## Interview check

- **json vs jsonb?**
  > json is text, preserves formatting/order/duplicates, reparsed on read. jsonb is binary, deduplicated,
  > indexable and faster to query, slightly slower to write. Default to jsonb.
- **`->` vs `->>`?**
  > `->` returns jsonb (chainable), `->>` returns text (for comparison and display; cast for numbers).
- **How do you index a JSONB column?**
  > GIN (default or `jsonb_path_ops`) for containment and existence; an expression B-tree on
  > `(payload->>'key')` for equality, range and sort on a specific key.
- **When should a JSON attribute become a real column?**
  > When it is always present, filtered or joined on, needs constraints/FKs, or needs accurate planner
  > statistics. JSONB fields have no per-key stats, so estimates are often poor.
