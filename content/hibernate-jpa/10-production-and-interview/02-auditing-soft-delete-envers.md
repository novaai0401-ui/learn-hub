---
title: Auditing, soft delete and Envers
description: Spring Data @CreatedDate/@LastModifiedBy, soft delete with @SQLDelete and @SQLRestriction, and full history tables with Hibernate Envers.
minutes: 14
objectives:
  - Add created/modified audit columns with Spring Data JPA auditing
  - Implement soft delete and know its query pitfalls
  - Read Envers revision tables
---

## Explain it like I'm 10

Three ways to keep track of data. Auditing fills in who created or changed a row and when. Soft delete hides rows instead of erasing them. Envers keeps a full history of every version.

Think of a class library.
- **Auditing**: the inside cover says "added by Ms Lee on Monday, last borrowed by Ana on Friday".
- **Soft delete**: a lost book gets a "missing" sticker and is hidden from the shelf list, but its record stays.
- **Envers**: a photocopy of the record is kept every time it changes, so you can see what it looked like last month.

Tiny example: saving a Book sets createdDate and createdBy to "ana". Deleting it runs update books set deleted = true. Envers writes a row to books_aud with a revision number for each change.

**Words to know**
- **@CreatedDate / @LastModifiedBy**: fields Spring Data fills automatically.
- **AuditorAware**: tells Spring Data who the current user is.
- **Soft delete**: marking a row deleted instead of removing it.
- **@SQLDelete**: replaces the delete SQL with your own, like an update.
- **@SQLRestriction**: adds a condition to every query, such as deleted = false.
- **Envers**: Hibernate module storing entity history.
- **Revision**: one numbered change set in the history.

## Spring Data auditing

```java
@EnableJpaAuditing
@Configuration class AuditConfig {
    @Bean AuditorAware<String> auditor() { return () -> Optional.of(currentUsername()); }
}

@MappedSuperclass @EntityListeners(AuditingEntityListener.class)
public abstract class Audited {
    @CreatedDate Instant createdAt;
    @LastModifiedDate Instant updatedAt;
    @CreatedBy String createdBy;
    @LastModifiedBy String updatedBy;
}
```

The listener fills the fields in `@PrePersist`/`@PreUpdate`, so they appear in the normal INSERT/UPDATE. Bulk JPQL updates skip them.

## Soft delete

```java
@Entity
@SQLDelete(sql = "update customer set deleted = true where id = ? and version = ?")
@SQLRestriction("deleted = false")        // Hibernate 6.3+; older: @Where(clause = "deleted = false"), removed in 7.0
public class Customer { @Id Long id; String email; boolean deleted; @Version long version; }
// Hibernate 6.4+ also offers @SoftDelete
```

`em.remove(c)` now runs the UPDATE; every query and association load gets the restriction appended.

```sql setup
CREATE TABLE customer (id BIGINT PRIMARY KEY, email VARCHAR(80) NOT NULL, deleted BOOLEAN NOT NULL DEFAULT FALSE, version BIGINT NOT NULL);
INSERT INTO customer VALUES (1, 'ana@x.io', FALSE, 0), (2, 'ben@x.io', FALSE, 0), (3, 'cy@x.io', TRUE, 2);
CREATE TABLE customer_aud (id BIGINT NOT NULL, rev INT NOT NULL, revtype SMALLINT NOT NULL, email VARCHAR(80), PRIMARY KEY (id, rev));
INSERT INTO customer_aud VALUES (1, 1, 0, 'ana@x.io'), (2, 1, 0, 'ben@old.io'), (2, 2, 1, 'ben@x.io'), (3, 1, 0, 'cy@x.io'), (3, 3, 2, NULL);
```

```sql run
-- em.remove(customer 2)
UPDATE customer SET deleted = TRUE WHERE id = 2 AND version = 0;
-- select c from Customer c order by c.id
SELECT c.id, c.email FROM customer c WHERE c.deleted = FALSE ORDER BY c.id;
```

Pitfalls: unique constraints still see deleted rows (use a partial unique index `where not deleted`); every index needs
the filter in mind; reports must remember the flag in native SQL; GDPR may require real deletion anyway.

## Envers

`@Audited` on an entity makes Hibernate write a row to `<table>_aud` for every change, tagged with a revision from
`revinfo` and a `revtype` (0 = add, 1 = modify, 2 = delete). `AuditReader` queries history: "what did customer 2 look like at revision 1?"

```sql run
SELECT id, rev, revtype, email FROM customer_aud ORDER BY id, rev;
```

## Exercise: state at a revision

Write the SQL Envers uses for "all customers as of revision 1": for each id take the row with the highest `rev <= 1`
and exclude deletes (`revtype <> 2`). Return `id`, `email` ordered by id.

```sql exercise id=envers-at-rev
-- TODO: max rev per id up to 1
SELECT 1;
```

```text expect id=envers-at-rev
id	email
1	ana@x.io
2	ben@old.io
3	cy@x.io
```

```sql solution id=envers-at-rev
SELECT a.id, a.email
FROM customer_aud a
WHERE a.rev = (SELECT max(a2.rev) FROM customer_aud a2 WHERE a2.id = a.id AND a2.rev <= 1)
  AND a.revtype <> 2
ORDER BY a.id;
```

## Exercise: partial unique index

Make emails unique among non-deleted customers only: create a unique index `ux_customer_email_live` on `email`
`WHERE deleted = false`, then insert a new live customer `(4, 'cy@x.io', false, 0)` (the deleted one has that email)
and list live customers `id, email` ordered by id.

```sql exercise id=soft-unique
-- TODO
SELECT 1;
```

```text expect id=soft-unique
OK
OK, 1 row affected
id	email
1	ana@x.io
2	ben@x.io
4	cy@x.io
```

```sql solution id=soft-unique
CREATE UNIQUE INDEX ux_customer_email_live ON customer (email) WHERE deleted = FALSE;
INSERT INTO customer VALUES (4, 'cy@x.io', FALSE, 0);
SELECT id, email FROM customer WHERE deleted = FALSE ORDER BY id;
```

## Interview check

**Q: How does Spring Data JPA auditing fill `@CreatedBy`?**
> `AuditingEntityListener` calls your `AuditorAware` bean in `@PrePersist`/`@PreUpdate` callbacks; `@EnableJpaAuditing` turns it on.

**Q: How do you implement soft delete in Hibernate?**
> `@SQLDelete` to turn remove into an UPDATE and `@SQLRestriction`/`@Where` (or `@SoftDelete` in 6.4+) to filter reads.

**Q: Soft delete pitfalls?**
> Unique constraints, forgotten filters in native SQL, growing tables, cascades, and legal requirements for physical deletion.

**Q: Envers vs auditing columns?**
> Auditing columns record who/when of the latest change only; Envers keeps a full versioned history per revision in `_aud` tables.

**Q: What breaks with soft delete and unique constraints?**
> A deleted row still holds the unique value, so re-creating it fails. Use a partial unique index (`where deleted = false`) in PostgreSQL.
