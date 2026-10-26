---
title: Optimistic locking with @Version
description: The version check in every UPDATE, what an OptimisticLockException means, and how to handle it across HTTP requests.
minutes: 14
objectives:
  - Reproduce the UPDATE ... WHERE id=? AND version=? Hibernate emits
  - Explain how 0 affected rows becomes an OptimisticLockException
  - Carry the version through a REST round trip
---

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
