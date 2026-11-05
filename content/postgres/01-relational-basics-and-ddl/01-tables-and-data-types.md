---
title: Tables, rows and data types
description: Create your first tables, pick the right Postgres types, and see how Postgres reports results.
minutes: 12
objectives:
  - Create a table with CREATE TABLE and inspect it
  - Choose between integer, bigint, numeric, text, boolean, date and timestamptz
  - Understand why numeric beats float for money and why text beats varchar(n)
---

## Explain it like I'm 10

A database is a very organised notebook that a computer keeps for you. Inside it, information lives in tables, and every column in a table only accepts one kind of thing: whole numbers, words, dates, yes-or-no. That strictness is what keeps the data correct for years.

Think of a school sticker chart. Each column has a heading like "Name" or "Stars", and you would never write "banana" in the Stars column. Postgres simply refuses to let you.

Tiny example: a bookshelf table with columns title (words), pages (a whole number) and finished (yes or no). One row says "Matilda, 240, yes". If someone tries to put "lots" into pages, Postgres says no.

**Words to know**
- **Table**: a grid of information, like a spreadsheet tab with fixed headings.
- **Row**: one entry in the table, such as one book.
- **Column**: one heading, such as "pages", that every row fills in.
- **Data type**: the kind of value a column accepts, like numbers or text.
- **numeric vs float**: numeric stores exact decimals (good for money); float stores close guesses that can be slightly off.
- **timestamptz**: an exact moment in time, stored in UTC and shown in your own time zone.

## A table is a typed set of rows

A relational database stores data in **tables**: a fixed set of typed **columns** and an unordered
bag of **rows**. Postgres is strict about types — `'abc'` can never land in an `integer` column —
which is exactly what makes the data trustworthy years later.

This whole track runs on a real PostgreSQL 17 inside your browser. Each statement is executed in
order; `CREATE TABLE` prints `OK`, `INSERT` prints how many rows it touched and every `SELECT` prints a table.

```sql run
CREATE TABLE products (
  id        integer,
  name      text,
  price     numeric(10, 2),
  in_stock  boolean,
  added_on  date
);

INSERT INTO products VALUES
  (1, 'Keyboard', 49.99, true,  '2024-01-15'),
  (2, 'Monitor',  199.00, false, '2024-02-01');

SELECT id, name, price, in_stock, added_on::text AS added_on
FROM products
ORDER BY id;
```

> **Note:** `added_on::text` is a cast. We cast dates to text in this track so the output is the
> plain Postgres format (`2024-01-15`) instead of a JavaScript-rendered timestamp.

## Choosing types: the senior answer

| Need | Use | Avoid | Why |
|---|---|---|---|
| Whole numbers | `integer` (4 bytes, ±2.1 billion), `bigint` (8 bytes) | `smallint` for IDs | IDs outgrow `integer` in busy tables; `bigint` is cheap insurance |
| Money, exact decimals | `numeric(p, s)` | `real`, `double precision` | Floats are binary approximations: `0.1 + 0.2 <> 0.3` |
| Strings | `text` | `varchar(255)` "because MySQL" | In Postgres `text` and `varchar` perform identically; a length limit is a *constraint*, add it only when the business says so |
| True/false | `boolean` | `char(1)` with `'Y'/'N'` | Real boolean logic, 1 byte, no mystery values |
| Point in time | `timestamptz` | `timestamp` (without time zone) | `timestamptz` stores an absolute instant (UTC) and converts on display; `timestamp` is a wall clock that silently loses the zone |
| Calendar date | `date` | dates as text | Date arithmetic, indexes and range queries just work |
| Unique IDs across systems | `uuid` | `text` of 36 chars | 16 bytes instead of 37, type-checked |

```sql run
SELECT 0.1::float8 + 0.2::float8 = 0.3::float8     AS float_equal,
       0.1::numeric + 0.2::numeric = 0.3::numeric  AS numeric_equal,
       pg_typeof(1)         AS one,
       pg_typeof(1.5)       AS one_point_five,
       pg_typeof('x'::text) AS a_string;
```

## Column names, quoting and case

Unquoted identifiers are folded to lower case: `CREATE TABLE Users` creates `users`. Quoted
identifiers (`"Users"`) are case-sensitive forever and you must quote them in every query.
Use `snake_case`, unquoted, always.

```sql run
CREATE TABLE "MixedCase" (Id int);
INSERT INTO "MixedCase" VALUES (1);
SELECT id FROM "MixedCase" ORDER BY id;      -- Id was folded to id (it was unquoted)
```

> **Output detail:** when a cell runs several statements, the `OK` lines are printed first and
> then every result table, in order. Give every selected column a distinct name (alias with `AS`),
> otherwise two `?column?` columns collide in the output.

## Exercise: model a bookshelf

Create a table `books` with columns `id` (integer), `title` (text), `pages` (integer),
`price` (numeric with 2 decimals) and `published` (date). Insert the two rows below and select them
ordered by `id`, casting `published` to text.

| id | title | pages | price | published |
|---|---|---|---|---|
| 1 | SQL Basics | 320 | 29.50 | 2020-05-01 |
| 2 | Postgres Deep Dive | 540 | 45.00 | 2023-11-20 |

```sql exercise id=books
-- TODO: CREATE TABLE books (...)
-- TODO: INSERT the two rows
-- TODO: SELECT id, title, pages, price, published::text AS published ... ORDER BY id
```

```text expect id=books
OK
OK, 2 rows affected
id	title	pages	price	published
1	SQL Basics	320	29.50	2020-05-01
2	Postgres Deep Dive	540	45.00	2023-11-20
```

```sql solution id=books
CREATE TABLE books (
  id integer,
  title text,
  pages integer,
  price numeric(10, 2),
  published date
);
INSERT INTO books VALUES
  (1, 'SQL Basics', 320, 29.50, '2020-05-01'),
  (2, 'Postgres Deep Dive', 540, 45.00, '2023-11-20');
SELECT id, title, pages, price, published::text AS published
FROM books
ORDER BY id;
```

## Exercise: numeric vs float

Select one row with two columns: `third_float` = `1::float8 / 3` rounded to 4 decimal places
(cast to numeric first), and `third_numeric` = `round(1::numeric / 3, 4)`.

```sql exercise id=third
SELECT 1 AS third_float, 1 AS third_numeric; -- TODO replace with the real expressions
```

```text expect id=third
third_float	third_numeric
0.3333	0.3333
```

```sql solution id=third
SELECT round((1::float8 / 3)::numeric, 4) AS third_float,
       round(1::numeric / 3, 4)            AS third_numeric;
```

## Interview check

- **Why should money never be stored in `float`/`double precision`?**
  > Floats are base-2 approximations; `0.1 + 0.2` is not exactly `0.3`, so sums drift and equality
  > checks fail. `numeric(p, s)` is exact decimal arithmetic, at the cost of slower math.
- **`varchar(255)` vs `text` in Postgres — any performance difference?**
  > None. Both are variable-length `varlena` values. The length modifier is only a check. Use
  > `text` unless the domain genuinely limits length.
- **`timestamp` vs `timestamptz`?**
  > `timestamptz` stores an absolute instant (normalised to UTC) and renders in the session time
  > zone; `timestamp` stores wall-clock digits with no zone, so the same value means different
  > instants to different clients. Default to `timestamptz` for events.
- **What happens to `CREATE TABLE Customers (...)`?**
  > The unquoted identifier is folded to lower case: the table is `customers`. Only double-quoted
  > identifiers keep their case, and then every reference must quote them.
- **Should primary keys be `integer` or `bigint`?**
  > `bigint`. Four extra bytes per row is cheap; migrating a hot table from `integer` to `bigint`
  > when it approaches 2.1 billion rows is an outage-sized project.
