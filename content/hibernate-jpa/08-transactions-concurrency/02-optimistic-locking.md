---
title: Optimistic locking with @Version
description: The version check in every UPDATE, what an OptimisticLockException means, and how to handle it across HTTP requests.
minutes: 14
objectives:
  - Reproduce the UPDATE ... WHERE id=? AND version=? Hibernate emits
  - Explain how 0 affected rows becomes an OptimisticLockException
  - Carry the version through a REST round trip
---

## Explain it like I'm 10

Optimistic locking lets everyone work without waiting, but checks at save time whether someone else changed the row first. A version number on each row makes this work.

Think of a shared class diary with a page number written in the corner. You copy page 3, make your edit, and before putting it back, check the corner still says 3. If someone already put back page 4, your copy is out of date, and you must start again.

Tiny example: a Book has version 1. Ana and Bo both load it. Ana saves: update ... where id = 7 and version = 1, which sets version 2. Bo saves with version = 1, which updates 0 rows, so Hibernate throws an OptimisticLockException. Bo's app reloads and shows him the new data.

**Words to know**
- **Optimistic locking**: detect conflicts at write time rather than block.
- **@Version**: a field Hibernate increases on every update.
- **Version check**: the where version = ? part of the UPDATE.
- **OptimisticLockException**: thrown when the version no longer matches.
- **Across requests**: sending the version to the browser and back so the check spans web requests.
- **Retry**: trying again after reloading fresh data.

## The mapping

```java
@Entity
public class Book {
    @Id Long id;
    String title;
    int stock;
    @Version long version;     // int, long, short or a timestamp; never set it yourself
}
```

Every UPDATE and DELETE Hibernate generates now includes the version in the WHERE clause and increments it.

```sql setup
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, stock INT NOT NULL, version BIGINT NOT NULL);
INSERT INTO book VALUES (1, 'Clean Code', 10, 0), (2, 'DDD', 5, 3);
```

## Two concurrent edits

Both transactions read book 1 at version 0.

```sql run
-- T1 commits first: 1 row affected, version becomes 1
UPDATE book SET title = 'Clean Code', stock = 9, version = 1 WHERE id = 1 AND version = 0;
-- T2 still holds version 0: 0 rows affected -> Hibernate throws OptimisticLockException
UPDATE book SET title = 'Clean Code', stock = 8, version = 1 WHERE id = 1 AND version = 0;
SELECT id, stock, version FROM book ORDER BY id;
```

Hibernate checks the JDBC update count. `0` means someone else changed or deleted the row: it throws
`StaleObjectStateException`, wrapped as `jakarta.persistence.OptimisticLockException`, which Spring translates to
`ObjectOptimisticLockingFailureException`. The transaction is marked rollback-only.

`mvn -Dtest=Lab05* test` in `workbench/spring-lab` reproduces this with two persistence contexts: watch the two
UPDATEs in the log and the second one fail.

## Across requests

The real value: the version spans user think-time with no DB locks held.

1. `GET /books/1` returns `{ "title": ..., "version": 0 }` (or an `ETag: "0"`).
2. The client sends the version back on `PUT` (or `If-Match`).
3. The service loads the entity, compares or copies the version, and saves. A mismatch becomes **409 Conflict** / **412**.

Copying the version onto a managed entity does not work for the check (Hibernate uses the version from its loaded state),
so compare explicitly or `merge` a detached object that carries the client's version.

## Handling the exception

* Show the user a conflict and the fresh data (most common for UI edits).
* Retry the whole transaction for automatic operations (e.g. stock decrement) with `@Retryable` around a new transaction.
* `@OptimisticLock(excluded = true)` on fields whose changes should not bump the version.

## Exercise: the winning update

Book 2 is at version 3. Write the UPDATE Hibernate emits when one transaction sets stock to 4 (title unchanged,
all columns updated), then select `id, stock, version` ordered by id.

```sql exercise id=version-update
-- TODO
SELECT id, stock, version FROM book ORDER BY id;
```

```text expect id=version-update
OK, 1 row affected
id	stock	version
1	10	0
2	4	4
```

```sql solution id=version-update
UPDATE book SET title = 'DDD', stock = 4, version = 4 WHERE id = 2 AND version = 3;
SELECT id, stock, version FROM book ORDER BY id;
```

## Exercise: the stale delete

A detached copy of book 2 at version 3 is removed after another user already bumped it to version 4.
Write the bump UPDATE, then the DELETE Hibernate emits for the stale copy, then select `id, version` ordered by id.

```sql exercise id=version-delete
-- TODO: update to version 4, then the versioned DELETE (0 rows)
SELECT id, version FROM book ORDER BY id;
```

```text expect id=version-delete
OK, 1 row affected
OK, 0 rows affected
id	version
1	0
2	4
```

```sql solution id=version-delete
UPDATE book SET title = 'DDD', stock = 5, version = 4 WHERE id = 2 AND version = 3;
DELETE FROM book WHERE id = 2 AND version = 3;
SELECT id, version FROM book ORDER BY id;
```

## Exercise: retry on OptimisticLockException

An automatic stock decrement should retry when it loses the version race. The model below plays the database:
`update` succeeds only when the caller's version matches, like `WHERE id = ? AND version = ?`. Another writer bumps the
row twice before our first two attempts reach the database. Complete `decrementWithRetry` so that each attempt starts
a **new** transaction (re-reads stock and version), and gives up after `maxAttempts`. Print the outcome for 3 and for 2 attempts.

```java exercise id=optimistic-retry
public class OptimisticRetry {
    static class OptimisticLockException extends RuntimeException {}
    static int stock, version, concurrentBumps;

    static void reset() { stock = 10; version = 0; concurrentBumps = 2; }
    static int[] read() { return new int[] { stock, version }; }           // SELECT stock, version
    static void update(int newStock, int expectedVersion) {                // UPDATE ... WHERE version = ?
        if (concurrentBumps > 0) { concurrentBumps--; version++; }         // another user commits first
        if (version != expectedVersion) throw new OptimisticLockException();
        stock = newStock; version++;
    }

    static String decrementWithRetry(int maxAttempts) {
        // TODO: loop attempt = 1..maxAttempts: read, update(stock - 1, version); return "ok after N attempt(s)"
        //       catch OptimisticLockException and try again; after the last failure return "gave up"
        return "not implemented";
    }

    public static void main(String[] args) {
        reset();
        System.out.println("3 attempts: " + decrementWithRetry(3) + ", stock=" + stock + ", version=" + version);
        reset();
        System.out.println("2 attempts: " + decrementWithRetry(2) + ", stock=" + stock + ", version=" + version);
    }
}
```

```text expect id=optimistic-retry
3 attempts: ok after 3 attempt(s), stock=9, version=3
2 attempts: gave up, stock=10, version=2
```

```java solution id=optimistic-retry
public class OptimisticRetry {
    static class OptimisticLockException extends RuntimeException {}
    static int stock, version, concurrentBumps;

    static void reset() { stock = 10; version = 0; concurrentBumps = 2; }
    static int[] read() { return new int[] { stock, version }; }           // SELECT stock, version
    static void update(int newStock, int expectedVersion) {                // UPDATE ... WHERE version = ?
        if (concurrentBumps > 0) { concurrentBumps--; version++; }         // another user commits first
        if (version != expectedVersion) throw new OptimisticLockException();
        stock = newStock; version++;
    }

    static String decrementWithRetry(int maxAttempts) {
        for (int attempt = 1; attempt <= maxAttempts; attempt++) {
            int[] row = read();                       // new transaction, new persistence context: fresh version
            try {
                update(row[0] - 1, row[1]);
                return "ok after " + attempt + " attempt(s)";
            } catch (OptimisticLockException e) {
                // rolled back; loop starts a new transaction
            }
        }
        return "gave up";
    }

    public static void main(String[] args) {
        reset();
        System.out.println("3 attempts: " + decrementWithRetry(3) + ", stock=" + stock + ", version=" + version);
        reset();
        System.out.println("2 attempts: " + decrementWithRetry(2) + ", stock=" + stock + ", version=" + version);
    }
}
```

In Spring the loop is `@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3)` on a
method that is itself `@Transactional`, called from **outside** the bean, so every retry gets a new transaction. Retrying
inside the failed transaction cannot work: it is rollback-only and its persistence context still holds the stale version.

## Interview check

**Q: How does @Version detect a conflict?**
> Updates include `where version = ?` and set `version = version + 1`; an update count of 0 means a concurrent change, so Hibernate throws OptimisticLockException.

**Q: Optimistic vs pessimistic locking: when each?**
> Optimistic for low-contention data and long user think-time (no DB locks held). Pessimistic for high-contention hot rows where retries would be frequent and expensive.

**Q: Does optimistic locking help if two requests run at READ COMMITTED?**
> Yes. That is its purpose: the version check is enforced by the UPDATE itself, independent of isolation level.

**Q: How do you implement optimistic locking in a REST API?**
> Expose the version (body field or ETag), require it on updates (`If-Match`), compare it against the current entity, and return 409/412 on mismatch.

**Q: What do you do when `OptimisticLockException` is thrown?**
> Either return 409 Conflict and let the client reload, or retry the whole transaction (new persistence context, re-read) a bounded number of times, for example with Spring Retry. Never retry inside the same EntityManager.
