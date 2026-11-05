---
title: Thread safety of servlets
description: One instance, many threads - which state is safe, which is not, and how to fix a racy servlet without synchronizing service().
minutes: 12
objectives:
  - Explain why instance fields of a servlet are shared mutable state
  - Classify local variables, request attributes, session attributes and context attributes by safety
  - Fix a racy counter with AtomicInteger and know why synchronized service() is wrong
---

## Explain it like I'm 10

A servlet is made only once, but lots of visitors use it at the same moment. If the servlet keeps a value in a shared spot, two visitors can overwrite each other's value and get mixed-up answers. This lesson is about spotting that danger and keeping each visitor's data separate.

Imagine one whiteboard in a classroom and two kids answering questions on it at the same time. Ana writes her name, Ben rubs it out and writes his, and when the teacher reads the board for Ana's answer, it says "Ben". Each kid should use their own notebook instead.

Tiny example: a counter starts at 0. Two visitors each read 0, each add 1, each write 1. Two visits happened, but the counter says 1, not 2.

Words to know:
- **Thread safety**: code that still gives correct results when many threads run it at once.
- **Instance field**: a variable stored on the single servlet object, so it is shared by every request.
- **Local variable**: a variable inside a method; each request gets its own copy, so it is safe.
- **Race condition**: a bug where the result depends on which thread happens to go first.
- **synchronized**: a Java keyword that lets only one thread at a time into a piece of code, which is safe but can make everyone wait.
- **Atomic**: an operation that happens all at once, so no other thread can sneak in halfway.


## The problem in one picture

```
             ┌──────────────── thread-1: service(req1) ───────┐
request 1 ──►│                                                 │
             │   BookServlet instance   { int hits; }         │ ◄── shared!
request 2 ──►│                                                 │
             └──────────────── thread-2: service(req2) ───────┘
```

The container creates **one** servlet instance and calls `service()` from **many pool threads
concurrently**. Therefore:

| Where the state lives | Safe? | Why |
|---|---|---|
| local variables inside `doGet` | yes | each thread has its own stack frame |
| the request object / request attributes | yes | one request per thread |
| the session / session attributes | **mostly** | the same user can fire parallel requests (tabs, AJAX) |
| **servlet instance fields** | **no** unless immutable or thread-safe | shared by every request |
| `ServletContext` attributes, `static` fields | **no** unless thread-safe | shared by the whole app |

Immutable fields set once in `init()` (a `DataSource`, a parsed config, a template) are fine —
that is *why* `init()` exists. Mutable fields are the bug.

## Reproducing the race

The simulation below hammers one servlet instance from 8 threads. The plain `int` counter loses
updates; the `AtomicInteger` does not. (Output is deterministic because we only print the safe
total and whether the unsafe one is *less than or equal to* it.)

```java run
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

class CounterServlet {
    private int unsafeHits;                                  // BUG: shared mutable field
    private final AtomicInteger safeHits = new AtomicInteger();

    void service() {
        unsafeHits++;                 // read-modify-write, not atomic
        safeHits.incrementAndGet();   // atomic CAS loop
        int local = 0;                // a local: never shared, always safe
        local++;
    }
    int unsafe() { return unsafeHits; }
    int safe() { return safeHits.get(); }
}

public class RaceDemo {
    public static void main(String[] args) throws Exception {
        CounterServlet servlet = new CounterServlet();      // ONE instance, like Tomcat
        ExecutorService pool = Executors.newFixedThreadPool(8);   // like Tomcat's worker pool
        int requests = 200_000;
        for (int i = 0; i < requests; i++) pool.submit(servlet::service);
        pool.shutdown();
        pool.awaitTermination(1, TimeUnit.MINUTES);

        System.out.println("safe counter   = " + servlet.safe());
        System.out.println("unsafe <= safe = " + (servlet.unsafe() <= servlet.safe()));
        // servlet.unsafe() itself varies run to run (often below 200000), so it is not printed here
    }
}
```

Print `servlet.unsafe()` yourself and run it a few times: the number changes from run to run and is
usually below 200000. The cell prints only the two facts that always hold. A race that "usually
works" is still a race.

## The fixes, from worst to best

1. **`synchronized void service(...)`** — correct but serializes *every* request through the
   servlet: throughput collapses to one request at a time. Interviewers want you to reject this.
2. **`SingleThreadModel`** — deprecated since Servlet 2.4 and removed in Servlet 6.0; the container pooled instances, which
   fixed instance fields but not static or context state. Never mention it as a solution.
3. **Synchronize the smallest critical section** or use `java.util.concurrent`:
   `AtomicInteger`, `ConcurrentHashMap`, `LongAdder`.
4. **Remove the state**: keep per-request data in locals or request attributes, keep per-user
   data in the session, and put shared state in a properly designed service (e.g. a Spring
   singleton bean that is itself stateless or thread-safe).

Spring MVC controllers are singletons too — exactly the same rule applies to `@Controller` fields.

## Exercise: fix a last-visitor leak

The servlet stores the current user in a field, then "renders" it. Under concurrency, user A can
see user B's name. Fix it **without** `synchronized` by moving the state to where it belongs.
The checker runs 4 threads × 500 requests and reports how many responses showed the wrong user.

```java exercise id=stateless-servlet
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

class FakeRequest {
    final String user;
    final Map<String, Object> attributes = new HashMap<>();
    FakeRequest(String user) { this.user = user; }
}

class ProfileServlet {
    private String currentUser;   // TODO: remove this shared field

    String service(FakeRequest req) {
        currentUser = req.user;               // TODO: use a local or req.attributes instead
        return render();                      // TODO: pass what render needs
    }
    private String render() {
        return "Hello " + currentUser;
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        ProfileServlet servlet = new ProfileServlet();
        ExecutorService pool = Executors.newFixedThreadPool(4);
        AtomicInteger wrong = new AtomicInteger();
        String[] users = {"ann", "bob", "cid", "dee"};
        List<Future<?>> fs = new ArrayList<>();
        for (int t = 0; t < 4; t++) {
            final String u = users[t];
            fs.add(pool.submit(() -> {
                for (int i = 0; i < 500; i++) {
                    String out = servlet.service(new FakeRequest(u));
                    if (!out.equals("Hello " + u)) wrong.incrementAndGet();
                }
            }));
        }
        for (Future<?> f : fs) f.get();
        pool.shutdown();
        System.out.println("wrong responses: " + wrong.get());
        System.out.println(servlet.service(new FakeRequest("solo")));
    }
}
```

```text expect id=stateless-servlet
wrong responses: 0
Hello solo
```

```java solution id=stateless-servlet
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

class FakeRequest {
    final String user;
    final Map<String, Object> attributes = new HashMap<>();
    FakeRequest(String user) { this.user = user; }
}

class ProfileServlet {
    String service(FakeRequest req) {
        String currentUser = req.user;        // per-request state lives on the stack
        req.attributes.put("user", currentUser);
        return render(req);
    }
    private String render(FakeRequest req) {
        return "Hello " + req.attributes.get("user");
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        ProfileServlet servlet = new ProfileServlet();
        ExecutorService pool = Executors.newFixedThreadPool(4);
        AtomicInteger wrong = new AtomicInteger();
        String[] users = {"ann", "bob", "cid", "dee"};
        List<Future<?>> fs = new ArrayList<>();
        for (int t = 0; t < 4; t++) {
            final String u = users[t];
            fs.add(pool.submit(() -> {
                for (int i = 0; i < 500; i++) {
                    String out = servlet.service(new FakeRequest(u));
                    if (!out.equals("Hello " + u)) wrong.incrementAndGet();
                }
            }));
        }
        for (Future<?> f : fs) f.get();
        pool.shutdown();
        System.out.println("wrong responses: " + wrong.get());
        System.out.println(servlet.service(new FakeRequest("solo")));
    }
}
```

## Interview check

- **Are servlets thread-safe?**
  > The container does not make them so. One instance serves concurrent requests, so a servlet is thread-safe only if it has no mutable shared state or guards it correctly. Locals and request-scoped data are safe; instance/static/context fields are not.
- **Is `synchronized` on `doGet` an acceptable fix?**
  > It is correct but kills concurrency — every request queues. Prefer removing the state, or narrowing the lock to the shared structure (`AtomicInteger`, `ConcurrentHashMap`), or delegating to a thread-safe service.
- **What was `SingleThreadModel` and why is it deprecated?**
  > A marker interface that made the container guarantee one thread per instance by pooling instances. It gave a false sense of safety (static fields and shared attributes were still racy) and hurt scalability; deprecated in Servlet 2.4.
- **Is `HttpSession` thread-safe?**
  > The session object itself is, but the *values* you store are whatever you store. Two parallel requests from the same browser can both mutate a session-scoped `ArrayList`. Store immutable values or synchronize on a per-session lock when a check-then-act matters.
- **How does this translate to Spring MVC?**
  > `@Controller` and `@Service` beans are singletons; the identical rule applies. Request-scoped data goes in method parameters, the `Model`, or `@RequestScope`/`@SessionScope` beans — never in controller fields.
