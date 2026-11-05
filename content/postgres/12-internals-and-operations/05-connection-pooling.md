---
title: Connection pooling and PgBouncer
description: Why connections are expensive, PgBouncer session vs transaction vs statement pooling, what breaks in transaction mode, and how to size pools.
minutes: 12
objectives:
  - Explain why many direct connections hurt Postgres
  - Compare PgBouncer session, transaction and statement pool modes
  - List the session features that break under transaction pooling and their workarounds
  - Size max_connections and pools from cores and workload
---

## Explain it like I'm 10

Each Postgres connection is a whole separate program using memory, so thousands of connections hurt. A pooler like PgBouncer keeps a small number of real connections and shares them between many app clients.

Think of a theme park with 10 rollercoaster seats and 500 visitors. Visitors do not each get a private seat all day; they queue and share seats ride by ride. Transaction pooling hands out a seat for one ride only, so anything you leave on the seat may be found by the next rider, and will not be there for your next ride.

Tiny example: 200 app workers share 20 database connections. In transaction mode, a session setting like "my tenant is 7" can leak to the next user unless you set it inside the transaction with SET LOCAL.

**Words to know**
- **Connection**: an open line between an app and the database.
- **Pooler**: a middleman that reuses a few connections for many clients.
- **PgBouncer**: a popular lightweight Postgres pooler.
- **Session / transaction / statement pooling**: lend a connection for a whole client session, one transaction, or one statement.
- **Session state**: settings, prepared statements or locks tied to one connection.
- **Advisory lock**: an app-defined lock; use the transaction-scoped kind with pooling.
- **SET LOCAL**: a setting that lasts only until the transaction ends.

## Why pool at all?

```sql setup
CREATE TABLE jobs (id int PRIMARY KEY, status text NOT NULL DEFAULT 'queued');
INSERT INTO jobs SELECT g, 'queued' FROM generate_series(1, 5) AS g;
```

Every connection is a forked backend process: fork plus authentication costs milliseconds, each process holds
several MB plus catalog caches, and every snapshot scans the array of all backends. Throughput peaks at a small
multiple of CPU cores **active** connections; beyond that you only add contention. Meanwhile, modern apps open
far more connections than that: 50 pods x a Hikari pool of 20 = 1000 connections, mostly idle.

A pooler (PgBouncer, Pgpool-II, PgCat, Odyssey, RDS Proxy) accepts thousands of cheap client connections and
multiplexes them onto a few dozen server connections.

```text
app pods (1000 client conns) --> PgBouncer (pool_size = 40 per db/user) --> Postgres (max_connections = 100)
```

## Pool modes

| Mode | Server connection is returned to the pool | Use for |
|---|---|---|
| **session** | when the client disconnects | legacy apps that need session state; little multiplexing gain |
| **transaction** | at COMMIT/ROLLBACK | the standard choice for web apps |
| **statement** | after every statement (multi-statement transactions forbidden) | rare; autocommit-only workloads |

## What breaks in transaction mode

Two consecutive transactions from the same client may run on **different** server backends, so anything that
lives in the **session** leaks to other clients or disappears:

| Feature | Problem | Workaround |
|---|---|---|
| `SET` (search_path, timezone, work_mem, app.tenant_id for RLS) | stays on the backend, next client inherits it | `SET LOCAL` inside the transaction, or `set_config(..., true)`; connection-level defaults via `ALTER ROLE ... SET` |
| Protocol-level **prepared statements** | prepared on backend A, executed on B: `prepared statement "S_1" does not exist` | PgBouncer **1.21+** `max_prepared_statements`; or disable server-side prepares (JDBC `prepareThreshold=0`, `?pgbouncer=true` in Prisma) |
| Session **advisory locks** `pg_advisory_lock` | lock is held by a backend you no longer own | `pg_advisory_xact_lock` (released at commit) |
| `LISTEN` / `NOTIFY` listeners | the notification goes to whichever backend listened | dedicated session-mode pool or direct connection for listeners |
| Temp tables, `WITH HOLD` cursors | gone or visible to the wrong client | create and drop within one transaction |
| `pg_backend_pid()`, session variables | meaningless across transactions | do not rely on them |

The difference between session and transaction scope is easy to see:

```sql run
SET application_name = 'leaks_to_next_client';        -- session scope: bad behind a txn pooler
BEGIN;
SET LOCAL statement_timeout = '2s';                    -- transaction scope: safe
SELECT current_setting('statement_timeout') AS inside_txn;
COMMIT;
SELECT current_setting('statement_timeout') AS after_commit, current_setting('application_name') AS app_name;
RESET application_name;
```

Session state a pooler would have to reset (`server_reset_query = DISCARD ALL` in session mode):

```sql run
DEALLOCATE ALL;
PREPARE next_job AS SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1;
SELECT name FROM pg_prepared_statements ORDER BY name;
SELECT pg_advisory_lock(42);
SELECT locktype, objid, mode FROM pg_locks WHERE locktype = 'advisory';
SELECT pg_advisory_unlock(42);
DISCARD ALL;   -- drops prepared statements, temp tables, session settings, advisory locks
SELECT count(*) AS prepared_after_discard FROM pg_prepared_statements;
```

## Sizing

* Start with **server connections ~ 2-4 x CPU cores** for OLTP (more if queries wait on I/O), measure, adjust.
  Little's law: needed connections ~ throughput x average transaction time (1000 tx/s x 20 ms = 20).
* `max_connections` = sum of all pools + admin/replication/monitoring headroom (`superuser_reserved_connections`).
* Keep app-side pools small too; total client pool size times pod count must fit PgBouncer's `max_client_conn`.
* Long transactions defeat pooling: a transaction holds a server connection for its full duration, including
  idle time between statements. Set `idle_in_transaction_session_timeout`.
* Watch PgBouncer `SHOW POOLS;`: `cl_waiting > 0` means clients queue for a server connection.

```text
# pgbouncer.ini (sample)
[databases]
shop = host=10.0.0.5 port=5432 dbname=shop
[pgbouncer]
pool_mode = transaction
max_client_conn = 5000
default_pool_size = 40
reserve_pool_size = 10
max_prepared_statements = 200
server_idle_timeout = 600
```

## Exercise: transaction-safe advisory lock

Behind a transaction pooler, take advisory lock key `7` so that it is **released automatically at commit**.
Inside the transaction, return `locktype, objid` of the advisory lock; after COMMIT return the advisory lock count.

```sql exercise id=xact-lock
BEGIN;
-- TODO: take a transaction-scoped advisory lock on 7
SELECT locktype, objid FROM pg_locks WHERE locktype = 'advisory' ORDER BY objid;
COMMIT;
SELECT count(*) AS advisory_locks FROM pg_locks WHERE locktype = 'advisory';
```

```text expect id=xact-lock
OK
OK
pg_advisory_xact_lock
locktype	objid
advisory	7
advisory_locks
0
```

```sql solution id=xact-lock
BEGIN;
SELECT pg_advisory_xact_lock(7);
SELECT locktype, objid FROM pg_locks WHERE locktype = 'advisory' ORDER BY objid;
COMMIT;
SELECT count(*) AS advisory_locks FROM pg_locks WHERE locktype = 'advisory';
```

## Exercise: tenant id that does not leak

Inside a transaction, set `app.tenant_id` to `'acme'` with `set_config` so it is **local to the transaction**,
read it back as `inside`, commit, and read it again as `after` (it must be empty).

```sql exercise id=tenant-local
BEGIN;
-- TODO: SELECT set_config('app.tenant_id', 'acme', true);
SELECT current_setting('app.tenant_id', true) AS inside;
COMMIT;
SELECT coalesce(current_setting('app.tenant_id', true), '') AS after;
```

```text expect id=tenant-local
OK
OK
set_config
acme
inside
acme
after

```

```sql solution id=tenant-local
BEGIN;
SELECT set_config('app.tenant_id', 'acme', true);
SELECT current_setting('app.tenant_id', true) AS inside;
COMMIT;
SELECT coalesce(current_setting('app.tenant_id', true), '') AS after;
```

## Interview check

- **Why put PgBouncer in front of Postgres if the app already has HikariCP?**
  > App pools are per instance; with many pods the total connection count explodes. PgBouncer multiplexes thousands of
  > client connections onto a small, fixed number of server backends, which is where Postgres performs best.
- **Session vs transaction pooling?**
  > Session mode pins a server connection for the client's whole session (safe, little gain). Transaction mode
  > returns it at commit, giving high multiplexing but breaking session state.
- **What breaks under transaction pooling?**
  > SET without LOCAL, protocol prepared statements (unless PgBouncer 1.21+ max_prepared_statements), session advisory
  > locks, LISTEN, temp tables and WITH HOLD cursors. Use SET LOCAL/set_config(..., true), xact advisory locks, and a
  > separate session pool for listeners.
- **How do you size the pool?**
  > From CPU cores and transaction latency, not from the number of app threads: roughly 2-4x cores of server connections,
  > validated by load tests and by watching cl_waiting and CPU. Keep transactions short so connections turn over.
- **RLS with a tenant id in a pooled environment: how do you set the tenant safely?**
  > At the start of every transaction `SELECT set_config('app.tenant_id', $1, true)` (transaction-local). A plain SET
  > would leak the previous tenant to the next client served by that backend.
