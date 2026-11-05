---
title: finally semantics and try-with-resources
description: Exactly when finally runs, the return-in-finally trap, AutoCloseable, close order, and suppressed exceptions.
minutes: 12
objectives:
  - Predict control flow through try/catch/finally, including returns
  - Use try-with-resources and explain why it replaced manual finally blocks
  - Explain close ordering and suppressed exceptions
---

## Explain it like I'm 10

When you use something that must be tidied up afterwards, such as an open file or a network connection, you need a guarantee that the tidying happens even if something goes wrong halfway. Java gives two tools: a "finally" block and "try-with-resources".

Think of borrowing paints in art class. Whether your picture turns out great, goes wrong, or you leave early, the rule is: the paint pots go back on the shelf before you leave. "finally" is that rule. Try-with-resources is even easier: the pots put themselves back automatically, last one borrowed goes back first.

Example: you open pot A, then pot B. When you finish, B is put back, then A. If you spill paint while painting and the lid of B also jams while closing, the teacher hears about the spill first, with a little note attached about the jammed lid.

One trap: if the tidy-up step itself says "here is my answer", it replaces whatever answer you were about to give, and can even hide a problem. So never return from finally.

Words to know:
- **try / catch / finally**: try something, handle a problem, then always run the tidy-up.
- **Resource**: something that must be closed after use, like a file.
- **AutoCloseable**: the promise "I have a close method", which try-with-resources uses.
- **try-with-resources**: a try that closes its resources for you, in reverse order.
- **Suppressed exception**: a second problem from closing, attached to the first one.

## `finally` always runs (almost)

`finally` executes after `try`/`catch` whether the block completed normally, threw, or returned.
Only `System.exit`, a JVM crash, or an infinite loop prevent it. Classic uses: releasing locks,
closing resources, restoring state.

```java run
public class FinallyFlow {
    static String flow(int mode) {
        StringBuilder log = new StringBuilder();
        try {
            log.append("try ");
            if (mode == 1) throw new IllegalStateException();
            if (mode == 2) return log.append("return-in-try ").toString();   // finally STILL runs
            log.append("end-try ");
        } catch (IllegalStateException e) {
            log.append("catch ");
        } finally {
            log.append("finally");
        }
        return log.toString();
    }

    public static void main(String[] args) {
        System.out.println(flow(0));
        System.out.println(flow(1));
        System.out.println(flow(2));   // note: 'finally' is appended, but the return value was computed first
    }
}
```

Look closely at `flow(2)`: the return **value** `"try return-in-try "` was evaluated *before*
`finally` ran, so the appended `"finally"` is not in the returned string. The expression is
evaluated, then `finally` runs, then the method returns the already-computed value.

## The return-in-finally trap

A `return` (or `throw`) inside `finally` **overrides** whatever the try/catch block was returning
or throwing — including silently discarding an exception. Compilers warn; code reviewers reject.

```java run
public class FinallyTrap {
    @SuppressWarnings("finally")
    static int override() {
        try {
            return 1;
        } finally {
            return 2;                 // wins: the method returns 2
        }
    }

    @SuppressWarnings("finally")
    static int swallow() {
        try {
            throw new RuntimeException("lost forever");
        } finally {
            return -1;                // the exception is discarded!
        }
    }

    static int primitiveSnapshot() {
        int x = 1;
        try {
            return x;                 // value 1 captured here
        } finally {
            x = 99;                   // too late: does not change the returned value
        }
    }

    public static void main(String[] args) {
        System.out.println(override());
        System.out.println(swallow());
        System.out.println(primitiveSnapshot());
    }
}
```

## try-with-resources (Java 7)

Anything implementing `AutoCloseable` can be declared in the `try (...)` header; its `close()` is
called automatically in **reverse declaration order**, even on exception, *before* any `catch` or
`finally` of the same statement runs. This replaced the verbose nested `finally { if (r != null) r.close(); }` idiom and fixed its subtle bugs.

```java run
class Resource implements AutoCloseable {
    private final String name;
    Resource(String name) { this.name = name; System.out.println("open " + name); }
    void use() { System.out.println("use " + name); }
    @Override public void close() { System.out.println("close " + name); }
}

public class TwrDemo {
    public static void main(String[] args) {
        try (Resource a = new Resource("A");
             Resource b = new Resource("B")) {        // closed in reverse order: B then A
            a.use();
            b.use();
            throw new IllegalStateException("boom");
        } catch (IllegalStateException e) {
            System.out.println("catch " + e.getMessage());   // runs AFTER both closes
        } finally {
            System.out.println("finally");
        }

        // Java 9: an effectively-final existing variable can be used directly
        Resource c = new Resource("C");
        try (c) {
            c.use();
        }
    }
}
```

### Suppressed exceptions

If the body throws **and** `close()` throws, the body's exception is the one propagated; the
`close()` exception is attached via `addSuppressed` and retrievable with `getSuppressed()`. The
old manual `finally` pattern lost the original exception in this scenario.

```java run
class Flaky implements AutoCloseable {
    @Override public void close() { throw new IllegalStateException("close failed"); }
}

public class Suppressed {
    public static void main(String[] args) {
        try (Flaky f = new Flaky()) {
            throw new RuntimeException("body failed");
        } catch (RuntimeException e) {
            System.out.println("primary: " + e.getMessage());
            for (Throwable s : e.getSuppressed()) System.out.println("suppressed: " + s.getMessage());
        }
    }
}
```

## Exercise: trace the output

Predict the exact sequence of lines, then make the program print it by filling the `expected`
array in order. Each element is one line.

```java exercise id=trace-finally
public class TraceFinally {
    static int depth = 0;
    static void step(String s) { System.out.println(s); }

    static int compute() {
        try {
            step("A");
            throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) {
            step("B");
            return 1;
        } finally {
            step("C");
        }
    }

    public static void main(String[] args) {
        int r = compute();
        step("D " + r);
        try {
            try {
                step("E");
                throw new RuntimeException("inner");
            } finally {
                step("F");
            }
        } catch (RuntimeException e) {
            step("G " + e.getMessage());
        }
        // TODO: list the lines printed above, in order, so the check below passes
        String[] expected = { };
        System.out.println(expected.length == 7 ? "7 lines" : "wrong count");
    }
}
```

```text expect id=trace-finally
A
B
C
D 1
E
F
G inner
7 lines
```

```java solution id=trace-finally
public class TraceFinally {
    static int depth = 0;
    static void step(String s) { System.out.println(s); }

    static int compute() {
        try {
            step("A");
            throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) {
            step("B");
            return 1;
        } finally {
            step("C");
        }
    }

    public static void main(String[] args) {
        int r = compute();
        step("D " + r);
        try {
            try {
                step("E");
                throw new RuntimeException("inner");
            } finally {
                step("F");
            }
        } catch (RuntimeException e) {
            step("G " + e.getMessage());
        }
        String[] expected = { "A", "B", "C", "D 1", "E", "F", "G inner" };
        System.out.println(expected.length == 7 ? "7 lines" : "wrong count");
    }
}
```

## Exercise: convert to try-with-resources

Rewrite `copy` so both connections are managed by try-with-resources (source opened first). The
output must show `open src`, `open dst`, `transfer`, then closes in reverse order, and the
exception from `transfer` must still be reported.

```java exercise id=twr-convert
class Conn implements AutoCloseable {
    final String name;
    Conn(String name) { this.name = name; System.out.println("open " + name); }
    void transfer() { System.out.println("transfer"); throw new IllegalStateException("link down"); }
    @Override public void close() { System.out.println("close " + name); }
}

public class TwrConvert {
    static void copy() {
        // TODO: replace with try (Conn src = new Conn("src"); Conn dst = new Conn("dst")) { src.transfer(); }
        Conn src = null, dst = null;
        try {
            src = new Conn("src");
            dst = new Conn("dst");
            src.transfer();
        } finally {
            if (src != null) src.close();      // wrong order and would hide exceptions from close()
            if (dst != null) dst.close();
        }
    }

    public static void main(String[] args) {
        try {
            copy();
        } catch (IllegalStateException e) {
            System.out.println("failed: " + e.getMessage());
        }
    }
}
```

```text expect id=twr-convert
open src
open dst
transfer
close dst
close src
failed: link down
```

```java solution id=twr-convert
class Conn implements AutoCloseable {
    final String name;
    Conn(String name) { this.name = name; System.out.println("open " + name); }
    void transfer() { System.out.println("transfer"); throw new IllegalStateException("link down"); }
    @Override public void close() { System.out.println("close " + name); }
}

public class TwrConvert {
    static void copy() {
        try (Conn src = new Conn("src"); Conn dst = new Conn("dst")) {
            src.transfer();
        }
    }

    public static void main(String[] args) {
        try {
            copy();
        } catch (IllegalStateException e) {
            System.out.println("failed: " + e.getMessage());
        }
    }
}
```

## Interview check

- **Does `finally` run after a `return` in `try`?**
  > Yes. The return expression is evaluated first, then `finally` runs, then the method returns the already-evaluated value. Mutating a local in `finally` doesn't change what is returned; mutating an object the return value refers to does.
- **When does `finally` not run?**
  > `System.exit()`, a JVM crash/kill, an infinite loop or deadlock in `try`, or the thread being killed by the OS. Nothing else.
- **What happens if `finally` contains a `return`?**
  > It overrides any return value or pending exception from `try`/`catch`; the exception is silently lost. Never return or throw from `finally`.
- **In what order are try-with-resources resources closed, and when relative to `catch`?**
  > Reverse declaration order, immediately after the try body and *before* the `catch`/`finally` of that statement.
- **What is a suppressed exception?**
  > When the try body throws and a `close()` also throws, the body's exception propagates and the close exception is attached via `addSuppressed`. The manual `finally` pattern would have lost the primary exception instead.
