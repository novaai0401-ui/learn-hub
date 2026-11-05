---
title: DTO projections and paginating with fetch joins
description: Select only the columns a screen needs, and why "firstResult/maxResults specified with collection fetch" means in-memory paging.
minutes: 14
objectives:
  - Write constructor-expression and interface projections
  - Explain HHH90003004 / HHH000104 in-memory pagination
  - Apply the two-query pagination pattern
---

## Explain it like I'm 10

If a screen needs only a few fields, load only those into a small plain object, instead of full entities. And be careful when paging results that also fetch a collection, because Hibernate may load everything and page in memory.

Think of ordering at a café. You want a coffee, not the whole menu with every ingredient list. A DTO is asking for just the coffee. Paging with a collection fetch is like asking for "the first 10 families, with all their children" when the waiter brings every family in the town and then counts 10.

Tiny example: select new BookRow(b.title, a.name) from Book b join b.author a returns just 2 columns, skipping the isbn and the long blurb. A join fetch with setMaxResults(10) logs "firstResult/maxResults specified with collection fetch; applying in memory". The fix is to page the ids first, then fetch those 10.

**Words to know**
- **DTO (data transfer object)**: a simple object holding only needed fields.
- **Projection**: selecting only some columns or values.
- **Constructor expression**: select new ... in JPQL to build DTOs.
- **Pagination**: returning results one page at a time.
- **setFirstResult / setMaxResults**: offset and page size in JPA.
- **In-memory paging**: loading all rows, then cutting the page in Java.

## DTO projections

Read-only screens rarely need managed entities. A projection selects only the needed columns, creates no snapshots
and cannot trigger lazy loads.

```java
public record BookRow(String title, String authorName) {}

@Query("select new com.example.BookRow(b.title, a.name) from Book b join b.author a order by b.title")
List<BookRow> findRows();

// Spring Data interface / record projection, derived:
interface TitleOnly { String getTitle(); }
List<TitleOnly> findByAuthorName(String name);
```

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, isbn VARCHAR(20), blurb TEXT, author_id BIGINT NOT NULL REFERENCES author(id));
INSERT INTO author VALUES (1, 'Robert C. Martin'), (2, 'Joshua Bloch'), (3, 'Eric Evans');
INSERT INTO book VALUES
  (10, 'Clean Code', '978-0132350884', 'long text...', 1),
  (11, 'Clean Architecture', '978-0134494166', 'long text...', 1),
  (12, 'Effective Java', '978-0134685991', 'long text...', 2),
  (13, 'DDD', '978-0321125217', 'long text...', 3),
  (14, 'The Clean Coder', '978-0137081073', 'long text...', 1);
```

```sql run
-- constructor expression: two columns, no blurb, no entity
SELECT b.title, a.name FROM book b JOIN author a ON a.id = b.author_id ORDER BY b.title;
```

This is what `Lab03_Projection` in the workbench checks: `mvn -Dtest=Lab03* test` fails until your repository method
selects only two columns. Read the SQL Hibernate logs to confirm the select list.

## Pagination with a collection fetch

```java
@Query("select a from Author a left join fetch a.books")
Page<Author> findAll(Pageable p);   // WARN: firstResult/maxResults specified with collection fetch; applying in memory
```

SQL `LIMIT` applies to **rows**, not authors, so Hibernate drops the LIMIT, loads everything and pages in memory. On a big table
that is an outage. Hibernate 6 can be told to fail instead: `hibernate.query.fail_on_pagination_over_collection_fetch=true`.

**Fix: two queries.** Page the ids, then fetch the graph for just those ids.

```java
@Query("select a.id from Author a order by a.id")
Page<Long> pageIds(Pageable p);

@Query("select distinct a from Author a left join fetch a.books where a.id in :ids order by a.id")
List<Author> findWithBooks(List<Long> ids);
```

```sql run
SELECT a.id FROM author a ORDER BY a.id LIMIT 2 OFFSET 0;
SELECT a.id, a.name, b.title FROM author a LEFT JOIN book b ON b.author_id = a.id WHERE a.id IN (1, 2) ORDER BY a.id, b.id;
```

## Exercise: page 2 of a projection

Write the SQL for page index 1, size 2 of
`select new BookRow(b.title, a.name) from Book b join b.author a order by b.title`.

```sql exercise id=dto-page
-- TODO: LIMIT/OFFSET on a projection is safe
SELECT 1;
```

```text expect id=dto-page
title	name
DDD	Eric Evans
Effective Java	Joshua Bloch
```

```sql solution id=dto-page
SELECT b.title, a.name
FROM book b
JOIN author a ON a.id = b.author_id
ORDER BY b.title
LIMIT 2 OFFSET 2;
```

## Exercise: the count query

`Page<T>` also runs a count. Write the count Spring Data derives for the same query (column `cnt`).

```sql exercise id=dto-count
-- TODO
SELECT 1;
```

```text expect id=dto-count
cnt
5
```

```sql solution id=dto-count
SELECT count(b.id) AS cnt FROM book b JOIN author a ON a.id = b.author_id;
```

## Interview check

**Q: Why are DTO projections faster than entities for read screens?**
> Fewer columns transferred, no persistence-context entries, no snapshots for dirty checking, and no accidental lazy loading.

**Q: What does "firstResult/maxResults specified with collection fetch; applying in memory" mean?**
> The LIMIT was dropped because rows are multiplied by the collection join; Hibernate fetched everything and paginated in the JVM.

**Q: How do you paginate entities with a fetched collection?**
> Page the parent ids first, then fetch the parents with their collection `where id in (:ids)`; or page parents and rely on @BatchSize for children.

**Q: `Page` vs `Slice` in Spring Data?**
> `Page` runs an extra count query to know the total; `Slice` fetches size+1 rows only to know whether a next page exists.

**Q: Interface projection vs class (DTO) projection in Spring Data?**
> Closed interface projections select only the listed columns, backed by a proxy; class/record projections use a constructor expression. Open projections with SpEL load the whole entity and lose the benefit.
