---
title: equals, hashCode, toString and immutable classes
description: The equals/hashCode contract, what breaks in a HashSet when you violate it, how to write them correctly, and the recipe for an immutable class.
minutes: 14
objectives:
  - State the equals/hashCode contract and show what happens when it is violated
  - Implement equals, hashCode and toString idiomatically with Objects helpers
  - Build an immutable class with defensive copies
---

## Explain it like I'm 10

By default Java says two objects are equal only if they are literally the same object. For things like points or money we want "equal if the values match". To do that you must teach Java two things together: how to compare (equals) and how to compute a shelf number (hashCode).

Picture a library with numbered shelves. To find a book fast, the librarian works out a shelf number from the book, goes to that shelf, and then compares the books there one by one. If two copies of the same book get different shelf numbers, the librarian looks on the wrong shelf and says "not here", even though it is. So equal things must always get the same shelf number. Different books may share a shelf; that is fine.

Example: Point(1, 2) and another Point(1, 2) should count as one item in a set. If only equals is taught, the set wrongly holds two.

An immutable object never changes after it is made. If a book's shelf number could change while it sits on the shelf, nobody could find it again.
Words to know:
- **equals**: the rule for "do these two mean the same thing?"
- **hashCode**: a number used to pick a bucket in a hash set or map.
- **Contract**: rules both methods must follow together.
- **Immutable**: cannot be changed after creation.
- **Defensive copy**: making your own copy of a list so outsiders cannot change your data.

## Default `equals` is identity

`Object.equals` returns `this == other` and `Object.hashCode` is an identity hash. For value
objects (money, points, IDs) you want **logical equality**, so you override both. The contract:

* `equals` is reflexive, symmetric, transitive, consistent, and `x.equals(null)` is `false`.
* **If `a.equals(b)` then `a.hashCode() == b.hashCode()`.** The reverse is not required
  (collisions are fine).
* `hashCode` must be stable while the object is in a hash-based collection.

`HashMap`/`HashSet` first find the bucket by `hashCode`, then compare with `equals`. Override one
without the other and equal objects land in different buckets: duplicates in a set, `get` returns
`null` for a key you just inserted.

```java run
import java.util.HashSet;
import java.util.Set;

class BrokenPoint {
    final int x, y;
    BrokenPoint(int x, int y) { this.x = x; this.y = y; }
    @Override public boolean equals(Object o) {       // equals overridden...
        if (!(o instanceof BrokenPoint)) return false;
        BrokenPoint p = (BrokenPoint) o;
        return x == p.x && y == p.y;
    }
    // ...but hashCode NOT overridden -> identity hash
}

public class ContractBroken {
    public static void main(String[] args) {
        BrokenPoint a = new BrokenPoint(1, 2), b = new BrokenPoint(1, 2);
        System.out.println(a.equals(b));                 // true
        Set<BrokenPoint> set = new HashSet<>();
        set.add(a);
        set.add(b);
        System.out.println(set.size());                  // 2  (should be 1)
        System.out.println(set.contains(new BrokenPoint(1, 2)));   // false (should be true)
    }
}
```

## The idiomatic implementation

```java run
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

final class Point {
    private final int x, y;
    Point(int x, int y) { this.x = x; this.y = y; }

    @Override public boolean equals(Object o) {
        if (this == o) return true;                          // fast path
        if (o == null || getClass() != o.getClass()) return false;   // exact type (see note)
        Point p = (Point) o;
        return x == p.x && y == p.y;
    }
    @Override public int hashCode() { return Objects.hash(x, y); }   // 31 * h + field, null-safe
    @Override public String toString() { return "Point(" + x + ", " + y + ")"; }
}

public class ContractOk {
    public static void main(String[] args) {
        Set<Point> set = new HashSet<>();
        set.add(new Point(1, 2));
        set.add(new Point(1, 2));
        System.out.println(set.size() + " " + set.contains(new Point(1, 2)));
        System.out.println(new Point(1, 2));
        System.out.println(new Point(1, 2).hashCode() == new Point(1, 2).hashCode());
        System.out.println(new Point(1, 2).equals(null) + " " + new Point(1, 2).equals("x"));
    }
}
```

**`getClass()` vs `instanceof`**: `getClass()` makes equality fail across subclasses, which keeps
symmetry but breaks the Liskov expectation that a subclass instance is usable as its parent.
`instanceof` allows mixed-type equality but a subclass that adds fields cannot stay symmetric.
Pragmatic rule: make value classes `final` and the question disappears (records do exactly this).

> **Mutable keys are a trap.** If a field used in `hashCode` changes after the object is put in a
> `HashSet`, it sits in the wrong bucket and can neither be found nor removed. Keys should be
> immutable.

## Immutable classes

Recipe (Effective Java item 17):

1. Declare the class `final` (no subclass can add mutable state).
2. Make every field `private final`.
3. No setters; "modifiers" return a new instance.
4. **Defensively copy** mutable inputs in the constructor and mutable outputs in getters.
5. Ensure exclusive access to any mutable component.

Benefits: thread-safe for free, safe as map keys, simple to reason about, shareable; cost is more
allocation, which the JVM is very good at.

```java run
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

final class Order {
    private final String id;
    private final List<String> items;        // mutable type, so copy in and copy out

    Order(String id, List<String> items) {
        this.id = id;
        this.items = List.copyOf(items);     // unmodifiable snapshot (Java 10+)
    }
    String id() { return id; }
    List<String> items() { return items; }   // already unmodifiable, safe to expose
    Order withItem(String item) {            // "wither": returns a new instance
        List<String> copy = new ArrayList<>(items);
        copy.add(item);
        return new Order(id, copy);
    }
    @Override public String toString() { return id + items; }
}

public class ImmutableDemo {
    public static void main(String[] args) {
        List<String> input = new ArrayList<>(List.of("pen"));
        Order o1 = new Order("o-1", input);
        input.add("HACK");                                   // caller mutates its list...
        System.out.println(o1);                              // ...order is unaffected
        Order o2 = o1.withItem("ink");
        System.out.println(o1 + " " + o2);
        try {
            o2.items().add("x");
        } catch (UnsupportedOperationException e) {
            System.out.println("items() is unmodifiable");
        }
        System.out.println(Collections.unmodifiableList(input).size());
    }
}
```

## Exercise: fix the Money class

`Money` is used as a `HashMap` key but `hashCode` is missing and `equals` is wrong (it compares
with `==` on the currency string). Implement both correctly plus `toString` in the form
`"12.50 USD"` (two decimals from cents).

```java exercise id=money-equals
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;

final class Money {
    private final long cents;
    private final String currency;
    Money(long cents, String currency) { this.cents = cents; this.currency = currency; }

    @Override public boolean equals(Object o) {
        // TODO: identity fast path, null/type check, compare cents and currency with equals
        return this == o;
    }
    // TODO: hashCode consistent with equals
    // TODO: toString -> String.format("%d.%02d %s", cents / 100, cents % 100, currency)
}

public class MoneyDemo {
    public static void main(String[] args) {
        Map<Money, String> labels = new HashMap<>();
        labels.put(new Money(1250, new String("USD")), "lunch");
        System.out.println(labels.get(new Money(1250, "USD")));
        System.out.println(new Money(1250, "USD").equals(new Money(1250, "EUR")));
        System.out.println(new Money(1205, "EUR"));
    }
}
```

```text expect id=money-equals
lunch
false
12.05 EUR
```

```java solution id=money-equals
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;

final class Money {
    private final long cents;
    private final String currency;
    Money(long cents, String currency) { this.cents = cents; this.currency = currency; }

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        Money m = (Money) o;
        return cents == m.cents && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(cents, currency); }
    @Override public String toString() { return String.format("%d.%02d %s", cents / 100, cents % 100, currency); }
}

public class MoneyDemo {
    public static void main(String[] args) {
        Map<Money, String> labels = new HashMap<>();
        labels.put(new Money(1250, new String("USD")), "lunch");
        System.out.println(labels.get(new Money(1250, "USD")));
        System.out.println(new Money(1250, "USD").equals(new Money(1250, "EUR")));
        System.out.println(new Money(1205, "EUR"));
    }
}
```

## Exercise: make Range immutable

`Range` currently leaks its internal `int[]` and has a setter. Make it immutable: final class and
fields, no setter, defensive copy on the way in and out, and a `shift(int)` method that returns a
new `Range`.

```java exercise id=immutable-range
import java.util.Arrays;

class Range {
    private int[] bounds;                       // TODO: final
    Range(int[] bounds) { this.bounds = bounds; }   // TODO: copy
    int[] bounds() { return bounds; }               // TODO: copy
    void setBounds(int[] b) { bounds = b; }         // TODO: remove; add shift(int) instead
    @Override public String toString() { return Arrays.toString(bounds); }
}

public class RangeDemo {
    public static void main(String[] args) {
        int[] input = {1, 5};
        Range r = new Range(input);
        input[0] = 99;                              // must not affect r
        r.bounds()[1] = 42;                         // must not affect r
        System.out.println(r);
        // Range shifted = r.shift(10);
        // System.out.println(shifted + " " + r);
    }
}
```

```text expect id=immutable-range
[1, 5]
[11, 15] [1, 5]
```

```java solution id=immutable-range
import java.util.Arrays;

final class Range {
    private final int[] bounds;
    Range(int[] bounds) { this.bounds = bounds.clone(); }
    int[] bounds() { return bounds.clone(); }
    Range shift(int by) { return new Range(new int[]{ bounds[0] + by, bounds[1] + by }); }
    @Override public String toString() { return Arrays.toString(bounds); }
}

public class RangeDemo {
    public static void main(String[] args) {
        int[] input = {1, 5};
        Range r = new Range(input);
        input[0] = 99;
        r.bounds()[1] = 42;
        System.out.println(r);
        Range shifted = r.shift(10);
        System.out.println(shifted + " " + r);
    }
}
```

## Interview check

- **What is the contract between `equals` and `hashCode`?**
  > Equal objects must have equal hash codes; unequal objects may collide. `equals` must be reflexive, symmetric, transitive, consistent and null-safe. Hash-based collections rely on this to find the right bucket before calling `equals`.
- **What happens if you override `equals` but not `hashCode`?**
  > Logically equal objects get different identity hashes, land in different buckets, and `HashSet` keeps duplicates / `HashMap.get` misses. The code compiles and unit tests on `equals` pass, which is why it is a classic bug.
- **Why should `HashMap` keys be immutable?**
  > The bucket is chosen from the hash at insertion time. If a key's state (and hash) changes afterwards, lookups compute a different bucket and never find the entry; it also can't be removed — a leak.
- **How do you make a class immutable?**
  > `final` class, `private final` fields, no setters, defensive copies of mutable inputs and outputs (or use unmodifiable copies like `List.copyOf`), and methods that return new instances instead of mutating.
- **`getClass()` or `instanceof` in `equals`?**
  > `getClass()` guarantees symmetry but forbids subclass equality; `instanceof` permits it but subclasses adding state break symmetry. Avoid the dilemma by making value classes `final` (records enforce this).
