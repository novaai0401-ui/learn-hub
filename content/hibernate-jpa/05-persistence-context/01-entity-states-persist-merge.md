---
title: Entity states, persist vs merge
description: Transient, managed, detached and removed, and the SQL that persist, merge, remove and detach actually cause.
minutes: 14
objectives:
  - Name the four entity states and the transitions between them
  - Explain why merge returns a different instance and selects first
  - Predict the SQL of persist, merge and remove
---

## Explain it like I'm 10

Every entity is in one of four states: brand new, being watched by Hibernate, no longer watched, or marked for deletion. Methods like persist, merge, remove and detach move objects between states and decide which SQL runs.

Think of a classroom teacher keeping an eye on pupils. A new pupil not yet on the register is transient. A pupil in class is managed: the teacher notices everything they do. A pupil who went home is detached. A pupil leaving the school is removed.

Tiny example: new Book("Holes") is transient. persist makes it managed and an INSERT runs at flush. After the transaction, it is detached. merge(detachedBook) copies its values onto a managed copy and returns that copy; your old object stays detached. find loads the row now; getReference may hand back a placeholder and only load when used.

**Words to know**
- **Persistence context**: the set of entities Hibernate is tracking.
- **Transient / managed / detached / removed**: the four entity states.
- **persist**: make a new entity managed.
- **merge**: copy a detached entity's state onto a managed one.
- **remove / detach**: schedule deletion, or stop tracking.
- **find vs getReference**: load now, or return a lazy proxy.
- **save / update / saveOrUpdate**: older Hibernate Session methods.

## Four states

| State | In persistence context? | Has a row? | Example |
|---|---|---|---|
| transient | no | no | `new Book()` |
| managed | yes | yes (or pending insert) | after `persist`, `find`, a query |
| detached | no | yes | after the transaction / `em.clear()` / serialized to a web layer |
| removed | yes, scheduled for delete | until flush | after `em.remove(managed)` |

```java
Book b = new Book("DDD");        // transient
em.persist(b);                   // managed: INSERT scheduled (immediate with IDENTITY)
em.detach(b);                    // detached: changes are no longer tracked
Book m = em.merge(b);            // m is managed, b stays detached!
em.remove(m);                    // removed: DELETE at flush
```

```sql setup
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, price_cents INT NOT NULL);
INSERT INTO book VALUES (1, 'Clean Code', 3500), (2, 'Refactoring', 4200);
```

## merge copies state onto a managed instance

`merge(detached)` does: look in the persistence context; if absent, **SELECT** the row; copy the detached
state onto that managed copy; return the copy. Dirty checking then decides whether an UPDATE is needed.

```sql run
-- Book dto = new Book(2, "Refactoring 2nd ed", 4200);  // detached (e.g. from a REST payload)
-- em.merge(dto)  -> select first:
SELECT b.id, b.title, b.price_cents FROM book b WHERE b.id = 2 ORDER BY b.id;
-- flush: snapshot differs on title only, but Hibernate updates all columns by default
UPDATE book SET title = 'Refactoring 2nd ed', price_cents = 4200 WHERE id = 2;
SELECT id, title FROM book ORDER BY id;
```

The classic bug: keep using the argument after merge.

```java run
import java.util.*;

public class MergeDemo {
    static class Book { Long id; String title; Book(Long id, String t) { this.id = id; this.title = t; } }
    static Map<Long, Book> context = new HashMap<>();   // the persistence context

    static Book merge(Book detached) {
        Book managed = context.computeIfAbsent(detached.id, id -> new Book(id, "loaded-from-db"));
        managed.title = detached.title;                   // copy state
        return managed;                                   // a DIFFERENT instance
    }

    public static void main(String[] args) {
        Book dto = new Book(2L, "Refactoring 2nd ed");
        Book managed = merge(dto);
        System.out.println("same instance? " + (dto == managed));
        dto.title = "changed after merge";                 // NOT tracked
        System.out.println("managed title: " + managed.title);
    }
}
```

## persist on a detached entity

`persist(detached)` throws `EntityExistsException`/`PersistentObjectException` ("detached entity passed to persist").
Spring Data's `save()` hides this: it calls `persist` when `isNew()` (id null or version null), otherwise `merge`.
That is why `save()` on an entity with a manually assigned id issues a surprise SELECT.

## The legacy Session API: save, update, saveOrUpdate

Interviewers still ask about these because years of Hibernate 3-5 code use them. All are **deprecated in Hibernate 6 and removed in Hibernate 7.0**
(use `persist`/`merge`), but you must know what each does to the SQL and to the instance you pass in.

| Method | API | Accepts | Returns | SQL (when) | On the argument | Pitfall |
|---|---|---|---|---|---|---|
| `persist(e)` | JPA | transient | `void` | INSERT at flush (immediately with IDENTITY) | becomes managed | detached argument: `PersistentObjectException` |
| `save(e)` | Hibernate, deprecated | transient | the generated id | INSERT; it runs **immediately** if the id needs it (IDENTITY), even outside a transaction | becomes managed | on a detached instance it inserts a **duplicate row** with a new id |
| `merge(e)` | JPA | transient or detached | a managed **copy** | SELECT if not in the context, then INSERT or UPDATE at flush (only if dirty) | stays detached | using the argument afterwards |
| `update(e)` | Hibernate, deprecated | detached | `void` | **no SELECT**; an UPDATE at flush **always**, even when nothing changed | becomes managed (reattached) | `NonUniqueObjectException` if another instance with that id is already managed; a missing row fails at flush with `StaleStateException` |
| `saveOrUpdate(e)` | Hibernate, deprecated | either | `void` | `save` if the id/version says new, otherwise `update` | becomes managed | same as `save`/`update` |
| Spring Data `save(e)` | Spring Data | either | the managed entity | `persist` if `isNew()`, otherwise `merge` | maybe a copy | always use the **returned** value |

`update` vs `merge` is the classic contrast: `update` trusts you (it reattaches **this** instance, no SELECT, a blind
UPDATE), while `merge` verifies (SELECT, copy, update only if changed).

## find vs getReference (get vs load)

| | `em.find` / `session.get` | `em.getReference` / `session.load` (deprecated) / `getReferenceById` |
|---|---|---|
| SQL | SELECT immediately (unless already in L1/L2 cache) | **none**; returns an uninitialized proxy |
| Missing row | returns `null` | `EntityNotFoundException` **later**, on first access to a non-id property |
| Returns | the real entity (or a proxy if one is already in the context) | a proxy subclass (`Book$HibernateProxy$...`) |
| Use for | when you need the data | setting a FK: `line.setBook(em.getReference(Book.class, 2L))` |

```sql run
-- Book b = em.find(Book.class, 2L);  -> immediate SELECT
SELECT b1_0.id, b1_0.title, b1_0.price_cents FROM book b1_0 WHERE b1_0.id = 2 ORDER BY b1_0.id;
-- Book r = em.getReference(Book.class, 1L);  -> no SQL at all
-- r.getId();        -> still no SQL (the id is in the proxy)
-- r.getTitle();     -> now: select ... where id = 1 (or EntityNotFoundException if absent)
SELECT b1_0.id, b1_0.title, b1_0.price_cents FROM book b1_0 WHERE b1_0.id = 1 ORDER BY b1_0.id;
```

A model of the proxy, which shows the deferred SELECT and the deferred exception:

```java run
import java.util.*;

public class ReferenceDemo {
    static Map<Long, String> db = Map.of(1L, "Clean Code", 2L, "Refactoring");
    static int selects = 0;

    interface Book { long id(); String title(); }
    static Book find(long id) {
        selects++;
        String t = db.get(id);
        if (t == null) return null;
        return new Book() { public long id() { return id; } public String title() { return t; } };
    }
    static Book getReference(long id) {
        return new Book() {                       // a lazy proxy
            String title;
            public long id() { return id; }       // no SELECT for the id
            public String title() {
                if (title == null) {
                    selects++;
                    title = db.get(id);
                    if (title == null) throw new RuntimeException("EntityNotFoundException: Book#" + id);
                }
                return title;
            }
        };
    }

    public static void main(String[] args) {
        System.out.println("find(99) = " + find(99) + ", selects=" + selects);
        Book ref = getReference(99);
        System.out.println("getReference(99).id() = " + ref.id() + ", selects=" + selects);
        try { ref.title(); } catch (RuntimeException e) { System.out.println(e.getMessage() + ", selects=" + selects); }
    }
}
```

## Exercise: predict the SQL of legacy calls

In one transaction on the seeded table:

1. `session.update(new Book(2L, "Refactoring", 4200))`, a detached copy **identical** to the row.
2. `session.save(new Book(3L, "DDD", 5500))`, a transient book with an assigned id.
3. `em.merge(new Book(1L, "Clean Code", 3500))`, a detached copy identical to the row.

Write exactly the DML Hibernate flushes, in flush order (inserts before updates), then
`SELECT id, title, price_cents FROM book ORDER BY id;`. Hint: one of the three emits **no** DML.

```sql exercise id=legacy-predict
-- TODO: the DML flushed for update / save / merge
SELECT id, title, price_cents FROM book ORDER BY id;
```

```text expect id=legacy-predict
OK, 1 row affected
OK, 1 row affected
id	title	price_cents
1	Clean Code	3500
2	Refactoring	4200
3	DDD	5500
```

```sql solution id=legacy-predict
-- save: INSERT (flush order puts inserts first)
INSERT INTO book (title, price_cents, id) VALUES ('DDD', 5500, 3);
-- update: blind UPDATE even though nothing changed (no snapshot to compare against)
UPDATE book SET title = 'Refactoring', price_cents = 4200 WHERE id = 2;
-- merge: SELECT, copy, not dirty, so no UPDATE
SELECT id, title, price_cents FROM book ORDER BY id;
```

## Exercise: merge of a new price

A detached `Book(1, "Clean Code", 3900)` is merged. Write the SQL Hibernate runs at flush (the UPDATE)
followed by `SELECT id, title, price_cents FROM book ORDER BY id;`.

```sql exercise id=merge-update
-- TODO: the UPDATE merge produces
SELECT id, title, price_cents FROM book ORDER BY id;
```

```text expect id=merge-update
OK, 1 row affected
id	title	price_cents
1	Clean Code	3900
2	Refactoring	4200
```

```sql solution id=merge-update
UPDATE book SET title = 'Clean Code', price_cents = 3900 WHERE id = 1;
SELECT id, title, price_cents FROM book ORDER BY id;
```

## Interview check

**Q: persist vs merge?**
> `persist` makes the given transient instance managed (void, no select). `merge` copies the state of a detached or transient
> instance onto a managed one (selecting it if needed) and returns that managed copy; the argument stays detached.

**Q: What does Spring Data `save()` do?**
> `persist` if the entity is new (null id / null version, or `Persistable.isNew()`), otherwise `merge`. Assigned ids make every save a merge with a select.

**Q: How does an entity become detached?**
> The persistence context closes (end of transaction-scoped EM), `em.clear()`, `em.detach(e)`, or serialization across a boundary.

**Q: What happens to a removed entity if you call persist on it again before flush?**
> It becomes managed again and the DELETE is cancelled.

**Q: `find` vs `getReference`?**
> `find` hits the persistence context, then the database, and returns the entity or `null`. `getReference` returns a proxy without SQL; the SELECT happens on first non-id access and a missing row throws `EntityNotFoundException` only then, often outside the original transaction.

**Q: What did `save`, `update` and `saveOrUpdate` do in the legacy Session API?**
> `save` = persist that returns the id (and inserts immediately with IDENTITY); `update` reattaches a detached instance without a SELECT and always issues an UPDATE at flush (throws `NonUniqueObjectException` if another copy is managed); `saveOrUpdate` chooses by id/version. All three are deprecated in Hibernate 6 and removed in 7.0, in favor of `persist`/`merge`.
