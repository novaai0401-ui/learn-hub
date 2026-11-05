---
title: Synchronizers, a thread pool from scratch, and ThreadLocal
description: Semaphore, CountDownLatch, CyclicBarrier and Phaser; how ThreadPoolExecutor works by building one; ThreadLocal leaks in pools.
minutes: 16
objectives:
  - Pick between Semaphore, CountDownLatch, CyclicBarrier and Phaser
  - Build a Semaphore-based concurrency limiter
  - Implement a minimal fixed thread pool and map it to ThreadPoolExecutor parameters
  - Explain why ThreadLocal leaks or bleeds data in thread pools
---

## Explain it like I'm 10

Synchronizers help threads wait for each other in organised ways. This lesson also builds a tiny thread pool by hand, and warns about ThreadLocal, a per-thread storage box that can leak in pools.

The tools, as playground rules:
- A semaphore is a bouncy castle with 2 wristbands: take one to go in, hand it back when you leave.
- A countdown latch is a race start: "go when all 3 helpers say ready". It works once only.
- A cyclic barrier is a group walk: everyone waits at each corner until the whole group arrives, again and again.

A home-made thread pool is just a few workers taking jobs from a queue, plus one "STOP" job each at home time.

ThreadLocal is a personal locker per worker. Pool workers never leave, so if worker 1 forgets to empty the locker after helping Alice, the next customer, Bob, may find Alice's things. Always empty it when the job ends.

Example: with 2 wristbands and 20 kids, never more than 2 bounce at once.

Words to know:
- **Semaphore**: permits limiting how many threads run something at once.
- **CountDownLatch**: a one-time gate that opens when a count hits zero.
- **CyclicBarrier**: a reusable meeting point for a fixed group of threads.
- **ThreadPoolExecutor**: Java's configurable thread pool.
- **ThreadLocal**: a value stored separately for each thread.

## The synchronizers

| Tool | Idea | Reusable? | Typical use |
|---|---|---|---|
| `Semaphore(n)` | n permits; `acquire` blocks at 0 | yes | limit concurrent calls (DB, downstream API), bulkhead |
| `CountDownLatch(n)` | waiters block until `countDown` reaches 0 | **no** (one-shot) | "start gate", wait for N services to init |
| `CyclicBarrier(n, action)` | n threads wait for each other; action runs once per trip | **yes** | phased parallel computation |
| `Phaser` | dynamic parties, numbered phases | yes | variable participants |
| `Exchanger` | two threads swap objects | yes | double buffering |

```java run
import java.util.*;
import java.util.concurrent.*;

public class SyncDemo {
    public static void main(String[] args) throws Exception {
        // CountDownLatch: main waits for 3 workers to finish init
        CountDownLatch ready = new CountDownLatch(3);
        ConcurrentSkipListSet<String> started = new ConcurrentSkipListSet<>();
        for (String s : List.of("cache", "db", "queue")) {
            new Thread(() -> { started.add(s); ready.countDown(); }).start();
        }
        ready.await();
        System.out.println("all ready: " + started + ", count=" + ready.getCount());

        // CyclicBarrier: 3 workers do two phases; barrier action runs once per phase
        int[] phase = {0};
        long[] partial = new long[3];
        CyclicBarrier barrier = new CyclicBarrier(3, () -> {
            long sum = partial[0] + partial[1] + partial[2];
            System.out.println("phase " + (++phase[0]) + " sum=" + sum);
        });
        List<Thread> ts = new ArrayList<>();
        for (int i = 0; i < 3; i++) {
            final int id = i;
            Thread t = new Thread(() -> {
                try {
                    partial[id] = id + 1;          // phase 1
                    barrier.await();
                    partial[id] = (id + 1) * 10;   // phase 2 (barrier reused)
                    barrier.await();
                } catch (InterruptedException | BrokenBarrierException e) { throw new RuntimeException(e); }
            });
            ts.add(t); t.start();
        }
        for (Thread t : ts) t.join();
    }
}
```

The barrier action runs in the last thread to arrive, **before** any thread is released, and the
barrier provides happens-before, so it safely reads `partial`. If one party is interrupted or times
out, the barrier is **broken** and all others get `BrokenBarrierException`.

## Semaphore as a concurrency limiter

Always release in `finally`. A semaphore does not track owners: any thread may `release`, and
releasing more than you acquired silently **increases** the permit count.

```java exercise id=semaphore-limiter
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

class Limiter {
    private final Semaphore permits;
    Limiter(int max) { permits = new Semaphore(max); }

    <T> T call(Callable<T> task) throws Exception {
        // TODO: acquire a permit, run the task, release in finally
        return task.call();
    }

    boolean tryCall(Runnable task) {
        // TODO: if no permit is free right now, return false without running; otherwise run and release
        task.run();
        return true;
    }
}

public class LimiterDemo {
    public static void main(String[] args) throws Exception {
        Limiter limiter = new Limiter(2);
        AtomicInteger inFlight = new AtomicInteger(), maxSeen = new AtomicInteger();
        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Future<Integer>> fs = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            final int n = i;
            fs.add(pool.submit(() -> limiter.call(() -> {
                int now = inFlight.incrementAndGet();
                maxSeen.accumulateAndGet(now, Math::max);
                Thread.sleep(5);
                inFlight.decrementAndGet();
                return n;
            })));
        }
        int sum = 0;
        for (Future<Integer> f : fs) sum += f.get();
        pool.shutdown();
        System.out.println("sum=" + sum + " maxConcurrent<=2? " + (maxSeen.get() <= 2));

        Limiter one = new Limiter(1);
        boolean inner = one.call(() -> one.tryCall(() -> System.out.println("should not run")));
        System.out.println("nested tryCall allowed? " + inner);
    }
}
```

```text expect id=semaphore-limiter
sum=190 maxConcurrent<=2? true
nested tryCall allowed? false
```

```java solution id=semaphore-limiter
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;

class Limiter {
    private final Semaphore permits;
    Limiter(int max) { permits = new Semaphore(max); }

    <T> T call(Callable<T> task) throws Exception {
        permits.acquire();
        try { return task.call(); }
        finally { permits.release(); }
    }

    boolean tryCall(Runnable task) {
        if (!permits.tryAcquire()) return false;
        try { task.run(); return true; }
        finally { permits.release(); }
    }
}

public class LimiterDemo {
    public static void main(String[] args) throws Exception {
        Limiter limiter = new Limiter(2);
        AtomicInteger inFlight = new AtomicInteger(), maxSeen = new AtomicInteger();
        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Future<Integer>> fs = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            final int n = i;
            fs.add(pool.submit(() -> limiter.call(() -> {
                int now = inFlight.incrementAndGet();
                maxSeen.accumulateAndGet(now, Math::max);
                Thread.sleep(5);
                inFlight.decrementAndGet();
                return n;
            })));
        }
        int sum = 0;
        for (Future<Integer> f : fs) sum += f.get();
        pool.shutdown();
        System.out.println("sum=" + sum + " maxConcurrent<=2? " + (maxSeen.get() <= 2));

        Limiter one = new Limiter(1);
        boolean inner = one.call(() -> one.tryCall(() -> System.out.println("should not run")));
        System.out.println("nested tryCall allowed? " + inner);
    }
}
```

> A Semaphore limits **concurrency**, not **rate**. For "100 requests per second" use a token bucket
> (refill permits on a schedule) or a library such as Resilience4j `RateLimiter` / Guava `RateLimiter`.

## A thread pool from scratch

A fixed pool is just N worker threads looping on `queue.take()`. Shutdown uses a poison pill per
worker (or interrupt), which is what `shutdown()` vs `shutdownNow()` differ on.

```java exercise id=simple-pool
import java.util.*;
import java.util.concurrent.*;

class SimplePool {
    private static final Runnable POISON = () -> {};
    private final BlockingQueue<Runnable> queue = new LinkedBlockingQueue<>();
    private final List<Thread> workers = new ArrayList<>();
    private volatile boolean shutdown;

    SimplePool(int n) {
        for (int i = 0; i < n; i++) {
            Thread t = new Thread(() -> {
                try {
                    while (true) {
                        Runnable task = queue.take();
                        // TODO: return when task == POISON, so shutdownAndWait can finish
                        task.run();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            });
            workers.add(t);
            t.start();
        }
    }

    <T> Future<T> submit(Callable<T> c) {
        if (shutdown) throw new RejectedExecutionException("pool is shut down");
        FutureTask<T> f = new FutureTask<>(c);
        queue.add(f);
        return f;
    }

    boolean shutdownAndWait() throws InterruptedException {
        shutdown = true;
        for (int i = 0; i < workers.size(); i++) queue.add(POISON);
        boolean allStopped = true;
        for (Thread t : workers) { t.join(500); allStopped &= !t.isAlive(); }
        if (!allStopped) for (Thread t : workers) t.interrupt();   // safety net
        return allStopped;
    }
}

public class SimplePoolDemo {
    public static void main(String[] args) throws Exception {
        SimplePool pool = new SimplePool(3);
        List<Future<Integer>> fs = new ArrayList<>();
        for (int i = 1; i <= 5; i++) { final int n = i; fs.add(pool.submit(() -> n * n)); }
        Future<Integer> bad = pool.submit(() -> { throw new IllegalStateException("boom"); });
        for (Future<Integer> f : fs) System.out.print(f.get() + " ");
        System.out.println();
        try { bad.get(); } catch (ExecutionException e) { System.out.println("failed: " + e.getCause().getMessage()); }
        System.out.println("workers stopped: " + pool.shutdownAndWait());
        try { pool.submit(() -> 1); } catch (RejectedExecutionException e) { System.out.println("rejected after shutdown"); }
    }
}
```

```text expect id=simple-pool
1 4 9 16 25
failed: boom
workers stopped: true
rejected after shutdown
```

```java solution id=simple-pool
import java.util.*;
import java.util.concurrent.*;

class SimplePool {
    private static final Runnable POISON = () -> {};
    private final BlockingQueue<Runnable> queue = new LinkedBlockingQueue<>();
    private final List<Thread> workers = new ArrayList<>();
    private volatile boolean shutdown;

    SimplePool(int n) {
        for (int i = 0; i < n; i++) {
            Thread t = new Thread(() -> {
                try {
                    while (true) {
                        Runnable task = queue.take();
                        if (task == POISON) return;
                        task.run();   // FutureTask captures exceptions, so the worker survives
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            });
            workers.add(t);
            t.start();
        }
    }

    <T> Future<T> submit(Callable<T> c) {
        if (shutdown) throw new RejectedExecutionException("pool is shut down");
        FutureTask<T> f = new FutureTask<>(c);
        queue.add(f);
        return f;
    }

    boolean shutdownAndWait() throws InterruptedException {
        shutdown = true;
        for (int i = 0; i < workers.size(); i++) queue.add(POISON);
        boolean allStopped = true;
        for (Thread t : workers) { t.join(500); allStopped &= !t.isAlive(); }
        if (!allStopped) for (Thread t : workers) t.interrupt();   // safety net
        return allStopped;
    }
}

public class SimplePoolDemo {
    public static void main(String[] args) throws Exception {
        SimplePool pool = new SimplePool(3);
        List<Future<Integer>> fs = new ArrayList<>();
        for (int i = 1; i <= 5; i++) { final int n = i; fs.add(pool.submit(() -> n * n)); }
        Future<Integer> bad = pool.submit(() -> { throw new IllegalStateException("boom"); });
        for (Future<Integer> f : fs) System.out.print(f.get() + " ");
        System.out.println();
        try { bad.get(); } catch (ExecutionException e) { System.out.println("failed: " + e.getCause().getMessage()); }
        System.out.println("workers stopped: " + pool.shutdownAndWait());
        try { pool.submit(() -> 1); } catch (RejectedExecutionException e) { System.out.println("rejected after shutdown"); }
    }
}
```

The real `ThreadPoolExecutor(core, max, keepAlive, unit, queue, threadFactory, handler)` adds:
threads are created up to **core**, then tasks are **queued**, and only when the queue is full are
threads added up to **max**; beyond that the **RejectedExecutionHandler** runs (`AbortPolicy`
default, `CallerRunsPolicy` for back-pressure). Hence an unbounded `LinkedBlockingQueue` means `max`
is never used, and `newFixedThreadPool`/`newSingleThreadExecutor` can OOM on a growing backlog.
Size CPU-bound pools near the core count, I/O-bound pools by `cores * (1 + wait/compute)`.

## ThreadLocal pitfalls

`ThreadLocal` stores a value per thread inside the thread's own `ThreadLocalMap` (key is a weak
reference to the `ThreadLocal`, value is **strong**). In a pool, threads live forever, so:

1. **Data bleed:** a value set for request A is still there when the same worker handles request B.
2. **Memory / classloader leak:** values held by long-lived pool threads keep large objects, or a
   redeployed webapp's classes, reachable.
3. `InheritableThreadLocal` copies at **thread creation**, not task submission, so pools see stale values.

Fix: `try { tl.set(x); ... } finally { tl.remove(); }`. With virtual threads (one per task) bleed
disappears, but millions of copies cost memory; prefer **ScopedValue** (final in Java 25) for
immutable per-request context.

```java run
import java.util.concurrent.*;

public class ThreadLocalBleed {
    static final ThreadLocal<String> USER = new ThreadLocal<>();

    static String handle(String user, boolean clean) {
        if (user != null) USER.set(user);
        try {
            return "handled as " + USER.get();
        } finally {
            if (clean) USER.remove();
        }
    }

    public static void main(String[] args) throws Exception {
        ExecutorService single = Executors.newSingleThreadExecutor();
        System.out.println(single.submit(() -> handle("alice", false)).get());
        System.out.println(single.submit(() -> handle(null, false)).get() + "   <- bleed from previous task");
        System.out.println(single.submit(() -> handle("bob", true)).get());
        System.out.println(single.submit(() -> handle(null, true)).get() + "   <- cleaned");
        single.shutdown();
    }
}
```

## Interview check

- **CountDownLatch vs CyclicBarrier?**
  > A latch is one-shot: some threads count down, others wait for zero, and it cannot be reset. A barrier makes a fixed group of threads wait for each other, can run an action per trip and resets automatically for the next phase.
- **How is a Semaphore different from a lock?**
  > It has N permits and no ownership: any thread may release, and it is not reentrant. A lock has one owner who must unlock. A Semaphore(1) is a mutex without ownership checks.
- **Explain ThreadPoolExecutor's task-acceptance order.**
  > Create threads until core size, then enqueue, then grow to max only when the queue is full, then reject via the handler. An unbounded queue therefore never grows past core.
- **Why can ThreadLocal leak in an application server?**
  > Pool threads outlive requests and deployments; their ThreadLocalMap strongly references values (and through them the webapp classloader). Always `remove()` in finally.
- **Semaphore vs rate limiter?**
  > A semaphore caps concurrent in-flight work; a rate limiter caps operations per time window, typically a token bucket refilled over time.
