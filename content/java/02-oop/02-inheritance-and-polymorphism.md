---
title: Inheritance, polymorphism, overriding vs overloading
description: Dynamic dispatch, super, the overriding rules, why overloading is resolved at compile time, field hiding and the final keyword.
minutes: 14
objectives:
  - Explain runtime (virtual) dispatch versus compile-time overload resolution
  - State the rules an override must obey (signature, return type, access, exceptions)
  - Recognise field hiding, static hiding and the dangers of deep hierarchies
---

## Explain it like I'm 10

Inheritance means a new class starts with an older class's abilities and then adds or changes some. Polymorphism means one instruction, like "make your sound", can do different things depending on what the object really is.

Picture a pet shop. Every animal can "speak". A dog answers "woof" and a cat answers "meow". You can point at any animal and say "speak", and the real animal decides the answer while the program runs. That is overriding.

Overloading is different: several tools share one name but take different inputs, like "cut paper" and "cut cake". Java picks which tool before the program runs, by looking at the label on the box you are holding, not at what is really inside.

Example: a box labelled "Shape" holds a Circle. Asking it for its area runs the Circle's own area rule. But plain data fields, such as a name tag, are read from the label on the box, not from the real object.

Often it is better to "have" a part than to "be" one: a car has an engine.

Words to know:
- **Inheritance (extends)**: a child class gets the parent class's fields and methods.
- **Override**: a child replaces a parent method with its own version.
- **Overload**: same method name, different inputs, chosen at compile time.
- **Polymorphism**: one call, different behaviour per real object.
- **final**: cannot be reassigned, extended or overridden.
- **Composition**: building a class out of other objects it holds.

## Overriding: runtime dispatch on the actual object

A subclass **overrides** a method by redefining it with the same signature. Which implementation
runs is decided at **runtime** by the actual class of the object — this is polymorphism. Always
annotate with `@Override` so the compiler catches typos that would silently create a new method.

Rules for a legal override: same name and parameters; return type identical or a subtype
(covariant return); access not more restrictive; no new or broader checked exceptions; the parent
method must not be `final`, `static` or `private`.

```java run
class Shape {
    double area() { return 0; }
    String describe() { return getClass().getSimpleName() + " area=" + area(); }
}

class Circle extends Shape {
    private final double r;
    Circle(double r) { this.r = r; }
    @Override double area() { return Math.round(Math.PI * r * r * 100) / 100.0; }
}

class Square extends Shape {
    private final double s;
    Square(double s) { this.s = s; }
    @Override double area() { return s * s; }
    @Override String describe() { return "Square! " + super.describe(); }   // call the parent version
}

public class Polymorphism {
    public static void main(String[] args) {
        Shape[] shapes = { new Circle(1), new Square(2), new Shape() };
        for (Shape s : shapes) {
            System.out.println(s.describe());        // dispatched on the runtime type
        }
        Shape s = new Circle(2);
        System.out.println(s.area());                // Circle.area even though the variable is Shape
        System.out.println(s instanceof Circle);
        System.out.println(((Circle) s).area());     // downcast when you need Circle-only API
    }
}
```

## Overloading: compile-time resolution on the declared type

**Overloading** = same name, different parameter lists. The compiler picks the most specific
applicable overload using the **static (declared) types** of the arguments. Priority: exact match
→ widening → boxing → varargs. `null` matches the most specific reference type, which can be
ambiguous.

```java run
public class Overloading {
    static String f(int x)     { return "int"; }
    static String f(long x)    { return "long"; }
    static String f(Integer x) { return "Integer"; }
    static String f(Object x)  { return "Object"; }
    static String f(int... xs) { return "varargs"; }

    static String g(Object o) { return "Object"; }
    static String g(String s) { return "String"; }

    public static void main(String[] args) {
        byte b = 1;
        System.out.println(f(1));                 // exact: int
        System.out.println(f(b));                 // widening byte->int beats boxing
        System.out.println(f(1L));                // long
        System.out.println(f(Integer.valueOf(1))); // Integer (exact), not unboxing to int
        System.out.println(f("s"));               // Object
        System.out.println(f());                  // varargs
        System.out.println(f(1.5f));              // no primitive match: boxes to Float -> Object

        Object o = "hello";
        System.out.println(g(o));                 // "Object": resolved on declared type, not runtime
        System.out.println(g("hello"));           // "String"
        System.out.println(g(null));              // most specific: String
    }
}
```

> The classic question: *"Is overloading polymorphism?"* — it is compile-time ("static")
> polymorphism at best. Only overriding gives you runtime dispatch.

## Fields and statics are not polymorphic

Fields are **hidden**, not overridden: the field you access depends on the declared type. The same
applies to `static` methods (hiding). Only instance methods dispatch dynamically.

```java run
class Parent {
    String name = "parent-field";
    static String who() { return "Parent.who"; }
    String me() { return "Parent.me"; }
}

class Child extends Parent {
    String name = "child-field";               // hides Parent.name
    static String who() { return "Child.who"; } // hides, does not override
    @Override String me() { return "Child.me"; }
}

public class Hiding {
    public static void main(String[] args) {
        Parent p = new Child();
        System.out.println(p.name);            // parent-field: resolved on declared type
        System.out.println(((Child) p).name);  // child-field
        System.out.println(p.who());           // Parent.who (static: declared type; avoid calling via instance)
        System.out.println(p.me());            // Child.me (instance: runtime type)
    }
}
```

## `final`, `super`, and composition over inheritance

* `final` class: cannot be extended (`String`, `Integer`). `final` method: cannot be overridden.
  `final` variable: assigned once.
* `super(...)` / `this(...)` had to be the first statement in a constructor until Java 25. Since 25
  (JEP 513, flexible constructor bodies) statements may come before it to validate or compute
  arguments, as long as they do not use `this`. If the parent has no no-arg
  constructor you *must* call one explicitly.
* `protected` exposes members to subclasses *and* the whole package.
* Prefer **composition** ("has-a") over inheritance ("is-a") when you only want to reuse code:
  inheritance leaks the parent's whole API, locks you into one parent, and breaks encapsulation
  (the fragile base class problem).

```java run
class Engine {
    String start() { return "engine started"; }
}

// Composition: Car HAS an Engine and exposes only what it wants to
class Car {
    private final Engine engine = new Engine();
    String drive() { return engine.start() + ", driving"; }
}

final class Immutable {              // final class: no subclass can break its invariants
    private final int v;
    Immutable(int v) { this.v = v; }
    final int get() { return v; }
}

public class Composition {
    public static void main(String[] args) {
        System.out.println(new Car().drive());
        System.out.println(new Immutable(7).get());
    }
}
```

## Exercise: dispatch quiz

Fill in the five expected strings. Reason about overriding vs overloading vs field hiding before
you run.

```java exercise id=dispatch-quiz
class A {
    String tag = "A";
    String who() { return "A.who"; }
    String call(A a) { return "A.call(A)"; }
    String call(B b) { return "A.call(B)"; }
}
class B extends A {
    String tag = "B";
    @Override String who() { return "B.who"; }
}

public class DispatchQuiz {
    public static void main(String[] args) {
        A ab = new B();
        B b = new B();
        String e1 = "?"; // TODO: ab.who()
        String e2 = "?"; // TODO: ab.tag
        String e3 = "?"; // TODO: ab.call(ab)
        String e4 = "?"; // TODO: ab.call(b)
        String e5 = "?"; // TODO: ((B) ab).tag
        System.out.println(e1.equals(ab.who()) + " " + e2.equals(ab.tag) + " " + e3.equals(ab.call(ab))
                + " " + e4.equals(ab.call(b)) + " " + e5.equals(((B) ab).tag));
        System.out.println(e1 + "|" + e2 + "|" + e3 + "|" + e4 + "|" + e5);
    }
}
```

```text expect id=dispatch-quiz
true true true true true
B.who|A|A.call(A)|A.call(B)|B
```

```java solution id=dispatch-quiz
class A {
    String tag = "A";
    String who() { return "A.who"; }
    String call(A a) { return "A.call(A)"; }
    String call(B b) { return "A.call(B)"; }
}
class B extends A {
    String tag = "B";
    @Override String who() { return "B.who"; }
}

public class DispatchQuiz {
    public static void main(String[] args) {
        A ab = new B();
        B b = new B();
        String e1 = "B.who";
        String e2 = "A";
        String e3 = "A.call(A)";
        String e4 = "A.call(B)";
        String e5 = "B";
        System.out.println(e1.equals(ab.who()) + " " + e2.equals(ab.tag) + " " + e3.equals(ab.call(ab))
                + " " + e4.equals(ab.call(b)) + " " + e5.equals(((B) ab).tag));
        System.out.println(e1 + "|" + e2 + "|" + e3 + "|" + e4 + "|" + e5);
    }
}
```

## Exercise: employee hierarchy

`Manager` extends `Employee` and earns a bonus of 10% on top of base pay. Override `pay()` using
`super.pay()`, and override `toString` to prefix `"Mgr "`. Keep `Employee.toString` as is.

```java exercise id=employee-pay
class Employee {
    protected final String name;
    protected final int base;
    Employee(String name, int base) { this.name = name; this.base = base; }
    int pay() { return base; }
    @Override public String toString() { return name + " earns " + pay(); }
}

class Manager extends Employee {
    Manager(String name, int base) { super(name, base); }
    // TODO: override pay() to add 10% of super.pay()
    // TODO: override toString() to return "Mgr " + super.toString()
}

public class Payroll {
    public static void main(String[] args) {
        Employee[] staff = { new Employee("dev", 1000), new Manager("lead", 2000) };
        int total = 0;
        for (Employee e : staff) { System.out.println(e); total += e.pay(); }
        System.out.println("total " + total);
    }
}
```

```text expect id=employee-pay
dev earns 1000
Mgr lead earns 2200
total 3200
```

```java solution id=employee-pay
class Employee {
    protected final String name;
    protected final int base;
    Employee(String name, int base) { this.name = name; this.base = base; }
    int pay() { return base; }
    @Override public String toString() { return name + " earns " + pay(); }
}

class Manager extends Employee {
    Manager(String name, int base) { super(name, base); }
    @Override int pay() { return super.pay() + super.pay() / 10; }
    @Override public String toString() { return "Mgr " + super.toString(); }
}

public class Payroll {
    public static void main(String[] args) {
        Employee[] staff = { new Employee("dev", 1000), new Manager("lead", 2000) };
        int total = 0;
        for (Employee e : staff) { System.out.println(e); total += e.pay(); }
        System.out.println("total " + total);
    }
}
```

## Interview check

- **Overriding vs overloading?**
  > Overriding: same signature in a subclass, chosen at runtime by the object's actual class (dynamic dispatch). Overloading: same name, different parameters, chosen at compile time by the declared argument types.
- **Can you override a `private`, `static` or `final` method?**
  > No. `private` methods are not inherited (a same-named one is unrelated); `static` methods are hidden, not overridden; `final` forbids it outright.
- **What is a covariant return type?**
  > An override may declare a return type that is a subtype of the parent's. `Object clone()` overridden as `Foo clone()` is the standard example.
- **Can an override throw a broader checked exception?**
  > No. It may throw fewer or narrower checked exceptions (or none); unchecked exceptions are unrestricted. Otherwise callers programming against the parent type could not be forced to handle it.
- **Why "favour composition over inheritance"?**
  > Inheritance couples you to the parent's implementation and whole API (fragile base class, single parent). Composition lets you reuse behaviour through a narrow interface and swap implementations at runtime.
