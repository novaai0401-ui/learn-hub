---
title: JOIN FETCH and @EntityGraph
description: Load the association in the same statement, either in JPQL or declaratively on a Spring Data repository method.
minutes: 13
objectives:
  - Rewrite an N+1 query with JOIN FETCH
  - Use @EntityGraph on a Spring Data method
  - Avoid duplicate parents and MultipleBagFetchException
---

## JOIN FETCH

```java
@Query("select b from Book b join fetch b.author order by b.id")
List<Book> findAllWithAuthor();
```

`join fetch` turns the lazy association into an inner join and populates it in one pass.
Use `left join fetch` if the association may be null or the collection empty.

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, author_id BIGINT NOT NULL REFERENCES author(id));
INSERT INTO author VALUES (1, 'Robert C. Martin'), (2, 'Joshua Bloch'), (3, 'Eric Evans'), (4, 'Kent Beck');
INSERT INTO book VALUES (10, 'Clean Code', 1), (11, 'Clean Architecture', 1), (12, 'Effective Java', 2), (13, 'DDD', 3);
```

```sql run
SELECT b.id, b.title, a.id AS author_id, a.name
FROM book b
JOIN author a ON a.id = b.author_id
ORDER BY b.id;
```

## @EntityGraph

Same SQL, no JPQL. Works on derived queries too.

```java
public interface BookRepository extends JpaRepository<Book, Long> {
    @EntityGraph(attributePaths = "author")
    List<Book> findByTitleContaining(String fragment);
}
```

A **fetch graph** (`type = FETCH`, the default) treats unlisted attributes as lazy; a **load graph** keeps their mapped fetch type.
Spring Data's `attributePaths` always produce a left outer join.

## Collection fetch: duplicates

Fetching a `@OneToMany` multiplies parent rows: author 1 appears once per book.

```sql run
-- select a from Author a left join fetch a.books order by a.id
SELECT a.id, a.name, b.id AS book_id, b.title
FROM author a
LEFT JOIN book b ON b.author_id = a.id
ORDER BY a.id, b.id;
```

Hibernate 6 deduplicates parent entities automatically; in Hibernate 5 you needed `select distinct` (plus the
`PASS_DISTINCT_THROUGH=false` hint so SQL did not get `DISTINCT`).

**Two bags cannot be fetched together**: `join fetch a.books join fetch a.talks` on two `List`s throws
`MultipleBagFetchException` because the Cartesian product cannot be split back. Fetch one collection per query
(the second query hits the first-level cache), or use `Set`s knowing the product row count still explodes.

## Exercise: fix the N+1 from the previous lesson

Write the single SQL for `select a from Author a left join fetch a.books order by a.id`, but return only
`name` and `title` (nulls included for authors without books), ordered by author id then book id.

```sql exercise id=fetch-fix
-- TODO
SELECT 1;
```

```text expect id=fetch-fix
name	title
Robert C. Martin	Clean Code
Robert C. Martin	Clean Architecture
Joshua Bloch	Effective Java
Eric Evans	DDD
Kent Beck	NULL
```

```sql solution id=fetch-fix
SELECT a.name, b.title
FROM author a
LEFT JOIN book b ON b.author_id = a.id
ORDER BY a.id, b.id;
```

## Interview check

**Q: JOIN vs JOIN FETCH in JPQL?**
> A plain `join` is for filtering/projection only; the association stays lazy. `join fetch` also initializes it from the same row set.

**Q: What is MultipleBagFetchException?**
> Hibernate refuses to fetch two `List` (bag) collections in one query because the Cartesian product makes the bags ambiguous. Split into separate queries.

**Q: Fetch graph vs load graph?**
> Fetch graph: listed attributes eager, everything else lazy. Load graph: listed attributes eager, others use their mapping default.

**Q: Can you put a condition on a fetched collection, e.g. `join fetch a.books b where b.year > 2010`?**
> You should not: the managed collection would contain only the filtered elements and look like the real state (and may get orphan-removed). Use a DTO or a separate query.

**Q: Why do you sometimes need `distinct` with a collection fetch join?**
> The SQL returns one row per child, so before Hibernate 6 the parent appeared multiple times in the result list. Hibernate 6 deduplicates entity results automatically; `distinct` no longer goes to SQL.
