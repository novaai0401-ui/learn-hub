---
title: "Schema management: ddl-auto vs Flyway and Liquibase"
description: What each ddl-auto value does, why production uses versioned migrations, and how to evolve a column safely.
minutes: 12
objectives:
  - Explain create, create-drop, update, validate and none
  - Write a versioned migration and let Hibernate validate against it
  - Plan an expand/contract change for zero-downtime deploys
---

## Explain it like I'm 10

Your database structure changes over time. Hibernate can create or change tables itself, but in production you should use numbered migration scripts. For risky changes, you add the new thing first and remove the old thing later.

Think of rebuilding a bridge while cars are crossing. You do not knock it down. You build the new lane beside it, move traffic over, then remove the old lane.

Tiny example: ddl-auto=create wipes and rebuilds tables, fine for a demo. In production it is validate or none, and Flyway runs V3__add_email.sql. To rename name to full_name: add full_name, copy the data, update the app to write both, switch reads, then drop name in a later release.

**Words to know**
- **Schema**: the structure of tables and columns.
- **ddl-auto**: create, create-drop, update, validate or none.
- **validate**: checks the tables match the entities without changing them.
- **Versioned migration**: a numbered script applied once, in order.
- **Flyway / Liquibase**: migration tools.
- **Expand / contract**: add the new structure, move to it, then remove the old.
- **Backward compatible**: old and new app versions can both run against the schema.

## ddl-auto

| Value | Effect | Use |
|---|---|---|
| `create` | drop and create at startup | throwaway local DB |
| `create-drop` | create, drop at shutdown | tests (Spring Boot default for embedded DBs) |
| `update` | add missing tables/columns, never drops or alters types | prototypes only |
| `validate` | compare mappings to schema, fail on mismatch | **production**, with migrations |
| `none` | nothing | production |

`update` cannot rename, cannot change types, never adds indexes you forgot, and runs unreviewed DDL at boot.

## Versioned migrations

```text
src/main/resources/db/migration/
  V1__create_book.sql
  V2__add_book_isbn.sql
```

Flyway applies pending scripts in order and records them in `flyway_schema_history` (checksum included, so edited
scripts fail). Liquibase does the same with changelogs (XML/YAML/SQL) and supports rollbacks. Set
`spring.jpa.hibernate.ddl-auto=validate` so a mapping that drifts from the migrated schema fails at startup.

```sql setup
CREATE TABLE flyway_schema_history (installed_rank INT PRIMARY KEY, version VARCHAR(50), script VARCHAR(200) NOT NULL, success BOOLEAN NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL);
INSERT INTO flyway_schema_history VALUES (1, '1', 'V1__create_book.sql', TRUE);
INSERT INTO book VALUES (1, 'Clean Code'), (2, 'DDD');
```

```sql run
-- V2__add_book_isbn.sql
ALTER TABLE book ADD COLUMN isbn VARCHAR(20);
INSERT INTO flyway_schema_history VALUES (2, '2', 'V2__add_book_isbn.sql', TRUE);
SELECT installed_rank, version, script FROM flyway_schema_history ORDER BY installed_rank;
```

## Expand / contract

Renaming `title` to `name` with rolling deploys (old and new app versions run together):

1. **Expand**: add `name`, backfill, write both columns (or a trigger).
2. Deploy code that reads `name`.
3. **Contract**: drop `title` in a later release.

Adding a `NOT NULL` column: add nullable, backfill, then `SET NOT NULL`. In PostgreSQL, create big indexes with
`CREATE INDEX CONCURRENTLY` (Flyway: mark that migration non-transactional).

## Exercise: write V3

Write migration V3 that adds a `NOT NULL` column `price_cents INT` safely: add it nullable, backfill every row with 0,
then set `NOT NULL`. Finish with `SELECT id, price_cents FROM book ORDER BY id;`.

```sql exercise id=migration-v3
-- TODO: three statements
SELECT id, price_cents FROM book ORDER BY id;
```

```text expect id=migration-v3
OK
OK, 2 rows affected
OK
id	price_cents
1	0
2	0
```

```sql solution id=migration-v3
ALTER TABLE book ADD COLUMN price_cents INT;
UPDATE book SET price_cents = 0;
ALTER TABLE book ALTER COLUMN price_cents SET NOT NULL;
SELECT id, price_cents FROM book ORDER BY id;
```

## Interview check

**Q: Why not `ddl-auto=update` in production?**
> It is incomplete (no drops, renames, type changes or most indexes), unreviewed, unversioned and can race across instances. Use migrations plus `validate`.

**Q: Flyway vs Liquibase?**
> Flyway: plain versioned SQL, simple. Liquibase: database-agnostic changelogs, preconditions and rollback support. Both track applied changes in a history table.

**Q: How do you rename a column without downtime?**
> Expand/contract: add the new column and dual-write, migrate readers, then drop the old column in a later release.

**Q: What does `validate` check?**
> That tables and columns for every mapped entity exist with compatible types; it does not check indexes or extra columns.

**Q: How do you test migrations?**
> Run Flyway against a real PostgreSQL (Testcontainers) in CI, then start the app with `ddl-auto=validate` so mappings and schema are proven to agree.
