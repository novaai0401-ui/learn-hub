---
title: "Concurrency coding drills: odd/even threads, Lock + Condition, token bucket"
description: "Three live-coding questions senior Java interviews ask on a shared editor: two threads printing odd and even numbers in turn, a bounded buffer built on ReentrantLock and two Conditions, and a per-client token-bucket rate limiter."
minutes: 18
objectives:
  - Hand control between two threads in strict alternation without sleeps or busy-spinning
  - Build a bounded buffer with ReentrantLock and separate notFull / notEmpty Conditions
  - Implement a token-bucket rate limiter with an injectable clock and per-key buckets
---

## Explain it like I'm 10

Three hands-on concurrency puzzles: make two threads take strict turns printing numbers, build a buffer where producers and consumers wait in separate lines, and build a rate limiter allowing only so many requests per second.

Taking turns is two kids sharing one microphone to count aloud: one says odd numbers, the other even. The trick is a "whose turn" sign that only the microphone holder may change. Waiting a bit and hoping does not work; check the sign every time you wake.

Separate lines: at a bakery, people dropping off bread and people picking it up queue apart, so the baker calls just the right line instead of shouting for everyone.

The rate limiter is a jar of tokens. Each request takes one; with none left, the request is refused. The jar refills at 2 tokens a second and never holds more than 3, so bursts stay short.

Example: 5 quick requests with 3 tokens give yes, yes, yes, no, no. Half a second later, 1 token is back.

Words to know:
- **Strict alternation**: threads taking turns in a fixed order.
- **Semaphore**: permits threads take and give back.
- **Condition**: a named waiting line attached to a lock.
- **signal / await**: wake one waiter / wait in a condition's line.
- **Token bucket**: requests spend tokens that refill over time.
- **Injectable clock**: a time source you can fake in tests.

## Strict alternation between two threads

The classic prompt: "thread 1 prints the odd numbers, thread 2 the even ones, and the output must
be 1, 2, 3, ... in order." Interviewers watch for three things:

1. **No timing tricks.** `Thread.sleep` to "give the other thread a chance" is wrong: it only works
   most of the time.
2. **A shared turn variable guarded by one lock**, re-checked in a `while` loop around `wait()` (or
   `await()`), because a wakeup does not mean it is your turn.
3. **A clean stop**: both threads must leave the loop when the counter passes the limit, or `join()`
   hangs.

Two semaphores are an equally good answer: `odd` starts with 1 permit and `even` with 0. Each
thread acquires its own and releases the other's, so the permits ping-pong.

```java run
import java.util.*;
import java.util.concurrent.Semaphore;

public class OddEvenSemaphores {
    public static void main(String[] args) throws InterruptedException {
        int limit = 10;
        Semaphore odd = new Semaphore(1), even = new Semaphore(0);   // odd goes first
        List<String> out = Collections.synchronizedList(new ArrayList<>());

        Thread t1 = new Thread(() -> {
            try {
                for (int i = 1; i <= limit; i += 2) { odd.acquire(); out.add("odd:" + i); even.release(); }
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        Thread t2 = new Thread(() -> {
            try {
                for (int i = 2; i <= limit; i += 2) { even.acquire(); out.add("even:" + i); odd.release(); }
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        t2.start(); t1.start();                 // start order does not matter: the permits decide
        t1.join(); t2.join();
        System.out.println(out);
        System.out.println("permits left: odd=" + odd.availablePermits() + " even=" + even.availablePermits());
    }
}
```

The even thread is started first, yet `odd:1` is still first: `even` has no permit until the odd
thread releases one. At the end the odd thread has taken all 5 of its turns, and the last
`odd.release()` (by the even thread after `even:10`) leaves one spare permit on `odd`. That is why
the cell prints `odd=1 even=0`.

## Exercise: odd/even with one monitor

Do the same with `synchronized`, `wait()` and `notifyAll()` on one shared object. Each thread
prints its own name and the number. Keep the `while` loops: they are the point of the exercise.

```java exercise id=odd-even-monitor
public class OddEvenMonitor {
    private final Object lock = new Object();
    private int next = 1;
    private final int limit;
    OddEvenMonitor(int limit) { this.limit = limit; }

    void run(boolean odd) {
        String name = Thread.currentThread().getName();
        // TODO: loop while next <= limit:
        //   synchronized (lock): wait while it is not your turn (and next <= limit),
        //   then, if next <= limit, print name + " " + next, increment, and notifyAll()
    }

    public static void main(String[] args) throws InterruptedException {
        OddEvenMonitor p = new OddEvenMonitor(7);
        Thread a = new Thread(() -> p.run(true), "odd");
        Thread b = new Thread(() -> p.run(false), "even");
        b.start(); a.start();
        a.join(); b.join();
        System.out.println("done at " + p.next);
    }
}
```

```text expect id=odd-even-monitor
odd 1
even 2
odd 3
even 4
odd 5
even 6
odd 7
done at 8
```

```java solution id=odd-even-monitor
public class OddEvenMonitor {
    private final Object lock = new Object();
    private int next = 1;
    private final int limit;
    OddEvenMonitor(int limit) { this.limit = limit; }

    void run(boolean odd) {
        String name = Thread.currentThread().getName();
        while (true) {
            synchronized (lock) {
                while (next <= limit && (next % 2 == 1) != odd) {
                    try { lock.wait(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return; }
                }
                if (next > limit) { lock.notifyAll(); return; }   // wake the other thread so it can exit too
                System.out.println(name + " " + next);
                next++;
                lock.notifyAll();
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        OddEvenMonitor p = new OddEvenMonitor(7);
        Thread a = new Thread(() -> p.run(true), "odd");
        Thread b = new Thread(() -> p.run(false), "even");
        b.start(); a.start();
        a.join(); b.join();
        System.out.println("done at " + p.next);
    }
}
```

## Lock and Condition: two wait sets instead of one

With `synchronized` there is one wait set per monitor, so a bounded buffer must `notifyAll()` and
wake producers and consumers alike. `ReentrantLock.newCondition()` gives you as many wait sets as
you need: producers wait on `notFull`, consumers on `notEmpty`, and each side `signal()`s only the
other. This is how `ArrayBlockingQueue` is written.

Rules that carry over from `wait`/`notify`: hold the lock when calling `await`/`signal`, `await` in
a `while` loop, and `unlock()` in `finally`.

## Exercise: bounded buffer with two Conditions

Complete `put` and `take`. The main method runs one producer and one consumer over a buffer of
capacity 2 and prints what the consumer received and the largest size the buffer ever reached.

```java exercise id=condition-buffer
import java.util.*;
import java.util.concurrent.locks.*;

class CondBuffer<T> {
    private final Deque<T> items = new ArrayDeque<>();
    private final int capacity;
    private final ReentrantLock lock = new ReentrantLock();
    private final Condition notFull = lock.newCondition();
    private final Condition notEmpty = lock.newCondition();
    int maxSeen = 0;

    CondBuffer(int capacity) { this.capacity = capacity; }

    void put(T item) throws InterruptedException {
        // TODO: lock; while full await notFull; add; update maxSeen; signal notEmpty; unlock in finally
        items.addLast(item);
    }

    T take() throws InterruptedException {
        // TODO: lock; while empty await notEmpty; remove first; signal notFull; unlock in finally
        return items.pollFirst();
    }
}

public class ConditionBuffer {
    public static void main(String[] args) throws InterruptedException {
        CondBuffer<Integer> buf = new CondBuffer<>(2);
        List<Integer> got = new ArrayList<>();
        Thread producer = new Thread(() -> {
            try { for (int i = 1; i <= 8; i++) buf.put(i); buf.put(0); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        Thread consumer = new Thread(() -> {
            try { for (int x; (x = buf.take()) != 0; ) got.add(x); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        consumer.start(); producer.start();
        producer.join(); consumer.join();
        System.out.println(got);
        System.out.println("capacity respected: " + (buf.maxSeen <= 2));
    }
}
```

```text expect id=condition-buffer
[1, 2, 3, 4, 5, 6, 7, 8]
capacity respected: true
```

```java solution id=condition-buffer
import java.util.*;
import java.util.concurrent.locks.*;

class CondBuffer<T> {
    private final Deque<T> items = new ArrayDeque<>();
    private final int capacity;
    private final ReentrantLock lock = new ReentrantLock();
    private final Condition notFull = lock.newCondition();
    private final Condition notEmpty = lock.newCondition();
    int maxSeen = 0;

    CondBuffer(int capacity) { this.capacity = capacity; }

    void put(T item) throws InterruptedException {
        lock.lock();
        try {
            while (items.size() == capacity) notFull.await();
            items.addLast(item);
            maxSeen = Math.max(maxSeen, items.size());
            notEmpty.signal();
        } finally {
            lock.unlock();
        }
    }

    T take() throws InterruptedException {
        lock.lock();
        try {
            while (items.isEmpty()) notEmpty.await();
            T item = items.removeFirst();
            notFull.signal();
            return item;
        } finally {
            lock.unlock();
        }
    }
}

public class ConditionBuffer {
    public static void main(String[] args) throws InterruptedException {
        CondBuffer<Integer> buf = new CondBuffer<>(2);
        List<Integer> got = new ArrayList<>();
        Thread producer = new Thread(() -> {
            try { for (int i = 1; i <= 8; i++) buf.put(i); buf.put(0); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        Thread consumer = new Thread(() -> {
            try { for (int x; (x = buf.take()) != 0; ) got.add(x); }
            catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        consumer.start(); producer.start();
        producer.join(); consumer.join();
        System.out.println(got);
        System.out.println("capacity respected: " + (buf.maxSeen <= 2));
    }
}
```

With the starter, `take()` on an empty deque returns `null` and unboxing it into `int x` throws in
the consumer thread, so the check fails. The `join()` makes `got` safe to read in `main`.

## Token bucket rate limiter

A bucket holds up to `capacity` tokens and refills at `ratePerSecond`. Each request takes one
token, or is rejected when the bucket is empty. It allows short bursts (up to `capacity`) while
bounding the long-run rate. Interview follow-ups:

- **Per-client buckets**: a `ConcurrentHashMap<String, Bucket>` with `computeIfAbsent`, so two
  threads never create two buckets for one key.
- **Testability**: read time from an injected `LongSupplier` (or `Clock`), never `System.nanoTime()`
  directly, so tests are deterministic.
- **Refill lazily**: compute the tokens earned since the last call instead of running a timer thread.
- **Memory**: evict idle buckets (a Caffeine cache with `expireAfterAccess`), or the map grows forever.
- **Across JVMs**: the same algorithm runs in Redis (a Lua script) so all instances share one limit.

## Exercise: per-client token bucket

Implement `tryAcquire`. Refill `elapsedNanos * ratePerSecond / 1e9` tokens (as a `double`), cap at
`capacity`, then take one token if at least one is available. The fake clock makes the output exact.

```java exercise id=token-bucket
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

class TokenBucket {
    private final double capacity, ratePerSecond;
    private final LongSupplier clock;
    private double tokens;
    private long last;

    TokenBucket(double capacity, double ratePerSecond, LongSupplier clock) {
        this.capacity = capacity; this.ratePerSecond = ratePerSecond; this.clock = clock;
        this.tokens = capacity;                  // start full
        this.last = clock.getAsLong();
    }

    synchronized boolean tryAcquire() {
        // TODO: refill from elapsed time, cap at capacity, then take one token if available
        return true;
    }
}

class RateLimiter {
    private final Map<String, TokenBucket> buckets = new ConcurrentHashMap<>();
    private final LongSupplier clock;
    RateLimiter(LongSupplier clock) { this.clock = clock; }
    boolean allow(String client) {
        return buckets.computeIfAbsent(client, k -> new TokenBucket(3, 2, clock)).tryAcquire();
    }
}

public class TokenBucketDemo {
    static long now = 0;
    public static void main(String[] args) {
        RateLimiter rl = new RateLimiter(() -> now);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 5; i++) sb.append(rl.allow("ann") ? 'Y' : 'n');
        System.out.println("burst at t=0      : " + sb);
        now = 500_000_000L;                                          // +0.5 s -> 1 token
        System.out.println("t=0.5s            : " + rl.allow("ann") + " " + rl.allow("ann"));
        now = 10_000_000_000L;                                       // +9.5 s -> capped at 3
        sb.setLength(0);
        for (int i = 0; i < 4; i++) sb.append(rl.allow("ann") ? 'Y' : 'n');
        System.out.println("after a long idle : " + sb);
        System.out.println("other client      : " + rl.allow("bob"));
    }
}
```

```text expect id=token-bucket
burst at t=0      : YYYnn
t=0.5s            : true false
after a long idle : YYYn
other client      : true
```

```java solution id=token-bucket
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

class TokenBucket {
    private final double capacity, ratePerSecond;
    private final LongSupplier clock;
    private double tokens;
    private long last;

    TokenBucket(double capacity, double ratePerSecond, LongSupplier clock) {
        this.capacity = capacity; this.ratePerSecond = ratePerSecond; this.clock = clock;
        this.tokens = capacity;                  // start full
        this.last = clock.getAsLong();
    }

    synchronized boolean tryAcquire() {
        long now = clock.getAsLong();
        tokens = Math.min(capacity, tokens + (now - last) * ratePerSecond / 1e9);
        last = now;
        if (tokens >= 1) { tokens -= 1; return true; }
        return false;
    }
}

class RateLimiter {
    private final Map<String, TokenBucket> buckets = new ConcurrentHashMap<>();
    private final LongSupplier clock;
    RateLimiter(LongSupplier clock) { this.clock = clock; }
    boolean allow(String client) {
        return buckets.computeIfAbsent(client, k -> new TokenBucket(3, 2, clock)).tryAcquire();
    }
}

public class TokenBucketDemo {
    static long now = 0;
    public static void main(String[] args) {
        RateLimiter rl = new RateLimiter(() -> now);
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 5; i++) sb.append(rl.allow("ann") ? 'Y' : 'n');
        System.out.println("burst at t=0      : " + sb);
        now = 500_000_000L;                                          // +0.5 s -> 1 token
        System.out.println("t=0.5s            : " + rl.allow("ann") + " " + rl.allow("ann"));
        now = 10_000_000_000L;                                       // +9.5 s -> capped at 3
        sb.setLength(0);
        for (int i = 0; i < 4; i++) sb.append(rl.allow("ann") ? 'Y' : 'n');
        System.out.println("after a long idle : " + sb);
        System.out.println("other client      : " + rl.allow("bob"));
    }
}
```

Trace it by hand: 3 tokens at t=0 give `YYY`, then two rejections. Half a second at 2 tokens/s
earns exactly 1 token, so one `true` and one `false`. A 9.5 s idle would earn 19 tokens, but the
cap keeps 3, so the burst is `YYY` and the fourth call fails. `bob` gets his own full bucket.

## Interview check

- **Why must the odd/even threads re-check the turn in a `while` loop?**
  > `wait()` can return spuriously, and `notifyAll()` wakes every waiter, including a thread whose turn it is not. Only the re-checked condition is reliable. An `if` lets the wrong thread print.
- **Why do two Conditions beat one `notifyAll()` in a bounded buffer?**
  > Producers and consumers wait in separate queues, so a `put` signals exactly one waiting consumer and a `take` exactly one waiting producer. With one monitor you must wake everyone, and most wake up only to wait again (a thundering herd).
- **Why `computeIfAbsent` for per-client buckets instead of `get` then `put`?**
  > `get`-then-`put` is a check-then-act race: two threads can each create a bucket for the same new key, and one client then gets double the allowance. `ConcurrentHashMap.computeIfAbsent` runs the factory at most once per key, atomically.
- **Token bucket vs fixed window vs sliding window?**
  > A fixed window counter is simplest but allows 2x the limit across a window boundary. A sliding log is exact but stores a timestamp per request. A sliding window counter approximates it cheaply. A token bucket allows controlled bursts up to its capacity and is O(1) per key, which is why API gateways and Bucket4j use it.
- **How would you make the limiter work across 10 pods?**
  > Keep the bucket state in a shared store and update it atomically, for example a Redis Lua script that refills and decrements in one step, keyed by client. Local buckets per pod give a limit 10 times too high unless you divide the rate by the pod count.
