---
title: Custom class loaders, JIT deoptimization and JMH
description: ClassNotFoundException vs NoClassDefFoundError, delegation and custom loaders, class identity, deoptimization triggers, dead-code elimination and benchmarking with JMH.
minutes: 14
objectives:
  - Distinguish ClassNotFoundException, NoClassDefFoundError and LinkageError/ClassCastException across loaders
  - Write a custom ClassLoader and explain parent-first delegation
  - List deoptimization triggers and why naive microbenchmarks lie
  - Write a correct JMH benchmark shape with Blackhole and state
---

## Explain it like I'm 10

This lesson goes deeper: errors when classes cannot be found or loaded, writing your own class loader, why the JIT sometimes throws away fast code, and measuring speed honestly with JMH.

Class loaders are like two schools that each have a pupil called "Sam": same name, different children. In Java a class is known by its name plus the loader that loaded it, so two loaders can make two different "Greeter" classes that cannot stand in for each other.

The JIT is a cook who notices every customer so far wanted pizza, so starts pre-making pizzas. The moment someone orders soup, the guess fails, the shortcut is dropped, and cooking goes back to normal: deoptimisation.

Timing code with a stopwatch in a plain loop is like timing a runner who has not warmed up, or who skipped the race because nobody checked the finish line. JMH warms up, repeats, and makes sure results are really used.

Example: Greeter loaded twice counts "hello #1, hello #2" in one copy and "hello #1" in the other.

Words to know:
- **ClassNotFoundException**: a class asked for by name was not found.
- **NoClassDefFoundError**: a class known at compile time failed to load or set up.
- **Custom class loader**: your own loader, usually overriding findClass.
- **Deoptimisation**: dropping JIT code when its guesses break.
- **Dead-code elimination**: the JIT removing work whose result is unused.
- **JMH / Blackhole**: Java's benchmark tool / its "use this result" helper.

## Loader errors compared

| Error | When | Typical cause |
|---|---|---|
| `ClassNotFoundException` (checked) | **explicit** loading: `Class.forName`, `loadClass` | wrong name, jar missing, plugin not on path |
| `NoClassDefFoundError` (Error) | class was present at **compile** time but cannot be linked at runtime | missing transitive jar; or `ExceptionInInitializerError` earlier, then every later use gives `NoClassDefFoundError: Could not initialize class X` |
| `ClassCastException: X cannot be cast to X` | same name, **different loaders** | duplicated jar in webapp and server lib, hot reload |
| `LinkageError: loader constraint violation` | two loaders disagree about a type in a signature | conflicting versions of a library |
| `UnsupportedClassVersionError` | class file newer than JVM | compiled with 21, run on 17 |

A class's runtime identity is **(binary name, defining loader)**. Delegation is parent-first:
Bootstrap (java.base) <- Platform <- Application (classpath). Servlet containers and OSGi invert it
(child-first) for webapp isolation, which is where the duplicate-class issues come from.

```java run
import java.io.*;
import java.util.*;

class Plugin {
    static { System.out.println("Plugin <clinit> by " + (Plugin.class.getClassLoader() == ClassLoader.getSystemClassLoader() ? "app loader" : "custom loader")); }
}

class Broken {
    static final int VALUE = Integer.parseInt("not a number");   // fails in <clinit>
}

public class LoaderErrors {
    public static void main(String[] args) throws Exception {
        try {
            Class.forName("com.example.DoesNotExist");
        } catch (ClassNotFoundException e) {
            System.out.println("1) ClassNotFoundException: " + e.getMessage());
        }
        for (int i = 2; i <= 3; i++) {
            try {
                System.out.println(Broken.VALUE);
            } catch (Throwable t) {
                System.out.println(i + ") " + t.getClass().getSimpleName());
            }
        }
        Class.forName("Plugin");                          // initializes
        System.out.println("String loader is bootstrap (null): " + (String.class.getClassLoader() == null));
    }
}
```

The first use fails with `ExceptionInInitializerError`; the class is marked erroneous, so the
second use gives `NoClassDefFoundError` even though the `.class` file is right there.

## A custom class loader

Override **`findClass`**, not `loadClass`, to keep parent delegation. Read bytes from anywhere
(encrypted jar, database, network) and call `defineClass`. The exercise loads the same class twice
through two isolated loaders and shows they are different types.

```java exercise id=isolating-loader
import java.io.*;
import java.nio.file.*;

class Greeter {
    public static int counter = 0;
    public String hello() { counter++; return "hello #" + counter; }
}

class IsolatingLoader extends ClassLoader {
    private final String isolated;
    IsolatingLoader(String isolated) { super(IsolatingLoader.class.getClassLoader()); this.isolated = isolated; }

    @Override
    protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
        // Child-first for one class only, parent-first for everything else (like a servlet container).
        if (!name.equals(isolated)) return super.loadClass(name, resolve);
        synchronized (getClassLoadingLock(name)) {
            Class<?> c = findLoadedClass(name);
            if (c == null) c = findClass(name);
            return c;
        }
    }

    @Override
    protected Class<?> findClass(String name) throws ClassNotFoundException {
        // TODO: read the bytes of name + ".class" via getParent().getResourceAsStream(...)
        //       and return defineClass(name, bytes, 0, bytes.length)
        throw new ClassNotFoundException(name);
    }
}

public class LoaderIsolation {
    static Object create(Class<?> c) throws Exception {
        var ctor = c.getDeclaredConstructor();
        ctor.setAccessible(true);
        return ctor.newInstance();
    }

    public static void main(String[] args) throws Exception {
        Class<?> a = new IsolatingLoader("Greeter").loadClass("Greeter");
        Class<?> b = new IsolatingLoader("Greeter").loadClass("Greeter");
        Object ga = create(a), gb = create(b);
        var helloA = a.getMethod("hello"); helloA.setAccessible(true);   // Greeter is package-private,
        var helloB = b.getMethod("hello"); helloB.setAccessible(true);   // and a different loader = different runtime package
        System.out.println(helloA.invoke(ga));
        System.out.println(helloA.invoke(ga));
        System.out.println(helloB.invoke(gb));         // separate static state
        System.out.println("same name: " + a.getName().equals(b.getName()));
        System.out.println("same class: " + (a == b));
        System.out.println("a instance of app Greeter: " + (ga instanceof Greeter));
    }
}
```

```text expect id=isolating-loader
hello #1
hello #2
hello #1
same name: true
same class: false
a instance of app Greeter: false
```

```java solution id=isolating-loader
import java.io.*;
import java.nio.file.*;

class Greeter {
    public static int counter = 0;
    public String hello() { counter++; return "hello #" + counter; }
}

class IsolatingLoader extends ClassLoader {
    private final String isolated;
    IsolatingLoader(String isolated) { super(IsolatingLoader.class.getClassLoader()); this.isolated = isolated; }

    @Override
    protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
        if (!name.equals(isolated)) return super.loadClass(name, resolve);
        synchronized (getClassLoadingLock(name)) {
            Class<?> c = findLoadedClass(name);
            if (c == null) c = findClass(name);
            return c;
        }
    }

    @Override
    protected Class<?> findClass(String name) throws ClassNotFoundException {
        String path = name.replace('.', '/') + ".class";
        try (InputStream in = getParent().getResourceAsStream(path)) {
            if (in == null) throw new ClassNotFoundException(name);
            byte[] bytes = in.readAllBytes();
            return defineClass(name, bytes, 0, bytes.length);
        } catch (IOException e) {
            throw new ClassNotFoundException(name, e);
        }
    }
}

public class LoaderIsolation {
    static Object create(Class<?> c) throws Exception {
        var ctor = c.getDeclaredConstructor();
        ctor.setAccessible(true);
        return ctor.newInstance();
    }

    public static void main(String[] args) throws Exception {
        Class<?> a = new IsolatingLoader("Greeter").loadClass("Greeter");
        Class<?> b = new IsolatingLoader("Greeter").loadClass("Greeter");
        Object ga = create(a), gb = create(b);
        var helloA = a.getMethod("hello"); helloA.setAccessible(true);   // Greeter is package-private,
        var helloB = b.getMethod("hello"); helloB.setAccessible(true);   // and a different loader = different runtime package
        System.out.println(helloA.invoke(ga));
        System.out.println(helloA.invoke(ga));
        System.out.println(helloB.invoke(gb));
        System.out.println("same name: " + a.getName().equals(b.getName()));
        System.out.println("same class: " + (a == b));
        System.out.println("a instance of app Greeter: " + (ga instanceof Greeter));
    }
}
```

Leak angle: a loader is collectable only when **no** class it defined, no instance, and no
`Class`/`ClassLoader` reference remains (ThreadLocals on pool threads, JDBC drivers registered in
`DriverManager`, shutdown hooks). That is the classic redeploy `OutOfMemoryError: Metaspace`.

## JIT: speculation and deoptimization

C2 compiles on **profile-based assumptions**. When an assumption breaks, the compiled frame is
thrown away ("made not entrant") and execution falls back to the interpreter, to be recompiled later.

Common triggers:

- **Class hierarchy change**: a call was devirtualized/inlined because only one implementation
  was loaded; a second subclass appears (CHA invalidation).
- **Megamorphic call sites**: 3+ receiver types seen at one call site stop inlining.
- **Uncommon trap**: a branch never taken during profiling (e.g. `null` or an exception path) is
  finally taken.
- **Type-profile pollution**: a shared utility called with many types in warm-up.
- Very large methods (> `-XX:HugeMethodLimit`, 8000 bytecodes) are not compiled at all.

Observe with `-XX:+UnlockDiagnosticVMOptions -XX:+PrintCompilation` (`made not entrant` lines) or
JFR `jdk.Deoptimization` events.

```text
    312  45  3   com.acme.Shape::area (8 bytes)
    498  61  4   com.acme.Shape::area (8 bytes)
    501  45  3   com.acme.Shape::area (8 bytes)   made not entrant
   1203  61  4   com.acme.Shape::area (8 bytes)   made not entrant    <- second subclass loaded
```

## Why microbenchmarks lie, and JMH

A `System.nanoTime()` loop in `main` measures: interpreter + C1 + C2 mixed together (no warm-up),
**dead-code elimination** (result unused, the JIT deletes the work), **constant folding** (inputs
known at compile time), **on-stack replacement** artifacts, and GC noise. JMH handles forking,
warm-up iterations, and gives you `Blackhole` to consume results.

```java
@State(Scope.Benchmark)
@BenchmarkMode(Mode.AverageTime) @OutputTimeUnit(TimeUnit.NANOSECONDS)
@Warmup(iterations = 5) @Measurement(iterations = 5) @Fork(2)
public class SumBench {
    @Param({"1000", "100000"}) int size;
    int[] data;

    @Setup public void setup() { data = new Random(42).ints(size).toArray(); }

    @Benchmark public long loop() { long s = 0; for (int v : data) s += v; return s; }   // returned => consumed

    @Benchmark public void stream(Blackhole bh) { bh.consume(Arrays.stream(data).asLongStream().sum()); }
}
```

Rules: return or `Blackhole.consume` every result; read inputs from `@State` fields, not
constants; never trust a single fork; report error bars; and check with `-prof gc` whether you are
actually measuring allocation.

## Interview check

- **ClassNotFoundException vs NoClassDefFoundError?**
  > CNFE is a checked exception from explicit reflective loading when the class cannot be found. NCDFE is an Error when a class referenced by already-compiled code cannot be loaded or initialized at runtime, often after an earlier ExceptionInInitializerError.
- **How can a class not be castable to itself?**
  > Classes are identified by name plus defining loader. The same class loaded by two loaders gives two distinct types, so the cast fails.
- **Why override findClass rather than loadClass?**
  > `loadClass` implements parent-first delegation, caching and locking; overriding only `findClass` keeps those and lets the JVM ask your loader only when parents cannot find the class.
- **What causes deoptimization?**
  > Broken speculation: a new subclass invalidating CHA-based inlining, an uncommon trap on a never-seen branch or type, or a call site turning megamorphic. The compiled code is discarded and the method reinterpreted then recompiled.
- **Why use JMH instead of timing a loop?**
  > It controls warm-up and forks, prevents dead-code elimination and constant folding via Blackhole and state, and reports statistics, so you measure steady-state compiled code instead of artifacts.
