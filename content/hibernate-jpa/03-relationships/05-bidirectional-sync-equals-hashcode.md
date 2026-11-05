---
title: Bidirectional sync helpers, equals and hashCode
description: Why both sides must be set, why a Set of entities breaks when hashCode uses a generated id, and the business-key / constant-hash patterns.
minutes: 14
objectives:
  - Write add/remove helpers that keep both sides of an association consistent
  - Explain the generated-id hashCode problem with a runnable demonstration
  - Implement equals/hashCode that stay stable across transient, managed and detached states
---

## Explain it like I'm 10

When a link is mapped on both sides, you must update both sides yourself. And entities placed in a Set need equals and hashCode that do not change when the database assigns an id.

Think of two friends holding hands. If Ana says "I'm holding Bo's hand" but Bo's hand is empty, the picture is wrong. A helper method makes both hold on at once. Now think of a lost-property box sorted into labelled slots. If a coat's label changes after you put it in, you will look in the wrong slot and never find it again.

Tiny example: author.addBook(book) adds the book to the list and sets book.author. A new Book has id null; if hashCode uses id, it lands in slot A. After saving, id becomes 5, hashCode changes, and set.contains(book) says false.

**Words to know**
- **Bidirectional sync**: keeping both sides of a link consistent.
- **Helper method**: a method like addBook that updates both sides.
- **equals / hashCode**: Java methods deciding sameness and the hash bucket used by sets.
- **Generated id**: an id the database assigns on save.
- **Business key**: a natural unique value, like an ISBN.
- **Constant hashCode**: returning the same hash for all instances so it never changes.

## Keep both sides in sync

Hibernate writes the **owning** side only, but your in-memory object graph is read by your own code within the
transaction. If you set only one side, you read stale data before flush and risk the "FK is NULL" bug. Encapsulate:

```java
public void addLine(OrderLine line) {
    lines.add(line);
    line.setOrder(this);
}
public void removeLine(OrderLine line) {
    lines.remove(line);          // <- uses equals/hashCode!
    line.setOrder(null);
}
```

That `lines.remove(line)` is where `equals`/`hashCode` matters: in a `Set`, or in a `List.remove(Object)`.

## The generated-id trap

Entities have no id until flushed (with `IDENTITY`) or until `persist` (with `SEQUENCE`). If `hashCode()` is derived from
`id`, the hash changes **after** the object is already inside a `HashSet` — and the set can no longer find it.

```java run
import java.util.*;

public class HashTrap {
    static class Line {
        Long id; String sku;
        Line(String sku) { this.sku = sku; }
        @Override public boolean equals(Object o) {
            return o instanceof Line && Objects.equals(id, ((Line) o).id);
        }
        @Override public int hashCode() { return Objects.hash(id); }   // BAD: changes when id is assigned
    }

    public static void main(String[] args) {
        Set<Line> lines = new HashSet<>();
        Line l = new Line("BOOK-1");
        lines.add(l);                       // hashed with id = null
        l.id = 42L;                         // "persist" assigns the id -> bucket changes
        System.out.println("contains after id assigned: " + lines.contains(l));
        System.out.println("remove works: " + lines.remove(l));
        System.out.println("size: " + lines.size());

        // two unsaved lines are "equal" (both id null) -> the Set swallows one
        Set<Line> fresh = new HashSet<>();
        fresh.add(new Line("A")); fresh.add(new Line("B"));
        System.out.println("two new lines in a Set: " + fresh.size());
    }
}
```

## Pattern 1: natural / business key

If the entity has an immutable business key (ISBN, email, SKU + order), use it.

```java
@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Book)) return false;          // instanceof, not getClass(): proxies are subclasses!
    return isbn.equals(((Book) o).getIsbn());        // call the getter: a proxy's field is null, its getter initializes
}
@Override public int hashCode() { return isbn.hashCode(); }
```

## Pattern 2: id-based equals, constant hashCode

No business key? Compare ids when both are set, and return a **constant** hash so the bucket never moves.
Vlad Mihalcea's recommendation; the cost is that all instances share one bucket in a `HashSet` (fine for small collections,
which entity collections should be anyway).

```java run
import java.util.*;

public class StableHash {
    static class Line {
        Long id; String sku;
        Line(String sku) { this.sku = sku; }
        @Override public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof Line)) return false;
            Line other = (Line) o;
            return id != null && id.equals(other.id);   // two unsaved lines are never equal
        }
        @Override public int hashCode() { return getClass().hashCode(); }  // constant per class
    }

    public static void main(String[] args) {
        Set<Line> lines = new HashSet<>();
        Line l = new Line("BOOK-1");
        lines.add(l);
        l.id = 42L;
        System.out.println("contains after id assigned: " + lines.contains(l));
        System.out.println("remove works: " + lines.remove(l));
        Set<Line> fresh = new HashSet<>();
        fresh.add(new Line("A")); fresh.add(new Line("B"));
        System.out.println("two new lines in a Set: " + fresh.size());

        Line a = new Line("X"); a.id = 7L;
        Line b = new Line("Y"); b.id = 7L;          // same row loaded twice (e.g. detached + managed)
        System.out.println("same id => equal: " + a.equals(b));
    }
}
```

Why `getClass().hashCode()` and not a literal `31`? Nothing stops you; it just gives a different constant per entity type.
Why `instanceof` in `equals`? Hibernate proxies are **subclasses** (`Line$HibernateProxy$...`), so `getClass() ==` fails
between a proxy and a real instance of the same row.

## Exercise: implement the helper and equality

Complete `Order.addLine`/`removeLine` and `OrderLine.equals/hashCode` (id-based, constant hash) so that the main method prints
the expected output. `removeLine` must null the back-reference.

```java exercise id=sync-helpers
import java.util.*;

public class SyncHelpers {
    static class Order {
        List<OrderLine> lines = new ArrayList<>();
        void addLine(OrderLine l) {
            // TODO: add to list and set l.order
        }
        void removeLine(OrderLine l) {
            // TODO: remove from list and clear l.order
        }
    }
    static class OrderLine {
        Long id; String sku; Order order;
        OrderLine(Long id, String sku) { this.id = id; this.sku = sku; }
        // TODO: equals by id (never equal when id null), constant hashCode
    }

    public static void main(String[] args) {
        Order o = new Order();
        OrderLine a = new OrderLine(1L, "A");
        OrderLine b = new OrderLine(null, "B");
        o.addLine(a); o.addLine(b);
        System.out.println(o.lines.size() + " " + (a.order == o) + " " + (b.order == o));
        b.id = 2L;                                   // persisted
        OrderLine bAgain = new OrderLine(2L, "B");   // same row, other instance
        o.removeLine(bAgain);
        System.out.println(o.lines.size() + " " + (b.order == null));
        System.out.println(new OrderLine(null, "x").equals(new OrderLine(null, "x")));
        System.out.println(a.hashCode() == b.hashCode());
    }
}
```

```text expect id=sync-helpers
2 true true
1 true
false
true
```

```java solution id=sync-helpers
import java.util.*;

public class SyncHelpers {
    static class Order {
        List<OrderLine> lines = new ArrayList<>();
        void addLine(OrderLine l) {
            lines.add(l);
            l.order = this;
        }
        void removeLine(OrderLine l) {
            int i = lines.indexOf(l);          // uses equals -> finds the managed instance by id
            if (i >= 0) {
                OrderLine managed = lines.remove(i);
                managed.order = null;
            }
            l.order = null;
        }
    }
    static class OrderLine {
        Long id; String sku; Order order;
        OrderLine(Long id, String sku) { this.id = id; this.sku = sku; }
        @Override public boolean equals(Object o) {
            if (this == o) return true;
            if (!(o instanceof OrderLine)) return false;
            return id != null && id.equals(((OrderLine) o).id);
        }
        @Override public int hashCode() { return getClass().hashCode(); }
    }

    public static void main(String[] args) {
        Order o = new Order();
        OrderLine a = new OrderLine(1L, "A");
        OrderLine b = new OrderLine(null, "B");
        o.addLine(a); o.addLine(b);
        System.out.println(o.lines.size() + " " + (a.order == o) + " " + (b.order == o));
        b.id = 2L;
        OrderLine bAgain = new OrderLine(2L, "B");
        o.removeLine(bAgain);
        System.out.println(o.lines.size() + " " + (b.order == null));
        System.out.println(new OrderLine(null, "x").equals(new OrderLine(null, "x")));
        System.out.println(a.hashCode() == b.hashCode());
    }
}
```

## Interview check

**Q: Why not generate `equals/hashCode` from all fields with Lombok `@Data` on an entity?**
> Mutable fields change the hash while the entity sits in a `Set`; lazy collections in `equals` trigger loads (or
> `LazyInitializationException`); bidirectional references cause infinite recursion. Entities need identity-based or business-key equality.

**Q: Why `instanceof` instead of `getClass()` in an entity's `equals`?**
> A lazy proxy is a runtime subclass of the entity. `getClass()` comparison makes a proxy unequal to the real object for the same row.
> Also read fields through getters so a proxy initializes instead of exposing null fields.

**Q: What breaks if `hashCode` is based on a generated id?**
> The hash is computed from `null` before persist and from the id after, so a `HashSet` can no longer locate the object:
> `contains`/`remove` return false and duplicates appear. Use a business key or a constant hash with id-based equals.

**Q: Why do you need `addLine`/`removeLine` helpers at all when only the owning side is written?**
> Because within the same persistence context your code (and Hibernate's cascade/orphan logic) reads the in-memory graph.
> Inconsistent sides mean wrong results before flush, orphan removal not firing, and NULL FKs when only the inverse side was touched.

**Q: How do you diagnose a child that disappears from a `HashSet` after persist?**
> Its `hashCode` changed when the generated id was assigned, so it sits in the wrong bucket; `contains` and `remove` fail. Use a constant hashCode or a business key that is set before it enters the set.
