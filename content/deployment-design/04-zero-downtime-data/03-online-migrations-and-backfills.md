---
title: Online migrations and backfills
description: Locks, batches, lock_timeout, concurrent indexes, and the tools for large tables.
minutes: 13
objectives:
  - Identify DDL that takes dangerous locks
  - Plan a throttled backfill
  - Choose between tools for large-table change
---

## Explain it like I'm 10

An online migration changes a database while it is still serving users. The biggest danger is locks: some changes briefly freeze a table, and on a busy table even a short freeze can pile up thousands of waiting requests.

Think of repainting a school corridor during the day. If you block the whole corridor, every class jams up. Instead, you paint small sections at a time, and you give up and try later if a crowd appears, rather than holding everyone back.

Tiny example: adding an index normally blocks writes; "CREATE INDEX CONCURRENTLY" builds it without blocking. Setting lock_timeout to 2 seconds means a schema change gives up rather than queueing behind a long query. Copying 50 million rows is done in batches of 5,000 with short pauses. A NOT NULL rule is added at the end, after the data is already filled.

Words to know:
- **Online migration**: changing the schema without stopping the app.
- **Lock**: a hold on a table that makes others wait.
- **lock_timeout**: how long a statement waits for a lock before failing.
- **Concurrent index**: an index built without blocking writes.
- **Backfill**: filling a new column for existing rows.
- **Batch**: a small chunk of rows processed at once.
- **Online schema tools**: tools like gh-ost or pg-osc for big tables.

## Locks are the real danger

Even a quick `ALTER TABLE` needs a strong lock in PostgreSQL. If a long query holds the table, the ALTER **queues**, and every later query queues behind it. A one-millisecond DDL causes an outage. So always set a short `lock_timeout` and retry.

```sql
SET lock_timeout = '2s';
ALTER TABLE orders ADD COLUMN note text;

CREATE INDEX CONCURRENTLY idx_orders_user ON orders(user_id);  -- cannot run inside a transaction

ALTER TABLE orders ADD CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT fk_user;  -- weaker lock, scans without blocking writes
```

PostgreSQL 11+ adds a column with a constant default without a rewrite. MySQL has `ALGORITHM=INSTANT` for many operations, and large changes usually use **gh-ost** or **pt-online-schema-change**, which build a shadow table and swap it.

## Enforcing NOT NULL late

`SET NOT NULL` normally scans the whole table under `ACCESS EXCLUSIVE`. Since PostgreSQL 12 the scan is skipped if a validated CHECK constraint already proves it:

```sql
ALTER TABLE users ADD CONSTRAINT full_name_nn CHECK (full_name IS NOT NULL) NOT VALID;
ALTER TABLE users VALIDATE CONSTRAINT full_name_nn;      -- scans, writes continue
ALTER TABLE users ALTER COLUMN full_name SET NOT NULL;   -- brief lock, no scan
ALTER TABLE users DROP CONSTRAINT full_name_nn;
```

## Backfills

Batch by primary key, sleep between batches, watch replica lag, make it resumable and idempotent, and run it as a job separate from app startup. Never run migrations inside every pod's startup: they race, and they lengthen startup past the probe limits. Use a pre-deploy job.

```js run
const batches = (rows, size) => Math.ceil(rows / size);
console.log(batches(1_000_000, 5000), "batches");
```

## Exercise: backfill duration

```js exercise id=backfill
// Seconds to backfill: batches * (batchMs + pauseMs) / 1000. Partial batch counts as one.
function seconds(rows, size, batchMs, pauseMs) {
  return 0; // TODO
}
console.log(seconds(1000000, 5000, 100, 100));
console.log(seconds(1001, 500, 200, 800));
```

```text expect id=backfill
40
3
```

```js solution id=backfill
function seconds(rows, size, batchMs, pauseMs) {
  return Math.ceil(rows / size) * (batchMs + pauseMs) / 1000;
}
console.log(seconds(1000000, 5000, 100, 100));
console.log(seconds(1001, 500, 200, 800));
```

## Exercise: lint a migration

```js exercise id=lint
// Return a sorted, comma-joined list of rule names, or "ok":
// "needs-concurrently": CREATE INDEX without CONCURRENTLY
// "rename": contains RENAME COLUMN
// "drop": contains DROP COLUMN
function lint(sql) {
  return "ok"; // TODO
}
console.log(lint("CREATE INDEX i ON t(a)"));
console.log(lint("CREATE INDEX CONCURRENTLY i ON t(a)"));
console.log(lint("ALTER TABLE t RENAME COLUMN a TO b; ALTER TABLE t DROP COLUMN c"));
```

```text expect id=lint
needs-concurrently
ok
drop,rename
```

```js solution id=lint
function lint(sql) {
  const s = sql.toUpperCase(), r = [];
  if (s.includes("CREATE INDEX") && !s.includes("CONCURRENTLY")) r.push("needs-concurrently");
  if (s.includes("RENAME COLUMN")) r.push("rename");
  if (s.includes("DROP COLUMN")) r.push("drop");
  return r.length ? r.sort().join(",") : "ok";
}
console.log(lint("CREATE INDEX i ON t(a)"));
console.log(lint("CREATE INDEX CONCURRENTLY i ON t(a)"));
console.log(lint("ALTER TABLE t RENAME COLUMN a TO b; ALTER TABLE t DROP COLUMN c"));
```

## Interview check

**Q: How can a fast ALTER cause an outage?**
> It waits for its strong lock behind a long transaction, and all new queries queue behind it. Use `lock_timeout` with retries.

**Q: Where do migrations run in a Kubernetes rollout?**
> In a pre-deploy job or Helm hook or Argo sync wave, not an init container in every replica. Only one runner, with a migration lock.

**Q: How do you backfill a billion rows?**
> Small key-range batches, throttled on replica lag and load, with checkpoints so it can resume, and idempotent updates.

**Q: How does gh-ost work?**
> It creates a ghost table, copies rows, applies ongoing changes from the binlog, then atomically swaps tables. No triggers are needed, unlike pt-osc.

**Q: Why is CREATE INDEX CONCURRENTLY not always safe?**
> It can fail and leave an invalid index that needs dropping, it takes longer, and it cannot run in a transaction block, which trips up migration tools.
