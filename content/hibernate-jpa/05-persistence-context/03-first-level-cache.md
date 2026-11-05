---
title: The first-level cache and identity guarantee
description: One managed instance per row per persistence context, repeatable reads from memory, and why queries still hit the database.
minutes: 11
objectives:
  - Explain the identity map inside the persistence context
  - Predict which calls issue SQL and which are served from memory
  - Know when to clear() in batch jobs
---

## Explain it like I'm 10

Inside one persistence context, each database row is represented by exactly one Java object. Asking for the same row twice gives you the same object from memory. Queries still go to the database, though.

Think of a class register. Once Ana's name is on it, asking "where is Ana?" again does not start a new search of the school; the teacher points to the same Ana already in the room.

Tiny example: em.find(Book.class, 1) runs one SELECT. A second em.find(Book.class, 1) runs none and returns the very same object. A JPQL query for books still runs SQL, but for rows already loaded, it hands back the existing objects. In a batch of 100,000 inserts, flush and clear every 50 so memory does not fill up.

**Words to know**
- **First-level cache**: the persistence context's map of loaded entities by id.
- **Identity guarantee**: one object per row per persistence context.
- **Repeatable read in memory**: reading the same entity again gives the same object.
- **JPQL query**: always goes to the database.
- **clear()**: detach all entities, emptying the cache.
- **Batch job**: a process handling many rows in a row.

## One row, one object

Within one persistence context, `em.find(Book.class, 1L)` twice returns the **same** instance and issues **one**
SELECT. That map of `(entity type, id) -> instance` is the first-level cache. It is always on and scoped to
the `EntityManager` (in Spring: the transaction).

```java run
import java.util.*;

public class IdentityMap {
    static int selects = 0;
    static class Book { long id; Book(long id) { this.id = id; } }
    static Map<String, Object> pc = new HashMap<>();

    static Book find(long id) {
        return (Book) pc.computeIfAbsent("Book#" + id, k -> { selects++; return new Book(id); });
    }

    public static void main(String[] args) {
        Book a = find(1);
        Book b = find(1);
        Book c = find(2);
        System.out.println("a == b: " + (a == b));
        System.out.println("selects issued: " + selects);
        pc.clear();                                   // em.clear()
        Book d = find(1);
        System.out.println("a == d after clear: " + (a == d) + ", selects: " + selects);
    }
}
```

## Queries bypass the lookup but still use the map

A JPQL query **always** goes to the database (the first-level cache is keyed by id, not by query). But when
the result rows come back, Hibernate checks the map: if an instance is already managed, it returns that instance and
**ignores** the new column values. Your unflushed in-memory changes win.

```sql setup
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL);
INSERT INTO book VALUES (1, 'Clean Code'), (2, 'Refactoring'), (3, 'DDD');
```

```sql run
-- em.find(Book, 1); em.find(Book, 1);  -> only one statement:
SELECT b.id, b.title FROM book b WHERE b.id = 1 ORDER BY b.id;
-- then: select b from Book b  -> always executed, book 1 instance reused from the context
SELECT b.id, b.title FROM book b ORDER BY b.id;
```

## Batch jobs: flush and clear

Every managed entity stays in memory with its snapshot until the context closes. Importing a million rows in one
transaction will run out of heap and slow down each flush (dirty checking is O(managed entities)).

```java
for (int i = 0; i < rows.size(); i++) {
    em.persist(toEntity(rows.get(i)));
    if (i % 50 == 49) { em.flush(); em.clear(); }    // match hibernate.jdbc.batch_size
}
```

## Exercise: count the SELECTs

Code: `find(Book,2)`, `find(Book,3)`, `find(Book,2)`, then `em.clear()`, then `find(Book,2)`.
Write exactly the SELECT statements Hibernate issues, in order, each as
`SELECT b.id, b.title FROM book b WHERE b.id = ? ORDER BY b.id;` with literal ids.

```sql exercise id=l1-count
-- TODO: one statement per database round-trip
SELECT b.id, b.title FROM book b WHERE b.id = 2 ORDER BY b.id;
```

```text expect id=l1-count
id	title
2	Refactoring
id	title
3	DDD
id	title
2	Refactoring
```

```sql solution id=l1-count
SELECT b.id, b.title FROM book b WHERE b.id = 2 ORDER BY b.id;
SELECT b.id, b.title FROM book b WHERE b.id = 3 ORDER BY b.id;
SELECT b.id, b.title FROM book b WHERE b.id = 2 ORDER BY b.id;
```

## Interview check

**Q: What is the scope of the first-level cache?**
> The persistence context / EntityManager. In Spring, by default one per transaction. It cannot be disabled.

**Q: Does a JPQL query use the first-level cache?**
> It always runs SQL, but rows whose entity is already managed are resolved to the existing instance, and the fresh column values are discarded.

**Q: Why call `em.clear()` in batch processing?**
> To release managed entities and their snapshots, keeping memory flat and flush-time dirty checking cheap.

**Q: What does `em.refresh(e)` do?**
> Re-reads the row and overwrites the managed instance's state (and snapshot), discarding unflushed changes.

**Q: What breaks when a batch job never clears the persistence context?**
> Memory grows with every managed entity and each flush dirty-checks all of them, so the job slows quadratically and eventually hits OOM. Flush and clear every batch_size rows, or use a `StatelessSession`.
