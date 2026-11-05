---
title: ALTER TABLE, DROP and the catalog
description: Evolve a schema safely, understand which ALTERs rewrite the table, and query information_schema.
minutes: 12
objectives:
  - Add, rename, retype and drop columns and constraints
  - Know which ALTERs are instant and which lock/rewrite the table
  - Introspect tables with information_schema
---

## Explain it like I'm 10

Apps change, so tables must change too: a new column, a renamed one, a stricter rule. ALTER TABLE makes those changes. Some changes are instant; others make Postgres rewrite or lock the whole table, which can freeze a busy app.

Picture repainting a classroom. Adding a new poster takes a second. Moving every desk to a new layout means the class must wait outside. Knowing which job is which matters when the room is full.

Tiny example: a customers table with 2 rows gets a new column "email", and "phone" is renamed to "phone_number". Then you ask the catalog (information_schema) to list the table's columns and rules, and it shows the primary key and the NOT NULL checks.

**Words to know**
- **ALTER TABLE**: the command that changes an existing table's shape or rules.
- **Rewrite**: Postgres copying the whole table to a new version, which is slow on big tables.
- **Lock**: a "please wait" sign that stops others using the table during a change.
- **DROP**: removes a table or column; a dropped column is hidden at once, and its old bytes are cleaned up later.
- **TRUNCATE**: empties a table fast but keeps its shape.
- **Catalog / information_schema**: tables where Postgres describes your own tables, like a map of the building.
- **Dependency**: something, such as a view, that relies on the table and blocks a careless drop.

## Schema evolution with ALTER TABLE

```sql setup
CREATE TABLE customers (
  id    int PRIMARY KEY,
  name  text NOT NULL,
  phone text
);
INSERT INTO customers VALUES (1, 'Acme', '555-0100'), (2, 'Globex', NULL);
```

The setup created `customers(id, name, phone)` with two rows. Common migrations:

```sql run
ALTER TABLE customers ADD COLUMN email text;
ALTER TABLE customers RENAME COLUMN phone TO phone_number;
ALTER TABLE customers ALTER COLUMN name SET NOT NULL;
ALTER TABLE customers ADD CONSTRAINT customers_email_unique UNIQUE (email);
UPDATE customers SET email = 'ops@acme.com' WHERE id = 1;
SELECT id, name, phone_number, email FROM customers ORDER BY id;
```

```sql run
ALTER TABLE customers DROP COLUMN phone_number;
ALTER TABLE customers ALTER COLUMN id TYPE bigint;
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'customers'
ORDER BY ordinal_position;
```

## Which ALTERs hurt in production?

| Operation | Cost | Why |
|---|---|---|
| `ADD COLUMN x text` (no default or constant default) | instant (PG11+) | default stored in catalog, applied on read |
| `ADD COLUMN x text DEFAULT now()` (volatile default) | **full rewrite** | each row needs its own value |
| `DROP COLUMN` | instant | column is hidden in the catalog; space reclaimed on later rewrite/VACUUM FULL |
| `ALTER COLUMN TYPE int -> bigint` | **full rewrite + exclusive lock** | binary representation changes |
| `ALTER COLUMN TYPE varchar(50) -> text` | instant | binary-compatible |
| `ADD CONSTRAINT ... NOT VALID` then `VALIDATE CONSTRAINT` | light lock, then scan without blocking writes | the zero-downtime way to add FKs/CHECKs |
| `CREATE INDEX CONCURRENTLY` | no write lock | takes longer, cannot run inside a transaction |
| `SET NOT NULL` | scans table (PG12+ skips if a CHECK proves it) | |

Every `ALTER TABLE` takes an `ACCESS EXCLUSIVE` lock for at least a moment; if a long query holds a
conflicting lock, the ALTER **queues** and every later query queues behind it. Always set
`lock_timeout` in migrations.

## DROP, TRUNCATE and dependencies

```sql run
CREATE TABLE parent (id int PRIMARY KEY);
CREATE TABLE child (id int PRIMARY KEY, parent_id int REFERENCES parent(id));
INSERT INTO parent VALUES (1);
INSERT INTO child VALUES (1, 1);
TRUNCATE child;                 -- fast: deallocates pages, not row-by-row
SELECT count(*) AS children FROM child;
DROP TABLE parent CASCADE;      -- drops the FK on child too
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' ORDER BY table_name;
```

## Exercise: migrate customers

Starting from the setup table, run a migration that: adds `tier text NOT NULL DEFAULT 'free'`,
renames `phone` to `phone_number`, and drops nothing. Then select `id, name, tier, phone_number` ordered by id.

```sql exercise id=migrate
-- TODO: ALTER TABLE ... ADD COLUMN tier ...
-- TODO: ALTER TABLE ... RENAME COLUMN ...
SELECT 1;
```

```text expect id=migrate
OK
OK
id	name	tier	phone_number
1	Acme	free	555-0100
2	Globex	free	NULL
```

```sql solution id=migrate
ALTER TABLE customers ADD COLUMN tier text NOT NULL DEFAULT 'free';
ALTER TABLE customers RENAME COLUMN phone TO phone_number;
SELECT id, name, tier, phone_number FROM customers ORDER BY id;
```

## Exercise: list the constraints

Query `information_schema.table_constraints` for table `customers` and return `constraint_type`
ordered alphabetically (the setup table has a primary key and a NOT NULL check that Postgres
exposes as a `CHECK` constraint, plus `NOT NULL` on `id` from the PK).

```sql exercise id=constraints
SELECT constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'customers'
-- TODO: ORDER BY constraint_type
;
```

```text expect id=constraints
constraint_type
CHECK
CHECK
PRIMARY KEY
```

```sql solution id=constraints
SELECT constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'customers'
ORDER BY constraint_type;
```

## Interview check

- **How do you add a NOT NULL column to a 500 million row table without downtime?**
  > `ADD COLUMN x type DEFAULT <constant>` is instant since PG11 (default stored in catalog). For a
  > volatile default or a backfill, add the column nullable, backfill in batches, then
  > `SET NOT NULL` (PG12+ skips the scan if a validated `CHECK (x IS NOT NULL)` exists).
- **Why can a tiny `ALTER TABLE` cause a production outage?**
  > It needs `ACCESS EXCLUSIVE`. If any long transaction holds a lock on the table, the ALTER waits,
  > and every new query queues behind the waiting ALTER. Use `SET lock_timeout = '2s'` and retry.
- **`DROP COLUMN` is instant — where does the data go?**
  > Nowhere yet. The column is marked dropped in `pg_attribute`; the bytes stay in existing tuples
  > until rows are updated or the table is rewritten (`VACUUM FULL`, `CLUSTER`, type change).
- **DELETE vs TRUNCATE?**
  > `DELETE` removes rows one by one, fires row triggers, is MVCC-visible and leaves dead tuples for
  > VACUUM. `TRUNCATE` deallocates the whole file instantly, resets nothing unless `RESTART IDENTITY`,
  > needs an exclusive lock, fires only statement-level triggers, and cannot have a WHERE clause.
  > Both are transactional in Postgres.
