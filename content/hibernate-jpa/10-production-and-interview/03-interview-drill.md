---
title: "Interview drill: Hibernate and JPA rapid fire"
description: The questions senior interviews return to, each answered from the SQL up, plus a diagnose-the-log exercise.
minutes: 15
objectives:
  - Answer the classic JPA questions crisply
  - Diagnose N+1, lost updates and lazy loading from a SQL log
  - Defend design choices (fetch types, ids, equality, OSIV)
---

## Explain it like I'm 10

This drill covers the Hibernate questions senior interviews keep coming back to, with each answer explained from the SQL it causes. It also asks when not to use an ORM at all, and has you read a log to find a problem.

Think of a driving test. The examiner asks why you check mirrors before turning, not just whether you did. Every answer here explains "what does the database actually see?"

Tiny example: "Why is my page slow?" The log shows 1 select for orders then 50 selects for customers: N+1. Fix with a join fetch or batch size. "Why did my update not save?" The entity was detached and never merged.

**Words to know**
- **N+1**: one query plus one per row.
- **Persistence context**: Hibernate's set of tracked entities.
- **Dirty checking**: automatic updates of changed entities.
- **Spring Data JDBC**: a simpler mapping with no lazy loading or persistence context.
- **jOOQ**: a library for writing type-safe SQL in Java.
- **Plain JDBC**: sending SQL directly with no mapping help.
- **Diagnose**: find the cause of a problem from evidence like logs.

## The checklist interviewers walk through

| Topic | One-line answer |
|---|---|
| JPA vs Hibernate | Spec vs implementation; Spring Data is a repository layer on top |
| Owning side | The side with the FK (`@ManyToOne`/`@JoinColumn`); `mappedBy` is read-only |
| Default fetch | to-one EAGER, to-many LAZY: make everything LAZY |
| N+1 | JOIN FETCH / @EntityGraph / @BatchSize / DTO |
| persist vs merge | attach this instance vs copy onto a managed one |
| Dirty checking | snapshot comparison at flush |
| L1 vs L2 | per EntityManager identity map vs shared optional cache |
| Lost update | `@Version` (optimistic) or `FOR UPDATE` (pessimistic) |
| IDENTITY ids | no insert batching; prefer pooled SEQUENCE |
| equals/hashCode | business key, or id equality + constant hash |
| OSIV | disable; fetch explicitly in the service layer |
| Schema | Flyway/Liquibase + `ddl-auto=validate` |

## When not to use an ORM: Hibernate vs Spring Data JDBC vs jOOQ vs JDBC

| | Hibernate / JPA (+ Spring Data JPA) | Spring Data JDBC | jOOQ | Plain JDBC / `JdbcClient` / MyBatis |
|---|---|---|---|---|
| Model | stateful entity graph, persistence context | aggregates (DDD), no persistence context | SQL as type-safe Java DSL, generated from the schema | hand-written SQL |
| Dirty checking, lazy loading, L1/L2 cache | yes | **no**: `save` writes the whole aggregate, there are no proxies | no | no |
| SQL control | indirect (JPQL, hints, entity graphs) | simple derived queries plus `@Query` SQL | **full**: window functions, CTEs, upserts, vendor features, all compile-checked | full |
| Learning curve / surprises | high: N+1, flush timing, `LazyInitializationException` | low | medium | low, but verbose |
| Best for | CRUD-heavy domain models with rich relationships and many writes of small graphs | simple aggregates, teams that want "what you call is what runs" | reporting, analytics, complex SQL, schema-first teams | small services, bulk/ETL, tuning hotspots |
| Weak at | reporting, bulk set-based work, very wide reads | many-to-many graphs, partial updates (it rewrites child rows) | deep object graphs and change tracking | mapping boilerplate |

A pragmatic senior answer: **mix them**. Use JPA for the write side of the domain and jOOQ or plain SQL (or JPA DTO
projections and native queries) for read-heavy reporting endpoints, all within the same transaction manager. Signs
you are fighting the ORM: most queries are native, everything is a DTO projection, and you `clear()` the context
everywhere. At that point Spring Data JDBC or jOOQ is cheaper to maintain.

## Diagnose the log

A teammate's endpoint is slow. The log for one request:

```text
select o.id, o.customer_id, o.status from orders o where o.status=? order by o.id fetch first ? rows only
select c.id, c.name from customer c where c.id=?
select c.id, c.name from customer c where c.id=?
select c.id, c.name from customer c where c.id=?
... (47 more)
```

That is an N+1 on `Order.customer` (to-one, probably lazy, touched in the DTO mapper). Because it is a to-one, a fetch join
keeps pagination safe: rows are not multiplied.

```sql setup
CREATE TABLE customer (id BIGINT PRIMARY KEY, name VARCHAR(60) NOT NULL);
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id BIGINT NOT NULL REFERENCES customer(id), status VARCHAR(10) NOT NULL, version BIGINT NOT NULL);
INSERT INTO customer VALUES (1, 'Acme'), (2, 'Globex'), (3, 'Initech');
INSERT INTO orders VALUES (100, 1, 'OPEN', 0), (101, 2, 'OPEN', 0), (102, 1, 'PAID', 1), (103, 3, 'OPEN', 2), (104, 2, 'OPEN', 0);
```

```sql run
-- the N+1 as logged (first two of N)
SELECT o.id, o.customer_id, o.status FROM orders o WHERE o.status = 'OPEN' ORDER BY o.id LIMIT 50;
SELECT c.id, c.name FROM customer c WHERE c.id = 1 ORDER BY c.id;
SELECT c.id, c.name FROM customer c WHERE c.id = 2 ORDER BY c.id;
```

## Exercise: one query for the page

Write the single query for
`select new OrderRow(o.id, c.name) from Order o join o.customer c where o.status = 'OPEN' order by o.id` with a page size of 3.

```sql exercise id=drill-n1
-- TODO
SELECT 1;
```

```text expect id=drill-n1
id	name
100	Acme
101	Globex
103	Initech
```

```sql solution id=drill-n1
SELECT o.id, c.name
FROM orders o
JOIN customer c ON c.id = o.customer_id
WHERE o.status = 'OPEN'
ORDER BY o.id
LIMIT 3;
```

## Exercise: two clerks close the same order

Both clerks loaded order 103 at version 2. Write the UPDATE the first clerk's flush emits (status `PAID`, customer
unchanged, version to 3), then the second clerk's identical attempt (which must affect 0 rows), then select
`id, status, version` for order 103.

```sql exercise id=drill-version
-- TODO
SELECT id, status, version FROM orders WHERE id = 103 ORDER BY id;
```

```text expect id=drill-version
OK, 1 row affected
OK, 0 rows affected
id	status	version
103	PAID	3
```

```sql solution id=drill-version
UPDATE orders SET customer_id = 3, status = 'PAID', version = 3 WHERE id = 103 AND version = 2;
UPDATE orders SET customer_id = 3, status = 'PAID', version = 3 WHERE id = 103 AND version = 2;
SELECT id, status, version FROM orders WHERE id = 103 ORDER BY id;
```

## Interview check

**Q: Walk me through what happens between `@Transactional` method entry and commit for `repo.findById(1).get().setName("x")`.**
> The proxy opens a transaction and persistence context; `findById` selects the row and stores a snapshot; the setter changes the field; on commit Hibernate flushes, detects the dirty field, issues an UPDATE (with version check if versioned), and commits.

**Q: Your entity list endpoint issues 51 queries for 50 rows. Fix it.**
> Identify the lazy association from the log; use a fetch join or `@EntityGraph` for to-one paths, `@BatchSize`/two-query pagination for collections, or a DTO projection.

**Q: Why might `repository.save(entity)` issue a SELECT?**
> The entity has an id (assigned or detached), so `save` calls `merge`, which loads the current row before copying state.

**Q: How would you handle a high-contention counter (inventory) with JPA?**
> An atomic `@Modifying` relative update with a condition (`stock = stock - 1 where stock > 0`), or `PESSIMISTIC_WRITE` for short critical sections; optimistic locking with retry only if contention is low.

**Q: Which three settings do you change on a fresh Spring Boot JPA project?**
> `spring.jpa.open-in-view=false`, `ddl-auto=validate` with Flyway, and `hibernate.default_batch_fetch_size` (plus `jdbc.batch_size` and LAZY to-one mappings).
