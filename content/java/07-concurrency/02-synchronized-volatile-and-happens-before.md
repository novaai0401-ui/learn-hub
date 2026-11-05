---
title: synchronized, volatile and happens-before
description: Race conditions, intrinsic locks, visibility vs atomicity, the Java Memory Model's happens-before rules, and double-checked locking.
minutes: 14
objectives:
  - Explain race conditions and fix them with synchronized
  - Distinguish visibility (volatile) from atomicity (locks, atomics)
  - List the main happens-before rules
---

## Explain it like I'm 10

When two threads change the same data at once, they can lose each other's work. Java has tools so only one thread changes something at a time, and so changes made by one thread are really seen by others.

Two kids add marbles to a jar and keep a tally on a whiteboard. Each reads the number, adds one in their head, and writes it back. If both read "10" together, both write "11", and a marble goes uncounted: a race condition. The fix is one marker pen; only the kid holding it may update the board (synchronized).

Second problem: a kid might trust a number they memorised earlier instead of looking again. "volatile" means "always look at the board". It fixes looking, but does not stop two kids writing at once.

Example: two threads each add 1, 100,000 times. With the pen the total is exactly 200,000; without it, usually less.

"Happens-before" is Java's rulebook for when one thread is guaranteed to see another's writes, such as after a lock is handed over or a thread is joined.

Words to know:
- **Race condition**: a bug caused by unlucky timing between threads.
- **synchronized**: lets one thread at a time into a block.
- **Lock (monitor)**: the "pen" a thread must hold to enter.
- **volatile**: makes every read see the latest write.
- **Visibility**: whether one thread sees another's changes.
- **Happens-before**: rules guaranteeing visibility and ordering.

## Race conditions

`count++` is three steps: read, add, write. Two threads interleaving those steps lose updates.
`synchronized` gives **mutual exclusion** (one thread at a time per monitor) **and visibility**
(changes made before releasing a lock are seen by the next thread acquiring it).

```java run
import java.util.concurrent.atomic.AtomicInteger;

class Counter {
    private int unsafe;
    private int safe;
    private final AtomicInteger atomic = new AtomicInteger();
    private final Object lock = new Object();

    void incUnsafe() { unsafe++; }
    void incSafe() { synchronized (lock) { safe++; } }       // or a synchronized method
    void incAtomic() { atomic.incrementAndGet(); }           // lock-free CAS

    int unsafe() { return unsafe; }
    int safe() { synchronized (lock) { return safe; } }      // reads need the lock too
    int atomic() { return atomic.get(); }
}

public class RaceDemo {
    public static void main(String[] args) throws InterruptedException {
        Counter c = new Counter();
        Runnable work = () -> {
            for (int i = 0; i < 100_000; i++) { c.incUnsafe(); c.incSafe(); c.incAtomic(); }
        };
        Thread t1 = new Thread(work), t2 = new Thread(work);
        t1.start(); t2.start();
        t1.join(); t2.join();
        System.out.println("synchronized: " + c.safe());
        System.out.println("atomic:       " + c.atomic());
        System.out.println("unsafe <= 200000: " + (c.unsafe() <= 200_000));   // usually LESS: lost updates
    }
}
```

`synchronized` facts interviewers probe:

* An instance `synchronized` method locks `this`; a `static synchronized` method locks the
  `Class` object. They do **not** exclude each other.
* Intrinsic locks are **reentrant**: a thread holding the lock can enter it again.
* Lock on a private final object, not on `this` (outsiders can lock it too), never on a
  `String` literal or boxed `Integer` (shared, interned instances).

## Visibility and volatile

Without synchronization a thread may **never** see another thread's write: values can sit in
registers/caches and the JIT may hoist a read out of a loop. `volatile` guarantees every read
sees the latest write and forbids reordering around it, but it does **not** make `x++` atomic.

```java run
public class VolatileFlag {
    private static volatile boolean running = true;   // drop volatile and the loop may spin forever

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            long spins = 0;
            while (running) spins++;
            System.out.println("worker saw the stop flag");
        });
        worker.start();
        Thread.sleep(50);
        running = false;
        worker.join();
        System.out.println("done");
    }
}
```

| | volatile | synchronized / Lock | Atomic* |
|---|---|---|---|
| Visibility | yes | yes | yes |
| Atomic compound ops | no | yes | yes (single variable) |
| Blocking | no | yes | no (CAS retry) |
| Typical use | flags, published immutable refs | invariants over several fields | counters, sequence numbers |

## Happens-before (JMM)

If action A *happens-before* B, B sees A's effects. Main rules:

1. **Program order** within one thread.
2. **Monitor lock**: unlock of M happens-before every later lock of M.
3. **volatile**: a write happens-before every later read of that variable.
4. **Thread start**: `t.start()` happens-before anything in `t`.
5. **Thread join**: everything in `t` happens-before `t.join()` returns.
6. **Transitivity**, plus `final` field semantics: a properly constructed object's final fields are
   visible to all threads without synchronization.
7. Concurrency utilities: putting into a `BlockingQueue`, `Future.get`, `CountDownLatch.countDown`
   → `await`, executor `submit` → task start.

### Double-checked locking needs volatile

```java
class Lazy {
    private static volatile Lazy instance;            // volatile is REQUIRED
    static Lazy get() {
        Lazy r = instance;
        if (r == null) {
            synchronized (Lazy.class) {
                r = instance;
                if (r == null) instance = r = new Lazy();
            }
        }
        return r;
    }
}
```

Without `volatile`, the write of the reference may be reordered before the constructor's writes,
so another thread can see a non-null but **half-constructed** object.

## Exercise: thread-safe bank account

Two threads each deposit 1 a total of 50,000 times while a third withdraws 1 a total of 20,000 times.
Make `deposit`, `withdraw` and `balance` thread-safe so the final balance is always correct.

```java exercise id=sync-account
class Account {
    private long balance;
    void deposit(long amt) { balance += amt; }          // TODO: make thread-safe
    void withdraw(long amt) { balance -= amt; }         // TODO
    long balance() { return balance; }                  // TODO
}

public class SyncAccount {
    public static void main(String[] args) throws InterruptedException {
        Account acc = new Account();
        Thread d1 = new Thread(() -> { for (int i = 0; i < 50_000; i++) acc.deposit(1); });
        Thread d2 = new Thread(() -> { for (int i = 0; i < 50_000; i++) acc.deposit(1); });
        Thread w = new Thread(() -> { for (int i = 0; i < 20_000; i++) acc.withdraw(1); });
        d1.start(); d2.start(); w.start();
        d1.join(); d2.join(); w.join();
        System.out.println(acc.balance());
    }
}
```

```text expect id=sync-account
80000
```

```java solution id=sync-account
class Account {
    private long balance;
    synchronized void deposit(long amt) { balance += amt; }
    synchronized void withdraw(long amt) { balance -= amt; }
    synchronized long balance() { return balance; }
}

public class SyncAccount {
    public static void main(String[] args) throws InterruptedException {
        Account acc = new Account();
        Thread d1 = new Thread(() -> { for (int i = 0; i < 50_000; i++) acc.deposit(1); });
        Thread d2 = new Thread(() -> { for (int i = 0; i < 50_000; i++) acc.deposit(1); });
        Thread w = new Thread(() -> { for (int i = 0; i < 20_000; i++) acc.withdraw(1); });
        d1.start(); d2.start(); w.start();
        d1.join(); d2.join(); w.join();
        System.out.println(acc.balance());
    }
}
```

## Interview check

- **What does `volatile` guarantee, and what doesn't it?**
  > Visibility (reads see the latest write) and ordering (no reordering across the volatile access, it creates a happens-before edge). It does not make compound actions like `count++` or check-then-act atomic.
- **Explain happens-before.**
  > The JMM's partial order guaranteeing that memory effects of one action are visible to another. Created by program order, unlock→lock on the same monitor, volatile write→read, `start`, `join`, and concurrency utilities; it is transitive.
- **Why does double-checked locking need `volatile`?**
  > Object construction and reference publication can be reordered, so without volatile another thread may observe a non-null reference to a partially initialised object.
- **Static vs instance `synchronized` methods?**
  > Instance methods lock `this`, static methods lock the `Class` object: two different monitors, so they can run concurrently.
- **Is `synchronized` reentrant?**
  > Yes. The owning thread can re-acquire it; the JVM counts holds and releases at zero. Without reentrancy a synchronized method calling another on the same object would self-deadlock.
