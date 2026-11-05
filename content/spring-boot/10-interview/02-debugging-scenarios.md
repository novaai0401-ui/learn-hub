---
title: Debugging scenarios
description: "Production-style \"it doesn't work\" puzzles — missing transactions, stale caches, 403s, pool exhaustion, N+1 — with a runnable triage helper and the reasoning an interviewer expects."
minutes: 15
objectives:
  - Diagnose the most common Spring Boot production incidents from symptoms
  - Explain the root cause and the fix in interview-ready language
  - Practise a systematic triage order
---

## Explain it like I'm 10

Interviewers often describe a broken app and ask, "What would you check?" This lesson gives a calm way to answer and walks through common cases.

Think of a doctor. They do not guess; they ask about symptoms, check the most likely causes first, run a test, and only then treat. "The transaction did not roll back" is a symptom. Likely causes are a self-call that skipped the proxy, a checked exception, or a private method.

Tiny example: "Our saves are slow and then time out." Check the pool: 10 connections, all busy, threads waiting. Likely cause: a slow external call made inside a transaction, holding connections. Another: a page of 50 orders runs 51 queries (N+1).

**Words to know**
- **Symptom**: what you observe going wrong.
- **Root cause**: the real reason behind it.
- **Triage**: deciding what to check first.
- **Stale cache**: a cache returning old data.
- **403**: the server knows who you are but forbids the action, often a missing role or CSRF token.
- **Pool exhaustion**: every connection is in use, so new requests wait and time out.
- **N+1**: one query for a list, then one more query per item.

## How to answer a scenario question

1. **Restate the symptom** and ask one clarifying question (always? under load? one pod?).
2. **Form hypotheses** from the mechanism (proxy, thread, transaction, pool, cache).
3. **Name the evidence** you would collect (DEBUG logs for a package, `/actuator/conditions`, thread dump, pool metrics, SQL log).
4. **Fix and prevent** (code change + test + alert).

## A triage table you should know cold

```java run
import java.util.*;

public class Main {
    record Case(String symptom, String cause, String evidence, String fix) {}

    public static void main(String[] args) {
        List<Case> cases = List.of(
                new Case("@Transactional method does not roll back",
                        "checked exception / caught inside / self-invocation / private method",
                        "TRACE org.springframework.transaction; stack has no TransactionInterceptor",
                        "rollbackFor, rethrow, move method to another bean"),
                new Case("Requests hang under load, then time out",
                        "HikariCP pool exhausted (long tx, REQUIRES_NEW, slow remote call inside tx)",
                        "hikaricp_connections_pending metric, thread dump in getConnection",
                        "shorter transactions, no remote I/O inside tx, timeouts, size pool deliberately"),
                new Case("Endpoint list is slow, SQL log shows hundreds of selects",
                        "N+1 lazy loading during serialization (open-in-view)",
                        "spring.jpa.show-sql / Hibernate statistics",
                        "fetch join / @EntityGraph / DTO projection; spring.jpa.open-in-view=false"),
                new Case("POST returns 403 but GET works",
                        "CSRF protection with cookie session and no token",
                        "DEBUG org.springframework.security: 'Invalid CSRF token'",
                        "send X-XSRF-TOKEN, or disable CSRF for stateless bearer APIs"),
                new Case("Users see old data after an update on another pod",
                        "local cache per pod, no eviction across instances",
                        "cache metrics per pod, data differs by instance",
                        "Redis cache / short TTL / evict via events"),
                new Case("Pod restarts in a loop during a DB outage",
                        "DB health included in the liveness probe",
                        "kubectl describe pod: Liveness probe failed",
                        "DB in readiness group only"));
        for (int i = 0; i < cases.size(); i++) {
            Case c = cases.get(i);
            System.out.println((i + 1) + ") " + c.symptom());
            System.out.println("   cause:    " + c.cause());
            System.out.println("   evidence: " + c.evidence());
            System.out.println("   fix:      " + c.fix());
        }
    }
}
```

## Scenario walk-throughs

**"Our `@Async` email sender blocks the HTTP request."**
> The method is called from the same class (no proxy) or `@EnableAsync` is missing. Evidence: the thread name in logs is `http-nio-…`,
> not `task-…`. Fix: separate bean, enable async, return `CompletableFuture`, bound the executor queue.

**"After adding Spring Security, `/actuator/health` returns 401 and Kubernetes kills the pods."**
> The default chain secures everything. Permit `/actuator/health/**` (liveness/readiness), and keep the rest of Actuator on a separate
> management port or behind authentication.

**"`LazyInitializationException` in a scheduled job but not in the controller."**
> Controllers had open-in-view keeping the session open; the job has no request, so lazy collections are touched after the transaction
> ended. Fix: load what you need inside a `@Transactional` service method, or use a fetch join / DTO.

**"A config change in `application-prod.yml` is ignored."**
> The profile is not active, or a higher-precedence source (an env var `SPRING_…` in the Deployment, a command-line arg) overrides it.
> Evidence: `/actuator/env` shows which property source won.

**"Memory grows until the pod is OOMKilled."**
> Candidates: unbounded `ConcurrentMapCache`, unbounded executor queue, large result sets without paging, heap percentage too high for
> the container. Evidence: heap dump, `jvm_memory_used_bytes` by area, container RSS vs heap.

## Exercise: classify the symptom

Implement `diagnose` with simple keyword rules that map a symptom to the **first** matching root cause. Rules are checked in order.

```java exercise id=diagnose
import java.util.*;

public class Main {
    static final LinkedHashMap<String, String> RULES = new LinkedHashMap<>();
    static {
        RULES.put("same class", "self-invocation bypasses the proxy");
        RULES.put("checked exception", "default rollback is unchecked-only");
        RULES.put("403", "CSRF token or missing role");
        RULES.put("401", "not authenticated");
        RULES.put("pending connections", "connection pool exhausted");
        RULES.put("selects", "N+1 queries");
    }

    static String diagnose(String symptom) {
        // TODO: return the value of the first rule whose key appears in symptom (case-insensitive); else "need more evidence"
        return "need more evidence";
    }

    public static void main(String[] args) {
        System.out.println(diagnose("@Cacheable ignored when called from the same class"));
        System.out.println(diagnose("Tx commits after a checked exception is thrown"));
        System.out.println(diagnose("POST /orders returns 403 for logged-in users"));
        System.out.println(diagnose("Hikari shows 40 Pending Connections at peak"));
        System.out.println(diagnose("GET /authors runs 201 SELECTS"));
        System.out.println(diagnose("CPU is high"));
    }
}
```

```text expect id=diagnose
self-invocation bypasses the proxy
default rollback is unchecked-only
CSRF token or missing role
connection pool exhausted
N+1 queries
need more evidence
```

```java solution id=diagnose
import java.util.*;

public class Main {
    static final LinkedHashMap<String, String> RULES = new LinkedHashMap<>();
    static {
        RULES.put("same class", "self-invocation bypasses the proxy");
        RULES.put("checked exception", "default rollback is unchecked-only");
        RULES.put("403", "CSRF token or missing role");
        RULES.put("401", "not authenticated");
        RULES.put("pending connections", "connection pool exhausted");
        RULES.put("selects", "N+1 queries");
    }

    static String diagnose(String symptom) {
        String s = symptom.toLowerCase();
        for (Map.Entry<String, String> r : RULES.entrySet())
            if (s.contains(r.getKey())) return r.getValue();
        return "need more evidence";
    }

    public static void main(String[] args) {
        System.out.println(diagnose("@Cacheable ignored when called from the same class"));
        System.out.println(diagnose("Tx commits after a checked exception is thrown"));
        System.out.println(diagnose("POST /orders returns 403 for logged-in users"));
        System.out.println(diagnose("Hikari shows 40 Pending Connections at peak"));
        System.out.println(diagnose("GET /authors runs 201 SELECTS"));
        System.out.println(diagnose("CPU is high"));
    }
}
```

> **Practice in the workbench:** reproduce two of these in `workbench/spring-lab`. (1) Remove `@Disabled` from `Lab06_JspView`, run
> `mvn -Dtest=Lab06* test`, then set `spring.jpa.open-in-view=false` and check whether the `/books` JSP page still renders. (2) Call
> `applyDiscount` through `this` from another `BookService` method and confirm with `logging.level.org.springframework.transaction=TRACE`
> that no new transaction starts for the inner call.

## Interview check

**Q: The app is slow only in production. Where do you start?**
> Metrics first (latency percentiles per endpoint, pool usage, GC), then traces to find the slow span, then SQL logs or a thread dump for that span.

**Q: How do you find which property source set a value?**
> `/actuator/env/<property>` lists every source that defines it, in precedence order.

**Q: A bean you expect is missing. Steps?**
> Is its package under the `@SpringBootApplication` package? Is a `@Conditional`/`@Profile` excluding it (`/actuator/conditions`, `--debug`)?
> Is the starter on the classpath? Does another bean of that type switch off an auto-configuration (`@ConditionalOnMissingBean`)?

**Q: How do you prove a fix?**
> A failing test that reproduces it (slice or Testcontainers), the fix, then a metric or alert so this class of problem is visible next time.
