---
title: HTTP clients, retries and circuit breakers
description: RestClient vs WebClient vs RestTemplate, timeouts, retry with backoff and idempotency, and a circuit breaker state machine you build yourself — the ideas behind Resilience4j.
minutes: 15
objectives:
  - Choose between RestClient, WebClient, HTTP interfaces and RestTemplate
  - Configure timeouts and explain why they come first
  - Implement retry with exponential backoff and a CLOSED/OPEN/HALF_OPEN circuit breaker
---

## Explain it like I'm 10

When your service calls other services over the network, calls can be slow or fail. This lesson covers the Spring clients for making calls and the safety habits: time limits, retries, and a circuit breaker.

Think of phoning a friend. Hang up if they do not answer in 10 seconds (timeout). Try again a bit later, waiting longer each time (retry with backoff). If they have not answered the last three calls, stop calling for a while (circuit breaker). Do not keep all your phone lines busy calling one person (bulkhead).

Tiny example: a breaker with threshold 3 fails three calls, flips to OPEN and returns a fallback at once. After a pause it goes HALF_OPEN and tries one call; success closes it again. Only retry calls that are safe to repeat.

**Words to know**
- **RestClient / WebClient / RestTemplate**: Spring's HTTP clients, modern blocking, reactive, and legacy.
- **Timeout**: the longest you will wait for a reply.
- **Retry with backoff**: try again, waiting longer between tries.
- **Idempotent**: safe to repeat without changing the result.
- **Circuit breaker**: stops calling a failing service for a while.
- **Bulkhead**: limits how many calls can be in flight to one service.
- **Resilience4j**: a library providing these patterns.

## Clients

| Client | Style | Status |
|---|---|---|
| `RestTemplate` | blocking, template methods | deprecation announced Sept 2025; marked `@Deprecated` from Spring Framework 7.1 |
| `RestClient` (6.1+) | blocking, fluent | **default choice for MVC apps** |
| `WebClient` | non-blocking, Reactor | WebFlux apps, high-concurrency fan-out |
| `@HttpExchange` interfaces | declarative (Feign-like), backed by RestClient or WebClient | great for typed clients |

```java
@Bean RestClient inventoryClient(RestClient.Builder b) {          // inject the Boot-configured builder (observability!)
    return b.baseUrl("http://inventory")
            .requestFactory(ClientHttpRequestFactories.get(ClientHttpRequestFactorySettings.DEFAULTS
                    .withConnectTimeout(Duration.ofSeconds(1)).withReadTimeout(Duration.ofSeconds(2))))
            .defaultStatusHandler(HttpStatusCode::is4xxClientError, (req, res) -> { throw new InventoryClientException(res.getStatusCode()); })
            .build();
}

Stock s = inventoryClient.get().uri("/stock/{sku}", sku).retrieve().body(Stock.class);
```

**Timeouts first.** Without a read timeout a slow dependency holds your request thread forever; under load the pool is exhausted and
your service fails too — cascading failure. Retry and circuit breaking build on top of sane timeouts.

## Resilience patterns (Resilience4j / Spring Cloud CircuitBreaker)

```java
@CircuitBreaker(name = "inventory", fallbackMethod = "cachedStock")
@Retry(name = "inventory")
@TimeLimiter(name = "inventory")
public Stock stock(String sku) { ... }
```

```yaml
resilience4j.retry.instances.inventory: { max-attempts: 3, wait-duration: 200ms, enable-exponential-backoff: true }
resilience4j.circuitbreaker.instances.inventory: { sliding-window-size: 10, failure-rate-threshold: 50, wait-duration-in-open-state: 30s }
```

* **Retry only idempotent operations** (GET, PUT, DELETE, or POST with an idempotency key), only on transient errors (timeouts, 503),
  with exponential backoff **and jitter** so clients do not retry in lockstep.
* **Circuit breaker**: after too many failures, fail fast (OPEN) for a cool-down, then let a trial request through (HALF_OPEN).
* **Bulkhead**: cap concurrent calls per dependency so one slow service cannot take all threads.

## Build the circuit breaker

Time is a virtual counter so output is deterministic:

```java run
import java.util.*;
import java.util.function.*;

public class Main {
    enum State { CLOSED, OPEN, HALF_OPEN }

    static final class CircuitBreaker {
        State state = State.CLOSED; int failures; long openedAt;
        final int threshold; final long coolDown;
        CircuitBreaker(int threshold, long coolDown) { this.threshold = threshold; this.coolDown = coolDown; }

        String call(long now, Supplier<String> remote, Supplier<String> fallback) {
            if (state == State.OPEN) {
                if (now - openedAt < coolDown) return "fast-fail -> " + fallback.get();
                state = State.HALF_OPEN;
            }
            try {
                String r = remote.get();
                state = State.CLOSED; failures = 0;
                return r;
            } catch (RuntimeException e) {
                failures++;
                if (state == State.HALF_OPEN || failures >= threshold) { state = State.OPEN; openedAt = now; }
                return "error(" + e.getMessage() + ") -> " + fallback.get();
            }
        }
    }

    public static void main(String[] args) {
        CircuitBreaker cb = new CircuitBreaker(3, 10);
        boolean[] healthy = {false};
        Supplier<String> remote = () -> { if (!healthy[0]) throw new RuntimeException("503"); return "stock=7"; };
        Supplier<String> fallback = () -> "cached stock=5";

        long[] times = {0, 1, 2, 3, 4, 12, 13, 25, 26};
        for (long t : times) {
            if (t == 25) healthy[0] = true;
            String out = cb.call(t, remote, fallback);
            System.out.printf("t=%-2d %-9s %s%n", t, cb.state, out);
        }
    }
}
```

Read the trace: three failures open the circuit; at `t=3,4` the remote is not even called; at `t=12` a half-open trial fails and
re-opens; at `t=25` the trial succeeds and the circuit closes.

## Exercise: retry with exponential backoff

Implement `retry` that calls `op` up to `maxAttempts` times, printing the planned wait before each retry: `base * 2^(attempt-1)` ms
(no jitter, to keep output deterministic). Do not actually sleep. Non-retryable exceptions (`IllegalArgumentException`) must fail immediately.

```java exercise id=retry-backoff
import java.util.function.*;

public class Main {
    static String retry(Supplier<String> op, int maxAttempts, long baseMs) {
        // TODO: loop attempts 1..maxAttempts; on RuntimeException (except IllegalArgumentException, rethrow it)
        //       print "attempt <n> failed: <msg>, waiting <wait>ms" if another attempt remains; rethrow after the last
        return op.get();
    }

    public static void main(String[] args) {
        int[] calls = {0};
        System.out.println(retry(() -> { if (++calls[0] < 3) throw new RuntimeException("timeout"); return "ok after " + calls[0]; }, 4, 100));
        try { retry(() -> { throw new RuntimeException("503"); }, 3, 50); }
        catch (RuntimeException e) { System.out.println("gave up: " + e.getMessage()); }
        try { retry(() -> { throw new IllegalArgumentException("400 bad sku"); }, 3, 50); }
        catch (IllegalArgumentException e) { System.out.println("not retried: " + e.getMessage()); }
    }
}
```

```text expect id=retry-backoff
attempt 1 failed: timeout, waiting 100ms
attempt 2 failed: timeout, waiting 200ms
ok after 3
attempt 1 failed: 503, waiting 50ms
attempt 2 failed: 503, waiting 100ms
gave up: 503
not retried: 400 bad sku
```

```java solution id=retry-backoff
import java.util.function.*;

public class Main {
    static String retry(Supplier<String> op, int maxAttempts, long baseMs) {
        for (int attempt = 1; ; attempt++) {
            try {
                return op.get();
            } catch (IllegalArgumentException e) {
                throw e;
            } catch (RuntimeException e) {
                if (attempt == maxAttempts) throw e;
                long wait = baseMs * (1L << (attempt - 1));
                System.out.println("attempt " + attempt + " failed: " + e.getMessage() + ", waiting " + wait + "ms");
            }
        }
    }

    public static void main(String[] args) {
        int[] calls = {0};
        System.out.println(retry(() -> { if (++calls[0] < 3) throw new RuntimeException("timeout"); return "ok after " + calls[0]; }, 4, 100));
        try { retry(() -> { throw new RuntimeException("503"); }, 3, 50); }
        catch (RuntimeException e) { System.out.println("gave up: " + e.getMessage()); }
        try { retry(() -> { throw new IllegalArgumentException("400 bad sku"); }, 3, 50); }
        catch (IllegalArgumentException e) { System.out.println("not retried: " + e.getMessage()); }
    }
}
```

## Bulkhead and time limiter

Resilience4j has two more modules besides retry and the circuit breaker:

- **Bulkhead** caps how many calls run against one dependency at the same time (`SemaphoreBulkhead`, or
  `ThreadPoolBulkhead` with a dedicated queue). A slow downstream service then uses up its own slots, not every Tomcat
  thread. Excess calls fail immediately with `BulkheadFullException`.
- **TimeLimiter** bounds a `CompletableFuture`/reactive call (`timeoutDuration`). Use it together with the client's own
  connect and read timeouts, not as a replacement for them.

```properties
resilience4j.bulkhead.instances.catalog.max-concurrent-calls=20
resilience4j.bulkhead.instances.catalog.max-wait-duration=0
resilience4j.timelimiter.instances.catalog.timeout-duration=2s
```

Typical decorator order, outermost first: Retry -> CircuitBreaker -> RateLimiter -> TimeLimiter -> Bulkhead -> call.

## Interview check

**Q: RestTemplate, RestClient or WebClient?**
> New blocking code: `RestClient` (or an `@HttpExchange` interface over it). Reactive stack or massive concurrent fan-out: `WebClient`.
> `RestTemplate` still works, but the Spring team announced its deprecation in September 2025 (formally `@Deprecated` from
> Framework 7.1, removal planned for a later major), so migrate to `RestClient`, which can reuse its converters and interceptors.

**Q: What is the first resilience setting you check?**
> Connect and read timeouts. Default infinite/very long timeouts cause thread-pool exhaustion and cascading failures.

**Q: Which requests are safe to retry?**
> Idempotent ones, on transient failures, with capped exponential backoff and jitter. For POSTs use an idempotency key stored server-side.

**Q: Explain the circuit breaker states.**
> CLOSED: calls flow, failures counted in a sliding window. OPEN: fail fast for a wait duration. HALF_OPEN: allow a few trial calls; success closes, failure re-opens.

**Q: Why order retry inside or outside the circuit breaker?**
> Resilience4j's default aspect order is Retry(CircuitBreaker(RateLimiter(TimeLimiter(Bulkhead(call))))): every attempt is recorded by the breaker and,
> once it opens, retries fail fast instead of hammering the dependency.
