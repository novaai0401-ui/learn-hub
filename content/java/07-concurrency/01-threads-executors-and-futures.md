---
title: Threads, ExecutorService and Futures
description: Thread lifecycle, Runnable vs Callable, thread pools and their sizing, Future, shutdown, and interruption.
minutes: 13
objectives:
  - Start threads and wait for them with join
  - Submit Callables to an ExecutorService and collect results via Future
  - Shut a pool down correctly and handle interruption
---

## Explain it like I'm 10

A thread is one line of work inside a program; several threads let a program do several jobs at once. Making a new thread for every small job is wasteful, so Java offers thread pools: a fixed team of workers taking jobs from a waiting list.

Think of a restaurant kitchen. Hiring a new cook per order would be silly. Instead three cooks share an order rail. Each order you pin up gives you a ticket stub (a Future) to collect the dish later, or to learn it got burnt.

Example: five orders ask for the squares of 1 to 5. Three cooks share the work, and the collected dishes add up to 55.

At closing time you say "no new orders, finish what is pinned up" (shutdown). Asking a cook to stop is polite, not forced: you tap them on the shoulder (interrupt) and they stop at a sensible moment. And a waiting list with no size limit can, on a busy night, grow until the kitchen runs out of room.

Words to know:
- **Thread**: one independent path of work in a program.
- **Runnable / Callable**: a job with no result / a job that returns one.
- **ExecutorService (thread pool)**: reusable worker threads plus a job queue.
- **Future**: a ticket for a result that may not be ready yet.
- **join**: wait for a thread to finish.
- **Interrupt**: a polite request for a thread to stop.

## Threads

A `Thread` runs a `Runnable`. `start()` creates a new OS thread and calls `run()` on it; calling
`run()` directly just runs it on the current thread. `join()` waits for completion and also
establishes a **happens-before** edge: everything the thread wrote is visible after `join` returns.

States: `NEW → RUNNABLE ⇄ (BLOCKED | WAITING | TIMED_WAITING) → TERMINATED`.

```java run
public class ThreadBasics {
    public static void main(String[] args) throws InterruptedException {
        int[] results = new int[3];
        Thread[] ts = new Thread[3];
        for (int i = 0; i < 3; i++) {
            final int id = i;
            ts[i] = new Thread(() -> results[id] = (id + 1) * 100);
        }
        System.out.println("state before start: " + ts[0].getState());
        for (Thread t : ts) t.start();
        for (Thread t : ts) t.join();                 // wait, and see their writes
        System.out.println("state after join: " + ts[0].getState());
        for (int r : results) System.out.println(r);

        Thread sleeper = new Thread(() -> {
            try {
                Thread.sleep(10_000);
            } catch (InterruptedException e) {
                System.out.println("interrupted, cleaning up");
                Thread.currentThread().interrupt();   // restore the flag
            }
        });
        sleeper.start();
        sleeper.interrupt();                           // cooperative cancellation
        sleeper.join();
    }
}
```

## ExecutorService

Creating threads per task is expensive and unbounded. An **executor** reuses a pool of worker
threads fed by a queue. `submit(Callable<T>)` returns a `Future<T>`; `get()` blocks until done
and wraps task failures in `ExecutionException`.

| Factory | Pool | Watch out |
|---|---|---|
| `newFixedThreadPool(n)` | n threads, **unbounded** `LinkedBlockingQueue` | queue can grow until OOM |
| `newCachedThreadPool()` | 0..∞ threads, `SynchronousQueue` | unbounded thread creation |
| `newSingleThreadExecutor()` | 1 thread | serial execution |
| `newScheduledThreadPool(n)` | delayed / periodic tasks | |
| `new ThreadPoolExecutor(core, max, keepAlive, queue, handler)` | full control | **preferred in production**: bounded queue + rejection policy |

Sizing rule of thumb: CPU-bound ≈ cores; I/O-bound ≈ cores × (1 + wait/compute).

```java run
import java.util.*;
import java.util.concurrent.*;

public class Executors101 {
    public static void main(String[] args) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(3);
        try {
            List<Callable<Integer>> tasks = new ArrayList<>();
            for (int i = 1; i <= 5; i++) {
                final int n = i;
                tasks.add(() -> n * n);
            }
            List<Future<Integer>> futures = pool.invokeAll(tasks);   // results in submission order
            int total = 0;
            for (Future<Integer> f : futures) total += f.get();
            System.out.println("sum of squares " + total);

            Future<Integer> failing = pool.submit(() -> { throw new IllegalStateException("bad task"); });
            try {
                failing.get();
            } catch (ExecutionException e) {
                System.out.println("wrapped: " + e.getCause().getMessage());
            }

            Future<String> slow = pool.submit(() -> { Thread.sleep(5_000); return "late"; });
            try {
                slow.get(50, TimeUnit.MILLISECONDS);
            } catch (TimeoutException e) {
                System.out.println("timed out, cancelling: " + slow.cancel(true));
            }
        } finally {
            pool.shutdown();                                         // no new tasks, finish queued ones
            if (!pool.awaitTermination(5, TimeUnit.SECONDS)) pool.shutdownNow();
        }
        System.out.println("terminated " + pool.isTerminated());

        ThreadPoolExecutor bounded = new ThreadPoolExecutor(1, 1, 0, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(1), new ThreadPoolExecutor.AbortPolicy());
        CountDownLatch gate = new CountDownLatch(1);
        bounded.execute(() -> { try { gate.await(); } catch (InterruptedException ignored) { } });
        bounded.execute(() -> { });                                 // queued
        try {
            bounded.execute(() -> { });                             // pool and queue full
        } catch (RejectedExecutionException e) {
            System.out.println("rejected: bounded queue is full");
        }
        gate.countDown();
        bounded.shutdown();
        bounded.awaitTermination(5, TimeUnit.SECONDS);
    }
}
```

> Always shut executors down (or use try-with-resources on Java 19+ where `ExecutorService` is
> `AutoCloseable`). Non-daemon pool threads keep the JVM alive.

## Exercise: parallel word lengths

Submit one `Callable` per word to a pool of 2 threads that returns the word's length, then print
the lengths in input order and their total. Shut the pool down.

```java exercise id=executor-lengths
import java.util.*;
import java.util.concurrent.*;

public class ExecutorLengths {
    public static void main(String[] args) throws Exception {
        List<String> words = List.of("alpha", "be", "gamma", "pi");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Future<Integer>> futures = new ArrayList<>();
        // TODO: submit tasks
        int total = 0;
        for (Future<Integer> f : futures) {
            int len = f.get();
            System.out.println(len);
            total += len;
        }
        System.out.println("total " + total);
        pool.shutdown();
    }
}
```

```text expect id=executor-lengths
5
2
5
2
total 14
```

```java solution id=executor-lengths
import java.util.*;
import java.util.concurrent.*;

public class ExecutorLengths {
    public static void main(String[] args) throws Exception {
        List<String> words = List.of("alpha", "be", "gamma", "pi");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        List<Future<Integer>> futures = new ArrayList<>();
        for (String w : words) futures.add(pool.submit(() -> w.length()));
        int total = 0;
        for (Future<Integer> f : futures) {
            int len = f.get();
            System.out.println(len);
            total += len;
        }
        System.out.println("total " + total);
        pool.shutdown();
    }
}
```

## Interview check

- **`start()` vs `run()`?**
  > `start()` creates a new thread that then invokes `run()`. Calling `run()` directly executes it synchronously on the caller's thread; no concurrency.
- **Runnable vs Callable?**
  > `Runnable.run()` returns nothing and cannot throw checked exceptions; `Callable.call()` returns a value and may throw. Executors return a `Future` for both.
- **Why not use `Executors.newFixedThreadPool` in production?**
  > Its queue is unbounded, so under overload tasks pile up until memory runs out. Build a `ThreadPoolExecutor` with a bounded queue, named threads and an explicit rejection policy (e.g. `CallerRunsPolicy` for back-pressure).
- **`shutdown()` vs `shutdownNow()`?**
  > `shutdown` stops accepting tasks and lets queued ones finish. `shutdownNow` interrupts running tasks and returns the queued ones unrun. Combine with `awaitTermination`.
- **How does interruption work?**
  > It's cooperative: `interrupt()` sets a flag; blocking methods like `sleep`, `wait`, `join` throw `InterruptedException` and clear it. Code should either propagate the exception or restore the flag with `Thread.currentThread().interrupt()`.
