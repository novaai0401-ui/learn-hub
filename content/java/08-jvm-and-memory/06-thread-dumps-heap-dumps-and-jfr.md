---
title: Thread dumps, heap dumps and JFR
description: Diagnosing hangs, contention, leaks and CPU hot spots with jstack, jcmd, heap dumps, JFR, and recognising false sharing.
minutes: 14
objectives:
  - Take and read a thread dump, distinguishing RUNNABLE, BLOCKED, WAITING and TIMED_WAITING
  - Find a deadlock and lock contention from dump output or ThreadMXBean
  - Capture and analyse a heap dump (dominators, retained size, GC roots)
  - Use JFR for low-overhead production profiling and explain false sharing
---

## Explain it like I'm 10

When a running program is stuck, slow or eating memory, you need ways to look inside. A thread dump is a snapshot of what every thread is doing. A heap dump is a snapshot of every object in memory. JFR is a light recorder that keeps notes while the program runs.

A thread dump is freezing a playground for a second and noting what every kid is doing: playing, queuing for the slide, or on a bench. If ten kids queue for the slide while one kid sits at the top on the phone, you have found the problem. Take a few snapshots apart; kids stuck in the same spot each time matter.

A heap dump is emptying every backpack onto the floor to see what takes the room. JFR is a plane's black box: always recording, cheap enough to leave on.

Example: three threads BLOCKED on lock 0xA, held by "refresher" during a network call. Fix: do not hold the lock during the call.

False sharing is two kids writing on different lines of one small whiteboard, bumping elbows though they never touch each other's lines.

Words to know:
- **Thread dump**: every thread's state and current code.
- **BLOCKED / WAITING**: waiting for a lock / for a signal.
- **Heap dump**: a file with every object in memory.
- **Retained size**: memory freed if an object went away.
- **JFR**: the JVM's built-in low-overhead recorder.
- **False sharing**: threads slowing each other via one cache line.

## The tool belt

| Task | Command |
|---|---|
| List JVMs | `jcmd` (or `jps -l`) |
| Thread dump | `jcmd <pid> Thread.print` / `jstack -l <pid>` / `kill -3 <pid>` (to stdout) |
| Virtual-thread aware dump (JSON) | `jcmd <pid> Thread.dump_to_file -format=json /tmp/t.json` |
| Heap dump | `jcmd <pid> GC.heap_dump /tmp/heap.hprof` (live objects only by default) |
| Class histogram (cheap) | `jcmd <pid> GC.class_histogram` |
| Start JFR | `jcmd <pid> JFR.start duration=60s filename=/tmp/rec.jfr` or `-XX:StartFlightRecording` |
| VM flags / info | `jcmd <pid> VM.flags`, `VM.system_properties`, `VM.native_memory summary` (with `-XX:NativeMemoryTracking=summary`) |

In Kubernetes: `kubectl exec <pod> -- jcmd 1 Thread.print`, and copy dumps out with `kubectl cp`.

## Reading a thread dump

```text
"http-nio-8080-exec-7" #41 daemon prio=5 os_prio=0 tid=0x00007f... nid=0x2c03 waiting for monitor entry
   java.lang.Thread.State: BLOCKED (on object monitor)
        at com.acme.PriceCache.refresh(PriceCache.java:58)
        - waiting to lock <0x00000006c1a2b3c8> (a java.util.HashMap)
        at com.acme.PriceController.get(PriceController.java:31)

"price-refresher" #23 prio=5 os_prio=0 tid=0x00007f... nid=0x2bf1 runnable
   java.lang.Thread.State: RUNNABLE
        at java.net.SocketInputStream.socketRead0(Native Method)
        at com.acme.PriceClient.fetch(PriceClient.java:77)
        at com.acme.PriceCache.refresh(PriceCache.java:61)
        - locked <0x00000006c1a2b3c8> (a java.util.HashMap)

"pool-1-thread-3" #30 prio=5 waiting on condition
   java.lang.Thread.State: WAITING (parking)
        at jdk.internal.misc.Unsafe.park(Native Method)
        - parking to wait for <0x00000006c0f1e2a0> (a java.util.concurrent.locks.AbstractQueuedSynchronizer$ConditionObject)
        at java.util.concurrent.LinkedBlockingQueue.take(LinkedBlockingQueue.java:435)
```

Diagnosis: exec-7 (and probably dozens like it) is BLOCKED on monitor `0x...b3c8`, which
`price-refresher` holds **while doing network I/O**. That is lock contention; fix by not holding the
lock across I/O. `pool-1-thread-3` parked in `LinkedBlockingQueue.take` is just an idle worker.

| State | Means | Usually |
|---|---|---|
| RUNNABLE | on CPU or in native I/O | hot loop if the same frame repeats across dumps |
| BLOCKED | waiting to enter `synchronized` | contention; look for who `locked` that address |
| WAITING (parking / on object monitor) | `park`, `wait()`, `join()` without timeout | idle pool threads, or a lost signal |
| TIMED_WAITING | `sleep`, `wait(ms)`, `poll(timeout)` | normal back-off |

**Technique:** take 3 dumps 5-10 s apart. Threads stuck in the same frame are the problem; a
deadlock is printed at the end as `Found one Java-level deadlock:` with the cycle. For high CPU, map
`top -H -p <pid>` thread ids to `nid=0x...` (hex) in the dump.

The same data is available in-process via `ThreadMXBean`, which is what health checks use:

```java run
import java.lang.management.*;
import java.util.*;
import java.util.concurrent.*;

public class DeadlockDetect {
    public static void main(String[] args) throws Exception {
        Object a = new Object(), b = new Object();
        CountDownLatch bothHoldFirst = new CountDownLatch(2);
        Runnable ab = () -> { synchronized (a) { bothHoldFirst.countDown(); await(bothHoldFirst); synchronized (b) { } } };
        Runnable ba = () -> { synchronized (b) { bothHoldFirst.countDown(); await(bothHoldFirst); synchronized (a) { } } };
        Thread t1 = new Thread(ab, "worker-ab"), t2 = new Thread(ba, "worker-ba");
        t1.setDaemon(true); t2.setDaemon(true);                // let the JVM exit despite the deadlock
        t1.start(); t2.start();

        ThreadMXBean mx = ManagementFactory.getThreadMXBean();
        long[] ids = null;
        for (int i = 0; i < 100 && ids == null; i++) { Thread.sleep(20); ids = mx.findDeadlockedThreads(); }

        List<String> lines = new ArrayList<>();
        for (ThreadInfo info : mx.getThreadInfo(ids)) {
            lines.add(info.getThreadName() + " " + info.getThreadState()
                + " waiting for lock owned by " + info.getLockOwnerName());
        }
        Collections.sort(lines);
        System.out.println("deadlocked threads: " + ids.length);
        lines.forEach(System.out::println);
    }

    static void await(CountDownLatch l) {
        try { l.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
    }
}
```

## Heap dumps

Open an `.hprof` in Eclipse MAT, VisualVM or IntelliJ:

- **Dominator tree / retained size**: the memory freed if that object died. A single
  `ConcurrentHashMap` retaining 70 % of the heap is your leak.
- **Path to GC roots** (excluding weak/soft refs): who keeps it alive (static field, ThreadLocal on
  a pool thread, listener list, classloader).
- **Histogram diff** between two dumps taken minutes apart shows what keeps growing.

```text
 num     #instances         #bytes  class name (module)
-------------------------------------------------------
   1:       4812345      385000000  [B (java.base)
   2:       4810002      115440048  java.lang.String (java.base)
   3:        120001       96000800  com.acme.SessionData
   4:        120001        2880024  java.util.concurrent.ConcurrentHashMap$Node
```

Heap dumps pause the JVM and can be as large as the heap, and they contain **user data** (tokens,
PII); treat them as sensitive. Prefer `-XX:+HeapDumpOnOutOfMemoryError` so you get one at the moment
of failure.

## Java Flight Recorder

JFR is built into the JVM, with ~1-2 % overhead in the default profile, so it can run in
production. It records CPU samples, allocation by stack, GC pauses, lock contention
(`jdk.JavaMonitorEnter`), thread parks, I/O, exceptions and virtual-thread pinning
(`jdk.VirtualThreadPinned`). Analyse in JDK Mission Control, or on the CLI:

```text
$ jfr print --events jdk.JavaMonitorEnter rec.jfr | head
jdk.JavaMonitorEnter {
  startTime = 10:42:01.112
  duration = 812 ms
  monitorClass = java.util.HashMap (classLoader = bootstrap)
  previousOwner = "price-refresher" (javaThreadId = 23)
  eventThread = "http-nio-8080-exec-7" (javaThreadId = 41)
  stackTrace = [ com.acme.PriceCache.refresh(PriceCache.java:58) ... ]
}
$ jfr summary rec.jfr
```

## False sharing

CPUs move memory in **cache lines** (typically 64 bytes). Two hot fields written by different
threads that sit on the same line make the line ping-pong between cores, so "independent" counters
scale badly. Fixes: pad fields apart, use `@jdk.internal.vm.annotation.Contended` (JDK-internal;
needs `-XX:-RestrictContended` for application classes), or use `LongAdder`, whose cells are already
`@Contended`. It does not show up in thread dumps, only in throughput and hardware counters
(`perf c2c`), so benchmark with JMH rather than timing in `main`.

```java
class Counters {
    volatile long a;
    long p1, p2, p3, p4, p5, p6, p7;   // padding (JIT may reorder fields; @Contended is reliable)
    volatile long b;
}
```

```java exercise id=dump-triage
import java.util.*;

record Frame(String thread, String state, String waitingOn, String holds) {}

public class DumpTriage {
    public static void main(String[] args) {
        List<Frame> dump = List.of(
            new Frame("exec-1", "BLOCKED", "0xA", null),
            new Frame("exec-2", "BLOCKED", "0xA", null),
            new Frame("exec-3", "BLOCKED", "0xA", null),
            new Frame("refresher", "RUNNABLE", null, "0xA"),
            new Frame("t-ab", "BLOCKED", "0xC", "0xB"),
            new Frame("t-ba", "BLOCKED", "0xB", "0xC"),
            new Frame("pool-1", "WAITING", null, null));

        Map<String, String> owner = new HashMap<>();
        for (Frame f : dump) if (f.holds() != null) owner.put(f.holds(), f.thread());

        // TODO 1: for each lock address with BLOCKED waiters, print
        //         "<lock> held by <owner>, blocked waiters=<n>" sorted by lock address
        // TODO 2: detect 2-thread deadlocks: X waits on a lock owned by Y, and Y waits on a lock owned by X.
        //         Print "deadlock: <a> <-> <b>" once, with names in alphabetical order.
    }
}
```

```text expect id=dump-triage
0xA held by refresher, blocked waiters=3
0xB held by t-ab, blocked waiters=1
0xC held by t-ba, blocked waiters=1
deadlock: t-ab <-> t-ba
```

```java solution id=dump-triage
import java.util.*;

record Frame(String thread, String state, String waitingOn, String holds) {}

public class DumpTriage {
    public static void main(String[] args) {
        List<Frame> dump = List.of(
            new Frame("exec-1", "BLOCKED", "0xA", null),
            new Frame("exec-2", "BLOCKED", "0xA", null),
            new Frame("exec-3", "BLOCKED", "0xA", null),
            new Frame("refresher", "RUNNABLE", null, "0xA"),
            new Frame("t-ab", "BLOCKED", "0xC", "0xB"),
            new Frame("t-ba", "BLOCKED", "0xB", "0xC"),
            new Frame("pool-1", "WAITING", null, null));

        Map<String, String> owner = new HashMap<>();
        for (Frame f : dump) if (f.holds() != null) owner.put(f.holds(), f.thread());

        Map<String, Integer> waiters = new TreeMap<>();
        for (Frame f : dump) {
            if (f.state().equals("BLOCKED")) waiters.merge(f.waitingOn(), 1, Integer::sum);
        }
        waiters.forEach((lock, n) ->
            System.out.println(lock + " held by " + owner.get(lock) + ", blocked waiters=" + n));

        Map<String, String> waitsFor = new HashMap<>();
        for (Frame f : dump) {
            if (f.waitingOn() != null && owner.containsKey(f.waitingOn())) waitsFor.put(f.thread(), owner.get(f.waitingOn()));
        }
        Set<String> reported = new TreeSet<>();
        for (var e : waitsFor.entrySet()) {
            String x = e.getKey(), y = e.getValue();
            if (x.equals(waitsFor.get(y))) {
                String a = x.compareTo(y) < 0 ? x : y, b = a.equals(x) ? y : x;
                reported.add("deadlock: " + a + " <-> " + b);
            }
        }
        reported.forEach(System.out::println);
    }
}
```

## Interview check

- **A service is hanging. What do you do first?**
  > Take three thread dumps a few seconds apart (`jcmd <pid> Thread.print`), look for threads stuck in the same frame, BLOCKED threads and who holds their monitor, and the deadlock report at the end.
- **BLOCKED vs WAITING?**
  > BLOCKED means waiting to acquire a `synchronized` monitor. WAITING means the thread voluntarily parked via `wait`, `join` or `LockSupport.park` (including `ReentrantLock` and queues) until signalled.
- **How do you find a memory leak?**
  > Confirm with GC logs that old-gen after full GC keeps rising, take heap dumps (or two histograms) over time, then in MAT check the dominator tree and the path to GC roots of the biggest retainers.
- **Why is JFR suitable for production while a profiler often is not?**
  > It is built into the JVM, uses sampling and pre-allocated thread-local buffers with about 1-2 % overhead, and needs no agent attach or bytecode instrumentation.
- **What is false sharing and how do you fix it?**
  > Independent variables on the same cache line written by different cores invalidate each other's caches. Pad them apart, use `@Contended`, or use striped structures such as `LongAdder`.
