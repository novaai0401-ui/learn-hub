---
title: Class loading, JIT and memory leaks
description: Loading, linking and initialization, the class loader delegation model, static init order, interpreter vs C1/C2 JIT, and the common sources of Java memory leaks.
minutes: 14
objectives:
  - Describe the class loading phases and parent delegation
  - Predict when a class is initialized
  - Explain tiered JIT compilation and recognise common leak patterns
---

## Explain it like I'm 10

Before a class is used, the JVM must find it, check it and set it up: class loading. While the program runs, the JIT compiler turns busy code into fast machine code. And even with a garbage collector, memory can leak if you keep holding things you no longer need.

Class loading is a librarian who first asks the head library "do you have this book?" before looking herself, so nobody can sneak in a fake copy of an important book. A class is set up the first time it is really used, and only once.

The JIT is a musician who reads a new song slowly from the sheet, then after many plays performs it from memory, fast. If the song suddenly changes, back to the sheet: deoptimisation.

A Java memory leak is a hallway of coats left on hooks "just in case". The cleaner only removes coats nobody holds, and these are all still on hooks.

Example: 1,000 listeners registered and never removed stay in memory forever.

Words to know:
- **Class loader**: finds and loads class files.
- **Parent delegation**: asking the parent loader first.
- **Static initialization**: a class's static setup, run once on first use.
- **JIT compiler**: turns hot bytecode into machine code at runtime.
- **Memory leak**: objects still reachable but no longer needed.
- **Heap dump**: a snapshot of every object, for finding leaks.

## Loading, linking, initialization

1. **Loading**: a class loader finds the bytes and creates the `Class` object.
2. **Linking**: *verify* bytecode, *prepare* (static fields get default values), *resolve* symbolic references (often lazily).
3. **Initialization**: run static initializers and static field assignments **in textual order**,
   once, thread-safely, on **first active use**: `new`, a static method call, a non-constant static
   field access, reflection, or initialising a subclass. Compile-time constants (`static final int X = 3`)
   are inlined and do *not* trigger initialization.

**Delegation**: a loader asks its **parent first** (Bootstrap → Platform → Application/System),
so `java.lang.String` can't be spoofed. A class's identity is *(name, defining loader)*: the same
class loaded by two loaders gives two distinct types (`ClassCastException: Foo cannot be cast to
Foo` in app servers). Frameworks like Tomcat use child-first loaders per web app.

```java run
class Parent {
    static { System.out.println("Parent static init"); }
    static final int CONSTANT = 42;                    // compile-time constant: inlined
    static int counter = initCounter();
    static int initCounter() { System.out.println("Parent.counter assigned"); return 1; }
}

class Child extends Parent {
    static { System.out.println("Child static init"); }
    static void hello() { System.out.println("Child.hello"); }
}

class Holder {
    static { System.out.println("Holder init (lazy holder idiom)"); }
    static final Object INSTANCE = new Object();
}

public class ClassInit {
    public static void main(String[] args) {
        System.out.println("main starts");
        System.out.println("constant " + Parent.CONSTANT);   // no init triggered
        Child[] arr = new Child[3];                            // arrays don't initialise the class
        System.out.println("array made, length " + arr.length);
        Child.hello();                                         // Parent first, then Child
        Child.hello();                                         // only once
        System.out.println(Holder.INSTANCE != null);
        System.out.println(ClassInit.class.getClassLoader() != null);   // app loader
        System.out.println(String.class.getClassLoader());              // bootstrap shows as null
    }
}
```

## JIT compilation

Bytecode starts **interpreted**. Hot methods (by invocation and loop back-edge counters) are
compiled by **C1** (fast compile, light optimisation) and then **C2** (aggressive: inlining,
escape analysis, loop unrolling, lock elision) — *tiered compilation*. C2 makes **speculative**
optimisations from profiling (e.g. "this call site only ever sees `ArrayList`") and
**deoptimises** back to the interpreter when an assumption breaks. Consequences:

* Microbenchmarks without warm-up measure the interpreter: use **JMH**.
* Startup is slow, peak performance is high. GraalVM native-image / CRaC / CDS trade that off.

## Memory leaks in a garbage-collected language

A Java leak = objects that are **still reachable but no longer needed**.

| Pattern | Fix |
|---|---|
| static `Map`/`List` caches that only grow | bounded cache with eviction (Caffeine), `WeakHashMap` for lifecycle-keyed data |
| listeners/callbacks registered, never removed | unregister, or weak listeners |
| `ThreadLocal` in pooled threads (servers) | always `remove()` in `finally` |
| unclosed streams, connections, `ResultSet` | try-with-resources |
| inner (non-static) classes / lambdas holding the outer instance | static nested classes |
| mutable keys in `HashMap`/`HashSet` | immutable keys |
| class loader leaks on redeploy (thread or static holding a class from the app loader) | stop threads, deregister drivers |

Diagnose: watch old-gen occupancy after full GCs climb, take a heap dump
(`jcmd <pid> GC.heap_dump`, `-XX:+HeapDumpOnOutOfMemoryError`), open in Eclipse MAT / VisualVM,
look at **dominator tree** and paths to GC roots.

```java run
import java.util.*;

class EventBus {
    private final List<Runnable> listeners = new ArrayList<>();
    void register(Runnable r) { listeners.add(r); }
    void unregister(Runnable r) { listeners.remove(r); }
    int size() { return listeners.size(); }
}

public class LeakDemo {
    private static final ThreadLocal<StringBuilder> BUFFER = ThreadLocal.withInitial(StringBuilder::new);

    static String handleRequest(String body) {
        try {
            StringBuilder sb = BUFFER.get();
            sb.setLength(0);
            return sb.append("handled ").append(body).toString();
        } finally {
            BUFFER.remove();                       // pooled threads would otherwise keep it forever
        }
    }

    public static void main(String[] args) {
        EventBus bus = new EventBus();
        for (int i = 0; i < 1000; i++) {
            Runnable screen = () -> { };
            bus.register(screen);                  // "screen" closed but never unregistered
        }
        System.out.println("leaked listeners: " + bus.size());

        Runnable r = () -> { };
        bus.register(r);
        bus.unregister(r);
        System.out.println("register + unregister leaves it at: " + bus.size());
        System.out.println(handleRequest("req-1"));
    }
}
```

## Exercise: initialization order

Predict and then fix the `expected` list so it matches the actual order of printed events.

```java exercise id=init-order
import java.util.*;

class Log { static final List<String> EVENTS = new ArrayList<>(); }

class Base {
    static { Log.EVENTS.add("Base static"); }
    { Log.EVENTS.add("Base instance block"); }
    Base() { Log.EVENTS.add("Base constructor"); }
}

class Derived extends Base {
    static { Log.EVENTS.add("Derived static"); }
    { Log.EVENTS.add("Derived instance block"); }
    Derived() { Log.EVENTS.add("Derived constructor"); }
}

public class InitOrder {
    public static void main(String[] args) {
        new Derived();
        new Derived();
        List<String> expected = List.of("TODO");   // TODO: list all 10 events in order
        System.out.println(expected.equals(Log.EVENTS) ? "correct" : "actual: " + Log.EVENTS.size() + " events");
    }
}
```

```text expect id=init-order
correct
```

```java solution id=init-order
import java.util.*;

class Log { static final List<String> EVENTS = new ArrayList<>(); }

class Base {
    static { Log.EVENTS.add("Base static"); }
    { Log.EVENTS.add("Base instance block"); }
    Base() { Log.EVENTS.add("Base constructor"); }
}

class Derived extends Base {
    static { Log.EVENTS.add("Derived static"); }
    { Log.EVENTS.add("Derived instance block"); }
    Derived() { Log.EVENTS.add("Derived constructor"); }
}

public class InitOrder {
    public static void main(String[] args) {
        new Derived();
        new Derived();
        List<String> expected = List.of(
            "Base static", "Derived static",
            "Base instance block", "Base constructor", "Derived instance block", "Derived constructor",
            "Base instance block", "Base constructor", "Derived instance block", "Derived constructor");
        System.out.println(expected.equals(Log.EVENTS) ? "correct" : "actual: " + Log.EVENTS.size() + " events");
    }
}
```

## Interview check

- **What is the parent delegation model?**
  > A class loader first delegates loading to its parent, up to the bootstrap loader, and only loads itself if the parent can't. It prevents core classes from being replaced and avoids duplicate loading.
- **When is a class initialized?**
  > On first active use: instantiation, static method call, assignment or read of a non-constant static field, reflection, or when a subclass is initialized. Not for compile-time constants or array creation.
- **Explain the JIT and tiered compilation.**
  > The JVM interprets bytecode, profiles it, and compiles hot methods: first with C1 for quick native code, then with C2 using profile-driven speculative optimisations like inlining and escape analysis, deoptimising if assumptions fail.
- **How can a garbage-collected language leak memory?**
  > Objects stay reachable but unused: growing static caches, unremoved listeners, ThreadLocals in thread pools, unclosed resources, inner classes holding outer instances, and class loader leaks.
- **How do you investigate a suspected leak in production?**
  > Confirm with GC logs/metrics (old gen not dropping after full GC), capture a heap dump, analyse the dominator tree and retained sizes in MAT, then follow the path to GC roots to find who holds the objects.
