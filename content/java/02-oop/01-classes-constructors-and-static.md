---
title: Classes, constructors and static vs instance
description: Object layout, constructor chaining with this(), initialization order, static members and why static is not "global".
minutes: 12
objectives:
  - Write classes with fields, constructors, getters and toString
  - Chain constructors with this() and explain the initialization order
  - Distinguish static (per-class) from instance (per-object) state and methods
---

## Explain it like I'm 10

A class is a plan for making things, and each thing made from it is an object. A constructor is the set-up step that runs when a new object is made, so it starts life in a sensible state.

Think of a cookie cutter (the class) and the cookies (the objects). Each cookie can have its own sprinkles, but the cutter is shared. Something marked "static" belongs to the cutter, not to any one cookie: for example a tally on the cutter counting how many cookies were ever made.

Example: a bank plan says every account has an owner and a balance. Ann's account and Bob's account are two objects with their own balances. A static counter on the plan says "3 accounts made so far", one number shared by all.

When you hand an object to a helper, you give them a copy of its address, not the house. They can repaint the house, and you will see it. But if they scribble a new address on their own copy, your copy still points at the same house.

Words to know:
- **Class**: the plan or blueprint.
- **Object (instance)**: one real thing made from the plan with "new".
- **Constructor**: the code that sets up a new object.
- **Static**: belongs to the class itself, shared by every object.
- **Field**: a piece of data an object stores.
- **Pass-by-value**: methods always receive copies; for objects the copy is of the address.

## A class is a blueprint; `new` allocates an instance

Fields hold state, methods hold behaviour, constructors initialize. If you write no constructor,
the compiler supplies a public no-arg one; the moment you write *any* constructor, the default
disappears. Access modifiers: `private` (class), *package-private* (default, same package),
`protected` (package + subclasses), `public`.

```java run
class Account {
    private final String owner;        // final: assigned exactly once, in the constructor
    private long balanceCents;

    Account(String owner) {
        this(owner, 0);                // constructor chaining: first statement (before Java 25)
    }

    Account(String owner, long initialCents) {
        if (initialCents < 0) throw new IllegalArgumentException("negative balance");
        this.owner = owner;            // 'this' disambiguates field from parameter
        this.balanceCents = initialCents;
    }

    void deposit(long cents) { balanceCents += cents; }
    long getBalanceCents() { return balanceCents; }

    @Override
    public String toString() { return owner + ": " + balanceCents / 100.0; }
}

public class Classes {
    public static void main(String[] args) {
        Account a = new Account("ann");
        Account b = new Account("bob", 1_050);
        a.deposit(250);
        System.out.println(a);
        System.out.println(b);
        System.out.println(a.getBalanceCents() + b.getBalanceCents());
        try {
            new Account("x", -1);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

> **Pass-by-value, always.** Java passes *copies of references*. A method can mutate the object a
> reference points to, but reassigning the parameter never affects the caller's variable.

```java run
public class PassByValue {
    static void mutate(StringBuilder sb) { sb.append("!"); }        // visible to caller
    static void reassign(StringBuilder sb) { sb = new StringBuilder("new"); } // not visible
    static void inc(int x) { x++; }                                 // primitives copied

    public static void main(String[] args) {
        StringBuilder sb = new StringBuilder("hi");
        int n = 1;
        mutate(sb); reassign(sb); inc(n);
        System.out.println(sb + " " + n);
    }
}
```

## Static: belongs to the class, not the object

`static` fields exist once per class (per class loader, really) and are shared by all instances.
`static` methods cannot touch `this` or instance fields. Use static for utilities
(`Math.max`), constants (`static final`), factories (`Integer.valueOf`) and shared counters —
and remember that shared mutable statics are a concurrency and testability hazard.

```java run
class IdGenerator {
    private static int next = 1;                  // shared by every instance
    static final String PREFIX = "ID-";          // compile-time constant
    private final int id;                         // per instance

    IdGenerator() { id = next++; }

    static int issued() { return next - 1; }      // no 'this' available here
    String label() { return PREFIX + id; }        // instance method may use statics
}

public class Statics {
    public static void main(String[] args) {
        IdGenerator a = new IdGenerator();
        IdGenerator b = new IdGenerator();
        new IdGenerator();
        System.out.println(a.label() + " " + b.label());
        System.out.println(IdGenerator.issued());    // call statics via the class name
        System.out.println(Math.max(3, 9) + " " + Integer.MAX_VALUE);
    }
}
```

## Initialization order

When `new Sub()` runs: (1) static initializers of the superclass then subclass run **once** on first
use of the class; (2) the superclass instance initializers and constructor run; (3) the subclass
instance field initializers and initializer blocks run in textual order; (4) the subclass
constructor body runs. Instance fields always see their defaults (0/null) before step 3.

```java run
class Base {
    static { System.out.println("1 Base static"); }
    { System.out.println("3 Base instance block"); }
    Base() { System.out.println("4 Base ctor"); }
}

class Derived extends Base {
    static { System.out.println("2 Derived static"); }
    private int x = initX();
    { System.out.println("6 Derived instance block, x=" + x); }

    Derived() {
        super();                         // implicit if omitted; no `this` use before it
        System.out.println("7 Derived ctor");
    }
    private int initX() { System.out.println("5 Derived field init"); return 42; }
}

public class InitOrder {
    public static void main(String[] args) {
        new Derived();
        System.out.println("--- second instance: no static blocks ---");
        new Derived();
    }
}
```

> **Interview trap:** calling an overridable method from a superclass constructor runs the
> subclass override *before* the subclass fields are initialized — it will see `0`/`null`.

## Exercise: a counter with instance and static state

Complete `Counter` so that each instance tracks its own count while a static field tracks the
total number of increments across all instances.

```java exercise id=counter-static
class Counter {
    private int count;
    private static int totalIncrements;

    void increment() {
        // TODO: bump both the instance count and the shared total
    }
    int getCount() { return count; }
    static int getTotalIncrements() { return totalIncrements; }
}

public class CounterDemo {
    public static void main(String[] args) {
        Counter a = new Counter();
        Counter b = new Counter();
        a.increment(); a.increment(); a.increment();
        b.increment();
        System.out.println(a.getCount() + " " + b.getCount() + " " + Counter.getTotalIncrements());
    }
}
```

```text expect id=counter-static
3 1 4
```

```java solution id=counter-static
class Counter {
    private int count;
    private static int totalIncrements;

    void increment() {
        count++;
        totalIncrements++;
    }
    int getCount() { return count; }
    static int getTotalIncrements() { return totalIncrements; }
}

public class CounterDemo {
    public static void main(String[] args) {
        Counter a = new Counter();
        Counter b = new Counter();
        a.increment(); a.increment(); a.increment();
        b.increment();
        System.out.println(a.getCount() + " " + b.getCount() + " " + Counter.getTotalIncrements());
    }
}
```

## Exercise: constructor chaining

`Rectangle` should have three constructors: `(w, h)`, `(side)` for squares delegating to the
first, and a no-arg one creating a 1×1 rectangle. Only the two-arg constructor may assign fields.

```java exercise id=ctor-chain
class Rectangle {
    private final int w, h;

    Rectangle(int w, int h) { this.w = w; this.h = h; }
    // TODO: Rectangle(int side) delegating with this(...)
    // TODO: Rectangle() delegating to produce 1x1

    int area() { return w * h; }
    @Override public String toString() { return w + "x" + h; }
}

public class RectDemo {
    public static void main(String[] args) {
        System.out.println(new Rectangle(3, 4) + " " + new Rectangle(3, 4).area());
        // System.out.println(new Rectangle(5) + " " + new Rectangle(5).area());
        // System.out.println(new Rectangle() + " " + new Rectangle().area());
    }
}
```

```text expect id=ctor-chain
3x4 12
5x5 25
1x1 1
```

```java solution id=ctor-chain
class Rectangle {
    private final int w, h;

    Rectangle(int w, int h) { this.w = w; this.h = h; }
    Rectangle(int side) { this(side, side); }
    Rectangle() { this(1); }

    int area() { return w * h; }
    @Override public String toString() { return w + "x" + h; }
}

public class RectDemo {
    public static void main(String[] args) {
        System.out.println(new Rectangle(3, 4) + " " + new Rectangle(3, 4).area());
        System.out.println(new Rectangle(5) + " " + new Rectangle(5).area());
        System.out.println(new Rectangle() + " " + new Rectangle().area());
    }
}
```

## Interview check

- **Is Java pass-by-reference or pass-by-value?**
  > Strictly pass-by-value. For objects the *value* is a reference, so callee mutations through it are visible, but reassigning the parameter does not change the caller's variable.
- **What is the order of initialization when constructing a subclass instance?**
  > Static initializers (super then sub, once per class), then superclass instance initializers and constructor, then subclass field initializers/instance blocks in textual order, then the subclass constructor body.
- **Can a static method be overridden?**
  > No. Static methods are resolved at compile time on the declared type; a same-signature static in a subclass *hides* it. Static methods also cannot access `this`.
- **Why is calling an overridable method from a constructor dangerous?**
  > The subclass override runs before the subclass constructor and field initializers, so it observes default values. Make such methods `final`/`private` or avoid the call.
- **What happens to the default constructor when you add a parameterized one?**
  > The compiler no longer generates the no-arg constructor; `new Foo()` becomes a compile error unless you add it explicitly. This bites frameworks (JPA, Jackson) that need a no-arg constructor.
