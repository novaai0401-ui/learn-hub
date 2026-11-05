---
title: "SINGLE_TABLE: one table and a discriminator"
description: The default inheritance strategy stores every subclass in one wide table, filtered by a discriminator column.
minutes: 12
objectives:
  - Map a hierarchy with @Inheritance(strategy = SINGLE_TABLE) and @DiscriminatorValue
  - Predict the SQL for polymorphic and subclass queries
  - Explain the nullable-column trade-off
---

## Explain it like I'm 10

Java classes can inherit from each other, but tables cannot. Single-table inheritance puts every subclass into one wide table, with a column saying which kind each row is.

Think of one big toy box for all vehicles: cars, boats and planes. Each toy has a sticker saying "car", "boat" or "plane". The box has room for wheels, sails and wings, but a car leaves the sail and wing spaces empty.

Tiny example: Payment with subclasses CardPayment and BankTransfer, all in table payment with a dtype column (this is the default strategy). Asking for all payments is one simple select with no joins. Asking for only card payments adds where dtype = 'CARD'. Subclass-only columns must allow empty values.

**Words to know**
- **Inheritance**: a class extending another and reusing its fields.
- **@Inheritance(strategy = SINGLE_TABLE)**: store all subclasses in one table.
- **Discriminator column**: the column naming each row's class.
- **@DiscriminatorValue**: the value used for a subclass.
- **Polymorphic query**: a query for the parent that returns all subclasses.
- **Nullable column**: a column that can be empty, needed for subclass fields here.

## The mapping

```java
@Entity
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)   // the default when @Inheritance is omitted
@DiscriminatorColumn(name = "dtype")
public abstract class Payment {
    @Id Long id;
    long amountCents;
}

@Entity @DiscriminatorValue("CARD")
public class CardPayment extends Payment { String cardLast4; }

@Entity @DiscriminatorValue("BANK")
public class BankTransfer extends Payment { String iban; }
```

Hibernate's DDL: **one** table with the union of all columns. Subclass columns must be nullable,
because a `BANK` row has no `card_last4`.

```sql setup
CREATE TABLE payment (
  id BIGINT PRIMARY KEY,
  dtype VARCHAR(31) NOT NULL,
  amount_cents BIGINT NOT NULL,
  card_last4 VARCHAR(4),
  iban VARCHAR(34)
);
INSERT INTO payment VALUES
  (1, 'CARD', 1999, '4242', NULL),
  (2, 'BANK', 50000, NULL, 'DE89370400440532013000'),
  (3, 'CARD', 750, '1881', NULL),
  (4, 'BANK', 12000, NULL, 'GB33BUKB20201555555555');
```

## Polymorphic query: no joins at all

`select p from Payment p` reads one table; Hibernate looks at `dtype` to decide which class to instantiate.

```sql run
-- JPQL: select p from Payment p order by p.id
SELECT p.id, p.dtype, p.amount_cents, p.card_last4, p.iban
FROM payment p
ORDER BY p.id;
```

## Subclass query: a discriminator filter

`select c from CardPayment c` adds `where dtype = 'CARD'`.

```sql run
-- JPQL: select c from CardPayment c where c.amountCents > 1000
SELECT c.id, c.amount_cents, c.card_last4
FROM payment c
WHERE c.dtype = 'CARD' AND c.amount_cents > 1000
ORDER BY c.id;
```

> **Trade-off.** Fastest reads and writes (no joins, one insert), but you cannot put `NOT NULL` on
> subclass columns, so integrity moves to the application (or a `CHECK` constraint per `dtype`).

## Exercise: total per type

Write the SQL Hibernate would need for
`select type(p), sum(p.amountCents) from Payment p group by type(p)`.
Return columns `dtype` and `total`, ordered by `dtype`.

```sql exercise id=st-total
-- TODO: group by the discriminator
SELECT 1;
```

```text expect id=st-total
dtype	total
BANK	62000
CARD	2749
```

```sql solution id=st-total
SELECT dtype, SUM(amount_cents) AS total
FROM payment
GROUP BY dtype
ORDER BY dtype;
```

## Interview check

**Q: What is the default inheritance strategy and why is it often the best one?**
> `SINGLE_TABLE`. Polymorphic queries and inserts touch one table with no joins or unions, so it performs best.

**Q: What is its main drawback?**
> Subclass-specific columns must be nullable, so the database cannot enforce them; the table also grows wide for big hierarchies.

**Q: How does Hibernate know which class to instantiate?**
> From the discriminator column (`dtype` by default) whose value comes from `@DiscriminatorValue` (default: the entity name).

**Q: How would you still enforce "card payments must have card_last4"?**
> A `CHECK (dtype <> 'CARD' OR card_last4 IS NOT NULL)` constraint in a migration, plus Bean Validation on the subclass.

**Q: How do you query only one subtype efficiently?**
> `select c from CardPayment c` adds `where dtype='CARD'`; index the discriminator (often in a composite index) when subtypes are queried separately on large tables.
