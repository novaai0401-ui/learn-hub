---
title: Roles, privileges and row-level security
description: Roles and membership, GRANT/REVOKE, default privileges, row-level security policies for multi-tenant apps, plus pg_hba.conf authentication and SSL.
minutes: 18
objectives:
  - Model users and groups with roles, membership and least privilege
  - GRANT and REVOKE on schemas, tables, columns and sequences, and set default privileges
  - Write RLS policies with USING and WITH CHECK and test them with SET ROLE
  - Explain pg_hba.conf rules, scram-sha-256 and SSL settings
---

## Explain it like I'm 10

This lesson is about who may do what. Roles are accounts. Privileges say which tables they can read or change. Row-level security goes further and decides which rows each person sees. pg_hba.conf decides who can connect at all.

Think of a school building. The front gate guard checks you may enter (authentication). Your key card opens certain rooms (privileges). In the classroom, you only see your own exam paper, not your friend's (row-level security).

Tiny example: a reporting role can only SELECT. With a tenant policy, a user from shop 1 asking for all orders sees only shop 1's orders. A table owner skips these rules unless you force them.

**Words to know**
- **Role**: a user or a group; Postgres treats them the same.
- **GRANT / REVOKE**: give or take away a privilege.
- **Privilege**: permission for an action, like SELECT on a table.
- **Default privileges**: privileges given automatically to future tables.
- **Row-level security (RLS)**: policies that filter which rows a role sees or changes.
- **Policy**: one RLS rule.
- **pg_hba.conf**: the file deciding who may connect and how they prove it.
- **SSL**: encryption for the connection.

## Roles: users and groups are the same thing

```sql setup
RESET ROLE;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_rw') THEN CREATE ROLE app_rw NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_ro') THEN CREATE ROLE app_ro NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tenant_app') THEN CREATE ROLE tenant_app NOLOGIN; END IF;
END $$;
CREATE TABLE invoices (id int PRIMARY KEY, tenant text NOT NULL, amount numeric NOT NULL, internal_note text);
INSERT INTO invoices VALUES (1, 'acme', 100, 'vip'), (2, 'acme', 250, NULL), (3, 'globex', 75, 'late payer');
CREATE OR REPLACE FUNCTION try_sql(q text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE q;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN SQLERRM;
END $$;
GRANT USAGE ON SCHEMA public TO app_rw, app_ro, tenant_app;
```

`CREATE USER x` is just `CREATE ROLE x LOGIN`. A role can be a **member** of other roles and inherits their
privileges (unless `NOINHERIT`; then it must `SET ROLE` to use them). Attributes: `LOGIN`, `SUPERUSER`
(bypasses every check, including RLS), `CREATEDB`, `CREATEROLE`, `REPLICATION`, `BYPASSRLS`.

The usual production layout:

```text
CREATE ROLE app_owner NOLOGIN;                -- owns the schema and tables; migrations run as it
CREATE ROLE app_rw NOLOGIN;                   -- group: read/write
CREATE ROLE app_ro NOLOGIN;                   -- group: read-only (reporting, BI)
CREATE ROLE orders_svc LOGIN PASSWORD '...' IN ROLE app_rw CONNECTION LIMIT 50;
CREATE ROLE analyst_jane LOGIN IN ROLE app_ro;
ALTER ROLE app_ro SET statement_timeout = '60s';   -- per-role defaults
```

Never let the application connect as a superuser or as the **table owner**: owners bypass RLS and can drop tables.

## GRANT and REVOKE

Privileges are needed at **every level**: `CONNECT` on the database, `USAGE` on the schema, then the object privilege.

```sql run
RESET ROLE;
GRANT SELECT ON invoices TO app_ro;
GRANT SELECT, INSERT, UPDATE, DELETE ON invoices TO app_rw;
REVOKE DELETE ON invoices FROM app_rw;
SELECT grantee, privilege_type
FROM information_schema.role_table_grants
WHERE table_name = 'invoices' AND grantee IN ('app_ro', 'app_rw')
ORDER BY grantee, privilege_type;
SELECT has_table_privilege('app_rw', 'invoices', 'DELETE') AS rw_can_delete;
```

Column privileges hide sensitive columns:

```sql run
RESET ROLE;
REVOKE ALL ON invoices FROM app_ro;
GRANT SELECT (id, tenant, amount) ON invoices TO app_ro;
SET ROLE app_ro;
SELECT try_sql('SELECT id, amount FROM invoices') AS allowed_columns,
       try_sql('SELECT internal_note FROM invoices') AS hidden_column;
RESET ROLE;
```

Other objects: `GRANT USAGE, SELECT ON SEQUENCE ...` (needed for `nextval` on serial columns; identity columns do not
need it), `GRANT EXECUTE ON FUNCTION`, `GRANT ... ON ALL TABLES IN SCHEMA s`. Since PG15 ordinary users can no longer
`CREATE` in the `public` schema; on older versions run `REVOKE CREATE ON SCHEMA public FROM PUBLIC`.

## Default privileges

`GRANT ... ON ALL TABLES` only affects tables that exist **now**. For tables created later by a given role, set
default privileges (they apply to objects created by the role that ran the command, or `FOR ROLE x`):

```sql run
RESET ROLE;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO app_ro;
CREATE TABLE credit_notes (id int PRIMARY KEY);
SELECT has_table_privilege('app_ro', 'credit_notes', 'SELECT') AS ro_sees_new_table;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE SELECT ON TABLES FROM app_ro;
```

The classic bug: defaults were set by `admin`, but migrations create tables as `app_owner`, so nothing applies.
Use `ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA app GRANT ...`. Inspect with `\ddp` or `pg_default_acl`.

## Row-level security

With RLS enabled, every query against the table is filtered by **policies**:

* `USING (expr)`: which existing rows are visible (SELECT, UPDATE, DELETE).
* `WITH CHECK (expr)`: which new or modified rows may be written (INSERT, UPDATE). Defaults to the USING expression.
* With RLS enabled and **no policy**, normal roles see nothing (default deny).
* The **table owner and superusers bypass RLS** unless `ALTER TABLE ... FORCE ROW LEVEL SECURITY` (superusers and
  `BYPASSRLS` roles always bypass).
* Policies are permissive (OR-ed) by default; `AS RESTRICTIVE` policies are AND-ed on top.

The multi-tenant pattern: the app sets the tenant per transaction and one policy enforces it everywhere.

```sql run
RESET ROLE;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON invoices;
CREATE POLICY tenant_isolation ON invoices
  USING (tenant = current_setting('app.tenant', true))
  WITH CHECK (tenant = current_setting('app.tenant', true));
GRANT SELECT, INSERT, UPDATE ON invoices TO tenant_app;
BEGIN;
SELECT set_config('app.tenant', 'acme', true);
SET LOCAL ROLE tenant_app;
SELECT id, tenant, amount FROM invoices ORDER BY id;
SELECT try_sql($q$INSERT INTO invoices VALUES (9, 'globex', 1, NULL)$q$) AS insert_other_tenant;
SELECT try_sql($q$UPDATE invoices SET amount = 0 WHERE id = 3$q$) AS update_other_tenant;
COMMIT;
SELECT id, amount FROM invoices ORDER BY id;   -- as the owner: RLS bypassed, row 3 untouched
```

The INSERT fails the WITH CHECK; the UPDATE of row 3 reports "ok" but changes **zero rows**, because row 3 is not
visible through USING. RLS filters silently; it does not raise errors for reads.

**Pitfalls interviewers ask about**

* Policies call functions per row: keep them cheap and index the tenant column (often the leading column of every key).
* `current_setting('app.tenant', true)` returns NULL or '' when unset, so the policy matches nothing (safe default).
* Behind PgBouncer transaction pooling, set the tenant with `set_config(..., true)` inside each transaction.
* Views run with the **owner's** privileges and bypass RLS for the caller unless created `WITH (security_invoker = true)` (PG15+).
* `SECURITY DEFINER` functions run as their owner: set `search_path` explicitly in them to avoid hijacking.
* Unique constraints and foreign keys still see all rows, so they can leak existence ("duplicate key") across tenants.

## Authentication: pg_hba.conf

`pg_hba.conf` (host-based authentication) decides **whether** a connection may try to log in, and how. Rules are read
**top to bottom; the first matching line wins**; no match means reject.

```text
# TYPE   DATABASE     USER         ADDRESS          METHOD
local    all          postgres                      peer            # OS user must match (Unix socket)
hostssl  shop         orders_svc   10.0.0.0/16      scram-sha-256   # TLS required, password
hostssl  shop         +app_ro      10.20.0.0/16     scram-sha-256   # +role = members of app_ro
host     replication  replicator   10.0.5.0/24      scram-sha-256
hostssl  all          all          0.0.0.0/0        cert            # client certificate
host     all          all          0.0.0.0/0        reject
```

* Types: `local` (Unix socket), `host` (TCP with or without SSL), `hostssl` (TLS only), `hostnossl`.
* Methods: `scram-sha-256` (default since PG14; replaces weak `md5`), `peer`, `cert`, `ldap`, `gss`, `radius`, `trust`
  (no password at all: only for local dev), `reject`.
* Reload after editing: `SELECT pg_reload_conf();`. Inspect parsed rules: `SELECT * FROM pg_hba_file_rules;`.
* `listen_addresses` decides which interfaces accept TCP at all.

**SSL/TLS**: `ssl = on` with `ssl_cert_file` / `ssl_key_file`; clients use `sslmode=verify-full` to verify the server
certificate and hostname (`require` encrypts but does not prevent MITM). `pg_stat_ssl` shows which connections are encrypted.
Also: `password_encryption = scram-sha-256`, encryption at rest via disk/cloud volume encryption, column encryption with
`pgcrypto` for specific fields, and the `pgaudit` extension for audit logging.

## Exercise: read-only reporting role

Grant `app_ro` SELECT on `invoices` (all columns), then return `has_table_privilege` checks for `app_ro` as
`can_select` and `can_update`.

```sql exercise id=ro-grant
RESET ROLE;
-- TODO: GRANT SELECT ON invoices TO app_ro;
SELECT has_table_privilege('app_ro', 'invoices', 'SELECT') AS can_select,
       has_table_privilege('app_ro', 'invoices', 'UPDATE') AS can_update;
```

```text expect id=ro-grant
OK
OK
can_select	can_update
true	false
```

```sql solution id=ro-grant
RESET ROLE;
GRANT SELECT ON invoices TO app_ro;
SELECT has_table_privilege('app_ro', 'invoices', 'SELECT') AS can_select,
       has_table_privilege('app_ro', 'invoices', 'UPDATE') AS can_update;
```

## Exercise: tenant isolation policy

Enable RLS on `invoices`, create policy `by_tenant` that shows only rows whose `tenant` equals
`current_setting('app.tenant', true)`, and grant SELECT to `tenant_app`. Then, inside a transaction, set the tenant to
`globex` (transaction-local), switch to `tenant_app` with `SET LOCAL ROLE`, and select `id, tenant` ordered by id.

```sql exercise id=rls
RESET ROLE;
-- TODO: ENABLE ROW LEVEL SECURITY, CREATE POLICY by_tenant ..., GRANT SELECT ... TO tenant_app
BEGIN;
SELECT set_config('app.tenant', 'globex', true);
SET LOCAL ROLE tenant_app;
SELECT id, tenant FROM invoices ORDER BY id;
COMMIT;
```

```text expect id=rls
OK
OK
OK
OK
OK
OK
OK
OK
set_config
globex
id	tenant
3	globex
```

```sql solution id=rls
RESET ROLE;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS by_tenant ON invoices;
CREATE POLICY by_tenant ON invoices USING (tenant = current_setting('app.tenant', true));
GRANT SELECT ON invoices TO tenant_app;
BEGIN;
SELECT set_config('app.tenant', 'globex', true);
SET LOCAL ROLE tenant_app;
SELECT id, tenant FROM invoices ORDER BY id;
COMMIT;
```

## Exercise: owners bypass RLS unless forced

Table owners bypass RLS unless it is forced. Enable RLS on `invoices`, then make it apply to the owner too, and
return the two flags `pg_class` records: `relrowsecurity` and `relforcerowsecurity`. (In this sandbox you are a
superuser, and superusers bypass RLS even when it is forced, which is why we read the catalog instead of counting rows.)

```sql exercise id=force-rls
RESET ROLE;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
-- TODO: force RLS for the owner too
SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'invoices';
```

```text expect id=force-rls
OK
OK
OK
relrowsecurity	relforcerowsecurity
true	true
```

```sql solution id=force-rls
RESET ROLE;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'invoices';
```

## Interview check

- **How do you give an application least privilege?**
  > A NOLOGIN owner role owns the schema and runs migrations; the app logs in as a role that is a member of a read/write
  > group with only DML on its tables (no DDL, no ownership, no superuser); reporting uses a read-only group with
  > statement_timeout; default privileges FOR ROLE owner make new tables follow automatically.
- **USING vs WITH CHECK in an RLS policy?**
  > USING filters which existing rows a command can see or target; WITH CHECK validates rows being inserted or the new
  > version of updated rows. Without WITH CHECK, USING is reused for writes.
- **Who bypasses RLS?**
  > Superusers and roles with BYPASSRLS always; the table owner unless FORCE ROW LEVEL SECURITY is set. Views bypass RLS
  > for the caller unless security_invoker is on. So the app must never connect as the owner.
- **What is pg_hba.conf and how is it evaluated?**
  > The host-based authentication file: rules of connection type, database, user, client address and method. The first
  > matching line wins, no match rejects. Use hostssl plus scram-sha-256 or cert, never trust outside local dev, and reload
  > after changes.
- **Why did a new table not get the grants you set with GRANT ... ON ALL TABLES?**
  > That GRANT only covers existing tables. Use ALTER DEFAULT PRIVILEGES, and make sure it is FOR ROLE the role that
  > actually creates the tables (the migration user).
