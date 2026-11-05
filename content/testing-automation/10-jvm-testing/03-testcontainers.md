---
title: Testcontainers
description: Real dependencies in Docker, lifecycle choices, and the 2.x renames.
minutes: 11
objectives:
  - Start a real database for tests
  - Choose per-test, per-class or singleton lifetime
  - Use the 2.x artifacts
---

## Explain it like I'm 10

Testcontainers starts real services, like a database, inside Docker containers for your tests, then throws them away. You test against the real thing instead of a fake, which catches more bugs.

It is like practising cooking in a real kitchen that appears when you need it and vanishes when you are done, instead of pretending with a toy kitchen.

Tiny example: a test starts a PostgreSQL container, runs the app's queries against it, and checks the results. A new container for every test is cleanest but slowest. One per test class is a middle choice. One shared container for the whole run is fastest, but you must clean its data between tests. Version 2 renamed some package coordinates, so imports must be updated.

Words to know:
- Testcontainers: a library that runs real dependencies in containers for tests.
- Docker: software that runs apps in isolated containers.
- Container: a lightweight isolated environment for running software.
- Dependency: a service your app needs, like a database.
- Lifecycle: when a container starts and stops.
- Coordinates: the group and artifact names used to fetch a library.

## Why

An H2 test proves that your code works on H2. Testcontainers starts the real Postgres, Kafka or Redis in Docker for the test and removes it after, with a sidecar called Ryuk cleaning up even after a crash. Needs a Docker-compatible runtime. Libraries exist for Java, Node, Python, Go and .NET.

## Version 2.x

Testcontainers 2.0 (2.0.5 at the time of writing) dropped JUnit 4, renamed module artifacts with a `testcontainers-` prefix, and moved container classes into `org.testcontainers.<module>` packages. The new `org.testcontainers.postgresql.PostgreSQLContainer` is not generic, so the old `PostgreSQLContainer<?>` form goes away.

```xml
<dependency>
  <groupId>org.testcontainers</groupId>
  <artifactId>testcontainers-junit-jupiter</artifactId>
  <scope>test</scope>
</dependency>
<dependency>
  <groupId>org.testcontainers</groupId>
  <artifactId>testcontainers-postgresql</artifactId>
  <scope>test</scope>
</dependency>
```

```java
@Testcontainers
class RepoTest {
    @Container
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    @Test void saves() throws Exception {
        try (var c = DriverManager.getConnection(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())) {
            // run migrations, then test
        }
    }
}
```

Spring Boot wires it with no properties:

```java
@Container @ServiceConnection
static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");
```

## Lifetimes

| Field | Starts | Cost |
|---|---|---|
| Instance `@Container` | Each test | Slow but clean |
| Static `@Container` | Each class | Shared within the class |
| Singleton (manual `start()` in a base class static block) | Once per JVM | Fastest, data needs cleaning |

The docs note the JUnit extension is only tested with sequential execution, so don't assume it is parallel-safe.

**Reuse across runs:** `.withReuse(true)` plus `testcontainers.reuse.enable=true` in `~/.testcontainers.properties` keeps a container alive between local runs. It is a developer convenience, not for CI.

**In CI** the runner needs a Docker socket. On a Kubernetes or OpenShift agent with no privileged Docker, the usual answers are a remote Docker host, Testcontainers Cloud, or a rootless Podman socket with Ryuk disabled by `TESTCONTAINERS_RYUK_DISABLED=true`, in which case nothing cleans up after a crash.

Pin image tags, never `latest`. Use wait strategies (modules have them built in). Never hard-code host ports: containers get random ports, read with `getMappedPort`. In Node:

```ts
import { PostgreSqlContainer } from "@testcontainers/postgresql";
const pg = await new PostgreSqlContainer("postgres:17-alpine").start();
const url = pg.getConnectionUri();
await pg.stop();
```

```ts run
// Why a singleton wins: total startup cost for 20 classes, 5 tests each, 4 s per container.
const classes = 20, tests = 5, start = 4;
console.log("per-test", classes * tests * start);
console.log("per-class", classes * start);
console.log("singleton", start);
```

## Exercise: migrate the coordinates

Rename old module artifacts. `junit-jupiter`, `postgresql`, `kafka` get the `testcontainers-` prefix. The core `testcontainers` stays.

```ts exercise id=tc2
const old = ["org.testcontainers:testcontainers", "org.testcontainers:postgresql", "org.testcontainers:junit-jupiter"];
// TODO: print new coordinates
```

```text expect id=tc2
org.testcontainers:testcontainers
org.testcontainers:testcontainers-postgresql
org.testcontainers:testcontainers-junit-jupiter
```

```ts solution id=tc2
const old = ["org.testcontainers:testcontainers", "org.testcontainers:postgresql", "org.testcontainers:junit-jupiter"];
for (const c of old) {
  const [g, a] = c.split(":");
  console.log(`${g}:${a.startsWith("testcontainers") ? a : `testcontainers-${a}`}`);
}
```

## Interview check

**Q: Why not H2?**
> It differs from Postgres in types, SQL and locking, so tests pass on behaviour you don't run in production.

**Q: How do you make container tests fast?**
> One singleton container per JVM, truncating between tests, plus pre-pulled images in CI. Avoid per-test containers.

**Q: What is Ryuk?**
> A sidecar that removes containers, even if the JVM dies.

**Q: Why random ports?**
> To prevent clashes between parallel runs. Read the mapped port from the container.

**Q: What changed in Testcontainers 2?**
> JUnit 4 support was removed, module artifacts were prefixed, and classes moved to module packages.
