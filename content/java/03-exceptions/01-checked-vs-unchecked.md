---
title: Checked vs unchecked exceptions
description: The Throwable hierarchy, what "checked" means to the compiler, when to use each, multi-catch, and why catching Throwable is wrong.
minutes: 12
objectives:
  - Draw the Throwable / Error / Exception / RuntimeException hierarchy
  - Explain the compile-time rules for checked exceptions
  - Choose checked vs unchecked for an API and defend the choice
---

## Explain it like I'm 10

An exception is how a Java program shouts "something went wrong here!" and stops the normal path, so some other part of the program can deal with it. Java sorts these shouts into kinds, and some kinds you are forced to plan for.

Think of a school trip form. Some problems are expected, like "it might rain", so the teacher wants a rain plan before the trip is allowed. Those are checked exceptions: the compiler refuses your program until you handle them or say "I will pass this on". Other problems come from mistakes, like forgetting your own lunch. Nobody makes you plan for those in advance. Those are unchecked exceptions. Disasters like the bus breaking down entirely are Errors; you do not fix those on the spot.

Example: reading a settings file that is missing is checked (plan a fallback). Dividing 1 by a whole of 0 because of a bad input is unchecked (fix the code or the input).

When passing on a new problem, attach the original as its "cause".

Words to know:
- **Exception**: an object describing a problem that interrupts normal flow.
- **throw / catch**: raise a problem / handle it.
- **Checked exception**: one the compiler forces you to catch or declare.
- **Unchecked exception**: one from programming mistakes, not forced on you.
- **Error**: a serious JVM problem, such as running out of memory.
- **Cause**: the original exception kept inside a new one.

## The hierarchy

```
Throwable
├── Error                      JVM problems: OutOfMemoryError, StackOverflowError — don't catch
└── Exception
    ├── RuntimeException       UNCHECKED: NPE, IllegalArgumentException, IllegalStateException,
    │                          ArithmeticException, IndexOutOfBounds, ClassCastException, ...
    └── (everything else)      CHECKED: IOException, SQLException, InterruptedException,
                               ClassNotFoundException, ...
```

**Checked** exceptions must be either caught or declared with `throws` — the compiler enforces it.
**Unchecked** (`RuntimeException` and `Error` subclasses) may propagate silently. The distinction
exists only at compile time; the JVM treats all throwables alike.

```java run
import java.io.IOException;

public class CheckedDemo {
    // Checked: callers must handle or declare
    static String readConfig(String name) throws IOException {
        if (name.isEmpty()) throw new IOException("no config name");
        return "config:" + name;
    }

    // Unchecked: a programming error, no declaration required
    static int percent(int part, int whole) {
        if (whole == 0) throw new IllegalArgumentException("whole must be > 0");
        return part * 100 / whole;
    }

    public static void main(String[] args) {
        try {
            System.out.println(readConfig("app"));
            System.out.println(readConfig(""));
        } catch (IOException e) {
            System.out.println("IO problem: " + e.getMessage());
        }

        System.out.println(percent(1, 4));
        try {
            percent(1, 0);
        } catch (IllegalArgumentException e) {
            System.out.println("bad arg: " + e.getMessage());
        }
        // readConfig("x");   // compile error: unreported exception IOException
    }
}
```

## Catch order, multi-catch and the exception object

Catch blocks are tested top to bottom; a **subclass must come before its superclass** or the
compiler reports an unreachable catch. Java 7 **multi-catch** `catch (A | B e)` handles alternatives
with one block (the alternatives may not be subclasses of each other; `e` is implicitly final).

```java run
public class CatchOrder {
    static void risky(int mode) {
        switch (mode) {
            case 0 -> throw new NullPointerException("npe");
            case 1 -> throw new ArrayIndexOutOfBoundsException("index 5");
            case 2 -> throw new IllegalStateException("state");
            default -> System.out.println("ok");
        }
    }

    public static void main(String[] args) {
        for (int mode = 0; mode <= 3; mode++) {
            try {
                risky(mode);
            } catch (NullPointerException | ArrayIndexOutOfBoundsException e) {   // multi-catch
                System.out.println("multi: " + e.getClass().getSimpleName() + " - " + e.getMessage());
            } catch (RuntimeException e) {                                        // broader, so later
                System.out.println("runtime: " + e.getMessage());
            }
        }

        try {
            Object s = "text";
            Integer i = (Integer) s;
        } catch (ClassCastException e) {
            System.out.println("CCE caught");
        }
        // Exception objects carry: message, cause, stack trace
        Exception e = new IllegalArgumentException("outer", new RuntimeException("root"));
        System.out.println(e.getMessage() + " <- " + e.getCause().getMessage());
    }
}
```

## Choosing checked vs unchecked

| Use **checked** when… | Use **unchecked** when… |
|---|---|
| the caller can reasonably **recover** (retry, fallback) | it is a **programming error** (bad argument, null, bad state) |
| the failure is an expected outcome of the operation (file missing, network down) | recovery is impossible or the caller shouldn't be forced to handle it |

Modern practice (Spring, most libraries, Kotlin/Scala by design) leans heavily unchecked: checked
exceptions do not compose with lambdas/streams, force boilerplate `throws` clauses up the stack,
and are often wrapped-and-rethrown anyway. Spring translates `SQLException` into unchecked
`DataAccessException` for exactly this reason.

### Wrapping and chaining

Never lose the original: pass it as the **cause**. Translate low-level exceptions into ones
meaningful at your abstraction level ("exception translation").

```java run
import java.io.IOException;
import java.io.UncheckedIOException;

public class Wrapping {
    static byte[] load(String path) throws IOException {
        throw new IOException("disk on fire: " + path);
    }

    // Translate a checked exception into an unchecked one at an API boundary
    static byte[] loadOrFail(String path) {
        try {
            return load(path);
        } catch (IOException e) {
            throw new UncheckedIOException("cannot load " + path, e);   // keep the cause!
        }
    }

    public static void main(String[] args) {
        try {
            loadOrFail("a.txt");
        } catch (UncheckedIOException e) {
            System.out.println(e.getMessage());
            System.out.println("cause: " + e.getCause().getClass().getSimpleName() + " / " + e.getCause().getMessage());
        }
        // Checked exceptions inside lambdas don't compose: this is why libraries prefer unchecked
        Runnable r = () -> {
            try { load("b"); } catch (IOException e) { System.out.println("had to catch inside the lambda"); }
        };
        r.run();
    }
}
```

> **Never** `catch (Throwable t)` or `catch (Exception e) {}` and swallow it. Catching `Error`
> hides `OutOfMemoryError`; swallowing hides bugs. At minimum log with the stack trace, and
> preserve `InterruptedException` by re-interrupting the thread.

## Exercise: validate and classify

Implement `parseAge`. For a non-numeric string rethrow as `IllegalArgumentException` with message
`"not a number: <s>"` and the `NumberFormatException` as cause. For a value outside 0..150 throw
`IllegalArgumentException("out of range: <n>")`. Return the parsed `int` otherwise.

```java exercise id=parse-age
public class ParseAge {
    static int parseAge(String s) {
        // TODO
        return Integer.parseInt(s);
    }

    public static void main(String[] args) {
        String[] inputs = { "42", "abc", "200", "-1" };
        for (String in : inputs) {
            try {
                System.out.println("ok " + parseAge(in));
            } catch (IllegalArgumentException e) {
                String cause = e.getCause() == null ? "none" : e.getCause().getClass().getSimpleName();
                System.out.println(e.getMessage() + " (cause " + cause + ")");
            }
        }
    }
}
```

```text expect id=parse-age
ok 42
not a number: abc (cause NumberFormatException)
out of range: 200 (cause none)
out of range: -1 (cause none)
```

```java solution id=parse-age
public class ParseAge {
    static int parseAge(String s) {
        int n;
        try {
            n = Integer.parseInt(s);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("not a number: " + s, e);
        }
        if (n < 0 || n > 150) throw new IllegalArgumentException("out of range: " + n);
        return n;
    }

    public static void main(String[] args) {
        String[] inputs = { "42", "abc", "200", "-1" };
        for (String in : inputs) {
            try {
                System.out.println("ok " + parseAge(in));
            } catch (IllegalArgumentException e) {
                String cause = e.getCause() == null ? "none" : e.getCause().getClass().getSimpleName();
                System.out.println(e.getMessage() + " (cause " + cause + ")");
            }
        }
    }
}
```

## Exercise: catch ordering

The `handle` method should classify an exception as `"index"` for
`IndexOutOfBoundsException`, `"arith"` for `ArithmeticException`, `"runtime"` for any other
`RuntimeException`, and `"checked"` for any other `Exception`. Write the catch chain in a legal
order.

```java exercise id=catch-chain
public class CatchChain {
    static String handle(Exception ex) {
        try {
            throw ex;
        } catch (Exception e) {       // TODO: replace with the ordered chain
            return "?";
        }
    }

    public static void main(String[] args) {
        System.out.println(handle(new ArrayIndexOutOfBoundsException()));
        System.out.println(handle(new StringIndexOutOfBoundsException()));
        System.out.println(handle(new ArithmeticException()));
        System.out.println(handle(new IllegalStateException()));
        System.out.println(handle(new java.io.IOException()));
    }
}
```

```text expect id=catch-chain
index
index
arith
runtime
checked
```

```java solution id=catch-chain
public class CatchChain {
    static String handle(Exception ex) {
        try {
            throw ex;
        } catch (IndexOutOfBoundsException e) {
            return "index";
        } catch (ArithmeticException e) {
            return "arith";
        } catch (RuntimeException e) {
            return "runtime";
        } catch (Exception e) {
            return "checked";
        }
    }

    public static void main(String[] args) {
        System.out.println(handle(new ArrayIndexOutOfBoundsException()));
        System.out.println(handle(new StringIndexOutOfBoundsException()));
        System.out.println(handle(new ArithmeticException()));
        System.out.println(handle(new IllegalStateException()));
        System.out.println(handle(new java.io.IOException()));
    }
}
```

## Interview check

- **What is the difference between checked and unchecked exceptions?**
  > Checked exceptions (subclasses of `Exception` but not `RuntimeException`) must be caught or declared; the compiler enforces it. Unchecked (`RuntimeException`, `Error`) propagate freely. At runtime the JVM makes no distinction.
- **`Error` vs `Exception`?**
  > `Error`s signal JVM-level failures (`OutOfMemoryError`, `StackOverflowError`, `NoClassDefFoundError`) that applications should not try to recover from. `Exception`s are conditions a program may reasonably handle.
- **When would you design a custom exception as checked?**
  > When the caller is expected to recover and the failure is a normal, anticipated outcome (e.g. `InsufficientFundsException`). Many teams still make it unchecked for composability; the key is to be deliberate and consistent.
- **Why don't checked exceptions work well with streams and lambdas?**
  > `Function`, `Predicate` etc. declare no `throws`, so a lambda calling a checked method must catch and wrap inside the lambda, which destroys the readability streams are supposed to give.
- **What is wrong with `catch (Exception e) { }`?**
  > It swallows every failure including bugs (`NullPointerException`) and makes the program continue in an unknown state. If you must catch broadly, log with the stack trace and rethrow or fail the operation explicitly.
