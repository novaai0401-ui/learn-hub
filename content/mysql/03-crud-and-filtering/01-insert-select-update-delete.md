---
title: INSERT, SELECT, UPDATE, DELETE
description: The four verbs, multi-row inserts, INSERT ... SELECT, LIMIT/OFFSET and the safe-update habit.
minutes: 10
objectives:
  - Write multi-row and INSERT ... SELECT statements
  - Order, page and project results correctly
  - Update and delete with a WHERE clause and understand affected-row counts
---

## Explain it like I'm 10

Four basic commands do most of the work in a database. INSERT adds rows, SELECT reads them, UPDATE changes them, and DELETE removes them. You can add many rows at once, copy rows from a query, sort and page through results, and protect yourself from changing every row by accident.

Think of a class register. Add a new pupil (insert), read the list (select), fix a spelling (update), remove a pupil who left (delete).

Example: INSERT INTO pupils (name) VALUES ('Ana'), ('Leo'). SELECT name FROM pupils ORDER BY name LIMIT 1 gives Ana. UPDATE pupils SET name = 'Leo B' WHERE id = 2 changes one row. Forgetting the WHERE would change them all.

**Words to know**
- **CRUD**: create, read, update, delete.
- **INSERT ... SELECT**: insert rows produced by a query.
- **Projection**: choosing which columns to return.
- **ORDER BY / LIMIT / OFFSET**: sorting / max rows / rows to skip.
- **WHERE**: a filter for which rows are affected.
- **Safe-update habit**: always checking the WHERE, often by running a SELECT first.

## Seed data

```sql setup
CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0
);
INSERT INTO products (name, category, price, stock) VALUES
  ('Keyboard', 'hardware', 50, 12),
  ('Mouse',    'hardware', 25, 0),
  ('Monitor',  'hardware', 300, 4),
  ('IDE Pro',  'software', 199, 999),
  ('Linter',   'software', 0, 999);
```

## INSERT

Multi-row `VALUES` lists are far faster than one statement per row (one round trip, one
transaction, one index maintenance pass per batch). `INSERT ... SELECT` copies between tables.

```sql run
INSERT INTO products (name, category, price, stock) VALUES
  ('Webcam', 'hardware', 80, 7),
  ('Headset', 'hardware', 60, 3);

CREATE TABLE archive_products (id INTEGER PRIMARY KEY, name TEXT, price INTEGER);
INSERT INTO archive_products (id, name, price)
SELECT id, name, price FROM products WHERE price = 0;

SELECT id, name FROM archive_products ORDER BY id;
```

> **MySQL dialect note.** MySQL also accepts `INSERT INTO t SET col = val, ...` and
> `INSERT IGNORE` (skip rows that violate a unique key, converting errors to warnings).
> Both are MySQL-only; SQLite spells the second `INSERT OR IGNORE`.

## SELECT: projection, ordering, paging

```sql run
SELECT name, price, price * stock AS inventory_value
FROM products
WHERE category = 'hardware'
ORDER BY price DESC, name
LIMIT 2 OFFSET 1;
```

- `ORDER BY` applies after `WHERE`; without it, row order is **undefined** (InnoDB often
  returns PK order, but never rely on it).
- `LIMIT 2 OFFSET 1` (also `LIMIT 1, 2` in MySQL) skips 1 row then returns 2. Large offsets are
  slow because the server still reads and discards the skipped rows; **keyset pagination**
  (`WHERE id > :last_seen ORDER BY id LIMIT 20`) is the scalable alternative.
- `SELECT *` is discouraged in production code: it breaks when columns are added, pulls
  unneeded bytes and prevents covering-index optimisations.

## UPDATE and DELETE

Both take a `WHERE`; both report affected rows. MySQL's `--safe-updates` / `sql_safe_updates=1`
refuses an `UPDATE` or `DELETE` without a key-based `WHERE`, a sensible guard on production
shells.

```sql run
UPDATE products SET price = price * 2 WHERE category = 'software' AND price > 0;
DELETE FROM products WHERE stock = 0;
SELECT id, name, price, stock FROM products ORDER BY id;
```

> **MySQL dialect note.** In MySQL an `UPDATE` that sets a column to the value it already has
> reports **0 rows affected** ("rows matched: 1, changed: 0") unless the client sets
> `CLIENT_FOUND_ROWS`. SQLite counts every matched row. Interviewers use this to probe
> whether you check affected-row counts for optimistic locking.

## Exercise: restock and report

Increase `stock` by 10 for every **hardware** product whose stock is below 5, then list all
hardware products with `name` and `stock` ordered by name.

```sql exercise id=restock
-- TODO: UPDATE hardware rows with stock < 5
SELECT name, stock FROM products WHERE category = 'hardware' ORDER BY name;
```

```text expect id=restock
OK, 2 rows affected
name	stock
Keyboard	12
Monitor	14
Mouse	10
```

```sql solution id=restock
UPDATE products SET stock = stock + 10 WHERE category = 'hardware' AND stock < 5;
SELECT name, stock FROM products WHERE category = 'hardware' ORDER BY name;
```

## Interview check

- **Why is one multi-row INSERT faster than 1000 single inserts?**
  > Fewer round trips, one parse, one implicit transaction/fsync instead of 1000, and batched index maintenance. For bulk loads `LOAD DATA INFILE` is faster still.
- **Why is `OFFSET 100000` slow and what do you use instead?**
  > The engine must read and discard 100000 rows before returning any. Keyset (seek) pagination filters on the last seen key and uses the index directly.
- **A row's `UPDATE` reports 0 affected rows in MySQL. Was the row missing?**
  > Not necessarily: MySQL reports *changed* rows by default; a row matched but set to identical values counts as 0. Check "rows matched" or connect with `CLIENT_FOUND_ROWS`.
- **What does `sql_safe_updates` do?**
  > Rejects `UPDATE`/`DELETE` statements that lack a `WHERE` on a key column (or a `LIMIT`), preventing accidental full-table modifications from an interactive shell.
