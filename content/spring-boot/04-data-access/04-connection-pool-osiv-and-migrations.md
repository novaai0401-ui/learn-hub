---
title: "HikariCP, open-in-view and schema migrations"
description: How the HikariCP pool borrows and times out, how to size it, why spring.jpa.open-in-view should be false, and how Flyway and Liquibase version a schema.
minutes: 14
objectives:
  - Explain borrow, return, maximum-pool-size and connection-timeout in HikariCP
  - Size a pool from database limits and replica count, not from thread count
  - Explain what Open Session in View does and why it is disabled
  - Describe how Flyway applies versioned migrations and validates checksums
---

## Explain it like I'm 10

Opening a database connection is slow, so a pool keeps a few open and lends them out. This lesson also covers a setting that holds connections too long, and tools that change the database structure step by step.

Think of a library with 10 reading desks. Students borrow a desk, use it, give it back. If all 10 are taken, the next student waits, and gives up after a while. Open Session in View is like a student keeping the desk while they walk home and back, so others wait. Migrations are a numbered list of changes to the building: step 1 add shelves, step 2 add a window.

Tiny example: a pool of 10; 11 requests arrive at once, so one waits up to 30 seconds (the default connection-timeout) for a connection to be returned, and fails only if none comes back in time. Flyway runs V1__create_book.sql, then V2__add_isbn_index.sql, once each, in order, and refuses to start if someone edits a script it already ran.

**Words to know**
- **Connection pool**: a set of reusable open database connections.
- **HikariCP**: the default pool in Spring Boot.
- **Connection timeout**: how long to wait for a free connection.
- **Open Session in View (OSIV)**: keeps the database session open for the whole web request.
- **Schema**: the structure of the database tables.
- **Migration**: a versioned script that changes the schema.
- **Flyway / Liquibase**: tools that run migrations in order.

## HikariCP: the default pool

Spring Boot auto-configures **HikariCP** whenever `spring-boot-starter-data-jpa` or `spring-boot-starter-jdbc` is on the
classpath. Opening a physical JDBC connection costs a TCP handshake, TLS and authentication, often 20-100 ms. The pool
keeps a fixed set of connections open and **lends** them out.

```properties
spring.datasource.hikari.maximum-pool-size=10        # hard cap on connections (default 10)
spring.datasource.hikari.minimum-idle=10             # Hikari recommends = max (a fixed-size pool)
spring.datasource.hikari.connection-timeout=3000     # ms a caller waits to BORROW before SQLTransientConnectionException (default 30000)
spring.datasource.hikari.max-lifetime=1800000        # retire a connection before the DB or firewall kills it
spring.datasource.hikari.idle-timeout=600000         # only applies when minimum-idle < maximum-pool-size
spring.datasource.hikari.leak-detection-threshold=20000  # log a stack trace if a connection is held for longer than this
```

Under load, a request either gets a connection, waits up to `connection-timeout` for one to be returned, or fails.
This model shows each of those outcomes:

```java run
import java.util.*;

class Pool {
    private final int max;
    private final long timeoutMs;
    private final Deque<String> idle = new ArrayDeque<>();
    private final Set<String> inUse = new LinkedHashSet<>();
    private int created = 0;

    Pool(int max, long timeoutMs) { this.max = max; this.timeoutMs = timeoutMs; }

    // 'waitedMs' simulates how long the caller would block before someone returns a connection (-1 = nobody returns one)
    String borrow(String caller, long returnedAfterMs) {
        String c;
        if (!idle.isEmpty()) c = idle.pop();
        else if (created < max) c = "conn-" + (++created);
        else if (returnedAfterMs >= 0 && returnedAfterMs <= timeoutMs) {
            System.out.println(caller + " waits " + returnedAfterMs + "ms for a returned connection");
            String freed = inUse.iterator().next();
            inUse.remove(freed);
            c = freed;
        } else {
            System.out.println(caller + " -> SQLTransientConnectionException: not available, request timed out after " + timeoutMs + "ms");
            return null;
        }
        inUse.add(c);
        System.out.println(caller + " borrowed " + c + " (active=" + inUse.size() + ", idle=" + idle.size() + ")");
        return c;
    }

    void giveBack(String c) {
        inUse.remove(c);
        idle.push(c);
        System.out.println("returned " + c + " (active=" + inUse.size() + ", idle=" + idle.size() + ")");
    }
}

public class Main {
    public static void main(String[] args) {
        Pool pool = new Pool(2, 3000);
        String a = pool.borrow("req-A", -1);
        String b = pool.borrow("req-B", -1);
        pool.borrow("req-C", 1200);   // someone finishes within the timeout
        pool.borrow("req-D", -1);     // nobody finishes: fails after connection-timeout
        pool.giveBack(b);
        pool.borrow("req-E", -1);     // reuses the idle connection, no new physical connection
    }
}
```

### Sizing the pool

- **Bigger is not faster.** A database with 8 cores does useful work on roughly `cores * 2 + effective_spindles`
  connections at a time (the PostgreSQL rule of thumb Hikari quotes). Extra connections only queue inside the database.
- **Multiply by replicas.** 12 pods with `maximum-pool-size=20` means 240 connections. If PostgreSQL has
  `max_connections=200`, a rolling deploy (old and new pods alive together) fails. Budget
  `pods_during_surge * pool_size < max_connections - admin_reserve`, or put PgBouncer in front.
- **Threads are not the target.** 200 Tomcat threads with 10 connections is normal: most of a request is not inside a
  transaction. If threads queue for connections, look first for **long transactions** and for remote HTTP calls made
  inside `@Transactional`.
- **Symptom:** `HikariPool-1 - Connection is not available, request timed out after 30000ms`. Look at the
  `hikaricp.connections.pending` and `hikaricp.connections.usage` Micrometer metrics, then enable
  `leak-detection-threshold` to find code that holds a connection.

## Open Session in View (`spring.jpa.open-in-view`)

When Spring MVC and JPA are both present, Boot registers `OpenEntityManagerInViewInterceptor` and logs the warning
`spring.jpa.open-in-view is enabled by default`. The interceptor opens an `EntityManager` when the request **starts** and
closes it after the view **renders**. Lazy associations therefore load in the controller or the JSON serializer, long after
the `@Transactional` service method has returned.

| | `open-in-view=true` (default) | `open-in-view=false` |
|---|---|---|
| Lazy load in controller or Jackson | works, issuing hidden queries (N+1) | `LazyInitializationException` |
| Connection held | possibly for the whole request, including view rendering | only inside the transaction |
| Where fetching is decided | anywhere, implicitly | in the service, explicitly (`JOIN FETCH`, `@EntityGraph`, DTO projection) |

Disabling it makes data access **explicit and bounded**: the service returns fully loaded DTOs and the connection goes back
to the pool when the transaction ends. That makes the pool-sizing arithmetic above hold.

> **Practice in the workbench:** `workbench/spring-lab/src/main/resources/application.properties` sets
> `spring.jpa.open-in-view=false`. Return an entity with a lazy collection straight from a controller and you get
> `LazyInitializationException` during serialization. The fix is a fetch join or a DTO built in the service, not turning
> OSIV back on.

## Flyway and Liquibase

`spring.jpa.hibernate.ddl-auto=create-drop` (which the workbench uses with its in-memory H2) is fine for a lab and wrong for
production. In production use `validate` or `none`, and let a migration tool own the schema.

```properties
# Flyway: add org.flywaydb:flyway-core (plus flyway-database-postgresql for PostgreSQL on Flyway 10+)
spring.flyway.locations=classpath:db/migration
spring.flyway.baseline-on-migrate=true    # adopt an existing schema
spring.jpa.hibernate.ddl-auto=validate    # Hibernate checks the entities against the migrated schema
```

```text
src/main/resources/db/migration/
  V1__create_book.sql
  V2__add_isbn_index.sql
  R__book_view.sql        # repeatable: re-applied whenever its checksum changes
```

How it works: Boot runs Flyway **before** the `EntityManagerFactory` is built, so Hibernate validates a schema that is
already current. Flyway keeps a `flyway_schema_history` table and applies each pending `V<n>__` script **once, in version
order**. It stores a checksum for each script, and on startup it fails if an applied script has been edited. Liquibase does
the same with changelogs (YAML/XML/SQL, `spring.liquibase.change-log`), a `DATABASECHANGELOG` table, rollback blocks and
contexts.

```java exercise id=migration-runner
import java.util.*;

record Migration(int version, String name, String sql) {
    int checksum() { return Math.abs(sql.hashCode() % 10000); }
}
record Applied(int version, int checksum) {}

public class Main {
    // TODO: for each migration in version order:
    //  - if it is already in history with a DIFFERENT checksum, print "Validate failed: V<n> checksum mismatch" and stop
    //  - if it is already in history with the same checksum, print "V<n> already applied"
    //  - otherwise print "Applying V<n>__<name>" and add it to history
    // finally print "schema version: <highest applied version>"
    static void migrate(List<Migration> scripts, List<Applied> history) {
    }

    public static void main(String[] args) {
        List<Applied> history = new ArrayList<>(List.of(new Applied(1, Math.abs("create table book".hashCode() % 10000))));
        List<Migration> scripts = new ArrayList<>(List.of(
                new Migration(3, "add_author", "alter table book add author"),
                new Migration(1, "create_book", "create table book"),
                new Migration(2, "isbn_index", "create index isbn")));
        migrate(scripts, history);
        System.out.println("-- someone edits V1 --");
        scripts.set(1, new Migration(1, "create_book", "create table books"));
        migrate(scripts, history);
    }
}
```

```java solution id=migration-runner
import java.util.*;

record Migration(int version, String name, String sql) {
    int checksum() { return Math.abs(sql.hashCode() % 10000); }
}
record Applied(int version, int checksum) {}

public class Main {
    static void migrate(List<Migration> scripts, List<Applied> history) {
        List<Migration> ordered = new ArrayList<>(scripts);
        ordered.sort(Comparator.comparingInt(Migration::version));
        for (Migration m : ordered) {
            Optional<Applied> done = history.stream().filter(a -> a.version() == m.version()).findFirst();
            if (done.isPresent()) {
                if (done.get().checksum() != m.checksum()) {
                    System.out.println("Validate failed: V" + m.version() + " checksum mismatch");
                    return;
                }
                System.out.println("V" + m.version() + " already applied");
            } else {
                System.out.println("Applying V" + m.version() + "__" + m.name());
                history.add(new Applied(m.version(), m.checksum()));
            }
        }
        int max = history.stream().mapToInt(Applied::version).max().orElse(0);
        System.out.println("schema version: " + max);
    }

    public static void main(String[] args) {
        List<Applied> history = new ArrayList<>(List.of(new Applied(1, Math.abs("create table book".hashCode() % 10000))));
        List<Migration> scripts = new ArrayList<>(List.of(
                new Migration(3, "add_author", "alter table book add author"),
                new Migration(1, "create_book", "create table book"),
                new Migration(2, "isbn_index", "create index isbn")));
        migrate(scripts, history);
        System.out.println("-- someone edits V1 --");
        scripts.set(1, new Migration(1, "create_book", "create table books"));
        migrate(scripts, history);
    }
}
```

```text expect id=migration-runner
V1 already applied
Applying V2__isbn_index
Applying V3__add_author
schema version: 3
-- someone edits V1 --
Validate failed: V1 checksum mismatch
```

## Interview check

**Q: Requests fail with "Connection is not available, request timed out after 30000ms". What do you do?**
> Check the `hikaricp.connections.active` and `pending` metrics. Usually the cause is not a pool that is too small but
> connections held too long: slow queries, HTTP calls inside `@Transactional`, or a leak. Turn on
> `leak-detection-threshold`, shorten `connection-timeout` so callers fail fast, then size from the database's capacity.

**Q: How do you choose `maximum-pool-size`?**
> Start small, around `2 * db cores`, and multiply by the replica count, including the extra pods during a rolling
> deploy, so the total stays below `max_connections`. Keep `minimum-idle` equal to the maximum so the pool is fixed-size,
> and set `max-lifetime` a little below any database or firewall idle cut-off.

**Q: What is `spring.jpa.open-in-view` and why disable it?**
> It keeps the persistence context open for the whole web request so lazy loading works in controllers and views. It
> hides N+1 queries and holds a connection during rendering. With it off, fetching is explicit in the service layer and
> the connection returns when the transaction ends.

**Q: How does Flyway integrate with Boot, and what happens if someone edits an applied migration?**
> Boot runs Flyway on startup before JPA initialises. Pending `V__` scripts are applied in order and recorded with
> checksums in `flyway_schema_history`. If an applied script is edited, validation fails and the app does not start. You
> add a new version instead, or run `repair` only when you deliberately accept the change.

**Q: Flyway or Liquibase?**
> Flyway uses plain versioned SQL and is simple. Liquibase uses database-agnostic changelogs, with rollback, contexts
> and preconditions. Both lock the history table so only one replica migrates at a time. For large tables, keep
> migrations backward compatible (expand, then contract) so old and new pods can run during a rollout.
