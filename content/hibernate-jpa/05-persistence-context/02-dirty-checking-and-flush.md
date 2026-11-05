---
title: Dirty checking and flush modes
description: How Hibernate detects changes by comparing against a loading snapshot, when it flushes, and why there is no save() call for updates.
minutes: 13
objectives:
  - Explain snapshot-based dirty checking
  - List the three moments an AUTO flush happens
  - Use @DynamicUpdate and read-only transactions deliberately
---

## Explain it like I'm 10

When you load an entity and change a field, Hibernate notices and writes an UPDATE for you. You do not call save. It does this by comparing against a snapshot taken when it loaded the entity. Flush is the moment it sends those changes.

Think of a teacher who photographs the class tidy-up chart in the morning. At the end of the day, she compares the chart with the photo and writes down only what changed. Nobody had to report their changes.

Tiny example: load Book 1 with title "Holes", set the title to "Holes 2". At commit, Hibernate compares with the snapshot, sees a difference, and sends one UPDATE. If you run a query on books before commit, Hibernate flushes first, so the query sees the new title.

**Words to know**
- **Dirty checking**: finding changed entities by comparing to a snapshot.
- **Snapshot**: a copy of the loaded values.
- **Dirty**: changed since loading.
- **Flush**: sending pending SQL changes to the database.
- **FlushModeType.AUTO**: flush before commit and before queries that might need it.
- **Commit**: making the transaction's changes permanent.
- Where the picture stops working: flushing sends SQL but does not commit; a rollback can still undo it.

## No update call needed

```java
@Transactional
public void rename(long id, String title) {
    Book b = em.find(Book.class, id);   // SELECT + snapshot copy of loaded state
    b.setTitle(title);                  // just a field write
}                                       // commit -> flush -> compare -> UPDATE
```

At load, Hibernate stores a copy of every column value (the **loaded state**). At flush it compares each
managed entity's current values against that copy, field by field.

```java run
import java.util.*;

public class DirtyCheck {
    static class Book { long id; String title; int price; Book(long i, String t, int p) { id = i; title = t; price = p; } }

    public static void main(String[] args) {
        Book b = new Book(1, "Clean Code", 3500);
        Object[] snapshot = { b.title, b.price };          // taken at load time

        b.title = "Clean Code";                            // same value: not dirty
        b.price = 3900;                                    // dirty

        String[] names = { "title", "price_cents" };
        Object[] current = { b.title, b.price };
        List<String> dirty = new ArrayList<>();
        for (int i = 0; i < names.length; i++)
            if (!Objects.equals(snapshot[i], current[i])) dirty.add(names[i]);
        System.out.println("dirty properties: " + dirty);
        System.out.println(dirty.isEmpty() ? "no UPDATE" : "UPDATE book SET title=?, price_cents=? WHERE id=?");
    }
}
```

Note the UPDATE still lists **all** columns: Hibernate caches one prepared statement per entity.
`@DynamicUpdate` generates a statement with only the changed columns (useful for wide tables or to reduce
optimistic-lock conflicts on unrelated columns), at the cost of no statement caching.

```sql setup
CREATE TABLE book (id BIGINT PRIMARY KEY, title VARCHAR(200) NOT NULL, price_cents INT NOT NULL);
INSERT INTO book VALUES (1, 'Clean Code', 3500), (2, 'Refactoring', 4200);
```

```sql run
-- default: all columns
UPDATE book SET title = 'Clean Code', price_cents = 3900 WHERE id = 1;
-- @DynamicUpdate: only the dirty column
UPDATE book SET price_cents = 3900 WHERE id = 1;
SELECT id, title, price_cents FROM book ORDER BY id;
```

## When does flush happen? (FlushModeType.AUTO)

1. Before **commit**.
2. Before a **JPQL/HQL query** whose tables overlap pending changes (so the query sees your writes).
3. Before a **native query** (Hibernate cannot parse it, so native Hibernate flushes everything; JPA-compliant mode does too).
4. When you call `em.flush()` explicitly.

`FlushModeType.COMMIT` defers to commit only: queries may then read stale data. Spring's
`@Transactional(readOnly = true)` sets Hibernate's flush mode to `MANUAL` and skips snapshots, saving memory and CPU.

## Exercise: what does the flush write?

Inside one transaction: load book 2, set price to 4500, set title to "Refactoring" (unchanged), then run a JPQL
`select count(b) from Book b where b.priceCents > 4000`. Write the SQL in order: the auto-flushed UPDATE
(default, all columns), then the count query as column `cnt`.

```sql exercise id=auto-flush
-- TODO
SELECT 1;
```

```text expect id=auto-flush
OK, 1 row affected
cnt
1
```

```sql solution id=auto-flush
UPDATE book SET title = 'Refactoring', price_cents = 4500 WHERE id = 2;
SELECT count(b.id) AS cnt FROM book b WHERE b.price_cents > 4000;
```

## Interview check

**Q: How does Hibernate know an entity changed?**
> It keeps a snapshot of loaded values per managed entity and compares at flush time (or uses bytecode-enhanced dirty tracking if enabled).

**Q: Does `flush()` commit?**
> No. It sends pending SQL to the database inside the current transaction; a rollback still undoes it.

**Q: Why might a query trigger an UPDATE?**
> AUTO flush mode flushes pending changes before a query that could be affected, so the query result is consistent with in-memory state.

**Q: Why use `readOnly = true` on read transactions?**
> Hibernate skips dirty-checking snapshots and flushing (MANUAL flush mode), and some drivers/routing datasources send it to a replica.

**Q: What does `@DynamicUpdate` change and when is it worth it?**
> UPDATE statements list only changed columns instead of all. It costs statement caching and batching across different column sets, so use it for wide tables or to avoid overwriting columns other writers own.
