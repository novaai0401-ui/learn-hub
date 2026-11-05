---
title: Spotting the N+1 select problem
description: One query for the parents, then one per parent for a lazy association; why EAGER does not fix it.
minutes: 12
objectives:
  - Recognize the N+1 pattern in the SQL log
  - Explain why FetchType.EAGER still produces N+1 with JPQL
  - Count queries in a test to guard against regressions
---

## Explain it like I'm 10

N+1 is the most common Hibernate performance problem. You load a list with one query, then loop through it, and each item quietly triggers another query.

Think of a teacher collecting homework. Instead of collecting all the sheets in one walk, she calls each child to her desk one by one. With 30 children, that is 30 trips plus the first one to take the register.

Tiny example: load 10 authors (1 query), then print each author's books. Each author's lazy books list loads separately: 10 more queries, 11 in total. Switching to EAGER does not fix it; it just runs those extra queries straight away. A test can count statements and fail if there are more than 2.

**Words to know**
- **N+1 problem**: 1 query for the list plus N queries, one per item.
- **Lazy association**: related data loaded on access.
- **EAGER**: always load the association, which often still uses separate queries.
- **Statement count**: number of SQL statements run.
- **Statistics / assertion**: Hibernate counters a test can check.
- **Association**: a mapped link between entities.

## The pattern

```java
List<Book> books = em.createQuery("select b from Book b order by b.id", Book.class).getResultList(); // 1 query
for (Book b : books) {
    System.out.println(b.getTitle() + " by " + b.getAuthor().getName());   // +1 query per distinct author
}
```

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, author_id BIGINT NOT NULL REFERENCES author(id));
CREATE TABLE review (id BIGINT PRIMARY KEY, book_id BIGINT NOT NULL REFERENCES book(id), stars INT NOT NULL);
INSERT INTO author VALUES (1, 'Robert C. Martin'), (2, 'Joshua Bloch'), (3, 'Eric Evans');
INSERT INTO book VALUES (10, 'Clean Code', 1), (11, 'Clean Architecture', 1), (12, 'Effective Java', 2), (13, 'DDD', 3);
INSERT INTO review VALUES (100, 10, 5), (101, 10, 4), (102, 12, 5), (103, 13, 3), (104, 13, 4);
```

This is exactly what the log shows: 1 + N statements.

```sql run
SELECT b.id, b.title, b.author_id FROM book b ORDER BY b.id;
SELECT a.id, a.name FROM author a WHERE a.id = 1 ORDER BY a.id;
SELECT a.id, a.name FROM author a WHERE a.id = 2 ORDER BY a.id;
SELECT a.id, a.name FROM author a WHERE a.id = 3 ORDER BY a.id;
```

Author 1 appears twice but is selected once: the first-level cache dedupes by id. N is the number of **distinct** proxies initialized.

## EAGER is not a fix

With `@ManyToOne(fetch = EAGER)` and a JPQL query, Hibernate executes the JPQL as written (no join), then
immediately loads each referenced author with its own select. Same N+1, just earlier, and now in every use case.
`em.find()` with EAGER uses a join; queries do not.

## Guard it in tests

Enable `hibernate.generate_statistics=true` and assert `statistics.getPrepareStatementCount()`, or use a library like
`datasource-proxy` / `db-util` `SQLStatementCountValidator`. Locally, watch the log: in `workbench/spring-lab`
`spring.jpa.show-sql` is on, so `mvn -Dtest=Lab03* test` prints every statement.

## Exercise: N+1 on a collection

Code: load all authors (`select a from Author a order by a.id`), then call `a.getBooks().size()` on each.
Write the statements Hibernate issues: the author query, then one collection load per author
(`SELECT b.id, b.title FROM book b WHERE b.author_id = ? ORDER BY b.id;`).

```sql exercise id=n1-collection
SELECT a.id, a.name FROM author a ORDER BY a.id;
-- TODO: one collection select per author
```

```text expect id=n1-collection
id	name
1	Robert C. Martin
2	Joshua Bloch
3	Eric Evans
id	title
10	Clean Code
11	Clean Architecture
id	title
12	Effective Java
id	title
13	DDD
```

```sql solution id=n1-collection
SELECT a.id, a.name FROM author a ORDER BY a.id;
SELECT b.id, b.title FROM book b WHERE b.author_id = 1 ORDER BY b.id;
SELECT b.id, b.title FROM book b WHERE b.author_id = 2 ORDER BY b.id;
SELECT b.id, b.title FROM book b WHERE b.author_id = 3 ORDER BY b.id;
```

## Interview check

**Q: What is the N+1 problem?**
> One query loads N parent rows, then accessing a lazy association on each triggers one more query per parent: N+1 round-trips instead of one or two.

**Q: Does switching to EAGER fix it?**
> No. JPQL/Criteria queries ignore the mapping's fetch type for the query shape and load EAGER associations with secondary selects, so N+1 remains and now happens everywhere.

**Q: How do you detect N+1 before production?**
> Read the SQL log in development, enable Hibernate statistics, and assert statement counts in integration tests.

**Q: Why are there fewer than N extra queries sometimes?**
> The persistence context resolves already-loaded ids, so only distinct uninitialized proxies trigger selects.

**Q: Why does N+1 often only appear in production?**
> Tests use tiny datasets (N=2 looks fine) and an in-memory DB with no latency; production has large N and network round-trips, so 1+N becomes the dominant cost. Assert query counts in tests.
