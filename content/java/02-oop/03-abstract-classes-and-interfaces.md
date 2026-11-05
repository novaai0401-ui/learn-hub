---
title: Abstract classes vs interfaces, default methods
description: When to use each, what interfaces can contain since Java 8/9, the diamond rule for default methods, and functional interfaces.
minutes: 13
objectives:
  - Choose between an abstract class and an interface and justify it
  - Use default, static and private interface methods
  - Resolve a default-method conflict with Interface.super.method()
---

## Explain it like I'm 10

An abstract class is a half-finished plan: some parts are built and some are left blank for each child class to fill in. An interface is a promise list: "anything that signs this can do these things". A class can have only one parent class, but can sign many promise lists.

Think of a school report template. The header and footer are already printed, and each teacher fills in the middle. That is an abstract class. Now think of badges: "Can Swim", "Can Walk". A robot can wear both badges. Those are interfaces.

Badges can come with a default way of doing the job. If two badges both give a default for "move" (walk and swim), the robot must decide for itself, maybe "walk then swim".

Example: the Sales report fills its middle with "revenue: 120" and the Audit report with "all clear", while both share the same header.

An interface with exactly one blank job can be filled in with a tiny one-line rule called a lambda.

Words to know:
- **Abstract class**: a class you cannot create directly, with some methods left for children.
- **Interface**: a list of abilities a class promises to provide.
- **Default method**: a ready-made version of an ability inside an interface.
- **Diamond problem**: two interfaces giving different defaults for the same method.
- **Functional interface**: an interface with exactly one blank method.
- **Lambda**: a short, nameless piece of behaviour.

## Abstract classes: shared state and partial implementation

An `abstract` class cannot be instantiated. It may hold fields, constructors, concrete methods and
`abstract` methods that subclasses must implement. Use it when related classes share **state** or
a **skeleton algorithm** (the Template Method pattern). A class can extend only one class.

```java run
abstract class Report {
    private final String title;                    // shared state
    protected Report(String title) { this.title = title; }

    // Template method: the algorithm is fixed, the steps vary
    final String render() {
        return header() + "\n" + body() + "\n" + footer();
    }
    private String header() { return "== " + title + " =="; }
    protected String footer() { return "-- end --"; }   // overridable hook with a default
    protected abstract String body();                   // subclasses must supply
}

class SalesReport extends Report {
    SalesReport() { super("Sales"); }
    @Override protected String body() { return "revenue: 120"; }
}

class AuditReport extends Report {
    AuditReport() { super("Audit"); }
    @Override protected String body() { return "all clear"; }
    @Override protected String footer() { return "-- signed --"; }
}

public class AbstractDemo {
    public static void main(String[] args) {
        Report[] reports = { new SalesReport(), new AuditReport() };
        for (Report r : reports) System.out.println(r.render());
        // Report r = new Report("x");  // compile error: abstract
    }
}
```

## Interfaces: a contract, with multiple inheritance of type

An interface declares **what** a type can do. All members are implicitly `public`; fields are
implicitly `public static final` constants. A class can implement many interfaces. Since Java 8
an interface can also carry **default** methods (with bodies) and **static** methods; since Java 9
**private** methods to share code between defaults.

```java run
interface Greeter {
    String name();                                       // abstract
    default String greet() { return prefix() + name(); } // default: inherited implementation
    static Greeter of(String n) { return () -> n; }      // static factory; () -> n works because
                                                         // Greeter has exactly one abstract method
    private String prefix() { return "Hello, "; }        // private helper (Java 9+)
}

interface Loud {
    default String greet() { return "HEY"; }
}

class Person implements Greeter, Loud {
    private final String n;
    Person(String n) { this.n = n; }
    @Override public String name() { return n; }
    // Both Greeter and Loud supply greet(): the class MUST override and may pick one explicitly
    @Override public String greet() { return Greeter.super.greet() + " / " + Loud.super.greet(); }
}

public class InterfaceDemo {
    public static void main(String[] args) {
        System.out.println(Greeter.of("ann").greet());
        System.out.println(new Person("bob").greet());
        Object o = new Person("x");
        System.out.println((o instanceof Greeter) + " " + (o instanceof Loud));
    }
}
```

### Resolution rules for defaults ("the diamond")

1. A method in the **class** (or superclass) always wins over an interface default.
2. A more **specific interface** (sub-interface) wins over a less specific one.
3. Otherwise the class must **override** and may delegate with `Iface.super.method()`.

## Choosing

| | Abstract class | Interface |
|---|---|---|
| Instance fields / constructors | yes | no (only constants) |
| Multiple inheritance | one parent | many |
| Method bodies | any | `default`, `static`, `private` |
| Access modifiers on methods | any | `public` (or `private` helpers) |
| Use when | sharing state or a skeleton among closely related classes | defining a capability any class can opt into |

Rule of thumb: start with an interface; add an abstract skeletal implementation
(`AbstractList`-style) when several implementations share code.

### Functional interfaces

An interface with exactly one abstract method can be implemented by a lambda. `@FunctionalInterface`
makes the compiler enforce that. Default methods do not count, so `Comparator` (with many defaults)
is still functional.

```java run
@FunctionalInterface
interface Transformer {
    String apply(String s);
    default Transformer then(Transformer next) { return s -> next.apply(apply(s)); }
}

public class Functional {
    public static void main(String[] args) {
        Transformer upper = String::toUpperCase;
        Transformer exclaim = s -> s + "!";
        Transformer both = upper.then(exclaim);
        System.out.println(both.apply("java"));

        // Anonymous class: the pre-Java-8 way (still needed when you need state or >1 method)
        Transformer twice = new Transformer() {
            @Override public String apply(String s) { return s + s; }
        };
        System.out.println(twice.then(upper).apply("ab"));
    }
}
```

## Exercise: shapes through an interface

Implement `Shape` for `Rect` and `Circle`, then use the default `describe()` which must return
`"<name> area=<area>"`. Add a static helper `Shape.totalArea(Shape...)`.

```java exercise id=shape-iface
interface Shape {
    double area();
    String name();
    default String describe() {
        // TODO: name() + " area=" + area()
        return "";
    }
    static double totalArea(Shape... shapes) {
        // TODO: sum of areas
        return 0;
    }
}

class Rect implements Shape {
    private final double w, h;
    Rect(double w, double h) { this.w = w; this.h = h; }
    @Override public double area() { return w * h; }
    @Override public String name() { return "rect"; }
}

class Circle implements Shape {
    private final double r;
    Circle(double r) { this.r = r; }
    // TODO: implement area() as 3.0 * r * r (a deliberately rounded pi) and name() -> "circle"
    @Override public double area() { return 0; }
    @Override public String name() { return ""; }
}

public class ShapeDemo {
    public static void main(String[] args) {
        Shape a = new Rect(2, 3), b = new Circle(1);
        System.out.println(a.describe());
        System.out.println(b.describe());
        System.out.println(Shape.totalArea(a, b));
    }
}
```

```text expect id=shape-iface
rect area=6.0
circle area=3.0
9.0
```

```java solution id=shape-iface
interface Shape {
    double area();
    String name();
    default String describe() { return name() + " area=" + area(); }
    static double totalArea(Shape... shapes) {
        double t = 0;
        for (Shape s : shapes) t += s.area();
        return t;
    }
}

class Rect implements Shape {
    private final double w, h;
    Rect(double w, double h) { this.w = w; this.h = h; }
    @Override public double area() { return w * h; }
    @Override public String name() { return "rect"; }
}

class Circle implements Shape {
    private final double r;
    Circle(double r) { this.r = r; }
    @Override public double area() { return 3.0 * r * r; }
    @Override public String name() { return "circle"; }
}

public class ShapeDemo {
    public static void main(String[] args) {
        Shape a = new Rect(2, 3), b = new Circle(1);
        System.out.println(a.describe());
        System.out.println(b.describe());
        System.out.println(Shape.totalArea(a, b));
    }
}
```

## Exercise: resolve the diamond

`Robot` implements both `Walker` and `Swimmer`, which each define `move()`. Delete the override and
watch the compiler refuse; then make it print `"walk then swim"` by combining both defaults.

```java exercise id=diamond
interface Walker { default String move() { return "walk"; } }
interface Swimmer { default String move() { return "swim"; } }

class Robot implements Walker, Swimmer {
    // Without this override the class does not compile (unrelated defaults).
    // TODO: combine both: Walker.super.move() + " then " + Swimmer.super.move()
    @Override public String move() { return "?"; }
}

public class Diamond {
    public static void main(String[] args) {
        System.out.println(new Robot().move());
    }
}
```

```text expect id=diamond
walk then swim
```

```java solution id=diamond
interface Walker { default String move() { return "walk"; } }
interface Swimmer { default String move() { return "swim"; } }

class Robot implements Walker, Swimmer {
    @Override public String move() { return Walker.super.move() + " then " + Swimmer.super.move(); }
}

public class Diamond {
    public static void main(String[] args) {
        System.out.println(new Robot().move());
    }
}
```

## Interview check

- **Abstract class or interface — how do you decide?**
  > Interface for a capability/contract that unrelated classes can implement (and you need multiple inheritance of type). Abstract class when implementations share state, constructors or a template algorithm. Often both: interface + abstract skeletal class.
- **Since Java 8 interfaces can have method bodies. Does that make abstract classes obsolete?**
  > No. Interfaces still cannot have instance fields, constructors or non-public methods (besides private helpers), and default methods cannot be `final`. Default methods exist mainly for API evolution without breaking implementors.
- **Two interfaces provide the same default method. What happens?**
  > Compile error unless the class overrides the method. Inside the override you can choose with `A.super.m()`. A superclass implementation always beats interface defaults ("class wins").
- **Can an interface have a constructor or state?**
  > No constructor and no instance state; only `public static final` constants. That is the fundamental difference from an abstract class.
- **What makes an interface "functional"?**
  > Exactly one abstract method (default/static methods and `Object` methods excluded). Lambdas and method references can then target it. `@FunctionalInterface` is optional but makes the intent enforceable.
