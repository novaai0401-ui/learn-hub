---
title: Normalization and schema design
description: 1NF to 3NF with a worked refactor, many-to-many, surrogate vs natural keys, soft deletes and when to denormalise.
minutes: 14
objectives:
  - Identify 1NF/2NF/3NF violations in a table and fix them
  - Model many-to-many with a junction table
  - Argue surrogate vs natural keys and when to denormalise
---

## Explain it like I'm 10

Normalisation means organising tables so each fact is stored only once. That avoids errors where one copy gets updated and another does not. You split a big messy table into smaller related ones. Sometimes you deliberately copy data back for speed, called denormalising. The lesson also covers choosing IDs and handling "deleted" rows.

Think of a class contact list where every pupil row repeats the teacher's phone number. If the teacher changes number, you must fix 30 rows and might miss one. Store the teacher once and point to them.

Example: orders (id, customer_name, customer_email, product, price) becomes customers, products and orders tables. Changing a customer's email is one update. A link table handles products in many orders.

**Words to know**
- **Normalisation (1NF, 2NF, 3NF)**: stages of removing repetition and dependencies.
- **Redundancy**: the same fact stored more than once.
- **Many-to-many**: a relationship modelled with a link table.
- **Surrogate key / natural key**: an invented id / a real-world unique value like an email.
- **Denormalisation**: deliberately duplicating data for performance.
- **Soft delete**: marking a row deleted instead of removing it.

## Why normalise

Normalisation removes redundancy so that each fact lives in exactly one place. The symptoms of
a denormalised table are **update anomalies** (change a customer's email in 1 of 40 order rows),
**insert anomalies** (cannot add a product nobody ordered) and **delete anomalies** (deleting
the last order loses the customer).

| Normal form | Rule | Typical violation |
|---|---|---|
| 1NF | atomic values, no repeating groups | `tags = 'red,blue'`, columns `phone1, phone2, phone3` |
| 2NF | 1NF + no partial dependency on part of a composite key | `(order_id, product_id) -> product_name` |
| 3NF | 2NF + no transitive dependency (non-key -> non-key) | `zip -> city` stored on every address row |
| BCNF | every determinant is a candidate key | rare in practice; mention it |

## A flat table and its 3NF version

```sql setup
-- Denormalised (what an export or a quick MVP often looks like)
CREATE TABLE flat_orders (
  order_id INTEGER,
  customer_email TEXT,
  customer_name TEXT,
  product_sku TEXT,
  product_name TEXT,
  qty INTEGER
);
INSERT INTO flat_orders VALUES
  (1, 'ana@x.io', 'Ana', 'A1', 'Pen', 2),
  (1, 'ana@x.io', 'Ana', 'B2', 'Pad', 1),
  (2, 'ben@x.io', 'Ben', 'A1', 'Pen', 5),
  (3, 'ana@x.io', 'Ana', 'A1', 'Pen', 1);

-- Normalised
CREATE TABLE customers (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
CREATE TABLE products  (id INTEGER PRIMARY KEY AUTOINCREMENT, sku TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
CREATE TABLE orders    (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id));
CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  qty INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
INSERT INTO customers (email, name) SELECT DISTINCT customer_email, customer_name FROM flat_orders ORDER BY customer_email;
INSERT INTO products (sku, name) SELECT DISTINCT product_sku, product_name FROM flat_orders ORDER BY product_sku;
INSERT INTO orders (id, customer_id)
  SELECT DISTINCT f.order_id, c.id FROM flat_orders f JOIN customers c ON c.email = f.customer_email;
INSERT INTO order_items (order_id, product_id, qty)
  SELECT f.order_id, p.id, f.qty FROM flat_orders f JOIN products p ON p.sku = f.product_sku;
```

`flat_orders` breaks 2NF (`product_sku -> product_name` depends on part of the key) and 3NF
(`customer_email -> customer_name` depends on a non-key). After the split, the same report is a
join and the data cannot disagree with itself:

```sql run
SELECT o.id AS order_id, c.name AS customer, p.sku, oi.qty
FROM orders o
JOIN customers c   ON c.id = o.customer_id
JOIN order_items oi ON oi.order_id = o.id
JOIN products p    ON p.id = oi.product_id
ORDER BY o.id, p.sku;
```

`order_items` is the **junction (bridge) table** that models the many-to-many between orders
and products; its composite primary key `(order_id, product_id)` prevents duplicate lines and
doubles as the index for "items of an order". Add a second index `(product_id)` for the
reverse lookup.

## Surrogate vs natural keys

- **Natural key** (email, SKU, ISBN): meaningful, but can change (people change emails) and
  may be wide (bad for InnoDB, where every secondary index stores the PK).
- **Surrogate key** (`AUTO_INCREMENT` int, UUID): stable, compact, insert-friendly. In InnoDB
  an **increasing** integer appends to the right of the clustered index; a random **UUIDv4**
  scatters inserts across pages (page splits, poor cache locality). If you need UUIDs, use
  time-ordered ones (UUIDv7 or `UUID_TO_BIN(uuid, 1)` which swaps the time bits forward) and
  store them as `BINARY(16)`, not `CHAR(36)`.
- Still enforce the natural key with a `UNIQUE` constraint.

## Denormalisation, deliberately

Normalise for writes, denormalise for reads **when measured**. Common, defensible patterns:
- Cached aggregates (`orders.total`, `posts.comment_count`) maintained by the application or a
  trigger, recomputed by a job.
- Snapshotting values that must not change retroactively (`order_items.unit_price` copied from
  `products.price` at purchase time: this is correct modelling, not a violation).
- Read models / reporting tables fed by the binlog (CDC) rather than joins at request time.

## Soft deletes and other recurring decisions

- **Soft delete** (`deleted_at DATETIME NULL`): keeps history and FKs intact, but every query
  needs `WHERE deleted_at IS NULL`, unique constraints must include it (or use a nullable
  generated column), and indexes carry dead rows. Alternative: archive table.
- **Polymorphic associations** (`commentable_type`, `commentable_id`): no FK possible; prefer
  separate junction tables or a supertype table.
- **EAV (entity-attribute-value)**: flexible, unqueryable; MySQL's `JSON` column with generated
  indexed columns is usually the better answer.

## Exercise: total quantity per customer

Using the **normalised** tables, return each customer's name and total quantity ordered,
columns `customer` and `total_qty`, highest first, then by name.

```sql exercise id=qty-per-customer
-- TODO: join customers -> orders -> order_items and SUM(qty)
SELECT name AS customer FROM customers ORDER BY name;
```

```text expect id=qty-per-customer
customer	total_qty
Ben	5
Ana	4
```

```sql solution id=qty-per-customer
SELECT c.name AS customer, SUM(oi.qty) AS total_qty
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items oi ON oi.order_id = o.id
GROUP BY c.id, c.name
ORDER BY total_qty DESC, c.name;
```

## Interview check

- **Explain 3NF in one sentence.**
  > Every non-key column depends on the key, the whole key, and nothing but the key: no partial dependencies (2NF) and no transitive dependencies between non-key columns (3NF).
- **How do you model many-to-many in a relational database?**
  > A junction table holding the two foreign keys, with a composite primary key (or unique constraint) on the pair, plus an index on the second column for reverse lookups.
- **Why are random UUIDs a bad InnoDB primary key?**
  > InnoDB clusters data by primary key; random keys insert into random pages, causing page splits, fragmentation and cache misses, and every secondary index stores the 16-36 byte key. Use ordered ids or UUIDv7 in `BINARY(16)`.
- **Is copying `unit_price` into `order_items` a normalisation violation?**
  > No. The price at purchase time is a different fact from the product's current price; it must be snapshotted.
- **When is denormalisation justified?**
  > When a read path is measured to be too slow and the denormalised copy has a clear owner that keeps it consistent (trigger, job, CDC). Never "just in case".
