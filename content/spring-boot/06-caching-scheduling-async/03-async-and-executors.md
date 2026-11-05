---
title: "@Async, executors and CompletableFuture"
description: How @Async hands work to a TaskExecutor through a proxy, return types and exception handling, sizing the pool, and what is lost across threads (transactions, security context, MDC).
minutes: 12
objectives:
  - Explain how @Async works and when it silently does not
  - Compose CompletableFuture results and handle failures
  - Propagate context (MDC, SecurityContext) with a TaskDecorator
---

## Explain it like I'm 10

@Async lets a method run in the background, on another thread, so the caller does not wait. Spring hands the job to a pool of workers called an executor.

Think of a restaurant. The waiter takes your order and passes the ticket to the kitchen, then goes to serve someone else. The waiter does not stand at the stove. The kitchen has a set number of cooks; too many tickets and they queue.

Tiny example: sendEmail() is @Async and returns a CompletableFuture. The web request finishes in 20 ms while the email sends in the background. Starting three lookups at once and joining them takes as long as the slowest, not the sum. But the background thread does not carry the caller's transaction or logged-in user.

**Words to know**
- **@Async**: runs a method on another thread through a proxy.
- **Thread**: an independent line of execution.
- **TaskExecutor / thread pool**: a set of worker threads that run tasks.
- **CompletableFuture**: a value that will be ready later.
- **Fan-out and join**: start several tasks at once and wait for all.
- **Pool size / queue**: how many workers, and how many waiting tasks.
- **Security context / MDC**: per-thread data about the user and logging, which does not cross threads by default.

## Basics

```java
@EnableAsync
@Configuration class AsyncConfig {
    @Bean TaskDecorator mdcDecorator() {                // copies MDC to the worker thread
        return r -> { var ctx = MDC.getCopyOfContextMap();
                      return () -> { MDC.setContextMap(ctx); try { r.run(); } finally { MDC.clear(); } }; };
    }
}

@Service class Notifier {
    @Async public CompletableFuture<String> email(String to) { ...; return CompletableFuture.completedFuture("sent " + to); }
    @Async public void fireAndForget() { ... }          // exceptions go to AsyncUncaughtExceptionHandler (logged)
}
```

* `@Async` is **proxy-based**: self-invocation runs synchronously.
* Boot auto-configures a `ThreadPoolTaskExecutor` (`spring.task.execution.pool.core-size=8`, queue **unbounded** by default → max size
  is never reached). Set `queue-capacity` and a rejection policy, or enable virtual threads (`spring.threads.virtual.enabled=true`).
* The method runs on another thread: **no** caller transaction, **no** `SecurityContext` (unless `DelegatingSecurityContextExecutor`
  or `MODE_INHERITABLETHREADLOCAL`), **no** MDC (unless a `TaskDecorator`), no request scope.

## Fan-out and join, deterministically

```java run
import java.util.*;
import java.util.concurrent.*;

public class Main {
    static String lookup(String service, int ms) {
        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        if (service.equals("reviews")) throw new IllegalStateException("reviews down");
        return service + "-ok";
    }

    public static void main(String[] args) {
        ExecutorService pool = Executors.newFixedThreadPool(3);
        try {
            CompletableFuture<String> price = CompletableFuture.supplyAsync(() -> lookup("price", 30), pool);
            CompletableFuture<String> stock = CompletableFuture.supplyAsync(() -> lookup("stock", 10), pool);
            CompletableFuture<String> reviews = CompletableFuture.supplyAsync(() -> lookup("reviews", 20), pool)
                    .exceptionally(ex -> "reviews-fallback (" + ex.getCause().getMessage() + ")");

            String page = price.thenCombine(stock, (p, s) -> p + ", " + s)
                    .thenCombine(reviews, (ps, r) -> ps + ", " + r)
                    .orTimeout(2, TimeUnit.SECONDS)
                    .join();
            System.out.println(page);
        } finally {
            pool.shutdown();
        }
    }
}
```

The output order is deterministic because we **combine** results rather than printing from worker threads. Total latency is the
slowest call, not the sum. In Spring, return `CompletableFuture` from `@Async` methods and compose them the same way.

## Exercise: a TaskDecorator for context

Thread-locals do not cross to pool threads. Implement `decorate` so the worker sees the caller's request id, and clears it after.

```java exercise id=task-decorator
import java.util.concurrent.*;

public class Main {
    static final ThreadLocal<String> REQUEST_ID = new ThreadLocal<>();

    static Runnable decorate(Runnable task) {
        // TODO: capture REQUEST_ID.get() now (caller thread); return a Runnable that sets it, runs task, then removes it
        return task;
    }

    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newSingleThreadExecutor();
        REQUEST_ID.set("req-42");
        Future<?> f = pool.submit(decorate(() -> System.out.println("worker sees " + REQUEST_ID.get())));
        f.get();
        Future<?> g = pool.submit(() -> System.out.println("after cleanup worker sees " + REQUEST_ID.get()));
        g.get();
        pool.shutdown();
    }
}
```

```text expect id=task-decorator
worker sees req-42
after cleanup worker sees null
```

```java solution id=task-decorator
import java.util.concurrent.*;

public class Main {
    static final ThreadLocal<String> REQUEST_ID = new ThreadLocal<>();

    static Runnable decorate(Runnable task) {
        String captured = REQUEST_ID.get();
        return () -> {
            REQUEST_ID.set(captured);
            try { task.run(); } finally { REQUEST_ID.remove(); }
        };
    }

    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newSingleThreadExecutor();
        REQUEST_ID.set("req-42");
        Future<?> f = pool.submit(decorate(() -> System.out.println("worker sees " + REQUEST_ID.get())));
        f.get();
        Future<?> g = pool.submit(() -> System.out.println("after cleanup worker sees " + REQUEST_ID.get()));
        g.get();
        pool.shutdown();
    }
}
```

## Exercise 2: what a ThreadPoolTaskExecutor does with task 7

A custom executor for `@Async` is a `ThreadPoolTaskExecutor` bean (`setCorePoolSize`, `setMaxPoolSize`, `setQueueCapacity`,
`setRejectedExecutionHandler`), named in `@Async("mailExecutor")`. Its behaviour is that of `java.util.concurrent.ThreadPoolExecutor`,
and the order surprises people: **core threads first, then the queue, and only when the queue is full extra threads up to max**,
then the rejection policy. Implement `submit` for tasks that have not finished yet. Spring's default policy (abort) surfaces as
`TaskRejectedException`; `CallerRunsPolicy` runs the task on the submitting thread, which slows the producer down.

```java exercise id=executor-queue
import java.util.*;

public class Main {
    // Decision ThreadPoolExecutor.execute makes for each task while no task has finished yet
    static List<String> submit(int tasks, int core, int max, int queueCapacity, String rejection) {
        List<String> out = new ArrayList<>();
        int threads = 0, queued = 0;
        for (int t = 1; t <= tasks; t++) {
            String where = "?";
            // TODO: core thread while threads < core; else queue while queued < queueCapacity;
            //       else extra thread while threads < max; else the rejection ("runs on the caller thread" or "TaskRejectedException")
            out.add("task" + t + " -> " + where);
        }
        return out;
    }

    public static void main(String[] args) {
        System.out.println("core=2 max=4 queue=2 abort:");
        submit(7, 2, 4, 2, "ABORT").forEach(s -> System.out.println("  " + s));
        System.out.println("core=2 max=4 queue=2 caller-runs:");
        List<String> cr = submit(7, 2, 4, 2, "CALLER_RUNS");
        System.out.println("  " + cr.get(6));
        System.out.println("core=2 max=4 queue=unbounded:");
        List<String> unbounded = submit(7, 2, 4, Integer.MAX_VALUE, "ABORT");
        System.out.println("  " + unbounded.get(6));
    }
}
```

```text expect id=executor-queue
core=2 max=4 queue=2 abort:
  task1 -> new core thread (threads=1)
  task2 -> new core thread (threads=2)
  task3 -> queued (queue=1)
  task4 -> queued (queue=2)
  task5 -> new extra thread (threads=3)
  task6 -> new extra thread (threads=4)
  task7 -> TaskRejectedException
core=2 max=4 queue=2 caller-runs:
  task7 -> runs on the caller thread
core=2 max=4 queue=unbounded:
  task7 -> queued (queue=5)
```

```java solution id=executor-queue
import java.util.*;

public class Main {
    // Decision ThreadPoolExecutor.execute makes for each task while no task has finished yet
    static List<String> submit(int tasks, int core, int max, int queueCapacity, String rejection) {
        List<String> out = new ArrayList<>();
        int threads = 0, queued = 0;
        for (int t = 1; t <= tasks; t++) {
            String where;
            if (threads < core) { threads++; where = "new core thread (threads=" + threads + ")"; }
            else if (queued < queueCapacity) { queued++; where = "queued (queue=" + queued + ")"; }
            else if (threads < max) { threads++; where = "new extra thread (threads=" + threads + ")"; }
            else where = rejection.equals("CALLER_RUNS") ? "runs on the caller thread" : "TaskRejectedException";
            out.add("task" + t + " -> " + where);
        }
        return out;
    }

    public static void main(String[] args) {
        System.out.println("core=2 max=4 queue=2 abort:");
        submit(7, 2, 4, 2, "ABORT").forEach(s -> System.out.println("  " + s));
        System.out.println("core=2 max=4 queue=2 caller-runs:");
        List<String> cr = submit(7, 2, 4, 2, "CALLER_RUNS");
        System.out.println("  " + cr.get(6));
        System.out.println("core=2 max=4 queue=unbounded:");
        List<String> unbounded = submit(7, 2, 4, Integer.MAX_VALUE, "ABORT");
        System.out.println("  " + unbounded.get(6));
    }
}
```

The last line is why Boot's default executor (unbounded queue) never grows past `core-size`: `max-size` only matters once the
queue is full. Size the queue deliberately, pick a rejection policy, and set `spring.task.execution.thread-name-prefix` so thread
dumps show which pool is busy.

## Interview check

**Q: Why does my `@Async` method run synchronously?**
> `@EnableAsync` missing, the method is called from the same class (no proxy), it is private/final, or the bean is not Spring-managed.

**Q: What happens to an exception in a `void @Async` method?**
> It never reaches the caller; `AsyncUncaughtExceptionHandler` logs it. Return `CompletableFuture` to observe failures.

**Q: Why is the default executor queue a problem?**
> `ThreadPoolTaskExecutor` grows beyond core size only when the queue is full; with an unbounded queue it never does and tasks pile up
> in memory. Bound the queue and pick a rejection policy (e.g. `CallerRunsPolicy` for back-pressure).

**Q: Does `@Transactional` work inside an `@Async` method?**
> Yes, but it is a **new** transaction on the worker thread; it does not join the caller's.

**Q: How do you carry the logged-in user to an async task?**
> Wrap the executor with `DelegatingSecurityContextAsyncTaskExecutor`, or use a `TaskDecorator`; Micrometer context-propagation handles MDC/tracing.
