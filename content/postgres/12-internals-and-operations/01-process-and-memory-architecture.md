---
title: Process and memory architecture, and config tuning
description: Postmaster, one backend per connection, background workers, shared_buffers vs work_mem, and the settings a senior engineer is expected to tune.
minutes: 15
objectives:
  - Draw the Postgres process model and say what each background process does
  - Separate shared memory (shared_buffers, WAL buffers) from per-backend memory (work_mem)
  - Read pg_settings and know which settings need a restart, a reload or just SET
  - Size shared_buffers, effective_cache_size, work_mem and max_connections sensibly
---

## Explain it like I'm 10

Postgres is a team of programs working together. One main program listens for new connections and starts a helper for each one. Some memory is shared by everyone, and some belongs to each helper. Settings tune how much each gets.

Think of a restaurant. The host at the door (postmaster) greets each guest and assigns them their own waiter (backend). The kitchen pantry is shared by all waiters (shared_buffers). Each waiter also has a small tray for their own table (work_mem). Hire too many waiters and the restaurant gets crowded.

Tiny example: 100 connections each using 4 MB of work_mem for a sort could use 400 MB, or more, since one query can use several sorts at once.

**Words to know**
- **Postmaster**: the main Postgres process that starts the others.
- **Backend**: the process serving one client connection.
- **Background workers**: helpers like the WAL writer, checkpointer and autovacuum.
- **shared_buffers**: shared memory that caches table data.
- **work_mem**: memory each sort or hash step may use before spilling to disk.
- **pg_settings**: a view listing every setting.
- **context**: tells whether a setting needs a restart, a reload, or can change per session.

## The process model

```sql setup
CREATE TABLE orders (id int PRIMARY KEY, total numeric NOT NULL);
INSERT INTO orders SELECT g, g * 1.5 FROM generate_series(1, 1000) AS g;
```

Postgres is **multi-process, not multi-threaded**. One supervisor forks everything else:

```text
                    postmaster (listens on 5432, forks, restarts crashed children)
                         |
   +---------------------+------------------------------------------------+
   |  one backend process per client connection   |  background processes  |
   |  (parses, plans, executes your SQL)          |                        |
   |  backend  backend  backend ...               |  checkpointer          |
   |                                              |  background writer     |
   |                                              |  walwriter             |
   |                                              |  autovacuum launcher -> autovacuum workers
   |                                              |  stats / logger / archiver
   |                                              |  walsender (per replica), walreceiver (on standby)
   +----------------------------------------------+------------------------+
                               |  all attach to
                 SHARED MEMORY: shared_buffers (page cache), WAL buffers, lock table,
                                proc array (snapshots), CLOG (commit status)
```

| Process | Job |
|---|---|
| **postmaster** | Accepts connections, authenticates via `pg_hba.conf`, forks a backend; if any child crashes it resets shared memory and restarts all of them |
| **backend** | Runs one session's queries. Private memory: `work_mem` per sort/hash node, `temp_buffers`, catalog caches |
| **checkpointer** | Periodically flushes all dirty buffers to the data files and writes a checkpoint record, so crash recovery only replays WAL from there |
| **background writer** | Trickles dirty buffers out ahead of time so backends rarely have to write a page themselves to free a buffer |
| **walwriter** | Flushes WAL buffers to `pg_wal/` (commits also flush their own WAL) |
| **autovacuum launcher/workers** | Vacuum and analyze tables whose dead-tuple or change counters crossed thresholds |
| **walsender / walreceiver** | Stream WAL to and from replicas |
| **archiver** | Copies finished WAL segments to an archive (for PITR) |

**Consequences interviewers probe:**

* A connection is a **process** (a few MB of RAM plus fork cost), so thousands of connections hurt: use a pooler.
* There is no thread to "kill": `pg_cancel_backend(pid)` cancels the current query, `pg_terminate_backend(pid)` ends the process.
* PGlite, the engine in this page, is the same Postgres code compiled to WebAssembly in **single-user mode**:
  one backend, no postmaster, no background workers. That is why replication and pooling are taught statically here.

```sql run
SELECT backend_type, state FROM pg_stat_activity ORDER BY backend_type;
```

On a real server the same query returns something like (sample output):

```text
backend_type                 | state
-----------------------------+--------
autovacuum launcher          |
background writer            |
checkpointer                 |
client backend               | active
client backend               | idle
client backend               | idle in transaction
logical replication launcher |
walsender                    | active
walwriter                    |
```

## Shared vs per-backend memory

* **`shared_buffers`**: Postgres's own page cache (8 kB pages), shared by every backend. Default 128 MB.
  Typical starting point: **~25% of RAM** on a dedicated box. Beyond ~40% returns diminish because Postgres
  also relies on the **OS page cache** (data is effectively cached twice: "double buffering").
* **`effective_cache_size`**: allocates nothing. It is a planner hint for "how much of the data is probably cached
  (shared_buffers + OS cache)". Set ~50-75% of RAM; too low makes the planner avoid index scans.
* **`work_mem`**: memory for **each** sort, hash join or hash aggregate node, **per backend**, and parallel workers
  each get their own. A query with 4 sort/hash nodes on 200 connections can use 800 x work_mem. Default 4 MB.
  When exceeded, the node **spills to temp files** (`Sort Method: external merge Disk:` in EXPLAIN ANALYZE).
  Keep the global value modest; raise it per session or per role for reporting: `SET work_mem = '256MB'`.
* **`maintenance_work_mem`**: for VACUUM, CREATE INDEX, ALTER TABLE ADD FOREIGN KEY. 256 MB to 1 GB+ is common.
  `autovacuum_work_mem` can override it for autovacuum workers.
* **Huge pages** (`huge_pages = try`): with a large shared_buffers, 2 MB pages shrink page tables and TLB misses.

**Rule of thumb budget:** `shared_buffers + max_connections x (work_mem x nodes) + maintenance_work_mem x workers`
must fit in RAM with room for the OS cache. That is the real reason `max_connections` (default 100) stays low.

## Reading settings: pg_settings and context

`context` tells you **how** a change takes effect:

| context | Change takes effect |
|---|---|
| `postmaster` | only after a **restart** (shared_buffers, max_connections, wal_level) |
| `sighup` | after `SELECT pg_reload_conf()` or `pg_ctl reload` (autovacuum settings, max_wal_size) |
| `superuser` | per session, but only a superuser may `SET` it (log_min_duration_statement) |
| `user` | any session can `SET` it (work_mem, statement_timeout, random_page_cost) |

```sql run
SELECT name, setting, unit, context
FROM pg_settings
WHERE name IN ('shared_buffers', 'work_mem', 'max_connections', 'effective_cache_size', 'maintenance_work_mem')
ORDER BY name;
```

`shared_buffers` shows `16384` with unit `8kB`: 16384 x 8 kB = 128 MB. `current_setting()` or `SHOW` give the
human form. Settings come from, lowest to highest priority: built-in default, `postgresql.conf`,
`postgresql.auto.conf` (written by `ALTER SYSTEM`), `ALTER DATABASE/ROLE ... SET`, then `SET` in the session.

```sql run
SHOW work_mem;
SET work_mem = '64MB';          -- this session only
SHOW work_mem;
BEGIN;
SET LOCAL work_mem = '1GB';     -- this transaction only
SHOW work_mem;
COMMIT;
SHOW work_mem;
RESET work_mem;
```

## The settings checklist (static)

| Setting | Default | Senior-level starting point (dedicated 64 GB box) |
|---|---|---|
| `shared_buffers` | 128MB | 16GB (25%), restart required |
| `effective_cache_size` | 4GB | 48GB |
| `work_mem` | 4MB | 16-64MB globally, more per reporting role |
| `maintenance_work_mem` | 64MB | 1-2GB |
| `max_connections` | 100 | 100-300 behind PgBouncer, not thousands |
| `max_wal_size` | 1GB | 8-32GB so checkpoints are time-driven, not WAL-driven |
| `checkpoint_timeout` | 5min | 15min |
| `checkpoint_completion_target` | 0.9 | 0.9 (spread checkpoint I/O) |
| `random_page_cost` | 4.0 | 1.1 on SSD/NVMe |
| `effective_io_concurrency` | 1 (16 in PG18) | 200 on SSD |
| `max_parallel_workers_per_gather` | 2 | 2-4 for OLTP, more for analytics |
| `jit` | on | often **off** for OLTP: JIT compile time can exceed the query time |

Tools like PGTune give a first draft; then measure with `pg_stat_statements`, `pg_stat_bgwriter`/`pg_stat_checkpointer`
and temp-file logging (`log_temp_files = 0`).

## Exercise: which settings need a restart?

From `pg_settings`, list the names of these settings that need a **postmaster restart**:
`shared_buffers`, `work_mem`, `max_connections`, `wal_level`, `max_wal_size`. Column `name`, sorted.

```sql exercise id=restart-settings
SELECT name, context FROM pg_settings
WHERE name IN ('shared_buffers', 'work_mem', 'max_connections', 'wal_level', 'max_wal_size')
ORDER BY name;
-- TODO: keep only the ones whose context is 'postmaster', and return just name
```

```text expect id=restart-settings
name
max_connections
shared_buffers
wal_level
```

```sql solution id=restart-settings
SELECT name FROM pg_settings
WHERE name IN ('shared_buffers', 'work_mem', 'max_connections', 'wal_level', 'max_wal_size')
  AND context = 'postmaster'
ORDER BY name;
```

## Exercise: shared_buffers in megabytes

`pg_settings.setting` for `shared_buffers` is a count of 8 kB blocks. Return it in MB as an integer column `mb`.

```sql exercise id=sb-mb
SELECT setting, unit FROM pg_settings WHERE name = 'shared_buffers';
-- TODO: setting::int * 8 / 1024 AS mb
```

```text expect id=sb-mb
mb
128
```

```sql solution id=sb-mb
SELECT setting::int * 8 / 1024 AS mb FROM pg_settings WHERE name = 'shared_buffers';
```

## Interview check

- **Is Postgres multi-threaded? What happens when a client connects?**
  > No, it is multi-process. The postmaster accepts the TCP connection, checks `pg_hba.conf`, and forks a dedicated
  > backend process that lives for the whole session. Background processes (checkpointer, bgwriter, walwriter,
  > autovacuum, walsender) share state through shared memory. One crashed backend makes the postmaster reset all of them.
- **How would you size shared_buffers, and why not give it 80% of RAM?**
  > Start around 25% of RAM. Postgres reads through the OS page cache too, so huge shared_buffers double-caches data,
  > starves the OS cache and makes checkpoints write more dirty data at once. Tell the planner about the OS cache with
  > `effective_cache_size` instead.
- **A reporting query OOM-killed the server. Which setting is the usual culprit?**
  > `work_mem`: it is per sort/hash node, per backend, per parallel worker, so a large global value multiplied by many
  > connections and nodes exceeds RAM. Keep it modest globally and raise it per role or session for heavy queries; check
  > `hash_mem_multiplier` too.
- **Why keep max_connections low if you have lots of RAM?**
  > Each connection is a process with its own memory and snapshot work; many active backends cause context switching,
  > lock contention on the proc array and work_mem risk. Throughput peaks around a small multiple of CPU cores, so you put
  > PgBouncer in front and keep a few hundred server connections at most.
- **Which settings need a restart and how do you check?**
  > `pg_settings.context = 'postmaster'`: shared_buffers, max_connections, wal_level, max_wal_senders, shared_preload_libraries.
  > `sighup` ones need `pg_reload_conf()`; `pending_restart = true` in pg_settings flags edited but not yet active values.
