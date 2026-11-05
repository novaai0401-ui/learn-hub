---
title: Actuator, health indicators and startup events
description: What Actuator exposes, how composite health is aggregated, liveness vs readiness groups, and the application lifecycle events you can hook.
minutes: 12
objectives:
  - List the key Actuator endpoints and how exposure is controlled
  - Implement a HealthIndicator and explain status aggregation
  - Hook ApplicationRunner and lifecycle events correctly
---

## Explain it like I'm 10

Actuator adds ready-made web pages that tell you about your running app: is it healthy, what settings is it using, what are its numbers. Health is built by combining checks of each part.

Think of a car dashboard. A light for oil, one for battery, one for tyres. If any important light is red, the overall "car OK" light goes red too. Some checks say "is the engine running at all?" and others say "is it ready to drive passengers?"

Tiny example: the database check says UP and the disk check says DOWN. /actuator/health then reports DOWN overall. Liveness says "the app is not stuck"; readiness says "send me traffic". During startup, the app can be alive but not yet ready.

**Words to know**
- **Actuator**: Spring Boot's module for monitoring and management endpoints.
- **Endpoint**: a URL that returns information, like /actuator/health.
- **Health indicator**: one check, such as the database connection.
- **Composite health**: an overall status made from several checks.
- **Liveness**: is the app running and not stuck?
- **Readiness**: is the app ready to accept requests?
- **Application events**: signals like "started" or "ready" that code can react to.

## Actuator

`spring-boot-starter-actuator` adds production endpoints under `/actuator`:

| Endpoint | Purpose |
|---|---|
| `/health` | aggregated status (`UP`, `DOWN`, `OUT_OF_SERVICE`, `UNKNOWN`); details optional |
| `/health/liveness`, `/health/readiness` | Kubernetes probe groups (auto-enabled when running in K8s) |
| `/info` | build/git info, custom contributors |
| `/metrics`, `/prometheus` | Micrometer meters |
| `/env`, `/configprops`, `/beans`, `/conditions`, `/mappings` | diagnostics — sensitive, restrict them |
| `/loggers` | change log levels at runtime (POST) |
| `/threaddump`, `/heapdump` | JVM diagnostics |

Over HTTP only `health` is exposed by default. `management.endpoints.web.exposure.include=health,info,metrics,prometheus`
opens more; put Actuator on a separate port (`management.server.port=8081`) so it is never internet-facing, and secure it with Spring Security.

## Health aggregation

Each `HealthIndicator` bean contributes a component. The `StatusAggregator` orders statuses
`DOWN > OUT_OF_SERVICE > UP > UNKNOWN` and the composite takes the worst. `DOWN`/`OUT_OF_SERVICE` map to HTTP 503; `UP` to 200.

```java
@Component
class PaymentGatewayHealth implements HealthIndicator {
    private final PaymentClient client;
    PaymentGatewayHealth(PaymentClient client) { this.client = client; }

    @Override public Health health() {
        try { client.ping(); return Health.up().withDetail("latencyMs", 12).build(); }
        catch (Exception e) { return Health.down(e).build(); }
    }
}
```

**Liveness vs readiness** (K8s): liveness answers "should the process be restarted?" and should only reflect internal
brokenness (deadlock, broken state). Readiness answers "should traffic be routed here?" and includes dependencies like
the database. Putting a DB check into *liveness* makes Kubernetes restart healthy pods during a DB outage — a classic
production mistake. Configure groups with `management.endpoint.health.group.readiness.include=db,paymentGateway`.

## Aggregation in plain Java

```java run
import java.util.*;

enum Status { DOWN, OUT_OF_SERVICE, UP, UNKNOWN }          // declaration order = severity order

class Health {
    final Status status; final Map<String, Object> details;
    Health(Status s, Map<String, Object> d) { status = s; details = d; }
    static Health up() { return new Health(Status.UP, new LinkedHashMap<>()); }
    static Health down(String reason) { Map<String, Object> d = new LinkedHashMap<>(); d.put("error", reason); return new Health(Status.DOWN, d); }
}

interface HealthIndicator { Health health(); }

class CompositeHealth {
    static Status aggregate(Collection<Health> parts) {
        Status worst = Status.UNKNOWN;
        for (Health h : parts) if (h.status.ordinal() < worst.ordinal()) worst = h.status;
        return worst;
    }
    static int httpStatus(Status s) { return (s == Status.DOWN || s == Status.OUT_OF_SERVICE) ? 503 : 200; }
}

public class Main {
    public static void main(String[] args) {
        Map<String, HealthIndicator> indicators = new LinkedHashMap<>();
        indicators.put("db", () -> Health.up());
        indicators.put("diskSpace", () -> Health.up());
        indicators.put("paymentGateway", () -> Health.down("Connection refused"));

        Map<String, Health> results = new LinkedHashMap<>();
        for (Map.Entry<String, HealthIndicator> e : indicators.entrySet()) results.put(e.getKey(), e.getValue().health());
        Status overall = CompositeHealth.aggregate(results.values());
        System.out.println("HTTP " + CompositeHealth.httpStatus(overall));
        System.out.println("{ \"status\": \"" + overall + "\", \"components\": {");
        for (Map.Entry<String, Health> e : results.entrySet())
            System.out.println("    \"" + e.getKey() + "\": { \"status\": \"" + e.getValue().status + "\"" + (e.getValue().details.isEmpty() ? "" : ", \"details\": " + e.getValue().details) + " }");
        System.out.println("} }");
    }
}
```

## Startup hooks

Things that run once the context is ready, in order:

1. `@PostConstruct` on each bean — **too early** for anything needing proxies or other beans' readiness.
2. `ApplicationReadyEvent` / `ContextRefreshedEvent` listeners.
3. `CommandLineRunner` / `ApplicationRunner` beans (ordered via `@Order`) — after the context is refreshed, before `run()` returns.

```java
@Component
class DataSeeder implements CommandLineRunner {
    private final BookRepository repo;
    DataSeeder(BookRepository repo) { this.repo = repo; }
    @Override public void run(String... args) { if (repo.count() == 0) repo.saveAll(sampleBooks()); }
}
```

> **Practice in the workbench:** `workbench/spring-lab/src/main/java/dev/learnhub/springlab/config/DataSeeder.java` is exactly
> this. Start the app, hit http://localhost:8080/actuator/health, then add `management.endpoint.health.show-details=always`
> to `application.properties` and compare the JSON. Then write a `HealthIndicator` that reports `DOWN` when the `books` table is
> empty, and watch the HTTP status flip to 503.

## Exercise 1: health groups

Implement `groupStatus`: given all component results and the names included in a group, aggregate only those components.
The readiness group includes the DB and the gateway; the liveness group only `ping`. Readiness must be `DOWN` (503) while
liveness stays `UP` (200) — the separation that keeps Kubernetes from restarting a healthy pod.

```java exercise id=health-groups
import java.util.*;

enum Status { DOWN, OUT_OF_SERVICE, UP, UNKNOWN }

public class Main {
    static Status aggregate(Collection<Status> parts) {
        Status worst = Status.UNKNOWN;
        for (Status s : parts) if (s.ordinal() < worst.ordinal()) worst = s;
        return worst;
    }

    static Status groupStatus(Map<String, Status> components, List<String> include) {
        // TODO: aggregate only the statuses of the components named in `include`
        return Status.UNKNOWN;
    }

    public static void main(String[] args) {
        Map<String, Status> components = new LinkedHashMap<>();
        components.put("ping", Status.UP);
        components.put("db", Status.UP);
        components.put("paymentGateway", Status.DOWN);
        System.out.println("liveness  = " + groupStatus(components, Arrays.asList("ping")));
        System.out.println("readiness = " + groupStatus(components, Arrays.asList("db", "paymentGateway")));
        System.out.println("overall   = " + aggregate(components.values()));
    }
}
```

```text expect id=health-groups
liveness  = UP
readiness = DOWN
overall   = DOWN
```

```java solution id=health-groups
import java.util.*;

enum Status { DOWN, OUT_OF_SERVICE, UP, UNKNOWN }

public class Main {
    static Status aggregate(Collection<Status> parts) {
        Status worst = Status.UNKNOWN;
        for (Status s : parts) if (s.ordinal() < worst.ordinal()) worst = s;
        return worst;
    }

    static Status groupStatus(Map<String, Status> components, List<String> include) {
        List<Status> selected = new ArrayList<>();
        for (String name : include) if (components.containsKey(name)) selected.add(components.get(name));
        return aggregate(selected);
    }

    public static void main(String[] args) {
        Map<String, Status> components = new LinkedHashMap<>();
        components.put("ping", Status.UP);
        components.put("db", Status.UP);
        components.put("paymentGateway", Status.DOWN);
        System.out.println("liveness  = " + groupStatus(components, Arrays.asList("ping")));
        System.out.println("readiness = " + groupStatus(components, Arrays.asList("db", "paymentGateway")));
        System.out.println("overall   = " + aggregate(components.values()));
    }
}
```

## Exercise 2: ordered runners

`CommandLineRunner`s execute after refresh in `@Order` order (lowest first; unannotated = lowest precedence). Sort and run them.

```java exercise id=ordered-runners
import java.lang.annotation.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE) @interface Order { int value(); }
interface CommandLineRunner { void run(); }

@Order(10) class SchemaMigration implements CommandLineRunner { public void run() { System.out.println("migrate schema"); } }
@Order(20) class DataSeeder implements CommandLineRunner { public void run() { System.out.println("seed data"); } }
class CacheWarmer implements CommandLineRunner { public void run() { System.out.println("warm cache"); } }

public class Main {
    static int orderOf(Object o) {
        Order a = o.getClass().getAnnotation(Order.class);
        return a == null ? Integer.MAX_VALUE : a.value();
    }

    public static void main(String[] args) {
        List<CommandLineRunner> runners = new ArrayList<>(Arrays.asList(new CacheWarmer(), new DataSeeder(), new SchemaMigration()));
        System.out.println("context refreshed");
        // TODO: sort runners by orderOf and run each
        System.out.println("application started");
    }
}
```

```text expect id=ordered-runners
context refreshed
migrate schema
seed data
warm cache
application started
```

```java solution id=ordered-runners
import java.lang.annotation.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE) @interface Order { int value(); }
interface CommandLineRunner { void run(); }

@Order(10) class SchemaMigration implements CommandLineRunner { public void run() { System.out.println("migrate schema"); } }
@Order(20) class DataSeeder implements CommandLineRunner { public void run() { System.out.println("seed data"); } }
class CacheWarmer implements CommandLineRunner { public void run() { System.out.println("warm cache"); } }

public class Main {
    static int orderOf(Object o) {
        Order a = o.getClass().getAnnotation(Order.class);
        return a == null ? Integer.MAX_VALUE : a.value();
    }

    public static void main(String[] args) {
        List<CommandLineRunner> runners = new ArrayList<>(Arrays.asList(new CacheWarmer(), new DataSeeder(), new SchemaMigration()));
        System.out.println("context refreshed");
        runners.sort(Comparator.comparingInt(Main::orderOf));
        for (CommandLineRunner r : runners) r.run();
        System.out.println("application started");
    }
}
```

## Interview check

**Q: Liveness vs readiness — what belongs in each?**
> Liveness: only internal, unrecoverable states (the app would need a restart). Readiness: everything required to serve
> traffic, including DB/downstream checks. A DB outage should make pods *not ready*, never *restart*.

**Q: How is the overall health status computed?**
> `SimpleStatusAggregator` orders `DOWN, OUT_OF_SERVICE, UP, UNKNOWN` and picks the first present — the worst wins.
> `DOWN` and `OUT_OF_SERVICE` are mapped to HTTP 503.

**Q: Which Actuator endpoints are dangerous and how do you protect them?**
> `/env`, `/configprops`, `/beans`, `/heapdump`, `/loggers` (POST), `/shutdown`. Expose only what you need, run management
> on a separate port not published outside the cluster, and require an authenticated role via Spring Security.

**Q: `CommandLineRunner` vs `@PostConstruct` for seeding data?**
> `CommandLineRunner` runs after the whole context is ready, so proxies, transactions and other beans are usable.
> `@PostConstruct` runs during that bean's own initialisation, before proxying — `@Transactional` would be ignored.
