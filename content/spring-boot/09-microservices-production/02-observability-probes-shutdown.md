---
title: Observability, Kubernetes probes and graceful shutdown
description: Micrometer metrics and tracing, structured logs with trace ids, liveness vs readiness via Actuator availability groups, and the exact sequence of a graceful shutdown in Kubernetes.
minutes: 14
objectives:
  - Expose metrics and traces with Micrometer and correlate logs
  - Configure liveness and readiness probes and know what belongs in each
  - Explain graceful shutdown and the preStop/terminationGracePeriod interplay
---

## Three signals

* **Metrics** — Micrometer is the facade (`MeterRegistry`); Actuator auto-instruments HTTP server/client, JVM, DataSource pools, caches.
  `micrometer-registry-prometheus` exposes `/actuator/prometheus`. Custom: `Counter`, `Timer`, `@Timed`, or the `Observation` API.
  Watch out for **high-cardinality tags** (user ids, raw URIs) — they explode the time-series count.
* **Traces** — Micrometer Tracing (bridges to OpenTelemetry/Brave) propagates W3C `traceparent` headers through `RestClient`/`WebClient`
  built from the Boot builders, Kafka, etc. `management.tracing.sampling.probability=0.1`.
* **Logs** — put `traceId`/`spanId` in every line (Boot 3 adds them to the MDC); Boot 3.4 supports structured JSON logs:
  `logging.structured.format.console=ecs`.

## Probes

```properties
management.endpoint.health.probes.enabled=true          # on by default inside Kubernetes
management.endpoint.health.group.readiness.include=readinessState,db
management.endpoints.web.exposure.include=health,info,prometheus
server.shutdown=graceful
spring.lifecycle.timeout-per-shutdown-phase=20s
```

```yaml
livenessProbe:  { httpGet: { path: /actuator/health/liveness,  port: 8080 }, periodSeconds: 10, failureThreshold: 3 }
readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 }, periodSeconds: 5 }
startupProbe:   { httpGet: { path: /actuator/health/liveness,  port: 8080 }, failureThreshold: 30, periodSeconds: 2 }
lifecycle: { preStop: { exec: { command: ["sh", "-c", "sleep 10"] } } }
terminationGracePeriodSeconds: 40
```

| Probe | Failure means | Kubernetes action | Include |
|---|---|---|---|
| liveness | process is broken (deadlocked) | **restart** the container | internal state only — **never** the DB |
| readiness | cannot serve right now | remove from Service endpoints | dependencies needed to serve (db, cache), warm-up |
| startup | still booting | delays the other probes | same as liveness |

Putting the database in liveness turns a DB outage into a restart storm of every pod. Spring publishes `AvailabilityChangeEvent`s;
you can flip readiness yourself with `AvailabilityChangeEvent.publish(ctx, ReadinessState.REFUSING_TRAFFIC)`.

## Graceful shutdown, step by step

```java run
import java.util.*;

public class Main {
    static int t;
    static void log(String s) { System.out.printf("t=%-3d %s%n", t, s); }

    public static void main(String[] args) {
        List<Integer> inFlight = new ArrayList<>(List.of(3, 8, 15));   // seconds until each request finishes
        int preStop = 10, shutdownPhaseTimeout = 20, grace = 40;

        log("SIGTERM scheduled: pod marked Terminating, removed from endpoints (propagates asynchronously)");
        log("preStop hook: sleep " + preStop + "s so load balancers stop sending new traffic");
        t += preStop;
        log("SIGTERM delivered to JVM -> Spring context close begins");
        log("readiness = REFUSING_TRAFFIC; web server stops accepting new connections");
        int waited = 0;
        for (int remaining : inFlight) {
            int finishAt = Math.max(0, remaining - preStop);
            if (finishAt <= shutdownPhaseTimeout) {
                waited = Math.max(waited, finishAt);
            }
        }
        for (int remaining : inFlight) {
            int finishAt = remaining - preStop;
            if (finishAt <= 0) log("request (" + remaining + "s) already finished during preStop");
            else log("request (" + remaining + "s) completes at t=" + (t + finishAt));
        }
        t += waited;
        log("web server drained; @PreDestroy / DisposableBean callbacks; pools and connections closed");
        log("JVM exits 0 (well inside terminationGracePeriodSeconds=" + grace + ")");
    }
}
```

The budget rule: `preStop + timeout-per-shutdown-phase (+ other phases) < terminationGracePeriodSeconds`, otherwise Kubernetes sends
**SIGKILL** and in-flight requests are cut.

## Exercise: health aggregation

Implement Actuator-style status aggregation: the overall status is the **most severe** of the components, in the order
`DOWN > OUT_OF_SERVICE > UP > UNKNOWN`. Then compute liveness (only `livenessState`) and readiness (`readinessState` + `db`).

```java exercise id=health-aggregate
import java.util.*;

public class Main {
    static final List<String> ORDER = List.of("DOWN", "OUT_OF_SERVICE", "UP", "UNKNOWN");

    static String aggregate(Map<String, String> components, List<String> include) {
        // TODO: return the most severe status among included components (lowest index in ORDER); "UNKNOWN" if none
        return "UP";
    }

    public static void main(String[] args) {
        Map<String, String> c = new LinkedHashMap<>();
        c.put("livenessState", "UP");
        c.put("readinessState", "UP");
        c.put("db", "DOWN");
        c.put("diskSpace", "UP");
        System.out.println("health    " + aggregate(c, new ArrayList<>(c.keySet())));
        System.out.println("liveness  " + aggregate(c, List.of("livenessState")));
        System.out.println("readiness " + aggregate(c, List.of("readinessState", "db")));
        System.out.println("empty     " + aggregate(c, List.of()));
    }
}
```

```text expect id=health-aggregate
health    DOWN
liveness  UP
readiness DOWN
empty     UNKNOWN
```

```java solution id=health-aggregate
import java.util.*;

public class Main {
    static final List<String> ORDER = List.of("DOWN", "OUT_OF_SERVICE", "UP", "UNKNOWN");

    static String aggregate(Map<String, String> components, List<String> include) {
        int best = ORDER.size() - 1;
        for (String name : include) best = Math.min(best, ORDER.indexOf(components.get(name)));
        return ORDER.get(best);
    }

    public static void main(String[] args) {
        Map<String, String> c = new LinkedHashMap<>();
        c.put("livenessState", "UP");
        c.put("readinessState", "UP");
        c.put("db", "DOWN");
        c.put("diskSpace", "UP");
        System.out.println("health    " + aggregate(c, new ArrayList<>(c.keySet())));
        System.out.println("liveness  " + aggregate(c, List.of("livenessState")));
        System.out.println("readiness " + aggregate(c, List.of("readinessState", "db")));
        System.out.println("empty     " + aggregate(c, List.of()));
    }
}
```

> **Practice in the workbench:** run `mvn spring-boot:run` in `workbench/spring-lab`, set `management.endpoint.health.probes.enabled=true`
> and `management.endpoint.health.show-details=always`, and open `/actuator/health/liveness` and `/actuator/health/readiness`.
> Add `server.shutdown=graceful`, start a slow request, stop the app with Ctrl+C and read the "Commencing graceful shutdown" log lines.

## Interview check

**Q: Liveness vs readiness?**
> Liveness failing restarts the container; readiness failing only stops traffic. External dependencies belong in readiness, never liveness.

**Q: How does Spring Boot shut down gracefully?**
> On SIGTERM with `server.shutdown=graceful`: readiness goes to refusing, the server stops accepting connections, waits for in-flight
> requests up to `spring.lifecycle.timeout-per-shutdown-phase`, then destroys beans.

**Q: Why the `preStop` sleep?**
> Endpoint removal propagates asynchronously to kube-proxy/ingress; without a short delay, new requests can still arrive after the app stopped accepting.

**Q: What is a high-cardinality metric and why is it bad?**
> A tag with unbounded values (user id, raw path). Each value is a new time series, exploding memory and cost in Prometheus. Use templated URIs and bounded tags.

**Q: How do logs, metrics and traces connect?**
> Micrometer Observation creates both a timer and a span; trace ids go into the MDC so log lines can be joined to traces, and exemplars link metrics to traces.
