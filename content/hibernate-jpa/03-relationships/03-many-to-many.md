---
title: "@ManyToMany and join tables"
description: The join table Hibernate generates, Set vs List write behavior, and when to replace @ManyToMany with an explicit link entity.
minutes: 12
objectives:
  - Map a many-to-many with @JoinTable and mappedBy
  - Reproduce the SQL for add/remove on a Set vs a List (bag)
  - Decide when a join entity with extra columns is required
---

## Explain it like I'm 10

Many-to-many means each item on one side can link to many on the other, like students and clubs. The database uses a middle table of pairs. If you need extra details about each pair, make that middle table a real entity.

Think of a club sign-up board. Each line says "Ana joined Chess", "Ana joined Art", "Bo joined Chess". The board is the join table. If you also want "joined on Monday", that line needs more columns, so it becomes its own thing.

Tiny example: students_clubs holds (student_id, club_id). Removing one club from a Set deletes one row. With a List, Hibernate may delete all of Ana's rows and insert the rest again. Cascading REMOVE could delete the Chess club itself when Ana is deleted, which is never what you want.

**Words to know**
- **@ManyToMany**: many entities on both sides.
- **Join table**: a table of pairs linking two tables.
- **@JoinTable**: names the join table and its columns.
- **Set vs List**: sets allow targeted row deletes; lists often rewrite everything.
- **Cascade REMOVE**: deleting related entities too; dangerous here.
- **Link entity**: an entity for the join table, so it can have extra fields.

## Mapping

```java
@Entity class Book {
    @Id Long id; String title;
    @ManyToMany
    @JoinTable(name = "book_category",
        joinColumns = @JoinColumn(name = "book_id"),
        inverseJoinColumns = @JoinColumn(name = "category_id"))
    Set<Category> categories = new HashSet<>();        // owning side; use Set, not List
}
@Entity class Category {
    @Id Long id; String name;
    @ManyToMany(mappedBy = "categories") Set<Book> books = new HashSet<>();
}
```

```sql setup
CREATE TABLE books (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL);
CREATE TABLE categories (id BIGINT PRIMARY KEY, name VARCHAR(80) NOT NULL);
CREATE TABLE book_category (
  book_id BIGINT NOT NULL REFERENCES books(id),
  category_id BIGINT NOT NULL REFERENCES categories(id),
  PRIMARY KEY (book_id, category_id)
);
INSERT INTO books VALUES (1, 'Clean Code'), (2, 'Effective Java'), (3, 'DDD');
INSERT INTO categories VALUES (10, 'Java'), (11, 'Craft'), (12, 'Architecture');
INSERT INTO book_category VALUES (1, 10), (1, 11), (2, 10), (3, 12);
```

Hibernate's DDL for the join table has a composite PK on `(book_id, category_id)` **only for a `Set`**; a `List` (bag)
gets no PK and permits duplicates.

```sql run
-- book.getCategories() lazy init: select c1_0.book_id, c1_1.id, c1_1.name from book_category c1_0 join categories c1_1 on c1_1.id=c1_0.category_id where c1_0.book_id=?
SELECT c.id, c.name FROM book_category bc JOIN categories c ON c.id = bc.category_id
WHERE bc.book_id = 1 ORDER BY c.id;
```

## Set vs List on write

```sql run
-- Set: book1.getCategories().add(architecture) -> one targeted insert
INSERT INTO book_category (book_id, category_id) VALUES (1, 12);
-- Set: book1.getCategories().remove(craft) -> one targeted delete
DELETE FROM book_category WHERE book_id = 1 AND category_id = 11;
SELECT category_id FROM book_category WHERE book_id = 1 ORDER BY category_id;
```

With a `List` (bag), `remove(x)` becomes: `delete from book_category where book_id=?` (all rows) followed by one insert
per remaining element. On a book with 50 categories that is 51 statements to remove one link.

## Cascade on `@ManyToMany`: never `REMOVE`

`CascadeType.REMOVE` (or `ALL`) on a many-to-many deletes the *other* entity — removing a book would delete the `Java`
category shared by other books. Only cascade `PERSIST`/`MERGE` if at all; removal of the **link** is implicit when you
remove from the owning collection.

```sql run
-- em.remove(book1): Hibernate first clears the link rows, then the book. Categories untouched.
DELETE FROM book_category WHERE book_id = 1;
DELETE FROM books WHERE id = 1;
SELECT count(*) AS categories_left FROM categories;
```

## When you need a link entity

The moment the link carries data (`addedAt`, `position`, `primary`), `@ManyToMany` cannot model it. Replace it with
two `@OneToMany`/`@ManyToOne` pairs through `BookCategory { @EmbeddedId BookCategoryId id; Instant addedAt; }`.
Many teams do this from day one — it also gives you a place for `@Version` and auditing.

## Exercise 1: categories with their book counts

JPQL `select c.name, count(b) from Category c left join c.books b group by c.name order by c.name`. Write the SQL
(join table then books; categories with no books show 0).

```sql exercise id=m2m-counts
-- TODO
```

```text expect id=m2m-counts
name	n
Architecture	1
Craft	1
Java	2
```

```sql solution id=m2m-counts
SELECT c.name, count(bc.book_id) AS n
FROM categories c LEFT JOIN book_category bc ON bc.category_id = c.id
GROUP BY c.name ORDER BY c.name;
```

## Exercise 2: the bag rewrite, reproduced

Pretend `Book.categories` is a `List`. `book1.getCategories().remove(craft)` emits a delete of **all** of book 1's
links and a re-insert of the survivors. Write those statements, then list book 1's `category_id`s ordered.

```sql exercise id=m2m-bag
-- TODO
```

```text expect id=m2m-bag
OK, 2 rows affected
OK, 1 row affected
category_id
10
```

```sql solution id=m2m-bag
DELETE FROM book_category WHERE book_id = 1;
INSERT INTO book_category (book_id, category_id) VALUES (1, 10);
SELECT category_id FROM book_category WHERE book_id = 1 ORDER BY category_id;
```

## Exercise 3: the link entity with a composite key

The team replaces `@ManyToMany` with a link entity that carries data:

```java
@Embeddable
public class BookCategoryId implements Serializable {
    Long bookId; Long categoryId;
    // equals/hashCode over BOTH fields are mandatory for a composite id
}

@Entity @Table(name = "book_category_link")
public class BookCategory {
    @EmbeddedId BookCategoryId id;
    @ManyToOne(fetch = LAZY) @MapsId("bookId")     Book book;       // column book_id
    @ManyToOne(fetch = LAZY) @MapsId("categoryId") Category category; // column category_id
    Instant addedAt;
}
```

Write the DDL Hibernate derives (`book_id`, `category_id` as `BIGINT NOT NULL` foreign keys, `added_at DATE NOT NULL`
for this exercise, primary key over both id columns). Then persist two links: book 2 in category 11 on `2024-05-01`, and
book 2 in category 12 on `2024-05-02`. Finally list book 2's categories by name with `added_at`, ordered by `added_at`,
as `select c.name, bc.addedAt from BookCategory bc join bc.category c where bc.book.id = 2 order by bc.addedAt`.

```sql exercise id=m2m-link-entity
-- TODO: CREATE TABLE book_category_link, two INSERTs, then the query
```

```text expect id=m2m-link-entity
OK
OK, 1 row affected
OK, 1 row affected
name	added_at
Craft	2024-05-01
Architecture	2024-05-02
```

```sql solution id=m2m-link-entity
CREATE TABLE book_category_link (
  book_id BIGINT NOT NULL REFERENCES books(id),
  category_id BIGINT NOT NULL REFERENCES categories(id),
  added_at DATE NOT NULL,
  PRIMARY KEY (book_id, category_id)
);
INSERT INTO book_category_link (added_at, book_id, category_id) VALUES ('2024-05-01', 2, 11);
INSERT INTO book_category_link (added_at, book_id, category_id) VALUES ('2024-05-02', 2, 12);
SELECT c.name, bc.added_at::text AS added_at
FROM book_category_link bc JOIN categories c ON c.id = bc.category_id
WHERE bc.book_id = 2
ORDER BY bc.added_at;
```

`@IdClass(BookCategoryId.class)` is the alternative: two `@Id` fields directly on the entity, and the id class only mirrors
them. `@EmbeddedId` is more common because the key is one object you can pass to `em.find(BookCategory.class, key)`.

## Interview check

**Q: Why prefer `Set` over `List` for `@ManyToMany`?**
> A `List` without an order column is a bag: Hibernate cannot address a single row, so any removal rewrites the whole
> collection, and the join table gets no primary key (duplicates possible). A `Set` yields targeted inserts/deletes and a composite PK.

**Q: What happens with `CascadeType.REMOVE` on a many-to-many?**
> Deleting one side deletes the associated entities on the other side, which are shared with other owners — data loss
> or FK violations. Never cascade REMOVE across many-to-many.

**Q: When do you replace `@ManyToMany` with an entity?**
> As soon as the association needs attributes (timestamps, ordering, status) or its own identity/versioning, or when
> you want to page/query the links. Two many-to-ones through a link entity is the standard refactoring.

**Q: Why does removing one element from a `List` `@ManyToMany` delete all join rows?**
> A `List` without an order column is a bag: Hibernate cannot identify the single row, so it deletes every join row for the owner and re-inserts the rest. A `Set` deletes just one row.

**Q: Which side owns a bidirectional `@ManyToMany`?**
> The side without `mappedBy` (the one with `@JoinTable`). Only changes on that side are written to the join table, so keep both sides in sync with helper methods.
