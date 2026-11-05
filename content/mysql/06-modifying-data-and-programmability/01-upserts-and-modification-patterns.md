---
title: Upserts and modification patterns
description: ON DUPLICATE KEY UPDATE vs REPLACE vs INSERT IGNORE, portable upserts, UPDATE from a join, and safe batch deletes.
minutes: 13
objectives:
  - Choose between ON DUPLICATE KEY UPDATE, REPLACE and INSERT IGNORE
  - Write a portable update-then-insert upsert
  - Update from another table and delete in batches
---

## Explain it like I'm 10

An upsert means "insert this row, or update it if it already exists". MySQL has three ways that behave differently; one deletes and re-inserts, one silently skips, and one updates in place. The lesson also covers a portable version, updating one table using another, and deleting large amounts safely in batches.

Think of a library card system. A new reader gets a new card; a returning reader gets their card updated. REPLACE is shredding the old card and printing a new one, which loses anything else written on it.

Example: INSERT INTO stock (sku, qty) VALUES ('A1', 5) ON DUPLICATE KEY UPDATE qty = qty + 5. If A1 had 3, it now has 8.

**Words to know**
- **Upsert**: insert or update on conflict.
- **ON DUPLICATE KEY UPDATE**: updates the existing row on a unique key clash.
- **REPLACE**: deletes the old row and inserts a new one.
- **INSERT IGNORE**: skips rows that would cause errors.
- **Multi-table UPDATE / DELETE**: changing rows using a join.
- **Batch delete**: deleting in limited chunks to avoid long locks.

## The MySQL upsert family

```sql
-- 1. True upsert: insert, or update the row that collides on a PK/UNIQUE key
INSERT INTO stock (sku, qty) VALUES ('A1', 5)
ON DUPLICATE KEY UPDATE qty = qty + VALUES(qty);              -- 5.7 style
INSERT INTO stock (sku, qty) VALUES ('A1', 5) AS new
ON DUPLICATE KEY UPDATE qty = stock.qty + new.qty;            -- 8.0.19+ (VALUES() deprecated)

-- 2. REPLACE: DELETE the colliding row, then INSERT a new one
REPLACE INTO stock (sku, qty) VALUES ('A1', 5);

-- 3. INSERT IGNORE: skip colliding rows (and downgrade other errors to warnings!)
INSERT IGNORE INTO stock (sku, qty) VALUES ('A1', 5);
```

> **MySQL dialect note.** Affected-row counts for `ON DUPLICATE KEY UPDATE` are 1 for an
> insert, **2** for an update, 0 if the row already had those values. `REPLACE` really deletes:
> it fires DELETE triggers, cascades foreign keys, burns a new AUTO_INCREMENT id and loses any
> columns you did not supply. `INSERT IGNORE` also silently truncates bad data, so prefer
> `ON DUPLICATE KEY UPDATE`. SQLite's spelling is `INSERT ... ON CONFLICT(sku) DO UPDATE`,
> which MySQL does not accept, so it is not used below.

```sql setup
CREATE TABLE stock (sku TEXT PRIMARY KEY, qty INTEGER NOT NULL, note TEXT);
INSERT INTO stock VALUES ('A1', 10, 'shelf 3'), ('B2', 4, NULL);
CREATE TABLE incoming (sku TEXT PRIMARY KEY, qty INTEGER NOT NULL);
INSERT INTO incoming VALUES ('A1', 5), ('C3', 7);
```

`REPLACE INTO` exists in both engines with the same delete-then-insert meaning. Watch the
`note` column disappear:

```sql run
REPLACE INTO stock (sku, qty) VALUES ('A1', 15);
SELECT sku, qty, note FROM stock ORDER BY sku;
```

SQLite reports `OK, 1 row affected` for that replace. **MySQL reports 2 rows affected** (one
delete plus one insert) when the key already existed, and 1 when it did not, so the count tells
you which path ran.

## A portable upsert

Update the rows that exist, then insert the ones that do not. Under concurrency this needs a
transaction plus a unique key (the second statement can still collide); in MySQL just use
`ON DUPLICATE KEY UPDATE`, which is atomic per row.

```sql run
UPDATE stock
SET qty = qty + (SELECT i.qty FROM incoming i WHERE i.sku = stock.sku)
WHERE sku IN (SELECT sku FROM incoming);
INSERT INTO stock (sku, qty)
SELECT i.sku, i.qty FROM incoming i
WHERE NOT EXISTS (SELECT 1 FROM stock s WHERE s.sku = i.sku);
SELECT sku, qty, note FROM stock ORDER BY sku;
```

## Multi-table UPDATE / DELETE

```sql
-- MySQL join syntax
UPDATE stock s JOIN incoming i ON i.sku = s.sku SET s.qty = s.qty + i.qty;
DELETE s FROM stock s LEFT JOIN incoming i ON i.sku = s.sku WHERE i.sku IS NULL;

-- Batch delete large tables to keep transactions and replication lag small
DELETE FROM events WHERE created_at < '2023-01-01' ORDER BY id LIMIT 10000;  -- repeat
```

> **MySQL dialect note.** MySQL refuses `UPDATE t ... WHERE col IN (SELECT ... FROM t)`
> (error 1093, "can't specify target table for update in FROM clause"); wrap the subquery in
> a derived table or use the join form. With `sql_safe_updates=1` an UPDATE/DELETE without a
> key-based WHERE or LIMIT is rejected.

## Exercise: merge incoming stock

Using the portable pattern, merge `incoming` into `stock` (add quantities for existing skus,
insert new ones), then select `sku, qty` ordered by sku. Do not use REPLACE.

```sql exercise id=merge-stock
-- TODO: update existing, insert missing
SELECT sku, qty FROM stock ORDER BY sku;
```

```text expect id=merge-stock
OK, 1 row affected
OK, 1 row affected
sku	qty
A1	15
B2	4
C3	7
```

```sql solution id=merge-stock
UPDATE stock
SET qty = qty + (SELECT i.qty FROM incoming i WHERE i.sku = stock.sku)
WHERE sku IN (SELECT sku FROM incoming);
INSERT INTO stock (sku, qty)
SELECT i.sku, i.qty FROM incoming i
WHERE NOT EXISTS (SELECT 1 FROM stock s WHERE s.sku = i.sku);
SELECT sku, qty FROM stock ORDER BY sku;
```

## Interview check

- **ON DUPLICATE KEY UPDATE vs REPLACE?**
  > ODKU updates the existing row in place. REPLACE deletes and re-inserts: new auto-increment id, DELETE triggers and FK cascades fire, unspecified columns reset to defaults.
- **Why is INSERT IGNORE dangerous?**
  > It turns many errors (truncation, invalid values, FK failures) into warnings, so bad data lands silently.
- **Which key does ON DUPLICATE KEY UPDATE use?**
  > Any PRIMARY or UNIQUE key; with several unique keys it updates the first conflicting row, which is non-deterministic and unsafe for statement-based replication.
- **How do you delete 50M old rows safely?**
  > In batches (`DELETE ... LIMIT n` by PK range) with short transactions, or partition by date and `DROP PARTITION`; avoid one huge transaction that bloats undo and lags replicas.
- **What is error 1093?**
  > Updating a table while selecting from the same table in a subquery; rewrite with a JOIN or an extra derived-table layer.
