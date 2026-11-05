---
title: "@BatchSize and SUBSELECT fetching"
description: Turn N lazy loads into N/batch queries with an IN list, globally or per association.
minutes: 11
objectives:
  - Configure @BatchSize and hibernate.default_batch_fetch_size
  - Reproduce the IN-list SQL batch fetching emits
  - Compare batch fetching with join fetch
---

## Explain it like I'm 10

Another N+1 fix: instead of loading each item's children one at a time, Hibernate loads them for many items at once with an IN list, or with one subquery.

Think of collecting library books for a class. Instead of fetching each child's book separately (30 trips), you carry a list of 10 names at a time (3 trips). Or you say "fetch the books for everyone in this class" in one trip.

Tiny example: 30 authors, batch size 10. Loading their books takes 1 query for authors plus 3 queries, each with where author_id in (10 ids). With SUBSELECT, Hibernate runs 1 query for books where author_id in (the original authors query): 2 queries total.

**Words to know**
- **@BatchSize**: loads lazy associations for several owners in one query.
- **default_batch_fetch_size**: a global batch setting.
- **IN list**: a SQL condition matching any id in a list.
- **FetchMode.SUBSELECT**: loads children for all owners using the original query as a subquery.
- **Subquery**: a query inside another query.
- **Trade-off**: batch is more predictable; subselect loads everything the first query found.

## The idea

When the first lazy proxy or collection is touched, Hibernate looks at the other **uninitialized** ones of the same role
in the persistence context and loads up to *batch size* of them in one `IN (...)` query.

```java
@OneToMany(mappedBy = "author")
@BatchSize(size = 25)
List<Book> books;
```

```properties
# global default, recommended baseline
spring.jpa.properties.hibernate.default_batch_fetch_size=25
```

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, author_id BIGINT NOT NULL REFERENCES author(id));
INSERT INTO author VALUES (1, 'Robert C. Martin'), (2, 'Joshua Bloch'), (3, 'Eric Evans'), (4, 'Kent Beck');
INSERT INTO book VALUES (10, 'Clean Code', 1), (11, 'Clean Architecture', 1), (12, 'Effective Java', 2), (13, 'DDD', 3), (14, 'TDD by Example', 4);
```

With batch size 25 the N+1 becomes 1+1:

```sql run
SELECT a.id, a.name FROM author a ORDER BY a.id;
SELECT b.author_id, b.id, b.title FROM book b WHERE b.author_id IN (1, 2, 3, 4) ORDER BY b.author_id, b.id;
```

Hibernate 6 on PostgreSQL actually binds an array: `where b.author_id = any (?)`, so one statement shape serves every batch size.

## FetchMode.SUBSELECT

`@Fetch(FetchMode.SUBSELECT)` on a collection reruns the original parent query as a subquery:
`where author_id in (select a.id from author a ...)`. One extra query regardless of N, but it re-executes the parent filter.

## When to prefer which

| Technique | Queries | Good for |
|---|---|---|
| JOIN FETCH | 1 | one association needed by the use case; to-one paths |
| @BatchSize | 1 + ceil(N/size) | several collections, pagination of parents, generic safety net |
| SUBSELECT | 2 | one collection over a large, cheap parent query |

Batch fetching is the key tool when you **paginate** parents (next lesson): it never multiplies rows.

## Exercise: batch size 2

With `@BatchSize(size = 2)` on `Author.books` and four authors loaded, iterating all authors' books emits the author query
and then two batched collection queries. Write them (use `IN`, return `author_id`, `title`, ordered by author_id, id).

```sql exercise id=batch-two
SELECT a.id, a.name FROM author a ORDER BY a.id;
-- TODO: two IN-list queries
```

```text expect id=batch-two
id	name
1	Robert C. Martin
2	Joshua Bloch
3	Eric Evans
4	Kent Beck
author_id	title
1	Clean Code
1	Clean Architecture
2	Effective Java
author_id	title
3	DDD
4	TDD by Example
```

```sql solution id=batch-two
SELECT a.id, a.name FROM author a ORDER BY a.id;
SELECT b.author_id, b.title FROM book b WHERE b.author_id IN (1, 2) ORDER BY b.author_id, b.id;
SELECT b.author_id, b.title FROM book b WHERE b.author_id IN (3, 4) ORDER BY b.author_id, b.id;
```

## Interview check

**Q: How does @BatchSize reduce N+1?**
> On the first lazy initialization it loads that association for up to `size` other uninitialized owners in the context with one IN-list query.

**Q: Why is `default_batch_fetch_size` a good global setting?**
> It caps the damage of every forgotten lazy loop at N/size queries without changing query shapes or multiplying rows.

**Q: Batch fetching vs join fetch for paginated lists?**
> Join fetching a collection breaks SQL pagination; batch fetching keeps the page query clean and loads children in a second query.

**Q: What does `FetchMode.SUBSELECT` do?**
> When the first collection is touched, Hibernate loads the collections of all parents from the original query with `where parent_id in (select id from <original query>)`: two queries total, regardless of N.

**Q: When is batch fetching the wrong fix?**
> When you always need the association: a join fetch or DTO is one query instead of 1 + N/batch, and batch fetching still pulls full entities you may not need.
