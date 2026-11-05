---
title: Cascade types and orphanRemoval
description: What each CascadeType propagates, the SQL cascading persist/remove emits, orphanRemoval vs CascadeType.REMOVE, and ON DELETE CASCADE in the database.
minutes: 12
objectives:
  - List the cascade types and what operation each propagates
  - Distinguish orphanRemoval=true from CascadeType.REMOVE
  - Decide between ORM-level and database-level cascading deletes
---

## Explain it like I'm 10

Cascade means "when I do something to the parent, do it to the children too", like saving or deleting. Orphan removal means "if a child is taken out of the parent's list, delete it".

Think of a backpack and its contents. Cascading persist is "when I pack the backpack into the car, the contents come too". Cascading remove is "when I throw the backpack away, its contents go too". Orphan removal is "if I take a sandwich out and do not put it anywhere, it goes in the bin".

Tiny example: saving an Order with 2 Lines and CascadeType.PERSIST inserts 1 order and 2 lines. Removing one line from order.lines with orphanRemoval deletes that line. ON DELETE CASCADE in the database does the delete itself, without Hibernate loading each child.

**Words to know**
- **Cascade**: copying an EntityManager operation from parent to children.
- **CascadeType**: which operations cascade: PERSIST, MERGE, REMOVE, REFRESH, DETACH or ALL.
- **orphanRemoval**: deletes children removed from the collection.
- **Orphan**: a child no longer attached to a parent.
- **ON DELETE CASCADE**: a database rule deleting child rows with the parent.
- **EntityManager**: the JPA object that saves, finds and removes entities.

## Cascade = "apply this EntityManager operation to the children too"

| CascadeType | Propagates | Typical |
|---|---|---|
| `PERSIST` | `em.persist(parent)` also persists new children | parent/child aggregates |
| `MERGE` | `em.merge(parent)` merges the children's state | detached graphs from the web layer |
| `REMOVE` | `em.remove(parent)` removes children | aggregates only, never shared entities |
| `REFRESH` | `em.refresh(parent)` reloads children | rare |
| `DETACH` | `em.detach(parent)` detaches children | rare |
| `ALL` | all of the above | aggregate roots (`Order` → `OrderLine`) |

Cascade is about **operations**, not relationships. It makes sense only where the child's lifecycle is bound to the parent.

```java
@Entity class Order {
    @Id Long id;
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    List<OrderLine> lines = new ArrayList<>();

    public void addLine(OrderLine l) { lines.add(l); l.setOrder(this); }      // keep both sides in sync
    public void removeLine(OrderLine l) { lines.remove(l); l.setOrder(null); } // orphanRemoval deletes it
}
@Entity class OrderLine {
    @Id Long id; String sku; int qty;
    @ManyToOne(fetch = LAZY) @JoinColumn(name = "order_id", nullable = false) Order order;
}
```

```sql setup
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer VARCHAR(80) NOT NULL);
CREATE TABLE order_lines (
  id BIGINT PRIMARY KEY,
  sku VARCHAR(40) NOT NULL,
  qty INTEGER NOT NULL,
  order_id BIGINT NOT NULL REFERENCES orders(id)
);
INSERT INTO orders VALUES (1, 'ana'), (2, 'ben'), (3, 'cid');
INSERT INTO order_lines VALUES (100, 'BOOK-1', 2, 1), (101, 'BOOK-2', 1, 1), (102, 'PEN', 10, 2);
```

## Cascading persist

```sql run
-- Order o = new Order(4, "dan"); o.addLine(new OrderLine(103,"MUG",1)); em.persist(o);  -> with SEQUENCE ids, at flush:
INSERT INTO orders (id, customer) VALUES (4, 'dan');
INSERT INTO order_lines (id, sku, qty, order_id) VALUES (103, 'MUG', 1, 4);
SELECT o.id, o.customer, count(l.id) AS lines FROM orders o LEFT JOIN order_lines l ON l.order_id = o.id GROUP BY o.id, o.customer ORDER BY o.id;
```

Without `CascadeType.PERSIST` the same code throws `TransientObjectException: object references an unsaved
transient instance` at flush: the managed order's collection references a *line* that was never persisted.

## `orphanRemoval` vs `CascadeType.REMOVE`

* `CascadeType.REMOVE`: when the **parent** is removed, remove the children.
* `orphanRemoval = true`: when a child is **removed from the collection** (or the reference set to null), delete it —
  the parent is still alive. It also implies cascade REMOVE.

```sql run
-- order1.removeLine(line101) -> at flush, because orphanRemoval=true:
DELETE FROM order_lines WHERE id = 101;
-- em.remove(order2) with CascadeType.ALL -> children first (FK), then parent:
DELETE FROM order_lines WHERE id = 102;
DELETE FROM orders WHERE id = 2;
SELECT id, sku, order_id FROM order_lines ORDER BY id;
```

Note the per-row deletes: Hibernate removes each child **individually** (it has them in the persistence context and must
fire lifecycle callbacks and version checks). Removing an order with 10,000 lines means 10,001 statements.

## Database-level cascade instead

```java
@OneToMany(mappedBy = "order")
@OnDelete(action = OnDeleteAction.CASCADE)        // Hibernate: adds ON DELETE CASCADE to the FK in DDL
List<OrderLine> lines;
```

```sql run
ALTER TABLE order_lines DROP CONSTRAINT order_lines_order_id_fkey;
ALTER TABLE order_lines ADD CONSTRAINT order_lines_order_id_fkey
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
-- now em.remove(order1) is ONE statement; the DB removes the lines
DELETE FROM orders WHERE id = 1;
SELECT count(*) AS lines_left FROM order_lines;
```

Trade-off: the persistence context does not know the children vanished (stale first-level cache within the same
transaction), second-level cache entries are not evicted, and no entity listeners fire. Use it for large, dumb child sets.

## Exercise 1: reassigning a child is not an orphan

`line100` is moved from order 1 to order 3: `order1.getLines().remove(l); order3.addLine(l);` in the same transaction.
Because the line ends up in another collection, Hibernate does **not** delete it; it issues an UPDATE of the FK.
Write that UPDATE and then list `id, order_id` for all lines ordered by id.

```sql exercise id=reparent
-- TODO
```

```text expect id=reparent
OK, 1 row affected
id	order_id
100	3
101	1
102	2
```

```sql solution id=reparent
UPDATE order_lines SET order_id = 3, qty = 2, sku = 'BOOK-1' WHERE id = 100;
SELECT id, order_id FROM order_lines ORDER BY id;
```

## Exercise 2: the full aggregate delete

With `CascadeType.ALL` and *no* `@OnDelete`, write the exact statements Hibernate emits for `em.remove(order1)`
(order 1 has lines 100 and 101), then count remaining orders and lines in one select
(`select (select count(*) from orders) as orders, (select count(*) from order_lines) as lines`).

```sql exercise id=aggregate-delete
-- TODO
```

```text expect id=aggregate-delete
OK, 1 row affected
OK, 1 row affected
OK, 1 row affected
orders	lines
2	1
```

```sql solution id=aggregate-delete
DELETE FROM order_lines WHERE id = 100;
DELETE FROM order_lines WHERE id = 101;
DELETE FROM orders WHERE id = 1;
SELECT (SELECT count(*) FROM orders) AS orders, (SELECT count(*) FROM order_lines) AS lines;
```

## Interview check

**Q: Difference between `CascadeType.REMOVE` and `orphanRemoval = true`?**
> REMOVE propagates `em.remove(parent)` to children. `orphanRemoval` additionally deletes a child that is merely
> *disconnected* from the parent (removed from the collection / reference nulled) while the parent lives on. Orphan removal
> is a "parent owns child exclusively" statement.

**Q: Is `CascadeType.ALL` on `@ManyToOne` ever right?**
> Almost never. Removing a child would remove its parent, which other children reference. Cascade flows from aggregate root to parts.

**Q: `@OnDelete(CASCADE)` vs `CascadeType.REMOVE`?**
> `@OnDelete` pushes the cascade into the FK constraint: one DELETE, no per-row statements, but the persistence context
> and second-level cache are unaware and no `@PreRemove` callbacks run. `CascadeType.REMOVE` is slower but keeps the ORM consistent.

**Q: Why does Hibernate delete children one row at a time?**
> Each child is a managed entity: it must check versions, fire callbacks/listeners, maintain the identity map and
> cascade further. Set-based deletes are available via bulk JPQL `delete from OrderLine l where l.order.id = :id` when you accept bypassing those.

**Q: What breaks when you replace an `orphanRemoval` collection with a new list?**
> `setLines(new ArrayList<>())` drops Hibernate's tracked `PersistentCollection`; you get `A collection with cascade=all-delete-orphan was no longer referenced`. Mutate it with `clear()`/`addAll()` instead.
