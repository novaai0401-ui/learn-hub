---
title: JPQL and how it becomes SQL
description: Entity names, path navigation and implicit joins, parameters, aggregates and bulk updates that bypass the persistence context.
minutes: 14
objectives:
  - Translate JPQL path expressions into SQL joins
  - Use named parameters (never concatenation)
  - Explain why bulk UPDATE/DELETE leave the persistence context stale
---

## Explain it like I'm 10

JPQL is a query language that talks about your Java entities and fields instead of tables and columns. Hibernate translates it into SQL. Bulk updates written in JPQL go straight to the database and skip the objects Hibernate is tracking.

Think of asking a translator, "Find books by Roald Dahl". You use your words (entities, fields), and they speak to the database in its words (tables, columns).

Tiny example: select b from Book b where b.author.name = :name becomes SQL with a join between books and authors, made from the path b.author. The :name is a parameter, set to "Roald Dahl". A bulk update that gives old books a 10% discount changes rows directly, so a Book already loaded in memory still shows the old price until you clear or refresh.

**Words to know**
- **JPQL**: Java Persistence Query Language.
- **Entity name**: the class name used in JPQL, not the table name.
- **Path navigation**: following links like b.author.name.
- **Implicit join**: a join Hibernate adds because of a path.
- **Named parameter**: :name placeholder filled at runtime.
- **Aggregate**: count, sum, avg and similar.
- **Bulk update**: an update or delete query affecting many rows at once.

## Entities, not tables

JPQL talks about entity names and attributes: `select b from Book b where b.author.name = :n`.
Hibernate resolves `b.author.name` to an **implicit inner join**.

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL, country VARCHAR(2) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, price_cents INT NOT NULL, published INT NOT NULL, author_id BIGINT NOT NULL REFERENCES author(id));
INSERT INTO author VALUES (1, 'Robert C. Martin', 'US'), (2, 'Joshua Bloch', 'US'), (3, 'Eric Evans', 'US'), (4, 'Martin Fowler', 'GB');
INSERT INTO book VALUES
  (10, 'Clean Code', 3500, 2008, 1),
  (11, 'Clean Architecture', 3200, 2017, 1),
  (12, 'Effective Java', 4500, 2018, 2),
  (13, 'DDD', 5500, 2003, 3),
  (14, 'Refactoring', 4800, 2018, 4),
  (15, 'PoEAA', 5200, 2002, 4);
```

```sql run
-- select b.title from Book b where b.author.name = :n order by b.title   (:n = 'Martin Fowler')
SELECT b.title FROM book b JOIN author a ON a.id = b.author_id WHERE a.name = 'Martin Fowler' ORDER BY b.title;
```

## Parameters

```java
em.createQuery("select b from Book b where b.published >= :year", Book.class)
  .setParameter("year", 2010)
  .getResultList();
```

Bound parameters prevent JPQL/SQL injection and let the database reuse plans. String concatenation in `@Query` is the
same injection risk as in JDBC.

## Aggregates and grouping

```sql run
-- select a.name, count(b), avg(b.priceCents) from Book b join b.author a group by a.name order by a.name
SELECT a.name, count(b.id) AS books, round(avg(b.price_cents)) AS avg_cents
FROM book b JOIN author a ON a.id = b.author_id
GROUP BY a.name
ORDER BY a.name;
```

## Bulk updates skip the persistence context

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Query("update Book b set b.priceCents = b.priceCents * 9 / 10 where b.published < 2010")
int discountOld();
```

A JPQL `update`/`delete` goes straight to SQL: no lifecycle callbacks, no cascades, no `@Version` increment (unless
`update versioned`), and managed entities in memory keep their old values. Hence `clearAutomatically`.

## Exercise: authors with more than one book

Write the SQL for
`select a.name, count(b) from Book b join b.author a group by a.name having count(b) > 1 order by a.name`
with columns `name`, `books`.

```sql exercise id=jpql-having
-- TODO
SELECT 1;
```

```text expect id=jpql-having
name	books
Martin Fowler	2
Robert C. Martin	2
```

```sql solution id=jpql-having
SELECT a.name, count(b.id) AS books
FROM book b JOIN author a ON a.id = b.author_id
GROUP BY a.name
HAVING count(b.id) > 1
ORDER BY a.name;
```

## Exercise: bulk discount

Write the SQL for the `discountOld()` bulk update above, then `SELECT id, price_cents FROM book WHERE published < 2010 ORDER BY id;`.

```sql exercise id=jpql-bulk
-- TODO: the UPDATE
SELECT id, price_cents FROM book WHERE published < 2010 ORDER BY id;
```

```text expect id=jpql-bulk
OK, 3 rows affected
id	price_cents
10	3150
13	4950
15	4680
```

```sql solution id=jpql-bulk
UPDATE book SET price_cents = price_cents * 9 / 10 WHERE published < 2010;
SELECT id, price_cents FROM book WHERE published < 2010 ORDER BY id;
```

## Interview check

**Q: JPQL vs SQL?**
> JPQL queries the entity model (entity names, attributes, associations) and is portable; Hibernate translates it to dialect-specific SQL.

**Q: What does `b.author.name` in a where clause generate?**
> An implicit inner join to the author table. It silently drops books without an author; use an explicit `left join` when needed.

**Q: Pitfalls of `@Modifying` bulk updates?**
> They bypass the persistence context, callbacks, cascades and optimistic version increments; managed entities become stale unless you clear.

**Q: Positional vs named parameters?**
> Both are bound parameters; named (`:year`) are clearer. JPA positional parameters are `?1`, not plain `?`.

**Q: What changed for HQL in Hibernate 6?**
> The SQM parser: stricter syntax, real set operations (`union`), functions like `extract`, window functions, and better type inference. Some lenient Hibernate 5 queries no longer parse.
