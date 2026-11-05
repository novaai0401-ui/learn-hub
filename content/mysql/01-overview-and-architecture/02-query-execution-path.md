---
title: How a query flows through the server
description: Connection layer, parser, optimizer, executor and the storage-engine API.
minutes: 10
objectives:
  - Trace a SELECT from the client socket to InnoDB pages
  - Explain the pluggable storage-engine boundary
  - Know what the optimizer decides and what it cannot change
---

## Explain it like I'm 10

When MySQL receives a query, it passes through stages. It accepts the connection, reads and checks the SQL, plans the fastest way to answer it, carries out that plan, and asks the storage engine to fetch or save the actual rows. Some slow queries cannot be rescued by the planner because of how they are written.

Think of a restaurant order. The host seats you (connection), the waiter checks your order makes sense (parser), the head chef decides the best order to cook things (optimiser), the cooks follow the plan (executor), and the pantry hands over ingredients (storage engine).

Example: SELECT * FROM orders WHERE customer_id = 7. The optimiser chooses an index on customer_id instead of reading every row. Wrapping the column in a function can stop it using that index.

**Words to know**
- **Parser**: checks SQL syntax and builds a structure from it.
- **Optimiser**: chooses the execution plan.
- **Execution plan**: the steps chosen to run a query.
- **Executor**: runs the plan.
- **Storage engine**: the component that stores and retrieves rows, usually InnoDB.
- **Prepared statement**: a query parsed once and run many times with different values.

## The layered architecture

```
client --> connection handling (thread per connection, auth, thread cache)
             |
             v
          parser --> preprocessor (names, privileges) --> optimizer --> executor
                                                                          |
                              handler API (open, index_read, rnd_next, write_row ...)
                                                                          v
          InnoDB | MyISAM | MEMORY | CSV | ...        (pluggable storage engines)
```

1. **Connection layer.** Each client gets a server thread (or one from the thread cache).
   Authentication and the `max_connections` limit live here. "Too many connections" is a
   common production incident; the fix is a pool in the application or ProxySQL in front.
2. **Parser.** Turns SQL text into a parse tree; syntax errors are raised here.
3. **Preprocessor.** Resolves table and column names, checks privileges.
4. **Optimizer.** Cost-based. Chooses join order, which index to use (or a full scan), whether
   to use a temporary table or filesort for `ORDER BY`/`GROUP BY`. `EXPLAIN` shows its plan.
5. **Executor.** Walks the plan and calls the storage engine through the **handler API**.
   Filtering the engine cannot do is done here (`Using where` in `EXPLAIN`). With
   **Index Condition Pushdown** more of it moves into the engine.
6. **Storage engine.** InnoDB (default) reads pages from its buffer pool or disk, applies
   locking and MVCC, and writes redo/undo logs.

> **Interview angle.** MySQL 8 **removed the query cache**. It serialised on a global mutex
> and was invalidated by any write to a table, so it hurt more than it helped. If a candidate
> suggests "turn on the query cache", that dates them.

## Prepared statements and the parse step

Parsing and optimizing cost CPU. Prepared statements (`PREPARE`/`EXECUTE`, or the binary
protocol used by drivers) parse once and execute many times, and they are the primary defence
against SQL injection because parameters are sent out-of-band, never spliced into text.

The optimizer also rewrites queries. These two produce the same plan in MySQL 8 and in SQLite:

```sql setup
CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer TEXT NOT NULL,
  amount INTEGER NOT NULL,
  status TEXT NOT NULL
);
INSERT INTO orders (customer, amount, status) VALUES
  ('acme', 500, 'paid'),
  ('acme', 250, 'refunded'),
  ('globex', 900, 'paid'),
  ('initech', 120, 'pending'),
  ('globex', 300, 'paid');
```

```sql run
-- Written as a subquery...
SELECT customer, amount
FROM (SELECT * FROM orders WHERE status = 'paid') AS paid
WHERE amount > 400
ORDER BY amount DESC;

-- ...the optimizer merges the derived table into the outer query:
SELECT customer, amount
FROM orders
WHERE status = 'paid' AND amount > 400
ORDER BY amount DESC;
```

## What the optimizer cannot fix

- A function wrapped around an indexed column (`WHERE YEAR(created_at) = 2024`): the index on
  `created_at` cannot be used; rewrite as a range.
- An implicit type conversion (`WHERE phone = 12345` against a `VARCHAR` column): every row is
  cast, no index.
- A leading wildcard (`LIKE '%foo'`).
- `OR` across different columns without an index-merge friendly plan.

We return to each in the indexes module.

## Exercise: rewrite as a single filter

The report below uses a derived table. Produce the same output with one `SELECT` and a
single `WHERE` clause combining both conditions. (Only the result is checked.)

```sql exercise id=flatten
SELECT customer, amount
FROM (SELECT * FROM orders WHERE customer = 'globex') AS g
WHERE status = 'paid'
ORDER BY amount;
```

```text expect id=flatten
customer	amount
globex	300
globex	900
```

```sql solution id=flatten
SELECT customer, amount
FROM orders
WHERE customer = 'globex' AND status = 'paid'
ORDER BY amount;
```

## Interview check

- **Walk me through what happens when a `SELECT` reaches MySQL.**
  > Connection thread authenticates; parser builds a tree; preprocessor resolves names and privileges; cost-based optimizer picks indexes and join order; executor calls the storage engine via the handler API; InnoDB serves rows from the buffer pool (or disk) under MVCC; results stream back to the client.
- **What is the "pluggable storage engine" architecture?**
  > The server (parsing, optimizing, replication, privileges) is separated from the engine that stores rows by a handler interface. Engines can be chosen per table (`ENGINE=`). InnoDB is the default and the only one you should use for OLTP.
- **Why did MySQL 8 remove the query cache?**
  > It was invalidated on every write to any involved table and guarded by a global mutex, so on write-heavy or many-core systems it became a bottleneck. Caching belongs in the application layer (Redis, Memcached).
- **How do prepared statements help performance and security?**
  > Parse/optimize once, execute many times; and parameters are bound rather than concatenated, which prevents SQL injection.
