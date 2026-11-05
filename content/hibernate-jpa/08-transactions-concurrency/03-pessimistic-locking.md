---
title: Pessimistic locking and SELECT ... FOR UPDATE
description: LockModeType.PESSIMISTIC_WRITE, lock timeouts, SKIP LOCKED job queues, and deadlock hygiene.
minutes: 12
objectives:
  - Map JPA lock modes to the SQL PostgreSQL receives
  - Build a SKIP LOCKED work queue
  - Avoid deadlocks with consistent lock ordering and timeouts
---

## Explain it like I'm 10

Pessimistic locking locks a row while you work on it, so others must wait. It is useful when conflicts are common. You can also skip locked rows to build a job queue, and you must avoid deadlocks.

Think of a single bathroom key. Whoever has it goes in; others wait outside. With a time limit, they give up after a while. For chores on a board, a helper skips any chore someone else is already doing and takes the next free one.

Tiny example: find(Account.class, 1, PESSIMISTIC_WRITE) runs select ... for update. A second transaction trying the same row waits until the first commits. For a queue, workers lock jobs with SKIP LOCKED, so worker A gets job 1 and worker B gets job 2. Locking accounts always in id order avoids deadlocks.

**Words to know**
- **Pessimistic locking**: locking data before changing it.
- **LockModeType.PESSIMISTIC_WRITE**: an exclusive row lock, select for update.
- **PESSIMISTIC_READ**: a shared lock that blocks writers.
- **Lock timeout**: how long to wait for a lock.
- **SKIP LOCKED**: ignore rows locked by others.
- **Deadlock**: two transactions waiting on each other forever.
- **Lock ordering**: always locking in the same order to prevent deadlocks.

## Lock modes

```java
Book b = em.find(Book.class, 1L, LockModeType.PESSIMISTIC_WRITE);

// Spring Data
@Lock(LockModeType.PESSIMISTIC_WRITE)
@QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "2000"))
Optional<Book> findWithLockById(Long id);
```

| JPA | PostgreSQL SQL |
|---|---|
| PESSIMISTIC_READ | `select ... for share` |
| PESSIMISTIC_WRITE | `select ... for update` (`for no key update` in some versions) |
| lock timeout 0 | `for update nowait` |
| timeout -2 (Hibernate SKIP_LOCKED) | `for update skip locked` |
| OPTIMISTIC_FORCE_INCREMENT | normal select, version bumped at commit |

The row lock lasts until the transaction ends, so keep these transactions short and never wait for a user while holding one.

```sql setup
CREATE TABLE job (id BIGINT PRIMARY KEY, status VARCHAR(10) NOT NULL, worker VARCHAR(10));
INSERT INTO job VALUES (1, 'NEW', NULL), (2, 'NEW', NULL), (3, 'DONE', 'w1'), (4, 'NEW', NULL), (5, 'NEW', NULL);
```

```sql run
BEGIN;
SELECT j.id, j.status FROM job j WHERE j.id = 1 ORDER BY j.id FOR UPDATE;
UPDATE job SET status = 'RUNNING', worker = 'w2' WHERE id = 1;
COMMIT;
SELECT id, status, worker FROM job ORDER BY id;
```

## A job queue with SKIP LOCKED

Several workers poll the same table. `FOR UPDATE SKIP LOCKED` lets each grab rows nobody else holds, with no waiting.

```java
@Query(value = "select * from job where status = 'NEW' order by id limit :n for update skip locked", nativeQuery = true)
List<Job> claim(int n);
```

## Deadlocks

T1 locks row 1 then wants row 2; T2 locks row 2 then wants row 1. PostgreSQL kills one with `deadlock detected`
(Spring: `CannotAcquireLockException` / `PessimisticLockingFailureException`). Prevent it by locking in a **consistent order**
(e.g. `order by id ... for update`), keeping transactions short, and setting lock timeouts.

## Exercise: claim two jobs

Write the claim worker `w3` performs as a **single** statement: an UPDATE that marks `RUNNING`/`w3` the rows returned by a
subquery selecting the first two `NEW` job ids with `FOR UPDATE SKIP LOCKED`. Then select all jobs `id, status, worker` ordered by id.

```sql exercise id=skip-locked
-- TODO
SELECT id, status, worker FROM job ORDER BY id;
```

```text expect id=skip-locked
OK, 2 rows affected
id	status	worker
1	RUNNING	w3
2	RUNNING	w3
3	DONE	w1
4	NEW	NULL
5	NEW	NULL
```

```sql solution id=skip-locked
UPDATE job SET status = 'RUNNING', worker = 'w3'
WHERE id IN (SELECT id FROM job WHERE status = 'NEW' ORDER BY id LIMIT 2 FOR UPDATE SKIP LOCKED);
SELECT id, status, worker FROM job ORDER BY id;
```

## Interview check

**Q: What SQL does PESSIMISTIC_WRITE produce on PostgreSQL?**
> `select ... for update` (with `nowait` or `skip locked` depending on the lock timeout hint).

**Q: How do you implement a multi-worker job queue on a relational DB?**
> `select ... for update skip locked limit n` inside a short transaction, then mark the claimed rows.

**Q: How do you avoid deadlocks with pessimistic locks?**
> Acquire locks in a consistent order, keep transactions short, use lock timeouts, and retry on deadlock errors.

**Q: What is OPTIMISTIC_FORCE_INCREMENT for?**
> Bumping an aggregate root's version when only its children changed, so concurrent edits of the aggregate conflict.

**Q: How do you stop a pessimistic lock waiting forever?**
> Set `jakarta.persistence.lock.timeout` (a hint), use `SKIP LOCKED`/`NOWAIT`, and keep a DB-level `lock_timeout`/`statement_timeout`; and keep locking transactions short.
