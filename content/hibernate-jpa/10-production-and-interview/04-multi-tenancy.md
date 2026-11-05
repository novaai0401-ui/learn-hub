---
title: "Multi-tenancy: database, schema and discriminator"
description: The three ways to isolate tenants with Hibernate, CurrentTenantIdentifierResolver, MultiTenantConnectionProvider, Hibernate 6 @TenantId, and the SQL each strategy produces.
minutes: 16
objectives:
  - Compare database-, schema- and discriminator-based multi-tenancy
  - Wire CurrentTenantIdentifierResolver and MultiTenantConnectionProvider
  - Use Hibernate 6 @TenantId and know what it does and does not filter
---

## Explain it like I'm 10

Multi-tenancy means one app serves many customers, called tenants, while keeping each tenant's data separate. Hibernate supports three ways: a separate database each, a separate schema each, or a shared table with a tenant column.

Think of a block of flats. Separate databases are separate houses. Separate schemas are separate flats in one building. A tenant column is a shared house where every item has a name label, and everyone must only touch their own labelled things.

Tiny example: a request from shop 7 arrives. A resolver reads the tenant from the request and returns "7". With schema-per-tenant, Hibernate connects with search_path set to tenant_7. With a @TenantId column, every query gets where tenant_id = '7' added automatically.

**Words to know**
- **Tenant**: one customer or organisation using the shared app.
- **Database-per-tenant / schema-per-tenant / discriminator**: the three isolation strategies.
- **Schema**: a named group of tables inside one database.
- **CurrentTenantIdentifierResolver**: Hibernate hook returning the current tenant id.
- **MultiTenantConnectionProvider**: Hibernate hook giving a connection for a tenant.
- **@TenantId**: Hibernate 6 annotation for a tenant column that is filtered automatically.
- **SPI**: service provider interface, a plug-in point you implement.

## The problem

A SaaS application serves many customers (tenants) from one codebase. Every query must see **only the current
tenant's data**, and one missed `where tenant_id = ?` is a data breach. Hibernate can enforce isolation for you
in three ways:

| Strategy | Isolation | How Hibernate switches | Cost / ops | Good for |
|---|---|---|---|---|
| **DATABASE** (one DB per tenant) | strongest: separate data files, backups and credentials | a different `DataSource`/connection per tenant | a pool per tenant, N migrations, N backups | few, large or regulated tenants |
| **SCHEMA** (one schema per tenant, same DB) | strong: separate tables, shared server | same pool; `SET search_path` / `setSchema()` on the borrowed connection | N copies of every table, migrations run N times, catalog bloat past a few thousand schemas | tens to hundreds of tenants |
| **DISCRIMINATOR** (shared tables plus a `tenant_id` column) | weakest: rows mixed in the same table | Hibernate adds `tenant_id = ?` to SQL | one schema, one migration, one pool; noisy neighbours, index on `tenant_id` needed | many small tenants |

Hibernate 5 supported DATABASE and SCHEMA. **Hibernate 6** added the discriminator strategy with `@TenantId`.

## The two SPIs

```java
// 1. Who is the current tenant? Called when a Session opens.
@Component
public class TenantResolver implements CurrentTenantIdentifierResolver<String> {
    @Override public String resolveCurrentTenantIdentifier() {
        String t = TenantContext.get();               // a ThreadLocal set by a web filter from the JWT / header / subdomain
        return t != null ? t : "public";              // never return null
    }
    @Override public boolean validateExistingCurrentSessions() { return true; }
}

// 2. How do I get a connection for that tenant? (DATABASE and SCHEMA only)
public class SchemaConnectionProvider implements MultiTenantConnectionProvider<String> {
    private final DataSource ds;
    public Connection getConnection(String tenant) throws SQLException {
        Connection c = ds.getConnection();
        c.setSchema(tenant);                          // PostgreSQL: SET search_path TO tenant
        return c;
    }
    public void releaseConnection(String tenant, Connection c) throws SQLException {
        c.setSchema("public");                        // reset before it returns to the pool!
        c.close();
    }
    public Connection getAnyConnection() throws SQLException { return ds.getConnection(); }
    public void releaseAnyConnection(Connection c) throws SQLException { c.close(); }
    public boolean supportsAggressiveRelease() { return false; }
    // isUnwrappableAs / unwrap omitted
}
```

```properties
# Spring Boot: register both as Hibernate properties (or via a HibernatePropertiesCustomizer bean)
spring.jpa.properties.hibernate.multi_tenant_connection_provider=dev.learnhub.SchemaConnectionProvider
spring.jpa.properties.hibernate.tenant_identifier_resolver=dev.learnhub.TenantResolver
```

The tenant is fixed **when the Session opens**. Changing `TenantContext` halfway through a transaction does nothing,
and with `validateExistingCurrentSessions() = true` Hibernate rejects a mismatch. Resetting the schema on release
matters: a pooled connection left on `tenant_a`'s `search_path` leaks that tenant to the next borrower.

## Schema-per-tenant: the SQL

The entity SQL is identical for every tenant; only the connection's `search_path` differs.

```sql setup
SET search_path TO public;
DROP SCHEMA IF EXISTS tenant_a CASCADE;
DROP SCHEMA IF EXISTS tenant_b CASCADE;
DROP TABLE IF EXISTS shared_invoice;
CREATE SCHEMA tenant_a;
CREATE SCHEMA tenant_b;
CREATE TABLE tenant_a.invoice (id BIGINT PRIMARY KEY, amount INT NOT NULL);
CREATE TABLE tenant_b.invoice (id BIGINT PRIMARY KEY, amount INT NOT NULL);
INSERT INTO tenant_a.invoice VALUES (1, 100), (2, 250);
INSERT INTO tenant_b.invoice VALUES (1, 999);
CREATE TABLE shared_invoice (id BIGINT PRIMARY KEY, tenant_id VARCHAR(20) NOT NULL, amount INT NOT NULL);
CREATE INDEX ix_shared_invoice_tenant ON shared_invoice (tenant_id, id);
INSERT INTO shared_invoice VALUES (1, 'acme', 100), (2, 'acme', 250), (3, 'globex', 999), (4, 'globex', 5);
```

```sql run
-- getConnection("tenant_a"): the provider sets the schema
SET search_path TO tenant_a;
-- em.createQuery("select i from Invoice i order by i.id"): same SQL for everyone
SELECT i1_0.id, i1_0.amount FROM invoice i1_0 ORDER BY i1_0.id;
-- next request, getConnection("tenant_b")
SET search_path TO tenant_b;
SELECT i1_0.id, i1_0.amount FROM invoice i1_0 ORDER BY i1_0.id;
-- releaseConnection: reset before returning to the pool
SET search_path TO public;
```

## Discriminator: Hibernate 6 `@TenantId`

```java
@Entity
public class Invoice {
    @Id Long id;
    @TenantId                      // Hibernate 6.0+
    @Column(name = "tenant_id", nullable = false, updatable = false)
    String tenantId;
    int amount;
}
```

What `@TenantId` does:

* **On persist** it fills `tenant_id` from the `CurrentTenantIdentifierResolver`; you never set it.
* **On every query** (HQL, Criteria, `find`, association loads) it appends `tenant_id = ?` automatically.
* **On update/delete** the generated SQL is restricted to the current tenant, and the column is immutable.
* It does **not** filter **native SQL queries**; those are yours to restrict. Many teams add PostgreSQL row-level security as a
  second line of defence.

The older alternative is a Hibernate `@Filter`/`@FilterDef` enabled per session (`session.enableFilter("tenant")`), which
is easy to forget and does not apply to `find`.

```sql run
-- tenant = 'acme'
-- em.persist(new Invoice(5L, 70)):  tenant_id filled from the resolver
INSERT INTO shared_invoice (amount, tenant_id, id) VALUES (70, 'acme', 5);
-- select i from Invoice i order by i.id   ->  Hibernate appends the tenant predicate
SELECT i1_0.id, i1_0.amount FROM shared_invoice i1_0 WHERE i1_0.tenant_id = 'acme' ORDER BY i1_0.id;
```

## Resolving the tenant per request

The resolver is just a lookup; the web layer must set and **clear** the value. A plain-Java model of the filter and
the discriminator:

```java run
import java.util.*;

public class TenantFilterModel {
    record Invoice(long id, String tenantId, int amount) {}
    static final List<Invoice> TABLE = List.of(
        new Invoice(1, "acme", 100), new Invoice(2, "acme", 250),
        new Invoice(3, "globex", 999), new Invoice(4, "globex", 5));

    static final ThreadLocal<String> TENANT = new ThreadLocal<>();          // TenantContext
    static String resolveCurrentTenantIdentifier() {                       // CurrentTenantIdentifierResolver
        String t = TENANT.get();
        if (t == null) throw new IllegalStateException("no tenant bound");
        return t;
    }
    static List<Long> findAll() {                                          // what @TenantId adds to the SQL
        String t = resolveCurrentTenantIdentifier();
        return TABLE.stream().filter(i -> i.tenantId().equals(t)).map(Invoice::id).toList();
    }
    static void handle(String header) {                                    // a servlet filter
        TENANT.set(header);
        try { System.out.println(header + " sees " + findAll()); }
        finally { TENANT.remove(); }                                        // or the pooled thread leaks it
    }
    public static void main(String[] args) {
        handle("acme");
        handle("globex");
        try { findAll(); } catch (IllegalStateException e) { System.out.println("outside a request: " + e.getMessage()); }
    }
}
```

## Exercise: the discriminator query

Tenant `globex` runs `select i from Invoice i where i.amount > 1 order by i.id` against the shared table. Write the SQL
Hibernate emits with `@TenantId` (selecting `id, amount`).

```sql exercise id=tenant-discriminator
-- TODO: add the predicate @TenantId appends
SELECT i1_0.id, i1_0.amount FROM shared_invoice i1_0 WHERE i1_0.amount > 1 ORDER BY i1_0.id;
```

```text expect id=tenant-discriminator
id	amount
3	999
4	5
```

```sql solution id=tenant-discriminator
SELECT i1_0.id, i1_0.amount
FROM shared_invoice i1_0
WHERE i1_0.tenant_id = 'globex' AND i1_0.amount > 1
ORDER BY i1_0.id;
```

## Exercise: total per schema

Using schema-per-tenant, switch to `tenant_a`, select the total `amount` as `total`, and reset to `public`.

```sql exercise id=tenant-schema-total
-- TODO: SET search_path, the query, then reset
SELECT 0 AS total;
```

```text expect id=tenant-schema-total
OK
OK
total
350
```

```sql solution id=tenant-schema-total
SET search_path TO tenant_a;
SELECT sum(amount) AS total FROM invoice;
SET search_path TO public;
```

## Interview check

**Q: Compare the three multi-tenancy strategies.**
> DATABASE: one database per tenant; strongest isolation and per-tenant backup/restore, but a pool and a migration per
> tenant. SCHEMA: one schema per tenant in a shared database; good isolation and one pool, but migrations run N times
> and thousands of schemas strain the catalog. DISCRIMINATOR: shared tables with `tenant_id`; cheapest and scales to many
> tenants, but isolation depends entirely on every query being filtered, and big tenants become noisy neighbours.

**Q: What do `CurrentTenantIdentifierResolver` and `MultiTenantConnectionProvider` do?**
> The resolver returns the tenant id when a Session opens (usually from a ThreadLocal filled by a web filter). The connection
> provider turns that id into a connection: a tenant-specific DataSource (DATABASE) or a shared one with the schema set
> (SCHEMA). The discriminator strategy needs only the resolver.

**Q: What does Hibernate 6 `@TenantId` do, and where does it not protect you?**
> It fills the tenant column on insert and appends `tenant_id = ?` to HQL, Criteria, `find`, association loads, updates
> and deletes. It does not touch native SQL, JDBC templates or other applications using the same tables, so add
> PostgreSQL row-level security or review native queries.

**Q: What breaks if the connection provider does not reset the schema?**
> The pooled connection returns to HikariCP with `search_path = tenant_a`. If another code path borrows it without going
> through the provider (`getAnyConnection`, a JdbcTemplate, Flyway), it reads tenant A's tables: a cross-tenant leak.
> Always reset on release, and clear the ThreadLocal in a `finally`.

**Q: How do you run migrations and the second-level cache with schema-per-tenant?**
> Loop Flyway over every tenant schema at startup or deploy (`Flyway.configure().schemas(tenant)`), and create new tenants
> by running the migrations into a fresh schema. Hibernate prefixes L2 cache keys with the tenant id, so cached
> entities do not leak, but cache size grows with tenants; size the regions or limit caching to reference data.
