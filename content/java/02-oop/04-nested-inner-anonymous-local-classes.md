---
title: Nested, inner, anonymous and local classes
description: Static nested vs inner classes, the hidden outer reference and its memory-leak risk, anonymous classes, local classes and effectively-final capture.
minutes: 12
objectives:
  - Distinguish static nested classes from inner classes and know when to use each
  - Explain the implicit outer reference (Outer.this) and its leak potential
  - Write anonymous and local classes and understand "effectively final" capture
---

## Explain it like I'm 10

Java lets you put a class inside another class, or even inside a method. There are four kinds, and the big difference is whether the inner one secretly holds on to an outer object.

Think of a backpack with pockets. A static nested class is just a label: it says "this belongs with backpacks" but is not attached to any one. An inner class is a pocket stitched onto one particular backpack: it always knows which backpack it is on, and it keeps that backpack from being thrown away. Lend the pocket out for a long time and the whole backpack must stay too: a memory leak.

An anonymous class is a one-time helper you invent on the spot without a name. A local class is a helper with a name that only exists inside one method.

Example: a helper made inside a method can use a number like 10 from that method only if the number is never changed afterwards. The helper keeps its own copy.

Words to know:
- **Static nested class**: a class inside another that holds no link to an outer object.
- **Inner class**: a class tied to one outer object, which it can read.
- **Anonymous class**: a nameless class written and used in one go.
- **Local class**: a named class declared inside a method.
- **Effectively final**: a variable never reassigned after it is set.
- **Memory leak**: objects kept alive by mistake, so their memory is never freed.

## Static nested classes: just a namespaced class

A `static` nested class has **no reference to an enclosing instance**. It is simply a class whose
name lives inside another (`Map.Entry`, `HashMap.Node`). Prefer it by default — Effective Java
item 24: *"favor static member classes over nonstatic."*

```java run
import java.util.ArrayList;
import java.util.List;

public class StaticNested {
    // Helper type that belongs to this class but needs no outer instance
    static class Point {
        final int x, y;
        Point(int x, int y) { this.x = x; this.y = y; }
        @Override public String toString() { return "(" + x + "," + y + ")"; }
    }

    public static void main(String[] args) {
        List<Point> pts = new ArrayList<>();
        pts.add(new Point(1, 2));
        pts.add(new StaticNested.Point(3, 4));      // fully qualified form
        System.out.println(pts);
    }
}
```

## Inner (non-static) classes carry `Outer.this`

An inner class instance is bound to an instance of the outer class and can read its private fields
directly. The compiler adds a hidden `this$0` field. Consequences:

* you need an outer instance to create one: `outer.new Inner()`;
* every inner instance keeps the outer alive — a listener or iterator stored somewhere long-lived
  **leaks the whole outer object**;
* inner classes cannot declare `static` members before Java 16 (except constants).

```java run
public class InnerDemo {
    private int counter = 0;

    class Incrementer {                           // inner: has InnerDemo.this
        void bump() { counter++; }                // direct access to private outer field
        int outerCounter() { return InnerDemo.this.counter; }
    }

    public static void main(String[] args) {
        InnerDemo outer = new InnerDemo();
        InnerDemo.Incrementer inc = outer.new Incrementer();   // needs an outer instance
        inc.bump(); inc.bump();
        System.out.println(outer.counter + " " + inc.outerCounter());

        InnerDemo other = new InnerDemo();
        other.new Incrementer().bump();
        System.out.println(outer.counter + " " + other.counter);
    }
}
```

> **Interview answer:** "When would an inner class be a memory leak?" — when its instance outlives
> the outer object's intended lifetime (registered as a callback, stored in a static cache, captured
> by a long-running thread). Fix: make it `static` and pass what it needs explicitly.

## Anonymous classes

An anonymous class declares and instantiates a one-off subclass or implementation inline. Before
lambdas this was how you passed behaviour. They can still be useful when you need **state**, more
than one method, or to extend a class. Inside, `this` means the anonymous instance (unlike a lambda,
where `this` is the enclosing instance).

```java run
import java.util.Comparator;
import java.util.Arrays;

public class Anonymous {
    public static void main(String[] args) {
        String[] words = { "pear", "fig", "banana" };

        Comparator<String> byLength = new Comparator<String>() {   // anonymous implementation
            @Override public int compare(String a, String b) { return Integer.compare(a.length(), b.length()); }
        };
        Arrays.sort(words, byLength);
        System.out.println(Arrays.toString(words));

        // Anonymous subclass with state and an extra method (lambda can't do this)
        Object counter = new Object() {
            int n = 0;
            @Override public String toString() { n++; return "called " + n; }
        };
        System.out.println(counter);
        System.out.println(counter);

        Runnable r = () -> System.out.println("lambda");           // the modern replacement
        r.run();
    }
}
```

## Local classes and effectively-final capture

A class declared inside a method body is a **local class**. Like anonymous classes and lambdas,
it can capture local variables of the enclosing method **only if they are effectively final**
(never reassigned). The reason: the captured value is *copied* into the class instance; allowing
later reassignment would create two diverging copies.

```java run
import java.util.ArrayList;
import java.util.List;

public class LocalClass {
    interface Validator { boolean ok(String s); }

    static Validator minLength(int min) {
        final String label = "min" + min;              // effectively final: capturable
        class MinLen implements Validator {             // local class
            @Override public boolean ok(String s) { return s.length() >= min; }
            @Override public String toString() { return label; }
        }
        return new MinLen();
    }

    public static void main(String[] args) {
        Validator v = minLength(3);
        System.out.println(v + " " + v.ok("ab") + " " + v.ok("abc"));

        int base = 10;
        // base++;   // uncommenting this makes the lambda below a compile error (not effectively final)
        List<Integer> out = new ArrayList<>();
        Runnable add = () -> out.add(base + 1);         // capturing a reference to a mutable list is fine
        add.run(); add.run();
        System.out.println(out);
    }
}
```

## Exercise: from inner to static nested

`Node` is an inner class but never uses the outer instance, which forces callers to write
`list.new Node(...)` and retains the outer object. Make it `static`, fix the construction, and make
`push`/`toString` work.

```java exercise id=static-node
public class Stack {
    private Node top;
    private int size;

    class Node {                      // TODO: make static
        final int value;
        final Node next;
        Node(int value, Node next) { this.value = value; this.next = next; }
    }

    void push(int v) {
        // TODO: top = new Node(v, top); size++;
    }
    int pop() {
        int v = top.value; top = top.next; size--; return v;
    }
    @Override public String toString() {
        StringBuilder sb = new StringBuilder("[");
        for (Node n = top; n != null; n = n.next) sb.append(n.value).append(n.next == null ? "" : ",");
        return sb.append("] size=").append(size).toString();
    }

    public static void main(String[] args) {
        Stack s = new Stack();
        s.push(1); s.push(2); s.push(3);
        System.out.println(s);
        System.out.println(s.pop() + " " + s.pop());
        System.out.println(s);
    }
}
```

```text expect id=static-node
[3,2,1] size=3
3 2
[1] size=1
```

```java solution id=static-node
public class Stack {
    private Node top;
    private int size;

    static class Node {
        final int value;
        final Node next;
        Node(int value, Node next) { this.value = value; this.next = next; }
    }

    void push(int v) {
        top = new Node(v, top);
        size++;
    }
    int pop() {
        int v = top.value; top = top.next; size--; return v;
    }
    @Override public String toString() {
        StringBuilder sb = new StringBuilder("[");
        for (Node n = top; n != null; n = n.next) sb.append(n.value).append(n.next == null ? "" : ",");
        return sb.append("] size=").append(size).toString();
    }

    public static void main(String[] args) {
        Stack s = new Stack();
        s.push(1); s.push(2); s.push(3);
        System.out.println(s);
        System.out.println(s.pop() + " " + s.pop());
        System.out.println(s);
    }
}
```

## Exercise: a counter factory with an anonymous class

Return an anonymous `IntSupplier` that starts at `start` and increases by `step` on each call. It
needs mutable state, so use a field inside the anonymous class (a lambda could not do this
cleanly).

```java exercise id=anon-counter
import java.util.function.IntSupplier;

public class CounterFactory {
    static IntSupplier counter(int start, int step) {
        // TODO: return new IntSupplier() { int current = start; ... }
        return null;
    }
    public static void main(String[] args) {
        IntSupplier c = counter(10, 5);
        System.out.println(c.getAsInt() + " " + c.getAsInt() + " " + c.getAsInt());
        IntSupplier d = counter(0, 1);
        System.out.println(d.getAsInt() + " " + c.getAsInt());
    }
}
```

```text expect id=anon-counter
10 15 20
0 25
```

```java solution id=anon-counter
import java.util.function.IntSupplier;

public class CounterFactory {
    static IntSupplier counter(int start, int step) {
        return new IntSupplier() {
            int current = start;
            @Override public int getAsInt() { int v = current; current += step; return v; }
        };
    }
    public static void main(String[] args) {
        IntSupplier c = counter(10, 5);
        System.out.println(c.getAsInt() + " " + c.getAsInt() + " " + c.getAsInt());
        IntSupplier d = counter(0, 1);
        System.out.println(d.getAsInt() + " " + c.getAsInt());
    }
}
```

## Interview check

- **Static nested class vs inner class?**
  > A static nested class is an ordinary class namespaced inside another with no outer reference. An inner class holds an implicit reference to an enclosing instance (`Outer.this`), can touch its private members, and needs an outer instance to be created.
- **How can an inner class cause a memory leak?**
  > Its hidden outer reference keeps the enclosing object reachable. If the inner instance (listener, iterator, task) is stored somewhere long-lived, the outer object and everything it references cannot be collected. Prefer static nested classes.
- **Why must captured locals be effectively final?**
  > The lambda/anonymous class receives a copy of the value. If the local could change afterwards, the copy and the original would silently disagree, so the compiler forbids reassignment.
- **Anonymous class vs lambda — when is the anonymous class still needed?**
  > When the target is not a functional interface, when you need instance state or several methods, when you must subclass a class, or when you need `this` to refer to the new object.
- **What does `this` mean inside a lambda?**
  > The enclosing instance, not the lambda. Lambdas do not introduce a new `this` scope; anonymous classes do.
