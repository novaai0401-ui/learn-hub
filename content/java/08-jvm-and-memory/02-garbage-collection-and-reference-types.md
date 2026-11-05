---
title: Garbage collection and reference types
description: Reachability, generational GC, the collectors (Serial, Parallel, G1, ZGC, Shenandoah), and strong, soft, weak and phantom references.
minutes: 14
objectives:
  - Explain reachability from GC roots and why cycles are not a problem
  - Describe generational collection and compare G1 and ZGC
  - Pick the right reference type and know what WeakHashMap does
---

## Explain it like I'm 10

In Java you make objects but never throw them away yourself. The garbage collector finds objects nobody can reach any more and frees their memory.

Think of balloons on strings. Some strings are held by people (the roots, such as running methods and static fields). Balloons tied to held balloons count as held too. Any balloon nobody holds, even through a chain, floats away. Two balloons tied only to each other still float away together.

Most objects are used for a moment and forgotten, so the collector checks the "new arrivals" area often and cheaply, and moves long-lived objects to an "old" area checked less often.

There are gentler strings too. A weak string lets go at the next clean-up. A soft string holds on until memory gets tight. A phantom string never lets you hold the balloon; it only tells you after it has gone, so you can tidy up.

Example: an object reachable only through a weak reference is collected; one held by a normal variable is kept.

Words to know:
- **Garbage collector (GC)**: frees unreachable objects.
- **GC root**: a starting point, such as a local variable in a running method.
- **Reachable**: can be found by following references from a root.
- **Young / old generation**: areas for new and long-lived objects.
- **Stop-the-world pause**: a moment the program waits for the GC.
- **Weak / soft / phantom reference**: references that let the GC collect sooner, or report after.

## Reachability

An object is garbage when it is **not reachable from any GC root**: live thread stacks (locals),
static fields, JNI references, and a few JVM internals. Java GCs trace from roots, so reference
**cycles are collected fine**, unlike reference counting.

## Generational hypothesis

Most objects die young. The heap is split into a **young generation** (Eden + two Survivor
spaces) and an **old generation**. Minor GCs copy survivors between spaces cheaply; objects that
survive enough cycles (tenuring threshold) are **promoted** to old. Full/major GCs on old gen are
costlier.

| Collector | Flag | Character |
|---|---|---|
| Serial | `-XX:+UseSerialGC` | single thread, small heaps / containers with 1 CPU |
| Parallel | `-XX:+UseParallelGC` | throughput, multi-threaded stop-the-world |
| **G1** (default since 9) | `-XX:+UseG1GC` | heap in regions, collects garbage-first, pause target `-XX:MaxGCPauseMillis=200` |
| **ZGC** | `-XX:+UseZGC` | concurrent, sub-millisecond pauses, multi-TB heaps; generational mode opt-in in 21, default in 23, non-generational mode removed in 24 |
| Shenandoah | `-XX:+UseShenandoahGC` | concurrent compaction, low pause |

All collectors have some **stop-the-world** phase; low-latency collectors make it tiny by doing
marking and compaction concurrently. `System.gc()` is only a hint.

## Reference types

| Type | Collected when | Use |
|---|---|---|
| Strong (normal) | never while reachable | everything |
| `SoftReference` | memory is low (before OOM) | memory-sensitive caches (prefer a real cache like Caffeine) |
| `WeakReference` | next GC once only weakly reachable | canonicalising maps, `WeakHashMap` keys, listeners |
| `PhantomReference` | after finalisation; `get()` always null | post-mortem cleanup via `ReferenceQueue`; `Cleaner` builds on it |

```java run
import java.lang.ref.*;
import java.util.*;

public class References {
    public static void main(String[] args) throws InterruptedException {
        Object strong = new Object();
        WeakReference<Object> weakToStrong = new WeakReference<>(strong);

        WeakReference<Object> weakOnly = new WeakReference<>(new Object());   // nothing else refers to it

        boolean cleared = false;
        for (int i = 0; i < 50 && !cleared; i++) {    // GC is a hint; retry until it runs
            System.gc();
            Thread.sleep(10);
            cleared = weakOnly.get() == null;
        }
        System.out.println("weak-only object collected: " + cleared);
        System.out.println("strongly held object kept: " + (weakToStrong.get() != null));

        PhantomReference<Object> ph = new PhantomReference<>(new Object(), new ReferenceQueue<>());
        System.out.println("phantom get() is always null: " + (ph.get() == null));

        // WeakHashMap: entries vanish when the KEY is no longer strongly reachable
        Map<Object, String> meta = new WeakHashMap<>();
        Object key = new Object();
        meta.put(key, "metadata");
        key = null;
        boolean emptied = false;
        for (int i = 0; i < 50 && !emptied; i++) {
            System.gc();
            Thread.sleep(10);
            emptied = meta.isEmpty();
        }
        System.out.println("WeakHashMap entry dropped: " + emptied);
        System.out.println(strong != null);           // keep 'strong' reachable until here
    }
}
```

> `finalize()` is deprecated for removal: unpredictable timing, can resurrect objects, slows GC.
> Use try-with-resources for deterministic cleanup and `java.lang.ref.Cleaner` as a safety net.

## Exercise: reachability puzzle

For each scenario decide whether the object marked `X` is **eligible for GC** at the comment
`// check`. Set each boolean accordingly; the program prints the score.

```java exercise id=gc-eligibility
public class GcEligibility {
    public static void main(String[] args) {
        // 1: Node a = new Node(); Node b = new Node(); a.next = b; b.next = a; a = null; b = null; // check (X = a's object)
        boolean cycleEligible = false;        // TODO
        // 2: static List<Object> CACHE; CACHE.add(new Object() /* X */); // check
        boolean staticListEligible = true;    // TODO
        // 3: Object o = new Object() /* X */; WeakReference<Object> w = new WeakReference<>(o); o = null; // check
        boolean weakOnlyEligible = false;     // TODO
        // 4: Thread t running forever holds a local reference to X // check
        boolean liveThreadLocalEligible = true; // TODO

        int score = 0;
        if (cycleEligible) score++;
        if (!staticListEligible) score++;
        if (weakOnlyEligible) score++;
        if (!liveThreadLocalEligible) score++;
        System.out.println("score " + score + "/4");
    }
}
```

```text expect id=gc-eligibility
score 4/4
```

```java solution id=gc-eligibility
public class GcEligibility {
    public static void main(String[] args) {
        boolean cycleEligible = true;            // unreachable cycles are collected
        boolean staticListEligible = false;      // statics are GC roots
        boolean weakOnlyEligible = true;         // weak refs don't keep objects alive
        boolean liveThreadLocalEligible = false; // live stacks are GC roots

        int score = 0;
        if (cycleEligible) score++;
        if (!staticListEligible) score++;
        if (weakOnlyEligible) score++;
        if (!liveThreadLocalEligible) score++;
        System.out.println("score " + score + "/4");
    }
}
```

## Interview check

- **How does the JVM decide an object is garbage?**
  > By tracing from GC roots (thread stacks, statics, JNI handles). Anything not reachable is garbage, including isolated cycles.
- **Describe generational GC.**
  > New objects go to Eden; minor GCs copy live ones into survivor spaces and eventually promote long-lived ones to the old generation. It exploits the fact that most objects die young, so young collections are cheap.
- **G1 vs ZGC?**
  > G1 divides the heap into regions and collects the most garbage-dense first within a pause-time goal, with some stop-the-world evacuation. ZGC does marking, relocation and compaction concurrently using coloured pointers and load barriers, keeping pauses sub-millisecond regardless of heap size at some throughput cost.
- **Soft vs weak references?**
  > Weakly reachable objects are cleared at the next GC; softly reachable ones are kept until the JVM is under memory pressure. Weak suits metadata keyed by an object's lifetime; soft was meant for caches.
- **Does `System.gc()` force a collection?**
  > No, it is a request the JVM may ignore (and `-XX:+DisableExplicitGC` disables it). Never rely on it in production code.
