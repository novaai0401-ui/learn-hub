---
title: Records, sealed classes, pattern matching and virtual threads
description: Records and compact constructors, sealed hierarchies, instanceof and switch patterns, record deconstruction, and what virtual threads change.
minutes: 15
objectives:
  - Model data with records and validate in compact constructors
  - Combine sealed interfaces with exhaustive pattern-matching switches
  - Explain virtual threads, pinning, and when they help
---

## Explain it like I'm 10

Modern Java has three tools that fit together. Records are short, ready-made classes for holding data. Sealed classes list every kind a type may have. Pattern matching checks what kind something is and pulls out its parts in one go. The lesson also previews virtual threads.

A record is a printed form with fixed boxes, like Money with "cents" and "currency". Java fills in the boring parts: reading each box, comparing forms, printing them.

Sealed is a box of blocks labelled "only circles, rectangles and squares". Because Java knows the full list, when you handle the blocks it checks you planned for every shape, and complains if someone later adds a triangle.

Pattern matching is opening a block and saying "if this is a rectangle, give me its width and height".

Example: a 2 by 3 rectangle has area 6; a square of side 4 has area 16.

Virtual threads are very cheap threads, good for programs that mostly wait, such as on the network.

Words to know:
- **Record**: a compact class that holds fixed values.
- **Compact constructor**: a record's check-and-tidy step.
- **Sealed**: a type listing exactly which subtypes are allowed.
- **Pattern matching**: testing a type and extracting parts together.
- **Exhaustive**: covering every possible case.
- **Virtual thread**: a lightweight JVM-managed thread.

## Records (Java 16)

A `record` is a transparent, **shallowly immutable** data carrier. The compiler generates a
canonical constructor, private final fields, accessors (`name()`, not `getName()`), `equals`,
`hashCode` and `toString`. Records are implicitly `final`, cannot extend a class (they extend
`Record`), but can implement interfaces and add methods and static members.

```java run
import java.util.*;

record Money(long cents, String currency) {
    Money {                                               // compact constructor: validate / normalise
        if (cents < 0) throw new IllegalArgumentException("negative");
        currency = currency.toUpperCase();
    }
    Money plus(Money o) {
        if (!currency.equals(o.currency)) throw new IllegalArgumentException("currency mismatch");
        return new Money(cents + o.cents, currency);     // "withers" return new instances
    }
    static Money usd(long cents) { return new Money(cents, "usd"); }
}

record Team(String name, List<String> members) {
    Team { members = List.copyOf(members); }              // defensive copy: records are only shallowly immutable
}

public class Records {
    public static void main(String[] args) {
        Money a = Money.usd(150), b = new Money(50, "USD");
        System.out.println(a.plus(b));
        System.out.println(a.equals(new Money(150, "usd")) + " " + a.cents());

        Set<Money> set = new HashSet<>(List.of(a, new Money(150, "USD")));
        System.out.println("value semantics in a set: " + set.size());

        List<String> people = new ArrayList<>(List.of("ann"));
        Team t = new Team("core", people);
        people.add("bob");
        System.out.println(t.members());
        try { new Money(-1, "eur"); } catch (IllegalArgumentException e) { System.out.println("rejected: " + e.getMessage()); }
    }
}
```

## Sealed classes and pattern matching

A `sealed` type lists its permitted subtypes; each must be `final`, `sealed` or `non-sealed`. The
compiler then knows the full set, so a pattern-matching `switch` over it is **exhaustive without
`default`**, and adding a new subtype breaks compilation everywhere it isn't handled: algebraic
data types in Java.

```java run
sealed interface Shape permits Circle, Rect, Square {}
record Circle(double r) implements Shape {}
record Rect(double w, double h) implements Shape {}
record Square(double side) implements Shape {}

public class Patterns {
    static double area(Shape s) {
        return switch (s) {                                    // exhaustive: no default needed
            case Circle c -> Math.PI * c.r() * c.r();
            case Rect(double w, double h) -> w * h;            // record pattern deconstructs
            case Square sq when sq.side() == 0 -> 0;          // guard
            case Square sq -> sq.side() * sq.side();
        };
    }

    static String describe(Object o) {
        return switch (o) {
            case null -> "null!";
            case Integer i when i > 100 -> "big int " + i;
            case Integer i -> "int " + i;
            case String str -> "string of length " + str.length();
            case int[] arr -> "int array of " + arr.length;
            default -> "something else";
        };
    }

    public static void main(String[] args) {
        Shape[] shapes = { new Circle(1), new Rect(2, 3), new Square(4), new Square(0) };
        for (Shape s : shapes) System.out.printf("%s -> %.2f%n", s, area(s));

        Object o = "hello";
        if (o instanceof String s && s.length() > 3)           // instanceof pattern (Java 16)
            System.out.println("long string " + s.toUpperCase());

        for (Object x : new Object[] { 7, 500, "abc", new int[2], 1.5, null })
            System.out.println(describe(x));
    }
}
```

## Virtual threads (Java 21) — read-only example

Platform threads map 1:1 to OS threads (~1 MB stack, thousands max). **Virtual threads** are
cheap JVM-managed threads mounted on a small pool of carrier threads; when one blocks on I/O it
**unmounts**, freeing the carrier. You can run millions, keeping simple blocking code instead of
reactive callbacks.

```java
// Java 21+
try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
    List<Future<String>> results = urls.stream()
        .map(url -> executor.submit(() -> httpGet(url)))     // one virtual thread per task
        .toList();
    for (var f : results) System.out.println(f.get());
}

Thread.ofVirtual().name("worker").start(() -> doBlockingIo());
Thread.startVirtualThread(() -> doBlockingIo());
```

Caveats interviewers ask about:

* They help **I/O-bound** throughput, not CPU-bound work.
* **Don't pool them**; create one per task. Limit concurrency to a resource with a `Semaphore`.
* **Pinning**: blocking inside `synchronized` (before Java 24) or native code pins the carrier;
  prefer `ReentrantLock` around blocking calls on 21-23.
* `ThreadLocal`s are per virtual thread: millions of threads × heavy ThreadLocals = memory pain.
  Scoped values are the replacement.

## Exercise: expression evaluator

Model an arithmetic expression as a sealed interface with records `Num`, `Add`, `Mul` and `Neg`.
Implement `eval` and `show` with pattern-matching switches (no `default`).

```java exercise id=sealed-eval
sealed interface Expr permits Num, Add, Mul, Neg {}
record Num(int value) implements Expr {}
record Add(Expr left, Expr right) implements Expr {}
record Mul(Expr left, Expr right) implements Expr {}
record Neg(Expr inner) implements Expr {}

public class SealedEval {
    static int eval(Expr e) {
        // TODO: switch over e
        return 0;
    }

    static String show(Expr e) {
        // TODO: Num -> "3", Add -> "(a + b)", Mul -> "(a * b)", Neg -> "-a"
        return "";
    }

    public static void main(String[] args) {
        Expr e = new Add(new Num(2), new Mul(new Num(3), new Neg(new Num(4))));
        System.out.println(show(e) + " = " + eval(e));
    }
}
```

```text expect id=sealed-eval
(2 + (3 * -4)) = -10
```

```java solution id=sealed-eval
sealed interface Expr permits Num, Add, Mul, Neg {}
record Num(int value) implements Expr {}
record Add(Expr left, Expr right) implements Expr {}
record Mul(Expr left, Expr right) implements Expr {}
record Neg(Expr inner) implements Expr {}

public class SealedEval {
    static int eval(Expr e) {
        return switch (e) {
            case Num n -> n.value();
            case Add(Expr l, Expr r) -> eval(l) + eval(r);
            case Mul(Expr l, Expr r) -> eval(l) * eval(r);
            case Neg(Expr i) -> -eval(i);
        };
    }

    static String show(Expr e) {
        return switch (e) {
            case Num n -> String.valueOf(n.value());
            case Add(Expr l, Expr r) -> "(" + show(l) + " + " + show(r) + ")";
            case Mul(Expr l, Expr r) -> "(" + show(l) + " * " + show(r) + ")";
            case Neg(Expr i) -> "-" + show(i);
        };
    }

    public static void main(String[] args) {
        Expr e = new Add(new Num(2), new Mul(new Num(3), new Neg(new Num(4))));
        System.out.println(show(e) + " = " + eval(e));
    }
}
```

## Exercise: validated record

Add a compact constructor to `Range` that throws `IllegalArgumentException("start > end")` when
`start > end`, and a method `length()` returning `end - start`.

```java exercise id=record-range
record Range(int start, int end) {
    // TODO: compact constructor and length()
    int length() { return 0; }
}

public class RecordRange {
    public static void main(String[] args) {
        Range r = new Range(3, 10);
        System.out.println(r + " length " + r.length());
        try {
            new Range(5, 1);
            System.out.println("accepted invalid range");
        } catch (IllegalArgumentException e) {
            System.out.println("error: " + e.getMessage());
        }
        System.out.println(new Range(1, 2).equals(new Range(1, 2)));
    }
}
```

```text expect id=record-range
Range[start=3, end=10] length 7
error: start > end
true
```

```java solution id=record-range
record Range(int start, int end) {
    Range {
        if (start > end) throw new IllegalArgumentException("start > end");
    }
    int length() { return end - start; }
}

public class RecordRange {
    public static void main(String[] args) {
        Range r = new Range(3, 10);
        System.out.println(r + " length " + r.length());
        try {
            new Range(5, 1);
            System.out.println("accepted invalid range");
        } catch (IllegalArgumentException e) {
            System.out.println("error: " + e.getMessage());
        }
        System.out.println(new Range(1, 2).equals(new Range(1, 2)));
    }
}
```

## Interview check

- **What does a record generate, and what are its limits?**
  > Private final fields, a canonical constructor, accessors, `equals`/`hashCode`/`toString` based on all components. It's final, can't extend another class or declare extra instance fields, and is only shallowly immutable, so copy mutable components defensively.
- **Records vs Lombok `@Value`?**
  > Records are a language feature with semantic guarantees (the state *is* the components, enabling deconstruction patterns and safe serialization); Lombok generates code via annotation processing and allows more flexibility such as inheritance and builders.
- **Why combine sealed types with switch?**
  > The compiler knows every permitted subtype, so a pattern switch can be checked for exhaustiveness without `default`; adding a subtype causes compile errors at every unhandled switch.
- **What are virtual threads good for, and what is pinning?**
  > High-concurrency blocking I/O with a thread-per-request style. Pinning is when a virtual thread can't unmount from its carrier while blocked, e.g. inside `synchronized` before Java 24 or a native frame, reducing scalability.
- **Should you pool virtual threads?**
  > No. They are cheap to create; pooling defeats the purpose. Use a semaphore to limit access to scarce resources instead.
