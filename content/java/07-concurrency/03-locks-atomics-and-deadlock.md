---
title: Locks, atomics and deadlock
description: ReentrantLock, tryLock, ReadWriteLock, Condition, CAS and atomics, LongAdder, and how deadlocks form and are prevented.
minutes: 14
objectives:
  - Choose between synchronized, ReentrantLock and ReadWriteLock
  - Explain compare-and-set and when atomics beat locks
  - State the four deadlock conditions and break one of them
---

## Explain it like I'm 10

Beyond the basic lock, Java has fancier locks, atomic variables that update safely without locking, and a famous trap called deadlock.

Fancy locks: you can try to grab one and give up after a while. A read-write lock is like a library reading room: many people may read at once, but someone rearranging the shelves needs the room alone.

Atomic variables use compare-and-set: "change the score from 5 to 6, but only if it is still 5". If someone changed it first, look again and retry. Nobody waits in a queue.

Deadlock: two kids each need the scissors and the glue. Kid 1 grabs the scissors and waits for the glue; kid 2 grabs the glue and waits for the scissors. Both wait forever. The fix is a class rule: everyone picks up the scissors first, then the glue, so nobody can wait in a circle.

Example: when moving money between accounts 1 and 2, always lock account 1 first, whichever way the money goes.

Words to know:
- **ReentrantLock**: a lock object with extras like tryLock and timeouts.
- **ReadWriteLock**: many readers at once, or one writer alone.
- **CAS (compare-and-set)**: update only if the value is still what you expected.
- **Atomic variable**: a variable updated safely with CAS, like AtomicInteger.
- **LongAdder**: a counter that spreads updates so threads rarely collide.
- **Deadlock**: threads waiting on each other forever.

## java.util.concurrent.locks

`ReentrantLock` does what `synchronized` does plus: **tryLock** (with timeout), **interruptible**
acquisition, optional **fairness**, and multiple **Condition** queues. The price: you must
`unlock()` in `finally`.

```java run
import java.util.*;
import java.util.concurrent.locks.*;

class Inventory {
    private final Map<String, Integer> stock = new TreeMap<>();
    private final ReadWriteLock rw = new ReentrantReadWriteLock();   // many readers OR one writer

    void add(String item, int n) {
        rw.writeLock().lock();
        try { stock.merge(item, n, Integer::sum); }
        finally { rw.writeLock().unlock(); }
    }

    int get(String item) {
        rw.readLock().lock();
        try { return stock.getOrDefault(item, 0); }
        finally { rw.readLock().unlock(); }
    }
}

public class LocksDemo {
    public static void main(String[] args) throws InterruptedException {
        ReentrantLock lock = new ReentrantLock();
        lock.lock();
        try {
            lock.lock();                                      // reentrant
            System.out.println("hold count " + lock.getHoldCount());
            lock.unlock();
        } finally {
            lock.unlock();
        }

        lock.lock();                                          // main holds it
        Thread other = new Thread(() -> {
            try {
                boolean got = lock.tryLock(50, java.util.concurrent.TimeUnit.MILLISECONDS);
                System.out.println("other thread got lock? " + got);
            } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        });
        other.start();
        other.join();
        lock.unlock();

        Inventory inv = new Inventory();
        Thread a = new Thread(() -> { for (int i = 0; i < 1000; i++) inv.add("bolt", 1); });
        Thread b = new Thread(() -> { for (int i = 0; i < 1000; i++) inv.add("bolt", 2); });
        a.start(); b.start(); a.join(); b.join();
        System.out.println("bolts " + inv.get("bolt"));
    }
}
```

## Atomics and CAS

`AtomicInteger`, `AtomicLong`, `AtomicReference` use the CPU's **compare-and-set**: "set to *new*
only if the current value is still *expected*", retried in a loop on failure. No blocking, no
deadlock, but heavy contention means many retries; **`LongAdder`** spreads updates over cells and
sums on read, so it scales better for hot counters. The **ABA problem** (value changes A→B→A
between read and CAS) is solved with `AtomicStampedReference`.

```java run
import java.util.concurrent.atomic.*;

public class CasDemo {
    public static void main(String[] args) throws InterruptedException {
        AtomicInteger ai = new AtomicInteger(5);
        System.out.println(ai.compareAndSet(5, 6) + " " + ai.get());   // true 6
        System.out.println(ai.compareAndSet(5, 7) + " " + ai.get());   // false 6
        System.out.println(ai.updateAndGet(x -> x * 10));
        System.out.println(ai.accumulateAndGet(3, Math::max));

        // A CAS loop by hand: the shape every atomic update uses
        AtomicReference<String> ref = new AtomicReference<>("a");
        String prev, next;
        do {
            prev = ref.get();
            next = prev + "b";
        } while (!ref.compareAndSet(prev, next));
        System.out.println(ref.get());

        LongAdder hits = new LongAdder();
        Thread[] ts = new Thread[4];
        for (int i = 0; i < 4; i++) { ts[i] = new Thread(() -> { for (int j = 0; j < 25_000; j++) hits.increment(); }); ts[i].start(); }
        for (Thread t : ts) t.join();
        System.out.println("LongAdder " + hits.sum());
    }
}
```

## Deadlock

Four **Coffman conditions** must all hold: mutual exclusion, hold-and-wait, no preemption,
circular wait. The classic: thread 1 locks A then wants B, thread 2 locks B then wants A.

```java run
import java.lang.management.*;
import java.util.concurrent.CountDownLatch;

public class DeadlockDemo {
    public static void main(String[] args) throws Exception {
        Object a = new Object(), b = new Object();
        CountDownLatch bothHoldFirst = new CountDownLatch(2);

        Thread t1 = new Thread(() -> {
            synchronized (a) {
                bothHoldFirst.countDown();
                awaitQuietly(bothHoldFirst);
                synchronized (b) { System.out.println("never printed"); }
            }
        });
        Thread t2 = new Thread(() -> {
            synchronized (b) {
                bothHoldFirst.countDown();
                awaitQuietly(bothHoldFirst);
                synchronized (a) { System.out.println("never printed"); }
            }
        });
        t1.setDaemon(true); t2.setDaemon(true);   // so the JVM can still exit
        t1.start(); t2.start();

        ThreadMXBean mx = ManagementFactory.getThreadMXBean();
        long[] ids = null;
        for (int i = 0; i < 100 && ids == null; i++) {   // poll until the JVM detects the cycle
            Thread.sleep(20);
            ids = mx.findDeadlockedThreads();
        }
        System.out.println("deadlocked threads: " + (ids == null ? 0 : ids.length));
        System.out.println("fix: always acquire locks in one global order (a then b)");
    }

    static void awaitQuietly(CountDownLatch l) {
        try { l.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
```

Prevention, by condition broken:

* **Circular wait** → global lock ordering (e.g. by account id). The most common fix.
* **Hold and wait / no preemption** → `tryLock(timeout)`, release everything and retry with backoff.
* Keep critical sections small; never call alien code (callbacks, listeners) while holding a lock.
* Diagnose with `jstack <pid>` or a thread dump: it prints "Found one Java-level deadlock".

Related liveness failures: **livelock** (threads keep reacting to each other, no progress) and
**starvation** (a thread never gets the lock; fair locks mitigate).

## Exercise: deadlock-free transfer

`transfer` locks both accounts. As written, two opposite transfers can deadlock. Fix it by always
locking the account with the smaller `id` first.

```java exercise id=ordered-transfer
class Acct {
    final int id;
    long balance;
    Acct(int id, long balance) { this.id = id; this.balance = balance; }
}

public class OrderedTransfer {
    static void transfer(Acct from, Acct to, long amt) {
        // TODO: lock in a consistent order
        synchronized (from) {
            synchronized (to) {
                from.balance -= amt;
                to.balance += amt;
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Acct x = new Acct(1, 1000), y = new Acct(2, 1000);
        Thread t1 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(x, y, 1); });
        Thread t2 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(y, x, 2); });
        t1.start(); t2.start();
        t1.join(); t2.join();
        System.out.println(x.balance + " " + y.balance + " total " + (x.balance + y.balance));
    }
}
```

```text expect id=ordered-transfer
11000 -9000 total 2000
```

```java solution id=ordered-transfer
class Acct {
    final int id;
    long balance;
    Acct(int id, long balance) { this.id = id; this.balance = balance; }
}

public class OrderedTransfer {
    static void transfer(Acct from, Acct to, long amt) {
        Acct first = from.id < to.id ? from : to;
        Acct second = first == from ? to : from;
        synchronized (first) {
            synchronized (second) {
                from.balance -= amt;
                to.balance += amt;
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Acct x = new Acct(1, 1000), y = new Acct(2, 1000);
        Thread t1 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(x, y, 1); });
        Thread t2 = new Thread(() -> { for (int i = 0; i < 10_000; i++) transfer(y, x, 2); });
        t1.start(); t2.start();
        t1.join(); t2.join();
        System.out.println(x.balance + " " + y.balance + " total " + (x.balance + y.balance));
    }
}
```

## Interview check

- **`synchronized` vs `ReentrantLock`?**
  > Both are reentrant mutexes with the same memory semantics. `ReentrantLock` adds `tryLock` with timeout, interruptible locking, fairness and multiple `Condition`s, but requires explicit `unlock` in `finally`. Prefer `synchronized` unless you need those features.
- **What is CAS?**
  > An atomic CPU instruction that writes a new value only if the current value equals an expected one, returning success. Atomics loop on it for lock-free updates.
- **AtomicLong vs LongAdder?**
  > `AtomicLong` is one CAS'd variable; under contention threads keep retrying. `LongAdder` stripes increments across cells, scaling far better for write-heavy counters, at the cost of a slower, non-atomic-snapshot `sum()`.
- **What are the conditions for deadlock and how do you prevent it?**
  > Mutual exclusion, hold-and-wait, no preemption and circular wait. Break circular wait with a global lock order, or hold-and-wait with `tryLock` and back-off. Detect with thread dumps / `ThreadMXBean.findDeadlockedThreads`.
- **When would you use a ReadWriteLock?**
  > Read-mostly data where reads are long enough that letting them run in parallel matters. For tiny critical sections the extra bookkeeping can make it slower than a plain lock; `StampedLock` offers optimistic reads.
