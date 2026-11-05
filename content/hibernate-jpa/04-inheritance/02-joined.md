---
title: "JOINED: normalized tables and polymorphic joins"
description: Each subclass gets its own table sharing the parent's primary key; polymorphic queries pay with outer joins.
minutes: 13
objectives:
  - Map a JOINED hierarchy and read its DDL
  - Reproduce the left-join SQL Hibernate emits for a polymorphic query
  - Compare insert and read costs with SINGLE_TABLE
---

## Explain it like I'm 10

In the joined strategy, the shared fields live in a parent table, and each subclass has its own table with only its extra fields, linked by the same id.

Think of a school file. Every pupil has a main card with name and age in one drawer. Pupils in the choir also have a choir card in another drawer, filed under the same pupil number. To see a whole choir pupil, you pull both cards.

Tiny example: account(id, owner) and savings_account(id, rate_permille). Saving a SavingsAccount does two inserts, one per table. Asking for all payments makes Hibernate left join every subclass table to find out what each row really is, which grows slower with many subclasses.

**Words to know**
- **JOINED strategy**: one table per class in the hierarchy, linked by primary key.
- **Shared primary key**: the subclass row uses the parent row's id.
- **Join**: combining rows from tables by a matching column.
- **Left outer join**: keeps all parent rows even if there is no matching subclass row.
- **Normalized**: no empty subclass columns, and each fact in one place.

## The mapping

```java
@Entity
@Inheritance(strategy = InheritanceType.JOINED)
public abstract class Account {
    @Id Long id;
    String owner;
}

@Entity @PrimaryKeyJoinColumn(name = "id")
public class SavingsAccount extends Account { int ratePermille; }

@Entity
public class CheckingAccount extends Account { long overdraftCents; }
```

Hibernate creates the root table plus one table per subclass; the subclass PK is also an FK to the root.

```sql setup
CREATE TABLE account (id BIGINT PRIMARY KEY, owner VARCHAR(80) NOT NULL);
CREATE TABLE savings_account (id BIGINT PRIMARY KEY REFERENCES account(id), rate_permille INT NOT NULL);
CREATE TABLE checking_account (id BIGINT PRIMARY KEY REFERENCES account(id), overdraft_cents BIGINT NOT NULL);
INSERT INTO account VALUES (1, 'ana'), (2, 'ben'), (3, 'cy'), (4, 'dee');
INSERT INTO savings_account VALUES (1, 25), (3, 30);
INSERT INTO checking_account VALUES (2, 50000), (4, 0);
```

## Persisting a subclass = two inserts

```sql run
-- em.persist(new SavingsAccount(5, "eve", 40)) flushes as:
INSERT INTO account (id, owner) VALUES (5, 'eve');
INSERT INTO savings_account (id, rate_permille) VALUES (5, 40);
SELECT a.id, a.owner, s.rate_permille FROM account a JOIN savings_account s ON s.id = a.id ORDER BY a.id;
```

## Polymorphic query = left join every subclass table

For `select a from Account a`, Hibernate outer-joins all subclass tables and computes a synthetic
`clazz_` column with `CASE` to pick the Java type.

```sql run
SELECT a.id, a.owner, s.rate_permille, c.overdraft_cents,
       CASE WHEN s.id IS NOT NULL THEN 1
            WHEN c.id IS NOT NULL THEN 2
            ELSE 0 END AS clazz_
FROM account a
LEFT JOIN savings_account s ON s.id = a.id
LEFT JOIN checking_account c ON c.id = a.id
ORDER BY a.id;
```

> With ten subclasses that is ten outer joins on every polymorphic query. JOINED keeps `NOT NULL`
> constraints and a clean schema, but deep or wide hierarchies get slow. Query the concrete subclass
> when you can: `select s from SavingsAccount s` is a single inner join.

## Exercise: subclass query

Write the SQL for `select s from SavingsAccount s where s.ratePermille >= 30`, returning
`id`, `owner`, `rate_permille`, ordered by id.

```sql exercise id=joined-sub
-- TODO: inner join root and subclass table
SELECT 1;
```

```text expect id=joined-sub
id	owner	rate_permille
3	cy	30
```

```sql solution id=joined-sub
SELECT a.id, a.owner, s.rate_permille
FROM savings_account s
JOIN account a ON a.id = s.id
WHERE s.rate_permille >= 30
ORDER BY a.id;
```

## Interview check

**Q: When would you choose JOINED over SINGLE_TABLE?**
> When subclasses have many distinct, mandatory columns and data integrity (NOT NULL, FKs per subclass) matters more than
> polymorphic query speed, and the hierarchy is shallow.

**Q: What SQL does a polymorphic query generate under JOINED?**
> A left outer join from the root table to every subclass table, plus a CASE expression to determine the concrete type.

**Q: How many inserts does persisting a subclass cost?**
> One per table in its inheritance path: root plus each intermediate table plus the leaf.

**Q: Does `@DiscriminatorColumn` matter for JOINED?**
> It is optional; Hibernate can use the CASE trick. Adding one lets other tools (or reports) know the type without joining.

**Q: What breaks performance first with deep JOINED hierarchies?**
> Polymorphic queries outer-join every subclass table; with many subtypes the plan grows and each row costs N joins. Querying a concrete subclass or switching to SINGLE_TABLE fixes it.
