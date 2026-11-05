---
title: Testcontainers and integration tests
description: Why H2 is not your production database, wiring Testcontainers with @ServiceConnection and @DynamicPropertySource, singleton containers, and contract-testing a repository against a fake and a real DB.
minutes: 12
objectives:
  - Run integration tests against a real Postgres via Testcontainers
  - Use @ServiceConnection and @DynamicPropertySource correctly
  - Write one contract test that runs against several implementations
---

## Explain it like I'm 10

Integration tests check your code against real things like a real database. Testcontainers starts a throwaway real database inside Docker just for the tests, so you test against what you actually use in production.

Think of practising swimming. A paddling pool (an in-memory database like H2) is easy, but it is not the sea. Testcontainers gives you a real bit of sea that appears for your lesson and disappears after.

Tiny example: a test starts a PostgreSQL container, Spring connects to it automatically with @ServiceConnection, and a repository test saves and finds a user. A Postgres-only feature like ON CONFLICT works, which H2 might not. The same contract test can run against a fake and the real database to prove both behave the same.

**Words to know**
- **Integration test**: a test that uses real collaborating parts.
- **H2**: an in-memory database often used for tests, but not identical to production databases.
- **Testcontainers**: a library that starts Docker containers for tests.
- **Container**: an isolated, throwaway running program.
- **@ServiceConnection**: wires Spring to a container's address automatically.
- **@DynamicPropertySource**: sets settings, like the database URL, at test runtime.
- **Contract test**: a shared set of checks every implementation must pass.

## Why not just H2?

H2 in "PostgreSQL mode" still differs: JSONB, `ON CONFLICT`, window functions, sequences, locking, collations, case sensitivity,
and constraint error codes. Tests pass, production fails. Testcontainers starts the **real** engine in Docker for the test run.

```java
@SpringBootTest
@Testcontainers
class OrderRepositoryIT {
    @Container
    @ServiceConnection                                   // Boot 3.1+: auto-wires spring.datasource.* from the container
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired OrderRepository repo;
    @Test void upsertWorks() { ... }
}

// Before 3.1, or for custom properties:
@DynamicPropertySource
static void props(DynamicPropertyRegistry r) {
    r.add("spring.datasource.url", pg::getJdbcUrl);
    r.add("app.kafka.bootstrap", kafka::getBootstrapServers);
}
```

* `static` container + `@Container` = one container per **class**. For one per JVM, start it in a static initializer of a shared base
  class (singleton container pattern) — and keep the same configuration so the Spring context cache is reused.
* `@DataJpaTest` replaces your DataSource with an embedded one by default; add `@AutoConfigureTestDatabase(replace = NONE)` to use the container.
* Boot 3.1+ also supports dev-time containers: `TestApplication` with `SpringApplication.from(App::main).with(ContainersConfig.class)`
  (`mvn spring-boot:test-run`).
* Requirements: a Docker-compatible runtime on CI; reuse images; `withReuse(true)` locally for speed.

## One contract, many implementations

Write repository behaviour as a contract and run it against a fake (fast, unit tests) and the real adapter (integration tests).
Here both implementations are in memory, but the shape is identical:

```java run
import java.util.*;

interface StockRepository {
    int available(String sku);
    boolean reserve(String sku, int qty);   // atomic: never go below zero
}

class MapStockRepository implements StockRepository {
    private final Map<String, Integer> stock = new HashMap<>(Map.of("A", 5));
    public int available(String sku) { return stock.getOrDefault(sku, 0); }
    public synchronized boolean reserve(String sku, int qty) {
        int have = available(sku);
        if (have < qty) return false;
        stock.put(sku, have - qty); return true;
    }
}

class BuggyStockRepository implements StockRepository {          // "works on my machine" version
    private final Map<String, Integer> stock = new HashMap<>(Map.of("A", 5));
    public int available(String sku) { return stock.getOrDefault(sku, 0); }
    public boolean reserve(String sku, int qty) { stock.merge(sku, -qty, Integer::sum); return true; }
}

public class Main {
    static void contract(String name, StockRepository repo) {
        List<String> failures = new ArrayList<>();
        if (!repo.reserve("A", 3)) failures.add("should reserve 3 of 5");
        if (repo.available("A") != 2) failures.add("expected 2 left, was " + repo.available("A"));
        if (repo.reserve("A", 3)) failures.add("must refuse to oversell");
        if (repo.available("A") != 2) failures.add("refused reserve must not change stock, was " + repo.available("A"));
        System.out.println(name + ": " + (failures.isEmpty() ? "PASS" : "FAIL " + failures));
    }

    public static void main(String[] args) {
        contract("MapStockRepository", new MapStockRepository());
        contract("BuggyStockRepository", new BuggyStockRepository());
    }
}
```

In JUnit this is an abstract test class with `abstract StockRepository repo()` and two subclasses: `InMemoryStockRepositoryTest` and
`JdbcStockRepositoryIT` (Testcontainers), where the real one uses `UPDATE stock SET qty = qty - ? WHERE sku = ? AND qty >= ?`.

## Exercise: make the buggy adapter pass the contract

Fix `reserve` so it refuses when stock is insufficient and only then subtracts.

```java exercise id=contract-fix
import java.util.*;

class StockRepo {
    private final Map<String, Integer> stock = new HashMap<>(Map.of("A", 5));
    int available(String sku) { return stock.getOrDefault(sku, 0); }
    boolean reserve(String sku, int qty) {
        // TODO: refuse (return false, no change) if available < qty
        stock.merge(sku, -qty, Integer::sum);
        return true;
    }
}

public class Main {
    public static void main(String[] args) {
        StockRepo r = new StockRepo();
        System.out.println(r.reserve("A", 3) + " left=" + r.available("A"));
        System.out.println(r.reserve("A", 3) + " left=" + r.available("A"));
        System.out.println(r.reserve("B", 1) + " left=" + r.available("B"));
        System.out.println(r.reserve("A", 2) + " left=" + r.available("A"));
    }
}
```

```text expect id=contract-fix
true left=2
false left=2
false left=0
true left=0
```

```java solution id=contract-fix
import java.util.*;

class StockRepo {
    private final Map<String, Integer> stock = new HashMap<>(Map.of("A", 5));
    int available(String sku) { return stock.getOrDefault(sku, 0); }
    boolean reserve(String sku, int qty) {
        if (available(sku) < qty) return false;
        stock.merge(sku, -qty, Integer::sum);
        return true;
    }
}

public class Main {
    public static void main(String[] args) {
        StockRepo r = new StockRepo();
        System.out.println(r.reserve("A", 3) + " left=" + r.available("A"));
        System.out.println(r.reserve("A", 3) + " left=" + r.available("A"));
        System.out.println(r.reserve("B", 1) + " left=" + r.available("B"));
        System.out.println(r.reserve("A", 2) + " left=" + r.available("A"));
    }
}
```

> **Practice in the workbench:** the lab app uses H2 for tests (`application-test.properties`). On a branch, add
> `org.testcontainers:postgresql` and `spring-boot-testcontainers`, annotate `BookRepositoryTest` with
> `@AutoConfigureTestDatabase(replace = NONE)` and a `@ServiceConnection` Postgres container, and run `mvn -Dtest=BookRepositoryTest test`.
> Watch the startup log for the container and compare the generated DDL with H2's.

## Exercise 2: one container, few contexts

With Testcontainers the expensive things are the **container** and the **Spring context**. A `static` container field (or a shared
`@TestConfiguration` with `@ServiceConnection`) lives for the whole JVM; `@DynamicPropertySource` suppliers run when a context is built,
so they can read the container's random port. The context cache then reuses a context for every class with the same configuration.
Implement `contextFor`: return a cached context when the key matches, otherwise evaluate the dynamic property suppliers, cache and count it.

```java exercise id=dynamic-properties
import java.util.*;
import java.util.function.Supplier;

class PostgresContainer {
    static int starts;
    private boolean running; private int port;
    void start() { if (!running) { running = true; port = 54320 + (++starts); System.out.println("  container started on port " + port); } }
    String jdbcUrl() { return "jdbc:postgresql://localhost:" + port + "/test"; }
}

class TestContextCache {
    private final Map<String, Map<String, String>> contexts = new LinkedHashMap<>();
    int built;

    // key = everything that shapes the context: slice annotation, profiles, mocked beans, dynamic property NAMES
    Map<String, String> contextFor(String testClass, String configKey, Map<String, Supplier<String>> dynamicProps) {
        // TODO: return the cached context for configKey (print "<testClass>: reused context");
        //       otherwise evaluate every supplier into a TreeMap env, cache it, built++,
        //       print "<testClass>: built context #<built> <env>"
        Map<String, String> env = new TreeMap<>();
        return env;
    }
}

public class Main {
    static final PostgresContainer POSTGRES = new PostgresContainer();     // static: one per JVM, shared by all classes

    // @DynamicPropertySource static void props(DynamicPropertyRegistry r)
    static Map<String, Supplier<String>> props() {
        Map<String, Supplier<String>> r = new LinkedHashMap<>();
        r.put("spring.datasource.url", () -> { POSTGRES.start(); return POSTGRES.jdbcUrl(); });
        return r;
    }

    public static void main(String[] args) {
        TestContextCache cache = new TestContextCache();
        cache.contextFor("BookRepositoryIT", "@DataJpaTest|replace=NONE", props());
        cache.contextFor("AuthorRepositoryIT", "@DataJpaTest|replace=NONE", props());
        cache.contextFor("BookServiceIT", "@SpringBootTest|@MockitoBean(Mailer)", props());
        cache.contextFor("OrderServiceIT", "@SpringBootTest|@MockitoBean(Mailer)", props());
        System.out.println("contexts=" + cache.built + " containerStarts=" + PostgresContainer.starts);
    }
}
```

```text expect id=dynamic-properties
container started on port 54321
BookRepositoryIT: built context #1 {spring.datasource.url=jdbc:postgresql://localhost:54321/test}
AuthorRepositoryIT: reused context
BookServiceIT: built context #2 {spring.datasource.url=jdbc:postgresql://localhost:54321/test}
OrderServiceIT: reused context
contexts=2 containerStarts=1
```

```java solution id=dynamic-properties
import java.util.*;
import java.util.function.Supplier;

class PostgresContainer {
    static int starts;
    private boolean running; private int port;
    void start() { if (!running) { running = true; port = 54320 + (++starts); System.out.println("  container started on port " + port); } }
    String jdbcUrl() { return "jdbc:postgresql://localhost:" + port + "/test"; }
}

class TestContextCache {
    private final Map<String, Map<String, String>> contexts = new LinkedHashMap<>();
    int built;

    // key = everything that shapes the context: slice annotation, profiles, mocked beans, dynamic property NAMES
    Map<String, String> contextFor(String testClass, String configKey, Map<String, Supplier<String>> dynamicProps) {
        Map<String, String> ctx = contexts.get(configKey);
        if (ctx != null) { System.out.println(testClass + ": reused context"); return ctx; }
        Map<String, String> env = new TreeMap<>();
        for (Map.Entry<String, Supplier<String>> p : dynamicProps.entrySet()) env.put(p.getKey(), p.getValue().get()); // suppliers run now
        contexts.put(configKey, env);
        built++;
        System.out.println(testClass + ": built context #" + built + " " + env);
        return env;
    }
}

public class Main {
    static final PostgresContainer POSTGRES = new PostgresContainer();     // static: one per JVM, shared by all classes

    // @DynamicPropertySource static void props(DynamicPropertyRegistry r)
    static Map<String, Supplier<String>> props() {
        Map<String, Supplier<String>> r = new LinkedHashMap<>();
        r.put("spring.datasource.url", () -> { POSTGRES.start(); return POSTGRES.jdbcUrl(); });
        return r;
    }

    public static void main(String[] args) {
        TestContextCache cache = new TestContextCache();
        cache.contextFor("BookRepositoryIT", "@DataJpaTest|replace=NONE", props());
        cache.contextFor("AuthorRepositoryIT", "@DataJpaTest|replace=NONE", props());
        cache.contextFor("BookServiceIT", "@SpringBootTest|@MockitoBean(Mailer)", props());
        cache.contextFor("OrderServiceIT", "@SpringBootTest|@MockitoBean(Mailer)", props());
        System.out.println("contexts=" + cache.built + " containerStarts=" + PostgresContainer.starts);
    }
}
```

Two configurations, two contexts, one container start. A different `@MockitoBean` set split the cache, but the static container was
shared. Declaring the container as a non-static field with `@Container` would restart it per test class and break context reuse,
because the URL baked into the cached context would point at a stopped container.

## Interview check

**Q: Why Testcontainers over H2?**
> Same engine, version, SQL dialect, constraints and locking as production. H2 hides dialect bugs and gives false confidence.

**Q: What does `@ServiceConnection` do?**
> It derives connection details (`JdbcConnectionDetails`, `RedisConnectionDetails`…) from the container, replacing manual `@DynamicPropertySource` wiring.

**Q: How do you keep Testcontainers tests fast?**
> Singleton containers shared across classes, identical context configuration (context cache), image pre-pull on CI, `withReuse(true)` locally,
> and truncating tables between tests instead of restarting containers.

**Q: Do integration tests replace unit tests?**
> No. Keep business logic in plain unit tests; use slices and a handful of `@SpringBootTest` + Testcontainers tests for wiring and real I/O.
