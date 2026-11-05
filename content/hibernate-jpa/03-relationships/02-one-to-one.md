---
title: "@OneToOne and shared primary keys"
description: FK-based vs shared-PK one-to-one, why the inverse side cannot be lazy, and @MapsId as the fix.
minutes: 10
objectives:
  - Map a one-to-one with @JoinColumn or with @MapsId
  - Explain why a mappedBy @OneToOne is effectively EAGER
  - Choose the parent/child direction that gives lazy loading where you need it
---

## Explain it like I'm 10

A one-to-one link pairs exactly one row with one row, like a user and their profile. There are two ways to store it, and one has a surprising performance catch.

Think of a coat and its peg. Either each peg has a label saying which coat (a foreign key column), or the peg number is the same as the coat number (a shared primary key).

Tiny example: users(id 1) and profiles(user_id 1). With @MapsId, the profile's id is the user's id, so no extra column is needed. On the side without the foreign key, Hibernate cannot know whether a profile exists without checking the database, so it cannot give you a lazy empty placeholder and must query anyway.

**Words to know**
- **@OneToOne**: exactly one related entity on each side.
- **FK-based one-to-one**: one table has a unique foreign key column.
- **Shared primary key**: both rows use the same id value.
- **@MapsId**: makes the child's id come from its parent.
- **Lazy loading**: fetching related data only when used.
- **Inverse side**: the side marked with mappedBy, which does not hold the key.

## Two physical layouts

```java
// (A) foreign key on the child, unique
@Entity class Book {
    @Id Long id;
    @OneToOne(fetch = LAZY) @JoinColumn(name = "details_id", unique = true)
    BookDetails details;                       // owning side
}
@Entity class BookDetails {
    @Id Long id;
    @OneToOne(mappedBy = "details") Book book; // inverse: CANNOT be lazy (see below)
}

// (B) shared primary key: child PK == parent PK
@Entity class BookDetails {
    @Id Long id;                               // same value as book.id
    @MapsId
    @OneToOne(fetch = LAZY) @JoinColumn(name = "id")
    Book book;
    String isbn; int pages;
}
```

```sql setup
CREATE TABLE books (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL);
CREATE TABLE book_details (
  id BIGINT PRIMARY KEY REFERENCES books(id),   -- (B) shared PK: id is both PK and FK
  isbn VARCHAR(20) NOT NULL,
  pages INTEGER NOT NULL
);
INSERT INTO books VALUES (1, 'Clean Code'), (2, 'Effective Java'), (3, 'No details yet');
INSERT INTO book_details VALUES (1, '9780132350884', 464), (2, '9780134685991', 412);
```

## Why the inverse `@OneToOne` cannot be lazy

For `book.getDetails()` on an inverse (`mappedBy`) side Hibernate must decide whether to put a **proxy or `null`**
into the field. It cannot know if a row exists without querying `book_details where book_id = ?`. So it queries —
immediately — for every loaded `Book`. Lazy is honored only when Hibernate already knows the key, i.e. on the
**owning** side or with `@MapsId`, where the child's id equals the parent's id and `optional = false`.

```sql run
-- Layout (B): em.find(Book.class, 1) -> one select; book.getDetails() is a proxy with id=1 (known!), resolved on access:
SELECT id, title FROM books WHERE id = 1;
SELECT id, isbn, pages FROM book_details WHERE id = 1;
```

```sql run
-- Inverse side (A) for book 3: Hibernate needs this probe to know whether to set null -> runs eagerly:
SELECT id, isbn, pages FROM book_details WHERE id = 3;
```

(Empty result: the field is set to `null`, but the select still ran.)

## Persisting with `@MapsId`

```java
Book b = em.find(Book.class, 3L);
BookDetails d = new BookDetails();
d.setBook(b);              // @MapsId copies b.id into d.id — no generator on BookDetails
d.setIsbn("000"); d.setPages(100);
em.persist(d);
```

```sql run
INSERT INTO book_details (isbn, pages, id) VALUES ('000', 100, 3);
SELECT b.id, b.title, d.isbn FROM books b LEFT JOIN book_details d ON d.id = b.id ORDER BY b.id;
```

## Exercise: one-to-one join fetch

JPQL `select b from Book b left join fetch b.details order by b.id` loads books and details in a single statement.
Write the SQL selecting `b.id, b.title, d.pages` (books without details show `NULL`).

```sql exercise id=one-to-one-fetch
-- TODO
```

```text expect id=one-to-one-fetch
id	title	pages
1	Clean Code	464
2	Effective Java	412
3	No details yet	NULL
```

```sql solution id=one-to-one-fetch
SELECT b.id, b.title, d.pages FROM books b LEFT JOIN book_details d ON d.id = b.id ORDER BY b.id;
```

## Interview check

**Q: Why is a `mappedBy` `@OneToOne` loaded eagerly even with `fetch = LAZY`?**
> Hibernate must set either a proxy or `null`, and it cannot know which without a query, since the FK is on the other table.
> Fix: make the parent own the FK, use `@MapsId` (shared PK) with `optional = false`, or use bytecode enhancement with `@LazyToOne(NO_PROXY)`.

**Q: What does `@MapsId` do?**
> It tells Hibernate the entity's `@Id` is derived from the associated entity's id: the child's PK column is also the FK.
> No generator is needed on the child, and the parent→child reference can be lazy because the key is known.

**Q: When would you merge a one-to-one into a single table instead?**
> When the "child" is always loaded with the parent and has no independent lifecycle — then it is an `@Embeddable`.
> Split only for optional/large/secured data (e.g. rarely-read blobs, PII).

**Q: How would you make the child side of a one-to-one actually lazy?**
> Map it from the FK-owning side only, or share the primary key with `@MapsId` and load the child by id when needed; bytecode enhancement with `@LazyToOne`/enhanced lazy loading is the heavier alternative.

**Q: What constraint should back a `@OneToOne` FK column?**
> A UNIQUE constraint on the FK column (or the shared PK). Without it the database allows two rows per parent and Hibernate throws on load when it finds more than one.
