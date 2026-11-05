---
title: "@Transactional, rollback rules and isolation"
description: Proxy-based transactions, which exceptions roll back, propagation basics, and what each isolation level prevents.
minutes: 15
objectives:
  - Explain how Spring's transactional proxy binds an EntityManager to a transaction
  - Apply rollback rules for checked vs unchecked exceptions
  - Match isolation levels to the anomalies they prevent
---

## Explain it like I'm 10

@Transactional makes a method's database work all-or-nothing. This lesson covers how Spring does it with a proxy, which errors undo the work, what isolation levels prevent, a classic lost-update bug, and why long transactions hurt the connection pool.

Think of two children editing the same drawing. Each takes a copy, adds a sun, and puts theirs back. The second one overwrites the first, and one sun is lost. Isolation levels decide how much each child can see of the other's work in progress.

Tiny example: stock is 10. Two requests each read 10, subtract 1 and save 9. The answer should be 8. And a method that calls a slow web service inside a transaction keeps a database connection for 5 seconds; with a pool of 10, 10 such calls block everyone.

**Words to know**
- **@Transactional**: wraps a method in a transaction through a proxy.
- **Rollback rules**: runtime errors roll back by default; checked errors do not.
- **Propagation**: how a method joins or starts a transaction.
- **Isolation level**: how much concurrent transactions see of each other.
- **Lost update**: one change overwriting another unnoticed.
- **HikariCP**: the connection pool lending database connections.

## What @Transactional does

The Spring proxy opens a transaction, binds a connection and a persistence context to the thread, calls your method,
then flushes and commits, or rolls back. Consequences interviewers love:

* **Self-invocation** (`this.other()`) bypasses the proxy: no new transaction, no rollback rules.
* Only **public** methods are intercepted (Spring 6 allows protected/package with class-based proxies, but stay public).
* Default rollback: `RuntimeException` and `Error` only. A checked exception **commits**. Use `rollbackFor = Exception.class`.
* `REQUIRES_NEW` suspends the outer transaction and gets a new connection and a new persistence context.

Try it: `mvn -Dtest=Lab04* test` in `workbench/spring-lab`. The lab fails until an invalid discount rolls the whole
operation back; watch the log for the UPDATE followed by a rollback instead of a commit.

```sql setup
CREATE TABLE account (id BIGINT PRIMARY KEY, owner VARCHAR(40) NOT NULL, balance INT NOT NULL CHECK (balance >= 0));
INSERT INTO account VALUES (1, 'ana', 100), (2, 'ben', 50);
```

```sql run
-- transfer(1 -> 2, 30) inside one transaction: both or neither
BEGIN;
UPDATE account SET balance = balance - 30 WHERE id = 1;
UPDATE account SET balance = balance + 30 WHERE id = 2;
COMMIT;
SELECT id, owner, balance FROM account ORDER BY id;
```

## Isolation levels

| Level | Dirty read | Non-repeatable read | Phantom | Lost update (PostgreSQL) |
|---|---|---|---|---|
| READ UNCOMMITTED | possible (not in PG) | possible | possible | possible |
| READ COMMITTED (PG default) | no | possible | possible | possible |
| REPEATABLE READ | no | no | no in PG (snapshot) | detected: serialization error |
| SERIALIZABLE | no | no | no | detected |

`@Transactional(isolation = Isolation.REPEATABLE_READ)` sets it per transaction. Most apps stay on READ COMMITTED and use
**optimistic locking** for the lost-update problem, which works across HTTP requests where DB isolation cannot help.

## The lost update

Two users read balance 100, each subtracts in Java, each writes back: one change vanishes.

```sql run
-- T1 reads 100, T2 reads 100
-- T1: entity.balance = 100 - 30;  flush:
UPDATE account SET balance = 70 WHERE id = 1;
-- T2: entity.balance = 100 - 50;  flush (overwrites T1):
UPDATE account SET balance = 50 WHERE id = 1;
SELECT id, balance FROM account ORDER BY id;
```

## Exercise: atomic decrement

One fix without locks is to let the database compute: replay both withdrawals (30 and 50 on account 1) as atomic
relative updates, then select `id, balance` ordered by id. (In JPA: a `@Modifying` JPQL update.)

```sql exercise id=atomic-update
-- TODO: two relative updates
SELECT id, balance FROM account ORDER BY id;
```

```text expect id=atomic-update
OK, 1 row affected
OK, 1 row affected
id	balance
1	20
2	50
```

```sql solution id=atomic-update
UPDATE account SET balance = balance - 30 WHERE id = 1;
UPDATE account SET balance = balance - 50 WHERE id = 1;
SELECT id, balance FROM account ORDER BY id;
```

## Long transactions and the HikariCP pool

A JPA transaction **holds one pooled connection from the first SQL statement until commit or rollback**. With
`spring.jpa.open-in-view=true` (the default) it is worse: the connection can be held until the HTTP response is
rendered. HikariCP's defaults are `maximumPoolSize=10` and `connectionTimeout=30000` ms. So:

* Throughput is bounded by `poolSize / average connection hold time`. Ten connections held 500 ms each allow about 20
  transactions per second, whatever the CPU.
* When the pool is empty, callers block in `getConnection()` and after `connectionTimeout` fail with
  `SQLTransientConnectionException: HikariPool-1 - Connection is not available, request timed out`.
* Long transactions also **hold row locks** (any UPDATE, or `FOR UPDATE`) and keep old row versions alive in PostgreSQL
  (MVCC bloat, vacuum cannot clean up), so they slow *other* transactions too.
* `REQUIRES_NEW` inside a transaction needs a **second** connection; with 10 threads each holding one and waiting
  for another, the pool **deadlocks**.

What to do:

| Practice | Why |
|---|---|
| No remote HTTP calls, file I/O or sleeps inside `@Transactional` | they hold the connection while doing no DB work |
| `spring.jpa.open-in-view=false` | release the connection when the service method returns |
| Keep transactions at the service layer, short and focused | lower hold time means more throughput |
| Size the pool small: start near `cores * 2` and measure | a bigger pool mostly queues contention inside the DB |
| `hikari.leak-detection-threshold=20000` | logs a stack trace of code holding a connection too long |
| `spring.datasource.hikari.auto-commit=false` plus `hibernate.connection.provider_disables_autocommit=true` | Hibernate can delay acquiring the connection until the first statement |
| DB-side `idle_in_transaction_session_timeout`, `statement_timeout` | kill runaway sessions |
| Watch `hikaricp_connections_pending` and `..._usage` metrics | early signal of pool starvation |

> More pool configuration (Hikari properties, metrics, statement caching with `prepareThreshold` on the PostgreSQL
> driver) is in the spring-boot track, `04-data-access/04`.

```sql run
-- what a long transaction looks like to PostgreSQL: a session "idle in transaction" holding a lock
BEGIN;
UPDATE account SET balance = balance + 0 WHERE id = 2;   -- row lock taken now
-- ... remote HTTP call for 5 seconds here: the connection and the lock are held ...
-- this session still sees its row; any other session's UPDATE or FOR UPDATE on row 2 would block until COMMIT
SELECT count(*) AS rows_locked_by_this_tx FROM account WHERE id = 2;
COMMIT;
```

The arithmetic is worth doing out loud in an interview:

```java run
public class PoolMath {
    public static void main(String[] args) {
        int pool = 10;
        int[] holdMs = {20, 200, 2000};   // pure DB work, DB plus a slow remote call, OSIV plus a slow view
        for (int h : holdMs) {
            double tps = pool * (1000.0 / h);
            System.out.printf("hold %4d ms -> max %.0f tx/s%n", h, tps);
        }
    }
}
```

### Exercise: how many requests time out?

The pool has 10 connections and `connectionTimeout` is 1000 ms. 30 requests arrive at once; each holds its connection
for 600 ms. Requests are served in waves of 10. A request times out if it would wait **more than** 1000 ms for a
connection. Complete `timedOut` and print the result.

```java exercise id=pool-timeouts
public class PoolTimeouts {
    static int timedOut(int pool, int requests, int holdMs, int timeoutMs) {
        int failed = 0;
        for (int i = 0; i < requests; i++) {
            int wave = i / pool;
            int waitMs = 0; // TODO: a request in wave w waits w * holdMs
            if (waitMs > timeoutMs) failed++;
        }
        return failed;
    }
    public static void main(String[] args) {
        System.out.println("timed out: " + timedOut(10, 30, 600, 1000));
    }
}
```

```text expect id=pool-timeouts
timed out: 10
```

```java solution id=pool-timeouts
public class PoolTimeouts {
    static int timedOut(int pool, int requests, int holdMs, int timeoutMs) {
        int failed = 0;
        for (int i = 0; i < requests; i++) {
            int wave = i / pool;
            int waitMs = wave * holdMs;
            if (waitMs > timeoutMs) failed++;
        }
        return failed;
    }
    public static void main(String[] args) {
        System.out.println("timed out: " + timedOut(10, 30, 600, 1000));
    }
}
```

## Interview check

**Q: Why does a checked exception not roll back a `@Transactional` method?**
> Spring's default rule (inherited from EJB) rolls back only on unchecked exceptions and errors; configure `rollbackFor` for checked ones.

**Q: Why does calling a `@Transactional` method from the same class not start a transaction?**
> The annotation is implemented by a proxy; internal `this.` calls never pass through it.

**Q: What is a lost update and which isolation level prevents it?**
> Two read-modify-write cycles overwrite each other. In PostgreSQL REPEATABLE READ/SERIALIZABLE detect it and abort; in practice use optimistic (@Version) or pessimistic locking.

**Q: What does `REQUIRES_NEW` cost?**
> A second connection from the pool and a separate persistence context; entities from the outer one are not managed in the inner one. Nested `REQUIRES_NEW` under load can exhaust the pool.

**Q: Why is calling a remote HTTP service inside `@Transactional` dangerous?**
> The transaction holds a pooled connection (and any row locks) for the whole call. A slow dependency drains the HikariCP pool, other requests wait `connectionTimeout` and fail with `SQLTransientConnectionException`. Do the remote call outside the transaction.
