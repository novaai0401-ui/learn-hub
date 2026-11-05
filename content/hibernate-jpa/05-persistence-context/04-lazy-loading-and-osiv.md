---
title: Lazy proxies, LazyInitializationException and open-session-in-view
description: What a lazy association really is, why it explodes outside a transaction, and why spring.jpa.open-in-view should be false.
minutes: 14
objectives:
  - Explain proxies and persistent collections as lazy placeholders
  - Diagnose LazyInitializationException and fix it properly
  - Argue against open-session-in-view in production
---

## Explain it like I'm 10

Lazy loading means Hibernate does not load related data until you actually use it. That saves work, but if you try to use it after the database session has closed, you get an error. One Spring setting hides this by keeping the session open too long.

Think of a library book with a note: "chapter 2 is in the back room, ask the librarian". If you read the note while the library is open, the librarian fetches it. If you read it at home, nobody can fetch it: that is LazyInitializationException. Keeping the library open all evening fixes it but wastes staff.

Tiny example: load an Author and close the transaction, then call author.getBooks().size(), and it fails. With spring.jpa.open-in-view on, it works, but the web page runs hidden queries while rendering and holds a database connection the whole request.

**Words to know**
- **Lazy loading**: loading an association on first access.
- **Proxy / placeholder**: a stand-in object that loads real data when used.
- **LazyInitializationException**: error when lazy data is accessed after the session closed.
- **FetchType.LAZY / EAGER**: load later, or load immediately.
- **OSIV (open-session-in-view)**: keeps the session open through the whole web request.
- **Fetch plan**: deciding up front which data a use case loads.

## What lazy means

`@ManyToOne(fetch = LAZY)` puts a **proxy** (a generated subclass with only the id set) into the field.
`@OneToMany` collections are lazy by default and hold a `PersistentBag`/`PersistentSet` wrapper.
The first call that needs data (`getName()`, `size()`, iteration) issues a SELECT through the session that loaded the owner.

```java run
import java.util.function.Supplier;

public class LazyProxy {
    interface Author { long id(); String name(); }
    static boolean sessionOpen = true;
    static int selects = 0;

    static Author proxy(long id) {
        return new Author() {
            String name;                         // not loaded yet
            public long id() { return id; }      // id is known without SQL
            public String name() {
                if (name == null) {
                    if (!sessionOpen) throw new IllegalStateException(
                        "LazyInitializationException: could not initialize proxy [Author#" + id + "] - no Session");
                    selects++; name = "Robert C. Martin";
                }
                return name;
            }
        };
    }

    public static void main(String[] args) {
        Author a = proxy(1);
        System.out.println("id without SQL: " + a.id() + ", selects=" + selects);
        System.out.println("name: " + a.name() + ", selects=" + selects);
        Author b = proxy(2);
        sessionOpen = false;                      // @Transactional method returned
        try { b.name(); } catch (IllegalStateException e) { System.out.println(e.getMessage()); }
    }
}
```

```sql setup
CREATE TABLE author (id BIGINT PRIMARY KEY, name VARCHAR(120) NOT NULL);
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, author_id BIGINT NOT NULL REFERENCES author(id));
INSERT INTO author VALUES (1, 'Robert C. Martin'), (2, 'Joshua Bloch');
INSERT INTO book VALUES (10, 'Clean Code', 1), (11, 'Clean Architecture', 1), (12, 'Effective Java', 2);
```

```sql run
-- em.find(Book, 10): author is a proxy, only author_id is read
SELECT b.id, b.title, b.author_id FROM book b WHERE b.id = 10 ORDER BY b.id;
-- book.getAuthor().getName(): proxy initialization
SELECT a.id, a.name FROM author a WHERE a.id = 1 ORDER BY a.id;
```

## LazyInitializationException

Thrown when a proxy or collection is touched after its session closed: typically a controller or Jackson serializer
reading `book.getAuthor().getName()` after the `@Transactional` service returned.

**Wrong fixes:** `FetchType.EAGER` (loads everywhere, causes N+1 elsewhere), `hibernate.enable_lazy_load_no_trans`
(opens a new connection per lazy load), open-session-in-view.
**Right fixes:** fetch what the use case needs inside the transaction (`JOIN FETCH`, `@EntityGraph`), or return a **DTO**.

## Open-session-in-view (OSIV)

Spring Boot enables `spring.jpa.open-in-view=true` by default (and logs a warning). The EntityManager stays open for the
whole web request, so lazy loads in the view "just work", but:

* the DB connection is held during view rendering / JSON serialization;
* each lazy access in the view runs a query in auto-commit mode, outside any transaction, often as N+1;
* data-access is no longer visible in the service layer.

Set `spring.jpa.open-in-view=false` and fix fetching explicitly. In `workbench/spring-lab`, try it: run
`mvn spring-boot:run`, hit `/api/books`, and watch the SQL log for queries emitted *after* the service method returns.

## Exercise: fetch the author in the same query

Replace the two statements above (book, then author proxy init) with the single SQL that
`select b from Book b join fetch b.author where b.id = 10` produces. Return `id`, `title`, `name`.

```sql exercise id=lazy-fetch
-- TODO: one statement
SELECT 1;
```

```text expect id=lazy-fetch
id	title	name
10	Clean Code	Robert C. Martin
```

```sql solution id=lazy-fetch
SELECT b.id, b.title, a.name
FROM book b
JOIN author a ON a.id = b.author_id
WHERE b.id = 10
ORDER BY b.id;
```

## Interview check

**Q: What causes LazyInitializationException?**
> Initializing a lazy proxy or collection after the persistence context that loaded it is closed.

**Q: Why is open-session-in-view considered an anti-pattern?**
> It holds a connection for the whole request, runs lazy queries outside transactions during rendering, hides N+1 problems and blurs layering.

**Q: Why does `book.getAuthor().getId()` not trigger a query?**
> The proxy already holds the identifier (from the FK column), and Hibernate returns it without initialization (with property access or the id getter).

**Q: Is `@ManyToOne` lazy by default?**
> No. `@ManyToOne` and `@OneToOne` default to EAGER in JPA; always set `fetch = LAZY` explicitly. Collections default to LAZY.

**Q: How do you diagnose which lazy association is firing queries in the view?**
> Turn OSIV off (`spring.jpa.open-in-view=false`): the hidden access now throws `LazyInitializationException` with a stack trace pointing at the exact getter; then fetch it explicitly in the service.
