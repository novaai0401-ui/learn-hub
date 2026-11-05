---
title: "@ManyToOne and @OneToMany: the owning side"
description: The foreign key lives on the many side, mappedBy makes the collection a mirror, and what goes wrong with a unidirectional @OneToMany.
minutes: 14
objectives:
  - Map the FK with @ManyToOne/@JoinColumn and mirror it with @OneToMany(mappedBy)
  - Explain owning vs inverse side and which one Hibernate writes
  - Describe the extra join table / extra UPDATEs a unidirectional @OneToMany causes
---

## Explain it like I'm 10

Many books can belong to one author. In the database, each book row stores its author's id. In Java, you can map that link from the book side, the author side, or both, and one side must own it.

Think of a class photo list. Each child's card says "my teacher is Mrs Lee". The teacher might keep her own list of children, but that is only a copy; the real truth is written on each child's card.

Tiny example: books has a column author_id. Book has @ManyToOne Author author: this side owns the link. Author has @OneToMany(mappedBy = "author") List<Book> books: a mirror. Adding a book only to author.books and not setting book.author saves nothing. A one-to-many with no mappedBy makes Hibernate use an extra join table and extra statements.

**Words to know**
- **@ManyToOne**: many of this entity point to one of another.
- **@OneToMany**: one entity has many of another.
- **Foreign key**: a column pointing to another table's primary key.
- **Owning side**: the side whose field Hibernate uses to write the foreign key.
- **mappedBy**: marks the inverse side and names the owning field.
- **Bidirectional / unidirectional**: mapped on both sides, or only one.

## The relational truth

A one-to-many is **always** a foreign key on the *many* table. There is nothing on the *one* side. JPA mirrors this:
the `@ManyToOne` **owns** the relationship (its column is written); the `@OneToMany(mappedBy = ...)` is a read-only
view computed from it.

```java
@Entity
public class Author {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE) Long id;
    String name;

    @OneToMany(mappedBy = "author")          // inverse side: no column, no join table
    List<Book> books = new ArrayList<>();
}

@Entity
public class Book {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE) Long id;
    String title;

    @ManyToOne(fetch = FetchType.LAZY)       // ALWAYS make it LAZY; default is EAGER
    @JoinColumn(name = "author_id", nullable = false)
    Author author;                            // owning side
}
```

```sql setup
CREATE TABLE authors (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL);
CREATE TABLE books (
  id BIGINT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  author_id BIGINT NOT NULL REFERENCES authors(id)
);
INSERT INTO authors VALUES (1, 'Robert C. Martin'), (2, 'Joshua Bloch'), (3, 'Eric Evans');
INSERT INTO books VALUES (10, 'Clean Code', 1), (11, 'Clean Architecture', 1), (12, 'Effective Java', 2);
```

## Writing through the owning side

```java
Book b = new Book("Clean Agile");
b.setAuthor(em.getReference(Author.class, 1L));   // getReference: proxy, NO select for the author
em.persist(b);
```

```sql run
-- getReference(Author, 1) issues nothing. persist(b) at flush:
INSERT INTO books (id, title, author_id) VALUES (13, 'Clean Agile', 1);
SELECT id, title, author_id FROM books WHERE author_id = 1 ORDER BY id;
```

Adding the book only to `author.getBooks().add(b)` **without** `b.setAuthor(author)` writes nothing: the inverse side
is ignored by the flush. This is the most common "my relationship did not save" bug.

## Reading from either side

```sql run
-- book.getAuthor().getName() on a LAZY proxy -> one select by id when first accessed
SELECT id, name FROM authors WHERE id = 1;
-- author.getBooks() first access -> select ... from books where author_id=?
SELECT id, title FROM books WHERE author_id = 1 ORDER BY id;
```

## Unidirectional `@OneToMany` — the anti-pattern

```java
@OneToMany                              // no mappedBy, no @JoinColumn
List<Book> books;                       // Hibernate creates a JOIN TABLE authors_books(author_id, books_id)
```

```java
@OneToMany
@JoinColumn(name = "author_id")         // FK on books, but the collection owns it
List<Book> books;
```

The second variant avoids the join table but Hibernate inserts the book **with `author_id = NULL`** and then issues an
extra `UPDATE books SET author_id=? WHERE id=?` per element — and the column cannot be `NOT NULL`. Removing an element
issues an `UPDATE ... SET author_id = NULL`. Prefer the bidirectional mapping or a plain `@ManyToOne` only.

```sql run
-- unidirectional @OneToMany @JoinColumn: persist(author) with two new books emits
INSERT INTO books (id, title, author_id) VALUES (14, 'DDD Distilled', 3);   -- (in reality author_id NULL first...)
-- ...then one UPDATE per element:
UPDATE books SET author_id = 3 WHERE id = 14;
SELECT id, title, author_id FROM books WHERE id = 14;
```

## Exercise 1: bidirectional insert

An `Author` "Martin Fowler" (id 4) is persisted together with a `Book` "Refactoring" (id 15) via proper
`book.setAuthor(author)`. With SEQUENCE ids both inserts run at flush, parent first (FK order). Write both inserts,
then list all books of authors with `name` starting with `'M'`, ordered by title — the SQL for
`select b from Book b join b.author a where a.name like 'M%' order by b.title`.

```sql exercise id=bidir-insert
-- TODO: insert author 4 then book 15, then the join query (select b.id, b.title, a.name)
```

```text expect id=bidir-insert
OK, 1 row affected
OK, 1 row affected
id	title	name
15	Refactoring	Martin Fowler
```

```sql solution id=bidir-insert
INSERT INTO authors (id, name) VALUES (4, 'Martin Fowler');
INSERT INTO books (id, title, author_id) VALUES (15, 'Refactoring', 4);
SELECT b.id, b.title, a.name FROM books b JOIN authors a ON a.id = b.author_id
WHERE a.name LIKE 'M%' ORDER BY b.title;
```

## Exercise 2: count children without loading them

`author.getBooks().size()` loads the entire collection. The right tool is a query:
`select a.name, count(b) from Author a left join a.books b group by a.name order by a.name`.
Write the SQL. Authors with zero books must appear with `0`.

```sql exercise id=count-books
-- TODO
```

```text expect id=count-books
name	n
Eric Evans	0
Joshua Bloch	1
Robert C. Martin	2
```

```sql solution id=count-books
SELECT a.name, count(b.id) AS n
FROM authors a LEFT JOIN books b ON b.author_id = a.id
GROUP BY a.name ORDER BY a.name;
```

> **Workbench.** Add an `Author` entity to the spring-lab and make `Book.author` a `@ManyToOne(fetch = LAZY)`.
> Then call `GET /api/books` and watch: one select for books, and — if your JSON serializer touches `getAuthor()` —
> one select **per book**. That is the N+1 problem; module 6 fixes it. (With `open-in-view=false` you will instead get a
> `LazyInitializationException`; that is module 5.)

## Interview check

**Q: Which side of a bidirectional one-to-many is the owning side and why?**
> The `@ManyToOne` side, because that is where the foreign-key column physically lives. `mappedBy` marks the other side
> as inverse: Hibernate reads it but never writes based on it.

**Q: I added the child to `parent.getChildren()` and saved the parent; the FK is NULL. Why?**
> You set only the inverse side. The owning `child.setParent(parent)` was never called, so the flush wrote `NULL`.
> Use a helper `addChild()` that sets both sides.

**Q: Why avoid unidirectional `@OneToMany`?**
> Without `@JoinColumn` it creates a join table for what is a simple FK. With `@JoinColumn` it inserts children with a
> NULL FK then issues one UPDATE per child, and the FK cannot be NOT NULL. A `@ManyToOne` (optionally mirrored by
> `mappedBy`) is cheaper and correct.

**Q: Why should `@ManyToOne` be LAZY if the default is EAGER?**
> EAGER forces a join or extra select on *every* load of the child, even when the parent is not needed, and composes badly
> (eager chains load whole graphs). LAZY lets the use case decide via `JOIN FETCH` or entity graphs.

**Q: How do you set a FK without loading the parent?**
> `em.getReference(Author.class, id)` (Spring Data `getReferenceById`) returns an uninitialized proxy; assigning it to `book.author` writes the FK at flush with no SELECT.
