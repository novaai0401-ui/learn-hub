---
title: Cartesian products from multiple fetch joins
description: Why fetching two collections multiplies rows, how to measure it, and the split-query fix.
minutes: 11
objectives:
  - Compute the row count of a double collection fetch
  - Split fetches into one query per collection
  - Recognize the same problem in @EntityGraph and EAGER mappings
---

## Explain it like I'm 10

If you fetch two separate child lists in one query, the rows multiply. Every item from the first list is paired with every item from the second. This makes results huge and slow.

Think of a party where every child must shake hands with every adult. With 3 children and 4 adults, that is 12 handshakes, even though you only wanted to know who came.

Tiny example: an Author with 10 books and 5 awards. Join fetching both returns 10 times 5 = 50 rows just for one author. With 100 authors, that is 5,000 rows. The fix is to split it: one query fetches authors with books, a second fetches the same authors with awards. That gives about 10 plus 5 rows per author.

**Words to know**
- **Cartesian product**: every row of one set combined with every row of another.
- **Collection fetch**: loading a to-many association with a join.
- **MultipleBagFetchException**: Hibernate's error when you fetch two Lists at once.
- **Bag**: an unordered List mapping that allows duplicates.
- **Split query**: loading each collection in its own query.
- **Row count**: the number of rows the database returns.

## Rows multiply

An author with 3 books and 4 talks, fetched as `left join fetch a.books left join fetch a.talks` (Sets to dodge
`MultipleBagFetchException`), returns 3 x 4 = 12 rows for one author. Ten such authors with 50 books and 50 talks each:
25,000 rows to build 10 objects.

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(80) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, author_id BIGINT NOT NULL REFERENCES author(id), title VARCHAR(80) NOT NULL);
CREATE TABLE talk (id BIGINT PRIMARY KEY, author_id BIGINT NOT NULL REFERENCES author(id), topic VARCHAR(80) NOT NULL);
INSERT INTO author VALUES (1, 'Martin Fowler'), (2, 'Kent Beck');
INSERT INTO book VALUES (10, 1, 'Refactoring'), (11, 1, 'PoEAA'), (12, 1, 'UML Distilled'), (13, 2, 'TDD by Example');
INSERT INTO talk VALUES (20, 1, 'Microservices'), (21, 1, 'Event Sourcing'), (22, 1, 'CI'), (23, 1, 'DSLs'), (24, 2, 'XP'), (25, 2, '3X');
```

```sql run
SELECT a.id, count(*) AS rows_returned
FROM author a
LEFT JOIN book b ON b.author_id = a.id
LEFT JOIN talk t ON t.author_id = a.id
GROUP BY a.id
ORDER BY a.id;
```

## Split the fetch

Fetch each collection in its own query. The second query finds the authors already managed in the persistence context
and just initializes their other collection.

```java
List<Author> authors = em.createQuery(
    "select distinct a from Author a left join fetch a.books where a.id in :ids", Author.class)
    .setParameter("ids", ids).getResultList();
em.createQuery("select distinct a from Author a left join fetch a.talks where a.id in :ids", Author.class)
    .setParameter("ids", ids).getResultList();   // same instances, talks now initialized
```

Rows: books + talks (7 + 6 = 13 here) instead of the sum of products. `@BatchSize` on both collections achieves the same with less code.

## Exercise: count the split rows

Write the two split queries for both authors (columns `author_id`, `title` and then `author_id`, `topic`, ordered by
author_id then child id) so the learner can see 4 + 6 rows instead of 14.

```sql exercise id=split-fetch
-- TODO: one query per collection
SELECT 1;
```

```text expect id=split-fetch
author_id	title
1	Refactoring
1	PoEAA
1	UML Distilled
2	TDD by Example
author_id	topic
1	Microservices
1	Event Sourcing
1	CI
1	DSLs
2	XP
2	3X
```

```sql solution id=split-fetch
SELECT a.id AS author_id, b.title FROM author a LEFT JOIN book b ON b.author_id = a.id ORDER BY a.id, b.id;
SELECT a.id AS author_id, t.topic FROM author a LEFT JOIN talk t ON t.author_id = a.id ORDER BY a.id, t.id;
```

## Interview check

**Q: Why not fetch every collection in one query?**
> Independent collections joined together produce a Cartesian product: row count is the product of collection sizes, wasting bandwidth and memory.

**Q: How do you load an aggregate with two collections efficiently?**
> One query per collection (the persistence context stitches them together) or @BatchSize/SUBSELECT fetching.

**Q: Why does switching List to Set "fix" MultipleBagFetchException but not the problem?**
> Sets can be de-duplicated so Hibernate allows it, but the SQL still returns the full Cartesian product.

**Q: How do you spot a Cartesian product in a log?**
> One query with two collection joins returning rows = parents x childrenA x childrenB, and a result much bigger than any table involved; enable statistics or check `rows` in EXPLAIN ANALYZE.

**Q: Does `@Fetch(FetchMode.SUBSELECT)` help here?**
> Yes: each collection is loaded by its own query keyed by the parent query, so you get 1 + one query per collection instead of a multiplied result.
