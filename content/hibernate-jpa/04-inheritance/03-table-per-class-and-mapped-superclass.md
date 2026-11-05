---
title: TABLE_PER_CLASS, @MappedSuperclass and choosing a strategy
description: UNION ALL polymorphism, why IDENTITY ids are forbidden there, and the non-entity base class most projects actually want.
minutes: 12
objectives:
  - Reproduce the UNION ALL query of TABLE_PER_CLASS
  - Distinguish @MappedSuperclass (no polymorphism) from entity inheritance
  - Pick a strategy for a given requirement
---

## Explain it like I'm 10

Two more inheritance choices. Table-per-class gives each concrete subclass its own complete table, and searching all of them stacks results together. A mapped superclass just shares field definitions, without being an entity of its own, which is what most projects really want.

Think of separate toy boxes: one full box for cars, one for boats, each with every label it needs. Finding "all vehicles" means emptying every box onto the floor. A mapped superclass is a stencil you use to draw the same "name" and "colour" labels on every box, but there is no "vehicle box" itself.

Tiny example: card_payments and bank_payments each have id and amount. All payments needs UNION ALL of both. IDENTITY ids are forbidden here, because two tables could both produce id 1. A BaseEntity with id and createdAt adds those columns to every table that extends it.

**Words to know**
- **TABLE_PER_CLASS**: one full table per concrete class.
- **UNION ALL**: stacking results from several queries.
- **Concrete class**: a class you can create objects of.
- **@MappedSuperclass**: a base class whose fields are mapped into subclasses' tables.
- **Polymorphism**: treating different subclasses through their parent type.

## TABLE_PER_CLASS

Every concrete class gets a full table with all inherited columns; there is no root table.

```java
@Entity @Inheritance(strategy = InheritanceType.TABLE_PER_CLASS)
public abstract class Notification {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE) Long id;   // IDENTITY is not allowed
    String recipient;
}
@Entity public class EmailNotification extends Notification { String subject; }
@Entity public class SmsNotification extends Notification { String phone; }
```

Ids must be unique **across** tables (a polymorphic `find(Notification.class, 7)` must hit one row), so a
shared sequence is required; per-table IDENTITY columns would collide.

```sql setup
CREATE TABLE email_notification (id BIGINT PRIMARY KEY, recipient VARCHAR(80) NOT NULL, subject VARCHAR(120) NOT NULL);
CREATE TABLE sms_notification (id BIGINT PRIMARY KEY, recipient VARCHAR(80) NOT NULL, phone VARCHAR(20) NOT NULL);
INSERT INTO email_notification VALUES (1, 'ana', 'Welcome'), (3, 'cy', 'Invoice');
INSERT INTO sms_notification VALUES (2, 'ben', '+15550001'), (4, 'ana', '+15550002');
```

`select n from Notification n` becomes a `UNION ALL` subquery padded with NULLs:

```sql run
SELECT id, recipient, subject, phone, clazz_ FROM (
  SELECT id, recipient, subject, NULL AS phone, 1 AS clazz_ FROM email_notification
  UNION ALL
  SELECT id, recipient, NULL AS subject, phone, 2 AS clazz_ FROM sms_notification
) n
ORDER BY id;
```

## @MappedSuperclass: inheritance of mapping only

```java
@MappedSuperclass
public abstract class BaseEntity {
    @Id @GeneratedValue Long id;
    @Version long version;
    Instant createdAt;
}
@Entity public class Customer extends BaseEntity { String name; }
```

The base class is **not an entity**: no table, no `select b from BaseEntity b`, no polymorphic associations.
Its fields are copied into each subclass table. This is the right tool for shared id/version/audit columns.

## Choosing

| Need | Strategy |
|---|---|
| Fast polymorphic queries, few subclass columns | SINGLE_TABLE |
| Strong constraints, distinct subclass data, shallow tree | JOINED |
| Rarely query polymorphically, subclasses are independent | TABLE_PER_CLASS (or just separate entities) |
| Only share columns, never query the parent | @MappedSuperclass |

## Exercise: polymorphic filter

Reproduce `select n from Notification n where n.recipient = 'ana'` returning `id`, `recipient`, `clazz_`, ordered by id.

```sql exercise id=tpc-union
-- TODO: UNION ALL both tables, then filter
SELECT 1;
```

```text expect id=tpc-union
id	recipient	clazz_
1	ana	1
4	ana	2
```

```sql solution id=tpc-union
SELECT id, recipient, clazz_ FROM (
  SELECT id, recipient, 1 AS clazz_ FROM email_notification
  UNION ALL
  SELECT id, recipient, 2 AS clazz_ FROM sms_notification
) n
WHERE recipient = 'ana'
ORDER BY id;
```

## Interview check

**Q: Why can't TABLE_PER_CLASS use IDENTITY?**
> Ids must be unique across all concrete tables so polymorphic lookups by id are unambiguous; independent identity columns would collide.

**Q: Difference between @MappedSuperclass and @Inheritance?**
> @MappedSuperclass only shares mapped fields; it is not queryable and cannot be an association target. @Inheritance makes the parent an entity with polymorphic queries.

**Q: What does a polymorphic query cost under TABLE_PER_CLASS?**
> A UNION ALL across every concrete table, which cannot use a single index and gets expensive with many subclasses.

**Q: A `@ManyToOne Notification` association: which strategies make it efficient?**
> SINGLE_TABLE (one lookup) and JOINED (one lookup plus joins). TABLE_PER_CLASS must union all tables to resolve the target.

**Q: Can you query a `@MappedSuperclass` with JPQL?**
> No. It is not an entity, so `select b from BaseEntity b` fails. It only contributes mapped fields to subclasses; use `@Inheritance` if you need polymorphic queries.
