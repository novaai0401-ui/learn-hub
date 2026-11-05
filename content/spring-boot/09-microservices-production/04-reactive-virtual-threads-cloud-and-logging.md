---
title: "Reactive, virtual threads, Spring Cloud and logging"
description: Backpressure with request(n), when WebFlux is worth it versus virtual threads, the Spring Cloud pieces (config, discovery, gateway, tracing), API versioning and OpenAPI, and production logging with MDC correlation IDs.
minutes: 15
objectives:
  - Explain backpressure and model it with java.util.concurrent.Flow
  - Choose between WebFlux, a classic thread pool and virtual threads
  - Name the Spring Cloud components and what Kubernetes replaces
  - Configure per-package log levels, profile-specific Logback and structured logging, and propagate a correlation ID
---

## Explain it like I'm 10

This lesson covers four production topics.

- **Reactive and backpressure**: the consumer tells the producer "send me 10 more" so it is never flooded. Like a conveyor belt where the packer presses a button for more boxes only when ready.
- **Virtual threads**: very cheap threads, so plain blocking code can serve many users. Often a simpler choice than reactive code.
- **Spring Cloud**: helpers for config servers, finding services and gateways.
- **API versioning, OpenAPI and logging**: keep old clients working, describe your API, and tag every log line with a request id.

Tiny example: a subscriber calls request(2) and gets 2 items, then request(2) again. A log line carries correlationId=abc so you can find all lines for one request.

**Words to know**
- **Reactive streams**: a standard for asynchronous data with backpressure.
- **Backpressure**: the consumer controls how fast data arrives.
- **WebFlux**: Spring's reactive web framework.
- **Virtual thread**: a lightweight Java thread managed by the JVM.
- **Service discovery / gateway**: finding service addresses, and a single entry point for clients.
- **OpenAPI**: a standard description of an HTTP API.
- **MDC / correlation ID**: per-request values added to every log line.

## Reactive streams and backpressure

WebFlux runs on Reactor (`Mono`, `Flux`) over Netty, using a few event-loop threads. Nothing may block those threads.
The Reactive Streams contract adds **backpressure**: the subscriber says how many items it can take with
`request(n)`, and the publisher must not send more. `java.util.concurrent.Flow` is the JDK copy of that contract:

```java run
import java.util.*;
import java.util.concurrent.Flow;

class RangePublisher implements Flow.Publisher<Integer> {
    private final int count;
    RangePublisher(int count) { this.count = count; }

    public void subscribe(Flow.Subscriber<? super Integer> s) {
        s.onSubscribe(new Flow.Subscription() {
            int next = 1; boolean done;
            public void request(long n) {
                System.out.println("  request(" + n + ")");
                for (long i = 0; i < n && next <= count; i++) s.onNext(next++);
                if (next > count && !done) { done = true; s.onComplete(); }
            }
            public void cancel() { done = true; }
        });
    }
}

class BatchSubscriber implements Flow.Subscriber<Integer> {
    private final int batch; private Flow.Subscription sub; private int received;
    BatchSubscriber(int batch) { this.batch = batch; }
    public void onSubscribe(Flow.Subscription s) { sub = s; s.request(batch); }
    public void onNext(Integer item) {
        System.out.println("onNext " + item);
        if (++received % batch == 0) sub.request(batch);   // only ask for more when this batch is processed
    }
    public void onError(Throwable t) { System.out.println("error " + t); }
    public void onComplete() { System.out.println("complete"); }
}

public class Main {
    public static void main(String[] args) {
        new RangePublisher(5).subscribe(new BatchSubscriber(2));
    }
}
```

In Reactor the same idea appears as `limitRate(n)`, `onBackpressureBuffer` and `onBackpressureDrop`. R2DBC is the
non-blocking database driver; JDBC and JPA are blocking and do not belong on an event loop. If you must call them, use
`Mono.fromCallable(...).subscribeOn(Schedulers.boundedElastic())`.

```java exercise id=backpressure-drop
import java.util.*;

public class Main {
    // A fast producer emits 1..8. The consumer has requested only 3 items, then requests 2 more after item 5 arrives.
    // TODO: model onBackpressureDrop: deliver an item only while demand > 0, otherwise print "drop <n>".
    public static void main(String[] args) {
        long demand = 3;
        for (int i = 1; i <= 8; i++) {
            System.out.println("deliver " + i);
            if (i == 5) demand += 2;
        }
    }
}
```

```java solution id=backpressure-drop
import java.util.*;

public class Main {
    public static void main(String[] args) {
        long demand = 3;
        for (int i = 1; i <= 8; i++) {
            if (demand > 0) { demand--; System.out.println("deliver " + i); }
            else System.out.println("drop " + i);
            if (i == 5) demand += 2;
        }
    }
}
```

```text expect id=backpressure-drop
deliver 1
deliver 2
deliver 3
drop 4
drop 5
deliver 6
deliver 7
drop 8
```

### WebFlux or virtual threads?

| | Spring MVC + platform threads | Spring MVC + virtual threads | WebFlux |
|---|---|---|---|
| Programming model | imperative | imperative | reactive operators |
| Switch | default | `spring.threads.virtual.enabled=true` (Boot 3.2+, Java 21) | `spring-boot-starter-webflux` |
| Blocking I/O | holds a pool thread | parks cheaply | must be avoided or offloaded |
| Streaming and backpressure | no | no | yes (SSE, WebSocket, streaming bodies) |
| Debugging, stack traces | easy | easy | harder |

Virtual threads give most of the scalability of reactive code for I/O-bound services while keeping blocking JDBC code.
Watch for **pinning**: on Java 21-23, a `synchronized` block around blocking I/O pins the carrier thread (fixed in JDK 24).
The database pool is still the real limit: 10,000 virtual threads still share 10 Hikari connections. Choose WebFlux when
you need streaming, backpressure, or a gateway-style service that mostly forwards non-blocking calls.

## Spring Cloud in a Boot 3 world

| Concern | Spring Cloud | Common Kubernetes alternative |
|---|---|---|
| Central config | Config Server (Git-backed), `spring.config.import=configserver:` | ConfigMaps/Secrets, `spring.config.import=configtree:` |
| Service discovery | Eureka, Consul | Kubernetes Service DNS (`http://catalog`) |
| Client load balancing | Spring Cloud LoadBalancer (`@LoadBalanced`) | kube-proxy or a service mesh |
| Edge routing | Spring Cloud Gateway (reactive; routes, filters, rate limits) | Ingress, API gateway |
| Resilience | Spring Cloud Circuit Breaker over Resilience4j | mesh retries and timeouts |
| Tracing | Sleuth (Boot 2 only) | **Micrometer Tracing** + OpenTelemetry/Zipkin; `traceId` and `spanId` go into the MDC automatically |

## API versioning and OpenAPI

- **URI versioning** (`/api/v1/books`): visible and cache-friendly; the usual default.
- **Header or media type** (`X-API-Version: 2`, `Accept: application/vnd.lib.v2+json`): cleaner URIs, harder to test
  in a browser. Spring Framework 7 / Boot 4 add first-class `@GetMapping(version = "2")` support.
- Only bump a version for breaking changes. Additive fields are not breaking if clients ignore unknown properties.
- **OpenAPI:** `springdoc-openapi-starter-webmvc-ui` generates `/v3/api-docs` and Swagger UI from your controllers and
  `@Operation`/`@Schema` annotations. Contract tests can diff the spec in CI.
- **HATEOAS** (`spring-boot-starter-hateoas`, `EntityModel`, `linkTo(methodOn(...))`) adds `_links` so clients navigate
  by relation. It is rarely required in internal microservices.

## Logging

Boot uses SLF4J over Logback by default.

```properties
logging.level.root=INFO
logging.level.dev.learnhub=DEBUG
logging.level.org.hibernate.SQL=DEBUG
logging.structured.format.console=ecs        # Boot 3.4+: JSON (ecs, logstash or gelf) for log aggregators
logging.pattern.correlation=[%X{traceId:-},%X{spanId:-}]
```

```xml
<!-- logback-spring.xml (the -spring suffix enables Boot extensions) -->
<configuration>
  <include resource="org/springframework/boot/logging/logback/defaults.xml"/>
  <springProfile name="dev"><root level="DEBUG"/></springProfile>
  <springProfile name="prod"><root level="INFO"/></springProfile>
</configuration>
```

Change a level at runtime with `POST /actuator/loggers/dev.learnhub {"configuredLevel":"DEBUG"}`. A correlation ID is
set once per request in a `OncePerRequestFilter` and put into the **MDC**, so every log line on that thread includes it:

```java
@Component
class CorrelationIdFilter extends OncePerRequestFilter {
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String id = Optional.ofNullable(req.getHeader("X-Correlation-Id")).orElse(UUID.randomUUID().toString());
        MDC.put("correlationId", id);
        res.setHeader("X-Correlation-Id", id);
        try { chain.doFilter(req, res); } finally { MDC.remove("correlationId"); }   // threads are pooled
    }
}
```

```java exercise id=correlation-filter
import java.util.*;

class Mdc {
    static final ThreadLocal<Map<String, String>> CTX = ThreadLocal.withInitial(TreeMap::new);
    static void log(String msg) { System.out.println(CTX.get() + " " + msg); }
}

public class Main {
    // TODO: reuse the incoming X-Correlation-Id header, or use the generated id when it is absent.
    // Put it in Mdc.CTX as "cid" before the handler runs and ALWAYS remove it afterwards.
    static void filter(Map<String, String> headers, String generatedId, Runnable handler) {
        handler.run();
    }

    public static void main(String[] args) {
        filter(Map.of("X-Correlation-Id", "abc-1"), "gen-1", () -> Mdc.log("loading book"));
        filter(Map.of(), "gen-2", () -> { Mdc.log("validating"); throw new IllegalStateException("boom"); });
    }
}
```

```java solution id=correlation-filter
import java.util.*;

class Mdc {
    static final ThreadLocal<Map<String, String>> CTX = ThreadLocal.withInitial(TreeMap::new);
    static void log(String msg) { System.out.println(CTX.get() + " " + msg); }
}

public class Main {
    static void filter(Map<String, String> headers, String generatedId, Runnable handler) {
        String id = headers.getOrDefault("X-Correlation-Id", generatedId);
        Mdc.CTX.get().put("cid", id);
        try {
            handler.run();
        } catch (RuntimeException e) {
            Mdc.log("error " + e.getMessage());
        } finally {
            Mdc.CTX.get().remove("cid");
        }
        Mdc.log("after request");
    }

    public static void main(String[] args) {
        filter(Map.of("X-Correlation-Id", "abc-1"), "gen-1", () -> Mdc.log("loading book"));
        filter(Map.of(), "gen-2", () -> { Mdc.log("validating"); throw new IllegalStateException("boom"); });
    }
}
```

```text expect id=correlation-filter
{cid=abc-1} loading book
{} after request
{cid=gen-2} validating
{cid=gen-2} error boom
{} after request
```

## Interview check

**Q: What is backpressure?**
> The consumer controls the rate: it signals demand with `request(n)` and the producer never emits more than was
> requested. Without it, a fast producer fills buffers until memory runs out. Reactor offers buffer, drop, latest and
> error strategies when demand is exceeded.

**Q: Would you rewrite a JDBC service in WebFlux for throughput?**
> Usually not. On Boot 3.2+ with Java 21, enable virtual threads and keep the imperative code. The database pool stays
> the bottleneck either way. WebFlux makes sense with an end-to-end non-blocking stack (R2DBC, WebClient), streaming,
> or gateway-style fan-out.

**Q: What replaced Spring Cloud Sleuth?**
> Micrometer Tracing with an OpenTelemetry or Brave bridge, driven by the Observation API. Trace and span IDs propagate
> through `RestClient`/`WebClient` and appear in the MDC and in logs.

**Q: Do you need Eureka on Kubernetes?**
> Usually not. Kubernetes Services give DNS-based discovery and load balancing, and ConfigMaps replace much of Config
> Server. Spring Cloud Kubernetes can bridge the two. Keep Gateway or a mesh for edge concerns.

**Q: How do you get a request ID into every log line?**
> A `OncePerRequestFilter` reads or creates the ID, puts it in the MDC, echoes it in a response header, and removes it in
> `finally` because Tomcat threads are reused. Include `%X{correlationId}` in the pattern, or use structured logging,
> which includes MDC keys automatically. For `@Async` work, copy the MDC with a `TaskDecorator`.
