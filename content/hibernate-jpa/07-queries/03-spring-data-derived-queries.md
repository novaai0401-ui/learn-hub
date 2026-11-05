---
title: Spring Data derived queries and @Query
description: What findByXAndYOrderByZ turns into, existsBy/countBy/deleteBy semantics, and when to stop deriving.
minutes: 12
objectives:
  - Predict the SQL of derived query methods
  - Know that derived deleteBy loads entities first
  - Choose between derived methods, @Query and Specifications
---

## Explain it like I'm 10

Spring Data reads repository method names and builds queries from them. This lesson shows exactly what the names turn into, the meaning of exists, count and delete methods, and when a name gets too long.

Think of ordering by saying a sentence: "find books by author and year, ordered by title". The shopkeeper splits it into parts and knows what to fetch. But a sentence 20 words long becomes hard to read; then it is better to write the order down clearly.

Tiny example: findByAuthorAndYearOrderByTitle("Dahl", 1988) becomes a query with where author = ? and year = ? order by title. existsByIsbn returns true or false. deleteByAuthor("Dahl") loads every matching book first and deletes them one by one, which can be slow for many rows.

**Words to know**
- **Derived query**: a query built from a method name.
- **Subject and predicate**: the find/count/exists part, and the By... conditions.
- **existsBy / countBy**: return whether any match, or how many.
- **deleteBy**: loads matching entities and removes each one, running lifecycle callbacks.
- **@Modifying @Query**: a hand-written bulk update or delete in one statement.
- **Rule of thumb**: switch to @Query when the name gets hard to read.

## Method name parsing

```java
public interface BookRepository extends JpaRepository<Book, Long> {
    List<Book> findByAuthorNameAndPublishedGreaterThanOrderByTitleAsc(String name, int year);
    boolean existsByIsbn(String isbn);
    long countByPublished(int year);
    Optional<Book> findFirstByOrderByPriceCentsDesc();
    List<Book> findByTitleContainingIgnoreCase(String part);
    long deleteByPublishedLessThan(int year);
}
```

Spring Data parses the name at startup (typos fail fast), builds JPQL, and Hibernate turns it into SQL.

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, isbn VARCHAR(20) NOT NULL, price_cents INT NOT NULL, published INT NOT NULL, author_id BIGINT NOT NULL REFERENCES author(id));
INSERT INTO author VALUES (1, 'Robert C. Martin'), (2, 'Joshua Bloch'), (4, 'Martin Fowler');
INSERT INTO book VALUES
  (10, 'Clean Code', '111', 3500, 2008, 1),
  (11, 'Clean Architecture', '222', 3200, 2017, 1),
  (12, 'Effective Java', '333', 4500, 2018, 2),
  (14, 'Refactoring', '444', 4800, 2018, 4),
  (15, 'PoEAA', '555', 5200, 2002, 4);
```

```sql run
-- findByAuthorNameAndPublishedGreaterThanOrderByTitleAsc("Robert C. Martin", 2000)
SELECT b.id, b.title FROM book b JOIN author a ON a.id = b.author_id
WHERE a.name = 'Robert C. Martin' AND b.published > 2000
ORDER BY b.title ASC;
-- existsByIsbn("333"): select ... fetch first 1 rows
SELECT b.id FROM book b WHERE b.isbn = '333' ORDER BY b.id LIMIT 1;
-- findFirstByOrderByPriceCentsDesc()
SELECT b.id, b.title FROM book b ORDER BY b.price_cents DESC LIMIT 1;
```

## The deleteBy trap

A derived `deleteBy...` **selects** the matching entities, then calls `em.remove()` on each: N DELETE statements, but
cascades and callbacks run. For mass deletion use `@Modifying @Query("delete from Book b where ...")` (one statement, no cascades).

## Rules of thumb

* Two or three conditions: derived method.
* Joins with fetches, projections, or a name longer than a sentence: `@Query`.
* Optional filters from a search form: `Specification` or Querydsl.
* Reporting SQL: native query or jOOQ.

`Lab02_SearchEndpoint` and `Lab03_Projection` in `workbench/spring-lab` exercise repository methods; run
`mvn -Dtest=Lab03* test` and compare the logged SQL with what you predicted here.

## Exercise: containing ignore case

Write the SQL for `findByTitleContainingIgnoreCase("clean")` returning `id`, `title` (add `ORDER BY b.id` for determinism).

```sql exercise id=derived-like
-- TODO: upper/lower + like with wildcards
SELECT 1;
```

```text expect id=derived-like
id	title
10	Clean Code
11	Clean Architecture
```

```sql solution id=derived-like
SELECT b.id, b.title FROM book b WHERE upper(b.title) LIKE upper('%clean%') ORDER BY b.id;
```

## Exercise: derived delete

`deleteByPublishedLessThan(2010)` selects then removes. The SELECT returns ids 10 and 15. Write the individual DELETE
statements Hibernate then issues, then `SELECT count(*) AS remaining FROM book;`.

```sql exercise id=derived-delete
-- already ran: SELECT b.id FROM book b WHERE b.published < 2010  -> 10, 15
-- TODO: the DELETEs
SELECT count(*) AS remaining FROM book;
```

```text expect id=derived-delete
OK, 1 row affected
OK, 1 row affected
remaining
3
```

```sql solution id=derived-delete
DELETE FROM book WHERE id = 10;
DELETE FROM book WHERE id = 15;
SELECT count(*) AS remaining FROM book;
```

## Interview check

**Q: How does Spring Data implement a repository interface?**
> At startup it creates a proxy (`SimpleJpaRepository` plus query lookup); derived methods are parsed into JPQL/Criteria, `@Query` strings are validated.

**Q: What SQL does a derived `deleteBy` produce?**
> A select of matching entities followed by one delete per entity (with cascades and callbacks), not a single bulk delete.

**Q: How is `existsBy` implemented?**
> A query limited to one row (or a count in older versions), returning true if any row exists.

**Q: When do you stop using derived queries?**
> When names become unreadable, when you need fetch joins/projections/aggregates, or when filters are optional.

**Q: What happens if a derived query method name refers to a field that does not exist?**
> The application fails at startup with `PropertyReferenceException`, because Spring Data parses method names while creating the repository proxy. That is a feature: typos are caught early.
