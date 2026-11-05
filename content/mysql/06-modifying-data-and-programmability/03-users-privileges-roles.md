---
title: Users, privileges and roles
description: CREATE USER and the user@host identity, GRANT/REVOKE at each privilege level, 8.0 roles, authentication plugins and least-privilege accounts for applications.
minutes: 13
objectives:
  - Create accounts and explain why an account is user@host
  - Grant and revoke privileges at global, database, table and column level
  - Use 8.0 roles with SET DEFAULT ROLE and explain caching_sha2_password
---

## Explain it like I'm 10

A database needs to control who may do what. In MySQL, an account is a user name plus where they connect from. You grant privileges at different levels: everything, one database, one table, or one column, and can take them away. Roles are named bundles of privileges. Apps should get only the permissions they need.

Think of keys in a school. The caretaker has a master key, a teacher has keys to their classroom, and a pupil can only open their own locker. A role is a key ring labelled "teacher".

Example: 'app'@'10.0.%' may only SELECT, INSERT and UPDATE on shop.*. 'app'@'localhost' is a different account. The app user cannot DROP tables.

**Words to know**
- **Account (user@host)**: a user name combined with an allowed host.
- **Privilege**: permission for an action, like SELECT or DROP.
- **GRANT / REVOKE**: give / remove privileges.
- **Privilege level**: global, database, table or column.
- **Role**: a named set of privileges assigned to accounts.
- **Authentication plugin**: how passwords are checked, like caching_sha2_password.
- **Least privilege**: giving only the minimum access needed.

## Accounts are `user@host`

A MySQL account is the pair **user name + client host**. `'app'@'10.0.%'` and `'app'@'localhost'` are
two different accounts with separate passwords and privileges. When a client connects, MySQL picks
the **most specific** matching host first, which is why a stray anonymous `''@'localhost'` account
used to shadow `'app'@'%'` on old installs.

```sql
CREATE USER 'app'@'10.0.%' IDENTIFIED BY 's3cret-from-vault'
  PASSWORD EXPIRE INTERVAL 90 DAY
  FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1;
ALTER USER 'app'@'10.0.%' IDENTIFIED BY 'rotated';
RENAME USER 'app'@'10.0.%' TO 'orders_app'@'10.0.%';
DROP USER 'orders_app'@'10.0.%';
SELECT user, host, plugin FROM mysql.user;      -- who exists, which auth plugin
```

> **MySQL dialect note.** None of this exists in SQLite, which has no users. Since 8.0, `GRANT`
> no longer creates an account implicitly: run `CREATE USER` first, then `GRANT`.

## GRANT and REVOKE at four levels

```sql
GRANT SELECT, INSERT, UPDATE ON shop.* TO 'orders_app'@'10.0.%';       -- database level
GRANT SELECT ON shop.products TO 'reporting'@'%';                       -- table level
GRANT SELECT (id, email) ON shop.customers TO 'support'@'%';            -- column level
GRANT PROCESS, REPLICATION CLIENT ON *.* TO 'monitor'@'10.0.5.%';       -- global level
GRANT EXECUTE ON PROCEDURE shop.refund TO 'support'@'%';                 -- routine level
REVOKE INSERT ON shop.* FROM 'orders_app'@'10.0.%';
SHOW GRANTS FOR 'orders_app'@'10.0.%';
```

Privileges are additive: an account can do something if **any** level grants it. A database-level
`SELECT` is not removed by revoking a table-level `SELECT`, which surprises people.
`WITH GRANT OPTION` lets the grantee pass privileges on; give it to nobody but DBAs.

## Roles (8.0)

A role is a named bundle of privileges. Grant privileges to roles, roles to users.

```sql
CREATE ROLE 'app_read', 'app_write';
GRANT SELECT ON shop.* TO 'app_read';
GRANT INSERT, UPDATE, DELETE ON shop.* TO 'app_write';
GRANT 'app_read', 'app_write' TO 'orders_app'@'10.0.%';
SET DEFAULT ROLE ALL TO 'orders_app'@'10.0.%';   -- otherwise roles are inactive at login!
SET ROLE 'app_read';                              -- switch inside a session
SELECT CURRENT_ROLE();
```

The classic trap: you grant a role, the user logs in and gets "access denied", because granted roles
are **not active** until `SET DEFAULT ROLE` (or `activate_all_roles_on_login=ON`).

## Authentication plugins

| Plugin | Notes |
|---|---|
| `caching_sha2_password` | default since 8.0; SHA-256 based, needs TLS or RSA key exchange on first login, then cached |
| `mysql_native_password` | old SHA-1 scheme; deprecated in 8.0.34, disabled by default in 8.4, removed in 9.0 |
| `auth_socket` / LDAP / Kerberos | OS or directory identity (some are Enterprise) |

Old drivers that only speak `mysql_native_password` fail with "authentication plugin
caching_sha2_password cannot be loaded": upgrade the driver rather than downgrading the account.

## Least privilege for applications

* One account per service, scoped to its schema and host range; no app uses `root` or `ALL ON *.*`.
* Migrations run under a separate account with DDL rights; the runtime account has only DML.
* No `SUPER`, `FILE` (reads server files via `LOAD DATA INFILE`) or `PROCESS` for apps.
* Require TLS (`REQUIRE SSL`), store secrets in a vault and rotate them; 8.0.14+ supports dual
  passwords (`RETAIN CURRENT PASSWORD`) so rotation needs no downtime.

## Modelling effective privileges

The server answers "can this account do X?" by combining direct grants with active roles. The
tables below model that so you can query it.

```sql setup
CREATE TABLE accounts (account VARCHAR(40) PRIMARY KEY);
INSERT INTO accounts VALUES ('orders_app'), ('reporting'), ('support');
CREATE TABLE role_grants (account VARCHAR(40), role_name VARCHAR(40), is_default INTEGER);
INSERT INTO role_grants VALUES
  ('orders_app', 'app_read', 1), ('orders_app', 'app_write', 1),
  ('reporting', 'app_read', 1), ('support', 'app_write', 0);
CREATE TABLE grants (grantee VARCHAR(40), obj VARCHAR(40), priv VARCHAR(20));
INSERT INTO grants VALUES
  ('app_read', 'shop.*', 'SELECT'),
  ('app_write', 'shop.*', 'INSERT'), ('app_write', 'shop.*', 'UPDATE'), ('app_write', 'shop.*', 'DELETE'),
  ('support', 'shop.customers', 'SELECT'),
  ('reporting', 'shop.orders', 'SELECT');
```

Direct grants plus grants through **default (active)** roles:

```sql run
SELECT a.account, g.obj, g.priv, 'direct' AS via
FROM accounts a JOIN grants g ON g.grantee = a.account
UNION ALL
SELECT rg.account, g.obj, g.priv, rg.role_name
FROM role_grants rg JOIN grants g ON g.grantee = rg.role_name
WHERE rg.is_default = 1
ORDER BY account, obj, priv;
```

## Exercise: who can delete orders?

List the accounts that can `DELETE` on `shop.*` **at login** (direct grant or a default role).
Return one column `account`, distinct, ordered. `support` has the role but it is not a default role,
so it must not appear.

```sql exercise id=can-delete
-- TODO: combine direct grants and default-role grants
SELECT account FROM accounts WHERE 1 = 0 ORDER BY account;
```

```text expect id=can-delete
account
orders_app
```

```sql solution id=can-delete
SELECT DISTINCT account FROM (
  SELECT g.grantee AS account FROM grants g
  JOIN accounts a ON a.account = g.grantee
  WHERE g.obj = 'shop.*' AND g.priv = 'DELETE'
  UNION
  SELECT rg.account FROM role_grants rg
  JOIN grants g ON g.grantee = rg.role_name
  WHERE rg.is_default = 1 AND g.obj = 'shop.*' AND g.priv = 'DELETE'
) x
ORDER BY account;
```

## Interview check

- **Why is a MySQL account `user@host` and what goes wrong?**
  > Identity includes the client host, so `'app'@'%'` and `'app'@'localhost'` are separate accounts. The most specific host matches first, so an unexpected localhost or anonymous account can shadow the one you meant, giving "access denied" with the right password.
- **You granted a role and the user still gets access denied. Why?**
  > Granted roles are inactive until activated. Run `SET DEFAULT ROLE ... TO user` or enable `activate_all_roles_on_login`; inside a session use `SET ROLE`.
- **caching_sha2_password vs mysql_native_password?**
  > caching_sha2_password (8.0 default) uses salted SHA-256 and needs TLS or RSA for the first exchange, then a server-side cache. mysql_native_password is SHA-1 based, deprecated, off by default in 8.4 and removed in 9.0. Old drivers need upgrading.
- **How do you design accounts for a microservice?**
  > One account per service, host-restricted, DML only on its own schema, granted through roles; a separate migration account with DDL; TLS required; secrets from a vault rotated with dual passwords.
- **Does REVOKE on a table remove a database-level grant?**
  > No. Privileges at each level are separate and additive; you must revoke at the level where it was granted. Check with `SHOW GRANTS`.
