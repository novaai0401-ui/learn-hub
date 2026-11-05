---
title: Virtual threads, structured concurrency and reactive
description: How virtual threads schedule, pinning, StructuredTaskScope fan-out with cancellation, ScopedValue, and when reactive (Reactor/WebFlux) still makes sense.
minutes: 13
objectives:
  - Explain mounting/unmounting of virtual threads on carrier threads and when pinning happens
  - Fan out subtasks with a fail-fast scope and cancel siblings on failure
  - Compare virtual threads with reactive programming for I/O-bound services
---

## Explain it like I'm 10

Normal threads are expensive, so a program can only have a few thousand. Virtual threads are very light threads that Java juggles itself, so you can have millions. Structured concurrency keeps related tasks together, so if one fails the rest are stopped. Reactive programming is another style for the same problem.

Picture 4 waiters and 10,000 tables. Each table has its own order card (a virtual thread). While a table waits for the kitchen, the waiter puts its card down and serves someone else; when the food is ready, any free waiter picks the card back up. Waiting no longer wastes a waiter.

Structured concurrency is a team project: it is not done until every part is finished, and if one part fails badly, everyone stops.

Reactive is a line of connected machines that pass items along and can tell the line "slow down, I am full".

Example: 10,000 tasks that each sleep 20 milliseconds run on a few real threads.

Where the picture stops working: some cases, such as native code, still keep the waiter stuck at one table. That is pinning.

Words to know:
- **Virtual thread**: a lightweight thread scheduled by the JVM.
- **Carrier thread**: a real thread that runs virtual threads.
- **Pinning**: a virtual thread holding its carrier while blocked.
- **Structured concurrency**: subtasks treated as one unit.
- **ScopedValue**: read-only context shared with subtasks.
- **Reactive**: non-blocking chains of operators.

## Virtual threads recap

A virtual thread (final in Java 21) is a `Thread` scheduled by the JVM on a small ForkJoinPool of
**carrier** platform threads. When it blocks on I/O, `sleep`, a lock or a queue, its stack is copied
to the heap and the carrier is freed (**unmount**). Millions can exist; do not pool them.

**Pinning**: before Java 24, blocking inside `synchronized` kept the carrier (JEP 491 removed this
in 24). Native frames (JNI, FFM upcalls) still pin. Detect with JFR `jdk.VirtualThreadPinned`.
Limit concurrency to fragile downstreams with a `Semaphore`, not by pool size.

## Structured concurrency

Unstructured `ExecutorService.submit` lets subtasks outlive or leak past their caller, and a failure
in one does not cancel the others. **Structured concurrency** (JEP 453/505/525, still preview in Java 26,
`--enable-preview`) treats a group of subtasks as one unit: they start and finish inside a block,
failure cancels siblings, and thread dumps show the parent-child tree.

```java
// Java 25 preview API shape (StructuredTaskScope.open with a Joiner)
Response handle(long userId) throws InterruptedException {
    try (var scope = StructuredTaskScope.open()) {              // default: fail fast, cancel siblings
        Subtask<User> user    = scope.fork(() -> userService.find(userId));
        Subtask<List<Order>> orders = scope.fork(() -> orderService.recent(userId));
        scope.join();                                            // throws if any subtask failed
        return new Response(user.get(), orders.get());
    }                                                            // all subtasks done or cancelled here
}
// Java 26 (JEP 525) renames a few Joiner methods and adds Joiner.onTimeout()
// Java 21-24 preview used: new StructuredTaskScope.ShutdownOnFailure(), scope.join().throwIfFailed()
```

`ScopedValue` (final in Java 25) carries immutable request context (user, trace id) to all forked
subtasks, replacing `ThreadLocal` for this purpose.

Without preview flags you can get the same semantics with an executor and explicit cancellation,
which is what the exercise asks for.

```java run
import java.util.*;
import java.util.concurrent.*;

public class VirtualFanOut {
    static String call(String svc, int ms) throws InterruptedException {
        Thread.sleep(ms);                                  // unmounts the virtual thread
        return svc + "-ok";
    }

    public static void main(String[] args) throws Exception {
        try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
            List<Future<String>> fs = new ArrayList<>();
            for (int i = 0; i < 10_000; i++) {
                final int n = i;
                fs.add(ex.submit(() -> call("svc" + (n % 3), 20)));
            }
            Map<String, Integer> counts = new TreeMap<>();
            for (Future<String> f : fs) counts.merge(f.get(), 1, Integer::sum);
            System.out.println(counts);
            System.out.println("virtual? " + ex.submit(() -> Thread.currentThread().isVirtual()).get());
        }                                                  // close() waits for all tasks
    }
}
```

```java exercise id=fail-fast-scope
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

public class FailFastScope {
    static final AtomicInteger cancelled = new AtomicInteger();
    static final CountDownLatch started = new CountDownLatch(2); // both slow siblings are running

    static String slow(String name) throws InterruptedException {
        started.countDown();
        try { Thread.sleep(5_000); return name; }
        catch (InterruptedException e) { cancelled.incrementAndGet(); throw e; }
    }

    static String failing() throws InterruptedException {
        started.await(); // fail only once both siblings are running, so both get cancelled
        throw new IllegalStateException("inventory down");
    }

    // Run all tasks; return results in submission order. If any task fails, cancel the others
    // (interrupting them) and rethrow the first failure's cause.
    static List<String> allOrFail(ExecutorService ex, List<Callable<String>> tasks) throws Exception {
        ExecutorCompletionService<String> ecs = new ExecutorCompletionService<>(ex);
        List<Future<String>> fs = new ArrayList<>();
        for (Callable<String> t : tasks) fs.add(ecs.submit(t));
        // TODO: take() each completion; on ExecutionException cancel(true) every future,
        //       then throw the cause (as Exception)
        for (int i = 0; i < fs.size(); i++) ecs.take().get();
        List<String> out = new ArrayList<>();
        for (Future<String> f : fs) out.add(f.get());
        return out;
    }

    public static void main(String[] args) throws Exception {
        try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
            System.out.println(allOrFail(ex, List.of(() -> "user", () -> "orders")));
            try {
                allOrFail(ex, List.of(() -> slow("a"), FailFastScope::failing, () -> slow("b")));
            } catch (IllegalStateException e) {
                System.out.println("failed fast: " + e.getMessage());
            }
        }
        System.out.println("siblings cancelled: " + cancelled.get());
    }
}
```

```text expect id=fail-fast-scope
[user, orders]
failed fast: inventory down
siblings cancelled: 2
```

```java solution id=fail-fast-scope
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

public class FailFastScope {
    static final AtomicInteger cancelled = new AtomicInteger();
    static final CountDownLatch started = new CountDownLatch(2); // both slow siblings are running

    static String slow(String name) throws InterruptedException {
        started.countDown();
        try { Thread.sleep(5_000); return name; }
        catch (InterruptedException e) { cancelled.incrementAndGet(); throw e; }
    }

    static String failing() throws InterruptedException {
        started.await(); // fail only once both siblings are running, so both get cancelled
        throw new IllegalStateException("inventory down");
    }

    static List<String> allOrFail(ExecutorService ex, List<Callable<String>> tasks) throws Exception {
        ExecutorCompletionService<String> ecs = new ExecutorCompletionService<>(ex);
        List<Future<String>> fs = new ArrayList<>();
        for (Callable<String> t : tasks) fs.add(ecs.submit(t));
        for (int i = 0; i < fs.size(); i++) {
            try {
                ecs.take().get();
            } catch (ExecutionException e) {
                for (Future<String> f : fs) f.cancel(true);
                Throwable c = e.getCause();
                if (c instanceof Exception ce) throw ce;
                throw new RuntimeException(c);
            }
        }
        List<String> out = new ArrayList<>();
        for (Future<String> f : fs) out.add(f.get());
        return out;
    }

    public static void main(String[] args) throws Exception {
        try (ExecutorService ex = Executors.newVirtualThreadPerTaskExecutor()) {
            System.out.println(allOrFail(ex, List.of(() -> "user", () -> "orders")));
            try {
                allOrFail(ex, List.of(() -> slow("a"), FailFastScope::failing, () -> slow("b")));
            } catch (IllegalStateException e) {
                System.out.println("failed fast: " + e.getMessage());
            }
        }
        System.out.println("siblings cancelled: " + cancelled.get());
    }
}
```

The starter rethrows `ExecutionException` (not `IllegalStateException`), so `main` ends with an
uncaught exception: that is the failing check you start from.

## Virtual threads vs reactive

| | Virtual threads | Reactive (Reactor, RxJava, WebFlux) |
|---|---|---|
| Code style | plain blocking, imperative; normal stack traces and debuggers | operator chains, callbacks |
| Scalability for I/O | same order of concurrency, cheap blocking | non-blocking event loops |
| Backpressure | not built in (use semaphores, bounded queues) | first-class (`request(n)`) |
| Streaming / event composition | manual | rich operators (merge, window, retry, timeout) |
| Ecosystem needs | blocking drivers are fine (JDBC) | needs non-blocking drivers end to end (R2DBC) |

Rule of thumb: for request/response services that were reactive only for scalability, virtual
threads give the same throughput with simpler code. Keep reactive for streaming, backpressure-heavy
pipelines and complex async composition.

## Interview check

- **How does a virtual thread differ from a platform thread?**
  > It is a JVM-scheduled, heap-backed thread mounted on a carrier only while running; blocking unmounts it, so millions can exist. A platform thread is a 1:1 wrapper of an OS thread.
- **What is pinning and is it still a problem?**
  > A virtual thread that blocks while it cannot unmount keeps its carrier busy. Before Java 24 `synchronized` caused it; JEP 491 fixed that in 24, but native frames still pin. Look for `jdk.VirtualThreadPinned` in JFR.
- **What does structured concurrency guarantee?**
  > Subtasks are confined to a lexical scope: the scope waits for all of them, cancels siblings on failure (or after first success, depending on policy) and propagates errors, so no thread leaks past the caller.
- **Should you pool virtual threads?**
  > No. They are cheap and meant one per task; limit concurrency to resources with a Semaphore instead.
- **Virtual threads vs WebFlux?**
  > Virtual threads deliver similar I/O scalability with blocking-style code and stack traces; reactive still wins for streaming, built-in backpressure and rich async composition.
