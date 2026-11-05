---
title: "@Aspect, pointcuts and advice chains"
description: Writing an @Aspect with @Around, pointcut expressions, advice ordering with @Order, and how @Transactional and @Cacheable are just interceptors in the same chain.
minutes: 13
objectives:
  - Write @Before, @AfterReturning, @AfterThrowing and @Around advice
  - Build an ordered interceptor chain and predict nesting
  - Explain how @Order between @Transactional and a custom aspect changes behaviour
---

## Explain it like I'm 10

An aspect is a piece of code you want to run around many methods, like timing or logging, written once. Spring wraps each matching method in layers of these, and the order of layers matters.

Think of an onion. The method is the centre, and each layer is a helper: one starts a stopwatch, one opens a transaction, one checks a cache. A call goes in through every layer and comes back out through them in reverse order.

Tiny example: a timing aspect with @Around wraps every method in the service package and prints "took 12 ms". If it has a higher priority than @Transactional, the timing includes the commit; if lower, it does not.

**Words to know**
- **Aspect**: a class holding cross-cutting code, marked @Aspect.
- **Cross-cutting concern**: something many parts need, like logging or security.
- **Advice**: the code run at a join point; @Around wraps the call.
- **Pointcut**: an expression that selects which methods the advice applies to.
- **Join point**: a point in execution, in Spring always a method call.
- **@Order**: sets which aspect is the outer layer.
- **Interceptor chain**: the list of layers a call passes through.

## An aspect in Spring

```java
@Aspect
@Component
@Order(1)                                    // lower = outer (runs first on the way in, last on the way out)
public class TimingAspect {

    @Pointcut("within(@org.springframework.stereotype.Service *)")
    void services() {}

    @Around("services() && @annotation(timed)")
    public Object time(ProceedingJoinPoint pjp, Timed timed) throws Throwable {
        long t0 = System.nanoTime();
        try {
            return pjp.proceed();              // call the next interceptor / the target
        } finally {
            log.info("{} took {}µs", pjp.getSignature().toShortString(), (System.nanoTime() - t0) / 1000);
        }
    }
}
```

| Advice | Runs | Can change result / swallow exception? |
|---|---|---|
| `@Before` | before proceed | no (can throw to abort) |
| `@AfterReturning(returning="r")` | on success | no (can read r) |
| `@AfterThrowing(throwing="ex")` | on exception | no (can translate by throwing another) |
| `@After` | always (finally) | no |
| `@Around` | wraps proceed | **yes** |

Common pointcut designators: `execution(* com.acme..*Service.*(..))`, `within(...)`, `@annotation(...)`, `@within(...)`, `bean(orderService)`, `args(...)`.

## Interceptors form an onion

Spring turns all advisors that match a method into an ordered list of `MethodInterceptor`s. Each calls `invocation.proceed()`
to go one layer deeper. This model uses lambdas for the chain:

```java run
import java.util.*;
import java.util.function.*;

public class Main {
    interface Invocation { Object proceed(); }
    interface Interceptor { Object invoke(Invocation next); }

    static Object call(List<Interceptor> chain, Supplier<Object> target) {
        return call(chain, 0, target);
    }
    static Object call(List<Interceptor> chain, int i, Supplier<Object> target) {
        if (i == chain.size()) return target.get();
        return chain.get(i).invoke(() -> call(chain, i + 1, target));
    }

    static Interceptor named(String name) {
        return next -> {
            System.out.println("-> " + name);
            try { return next.proceed(); }
            finally { System.out.println("<- " + name); }
        };
    }

    public static void main(String[] args) {
        Map<String, String> cache = new HashMap<>();
        Interceptor cacheable = next -> {
            if (cache.containsKey("book:1")) { System.out.println("   cache hit"); return cache.get("book:1"); }
            Object v = next.proceed(); cache.put("book:1", (String) v); return v;
        };
        List<Interceptor> chain = List.of(named("security @Order(0)"), named("tx @Order(1)"), cacheable);
        Supplier<Object> target = () -> { System.out.println("   target: SELECT book 1"); return "Dune"; };

        System.out.println("result " + call(chain, target));
        System.out.println("result " + call(chain, target));
    }
}
```

On the second call the cache interceptor short-circuits: the target (and the SQL) never runs, but the outer transaction
interceptor **still** begins and commits a transaction for nothing. Order matters.

## Ordering @Transactional against your aspect

`@EnableTransactionManagement(order = …)` and `@EnableCaching(order = …)` default to `Ordered.LOWEST_PRECEDENCE`, i.e. innermost.
If you write a retry aspect it must be **outside** the transaction (`@Order` lower than the tx advisor), otherwise every retry
reuses the same doomed (rollback-only) transaction.

```
correct:   Retry ── Tx ── target      each attempt gets a fresh transaction
wrong:     Tx ── Retry ── target      all attempts share one transaction
```

## Exercise: put retry outside the transaction

The target fails on the first attempt. Order the chain so each retry gets its own transaction. Only change the `List.of(...)` line.

```java exercise id=retry-order
import java.util.*;
import java.util.function.*;

public class Main {
    interface Invocation { Object proceed(); }
    interface Interceptor { Object invoke(Invocation next); }
    static int tx, attempts;

    static Object call(List<Interceptor> chain, int i, Supplier<Object> target) {
        if (i == chain.size()) return target.get();
        return chain.get(i).invoke(() -> call(chain, i + 1, target));
    }

    public static void main(String[] args) {
        Interceptor txI = next -> {
            int id = ++tx; System.out.println("begin tx" + id);
            try { Object r = next.proceed(); System.out.println("commit tx" + id); return r; }
            catch (RuntimeException e) { System.out.println("rollback tx" + id); throw e; }
        };
        Interceptor retry = next -> {
            for (int i = 1; ; i++) {
                try { return next.proceed(); }
                catch (RuntimeException e) { if (i == 3) throw e; System.out.println("retrying after: " + e.getMessage()); }
            }
        };
        Supplier<Object> target = () -> { if (++attempts == 1) throw new RuntimeException("deadlock"); return "ok"; };

        // TODO: reorder so retry wraps the transaction
        List<Interceptor> chain = List.of(txI, retry);
        System.out.println(call(chain, 0, target));
    }
}
```

```text expect id=retry-order
begin tx1
rollback tx1
retrying after: deadlock
begin tx2
commit tx2
ok
```

```java solution id=retry-order
import java.util.*;
import java.util.function.*;

public class Main {
    interface Invocation { Object proceed(); }
    interface Interceptor { Object invoke(Invocation next); }
    static int tx, attempts;

    static Object call(List<Interceptor> chain, int i, Supplier<Object> target) {
        if (i == chain.size()) return target.get();
        return chain.get(i).invoke(() -> call(chain, i + 1, target));
    }

    public static void main(String[] args) {
        Interceptor txI = next -> {
            int id = ++tx; System.out.println("begin tx" + id);
            try { Object r = next.proceed(); System.out.println("commit tx" + id); return r; }
            catch (RuntimeException e) { System.out.println("rollback tx" + id); throw e; }
        };
        Interceptor retry = next -> {
            for (int i = 1; ; i++) {
                try { return next.proceed(); }
                catch (RuntimeException e) { if (i == 3) throw e; System.out.println("retrying after: " + e.getMessage()); }
            }
        };
        Supplier<Object> target = () -> { if (++attempts == 1) throw new RuntimeException("deadlock"); return "ok"; };

        List<Interceptor> chain = List.of(retry, txI);
        System.out.println(call(chain, 0, target));
    }
}
```

## Interview check

**Q: What is a join point, pointcut, advice and advisor?**
> Join point: a point in execution (in Spring AOP always a method call). Pointcut: a predicate selecting join points. Advice: the code to run.
> Advisor: a pointcut + advice pair. An aspect is a class grouping them.

**Q: Spring AOP vs AspectJ?**
> Spring AOP is proxy-based, runtime, method-execution only, public methods on Spring beans. AspectJ weaves bytecode (compile/load time)
> and supports field access, constructors, private methods and self-calls.

**Q: How does `@Transactional` relate to AOP?**
> `@EnableTransactionManagement` registers an advisor whose pointcut matches `@Transactional` and whose advice is `TransactionInterceptor`.
> `@Cacheable` is the same pattern with `CacheInterceptor`, `@Async` with `AsyncExecutionInterceptor`.

**Q: Why must a retry aspect be ordered outside `@Transactional`?**
> After a failure the transaction is rollback-only; retrying inside it cannot succeed. Each attempt needs a fresh transaction.

**Q: What does `@Around` advice have to do that others don't?**
> Call `pjp.proceed()` (once, usually) and return its result — forget either and the target never runs or the caller gets `null`.
