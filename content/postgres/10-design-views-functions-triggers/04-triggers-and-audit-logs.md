---
title: Triggers and an audit log
description: Run logic automatically on INSERT, UPDATE and DELETE, build a generic JSONB audit trigger, and know when triggers hurt.
minutes: 14
objectives:
  - Distinguish BEFORE / AFTER / INSTEAD OF and row vs statement triggers
  - Use NEW, OLD and TG_OP in a PL/pgSQL trigger function
  - Build an audit trail with to_jsonb and attach normalizing BEFORE triggers
---

## Explain it like I'm 10

A trigger is code that runs automatically when rows are inserted, updated or deleted. A common use is an audit log that records who changed what.

Think of a doorbell camera. Every time someone opens the door, it automatically takes a picture and saves the time. Nobody has to remember to press anything.

Tiny example: when alice's balance changes from 100 to 120, an AFTER trigger writes a row to the audit table saying "UPDATE, old 100, new 120". A BEFORE trigger can tidy data on the way in, like turning "  Ann@X.COM " into "ann@x.com".

Triggers are hidden work, so too many can make writes slow and surprising.

**Words to know**
- **Trigger**: a function that runs on a table event.
- **BEFORE / AFTER**: run before the row is saved (and possibly change it) or after.
- **FOR EACH ROW / STATEMENT**: run once per changed row, or once per command.
- **OLD / NEW**: the row before and after the change.
- **Audit log**: a history table of changes.
- **Trigger function**: the function a trigger calls.

## Anatomy

```sql setup
CREATE TABLE accounts (id int PRIMARY KEY, owner text NOT NULL, balance int NOT NULL);
INSERT INTO accounts VALUES (1, 'alice', 100), (2, 'bob', 50);

CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text NOT NULL,
  op text NOT NULL,
  row_id int NOT NULL,
  old_data jsonb,
  new_data jsonb,
  changed_by text NOT NULL DEFAULT current_user,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE FUNCTION audit_row() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO audit_log (table_name, op, row_id, old_data) VALUES (TG_TABLE_NAME, TG_OP, OLD.id, to_jsonb(OLD));
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    INSERT INTO audit_log (table_name, op, row_id, old_data, new_data) VALUES (TG_TABLE_NAME, TG_OP, NEW.id, to_jsonb(OLD), to_jsonb(NEW));
    RETURN NEW;
  ELSE
    INSERT INTO audit_log (table_name, op, row_id, new_data) VALUES (TG_TABLE_NAME, TG_OP, NEW.id, to_jsonb(NEW));
    RETURN NEW;
  END IF;
END;
$$;

CREATE TRIGGER accounts_audit
AFTER INSERT OR UPDATE OR DELETE ON accounts
FOR EACH ROW EXECUTE FUNCTION audit_row();

CREATE TABLE users (id int PRIMARY KEY, email text NOT NULL);
CREATE FUNCTION normalize_email() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.email := lower(trim(NEW.email));
  RETURN NEW;
END;
$$;
```

A trigger is a function the database calls on a table event. The hidden setup above defines a generic
audit function and attaches it to `accounts`; read it before running the cells.

| Choice | Options |
|---|---|
| Timing | `BEFORE` (can modify or cancel the row: return NEW changed, or NULL to skip), `AFTER` (sees the final row; for side effects), `INSTEAD OF` (views only) |
| Level | `FOR EACH ROW` (NEW/OLD available) or `FOR EACH STATEMENT` (once; transition tables via `REFERENCING NEW TABLE AS`) |
| Events | `INSERT`, `UPDATE [OF col]`, `DELETE`, `TRUNCATE`; optional `WHEN (OLD.x IS DISTINCT FROM NEW.x)` |

Inside the function: `NEW`, `OLD`, `TG_OP`, `TG_TABLE_NAME`, `TG_WHEN`, `TG_LEVEL`. A BEFORE row trigger
must return NEW (or OLD for DELETE), or NULL to silently skip the operation.

```sql run
INSERT INTO accounts VALUES (3, 'cy', 10);
UPDATE accounts SET balance = balance + 5 WHERE id = 3;
SELECT id, op, row_id, old_data::text AS old_data, new_data::text AS new_data FROM audit_log ORDER BY id;
```

The trigger runs in the **same transaction** as the change: roll back the update and its audit row
disappears too. That is what makes trigger-based audit trustworthy.

## When triggers hurt

* Hidden behaviour: a simple UPDATE fans out into writes nobody sees in the application code.
* Per-row overhead on bulk loads (`COPY` of millions of rows fires millions of calls); consider
  statement-level triggers with transition tables.
* Cascading triggers and ordering (alphabetical by name for the same event) are hard to reason about.
* Prefer constraints (CHECK, FK, EXCLUDE, generated columns) when they can express the rule.

For change data capture at scale, logical replication / Debezium reading the WAL avoids write amplification.

## Exercise: read the audit trail

Update alice's balance to 120 and delete bob, then return `id, op, row_id, old_balance, new_balance` from
`audit_log` (balances extracted from the JSONB as text), ordered by id.

```sql exercise id=audit
-- TODO: UPDATE ...; DELETE ...;
SELECT id, op, row_id FROM audit_log ORDER BY id;
```

```text expect id=audit
OK, 1 row affected
OK, 1 row affected
id	op	row_id	old_balance	new_balance
1	UPDATE	1	100	120
2	DELETE	2	50	NULL
```

```sql solution id=audit
UPDATE accounts SET balance = 120 WHERE id = 1;
DELETE FROM accounts WHERE id = 2;
SELECT id, op, row_id, old_data ->> 'balance' AS old_balance, new_data ->> 'balance' AS new_balance
FROM audit_log ORDER BY id;
```

## Exercise: a normalizing BEFORE trigger

Attach `normalize_email()` (defined in setup) to `users` as a `BEFORE INSERT OR UPDATE ... FOR EACH ROW`
trigger named `users_normalize`, then insert `(1, '  Ann@X.COM ')` returning `email`.

```sql exercise id=before-trigger
-- TODO: CREATE TRIGGER users_normalize ...
INSERT INTO users VALUES (1, '  Ann@X.COM ') RETURNING email;
```

```text expect id=before-trigger
OK
email
ann@x.com
```

```sql solution id=before-trigger
CREATE TRIGGER users_normalize
BEFORE INSERT OR UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION normalize_email();
INSERT INTO users VALUES (1, '  Ann@X.COM ') RETURNING email;
```

## Interview check

- **BEFORE vs AFTER triggers?**
  > BEFORE can change NEW or cancel the row (validation, normalization, derived columns). AFTER sees the
  > committed-to-be row and is used for side effects such as audit or notifications.
- **How would you implement an audit log in Postgres?**
  > An AFTER row trigger writing TG_OP, table, key, `to_jsonb(OLD)`, `to_jsonb(NEW)`, user and time into an
  > append-only table; it is transactional with the change. At scale, use logical decoding / CDC instead.
- **What does returning NULL from a BEFORE row trigger do?**
  > Skips the operation for that row silently; no error and nothing written.
- **Downsides of triggers?**
  > Hidden logic, per-row overhead on bulk writes, cascades and ordering surprises, harder testing and
  > debugging. Prefer declarative constraints when possible.
