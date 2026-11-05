---
title: Object cloning, shallow vs deep copies
description: How Object.clone and Cloneable work, why shallow clones share mutable state, and why copy constructors and static factories are preferred.
minutes: 10
objectives:
  - Explain the Cloneable contract and CloneNotSupportedException
  - Spot the shared-state bug in a shallow clone and fix it with a deep copy
  - Prefer copy constructors or copy factories, and know where clone is still fine (arrays)
---

## Explain it like I'm 10

Sometimes you want a copy of an object. There are two kinds. A shallow copy copies the top layer but still shares the inner parts. A deep copy copies the inner parts too, so the two are fully separate.

Imagine photocopying a page that says "the team list is on the fridge". The copy also says "the list is on the fridge": both point to the same list. If someone adds a name to that list, both pages now lead to the longer list. That is shallow copying. A deep copy would also write out a brand-new team list for the copy.

Example: team A has members [ana]. You clone it into team B and add bo to B. Because the copy was shallow, team A now shows [ana, bo] too.

Java has a built-in clone method, but it is awkward and easy to get wrong. Most people write a copy constructor instead: "make a new team from this team", choosing exactly what to duplicate. Cloning plain arrays is still fine, though a grid's rows are still shared.

Words to know:
- **clone**: Java's built-in copy method for objects.
- **Cloneable**: a marker that says an object allows clone.
- **Shallow copy**: copies references, so inner objects are shared.
- **Deep copy**: duplicates inner changeable objects too.
- **Copy constructor**: a constructor that builds a new object from an existing one.

## How clone works

`Object.clone()` is `protected` and **native**: it allocates a new object of the same runtime class
and copies every field bit by bit (a **shallow** copy). It only works if the class implements the
marker interface `Cloneable`; otherwise it throws `CloneNotSupportedException`. No constructor runs.

Effective Java's verdict: `Cloneable` is broken. The interface has no `clone` method, the checked
exception is awkward, `final` fields cannot be reassigned for a deep copy, and every subclass must
cooperate. Use it for **arrays** (`int[] copy = a.clone()`, public and covariant) and otherwise
prefer a **copy constructor** `new Team(other)` or a factory `Team.copyOf(other)`.

```java run
import java.util.*;

class Team implements Cloneable {
    String name;
    List<String> members = new ArrayList<>();

    Team(String name) { this.name = name; }

    @Override
    public Team clone() {                         // covariant return, public, no checked exception
        try { return (Team) super.clone(); }      // shallow: members list is shared
        catch (CloneNotSupportedException e) { throw new AssertionError(e); }
    }
}

class NotCloneable {
    Object tryClone() throws CloneNotSupportedException { return super.clone(); }
}

public class CloneDemo {
    public static void main(String[] args) throws Exception {
        Team a = new Team("core");
        a.members.add("ana");
        Team b = a.clone();
        b.name = "copy";
        b.members.add("bo");                      // mutates a's list too!
        System.out.println(a.name + " " + a.members);
        System.out.println(b.name + " " + b.members);
        System.out.println("same list? " + (a.members == b.members));

        int[][] grid = {{1, 2}, {3, 4}};
        int[][] g2 = grid.clone();                // array clone is shallow too: rows shared
        g2[0][0] = 99;
        System.out.println("grid[0][0] = " + grid[0][0]);

        try { new NotCloneable().tryClone(); }
        catch (CloneNotSupportedException e) { System.out.println("CloneNotSupportedException"); }
    }
}
```

```java exercise id=deep-copy
import java.util.*;

class Address {
    String city;
    Address(String city) { this.city = city; }
}

class Employee {
    final String name;
    final Address address;
    final List<String> skills;

    Employee(String name, Address address, List<String> skills) {
        this.name = name; this.address = address; this.skills = skills;
    }

    // TODO: copy constructor making a DEEP copy: new Address and new list
    Employee(Employee other) {
        this(other.name, other.address, other.skills);
    }
}

public class DeepCopy {
    public static void main(String[] args) {
        Employee e1 = new Employee("ana", new Address("Pune"), new ArrayList<>(List.of("java")));
        Employee e2 = new Employee(e1);
        e2.address.city = "Oslo";
        e2.skills.add("k8s");
        System.out.println(e1.name + " " + e1.address.city + " " + e1.skills);
        System.out.println(e2.name + " " + e2.address.city + " " + e2.skills);
        System.out.println("shares address? " + (e1.address == e2.address));
    }
}
```

```text expect id=deep-copy
ana Pune [java]
ana Oslo [java, k8s]
shares address? false
```

```java solution id=deep-copy
import java.util.*;

class Address {
    String city;
    Address(String city) { this.city = city; }
}

class Employee {
    final String name;
    final Address address;
    final List<String> skills;

    Employee(String name, Address address, List<String> skills) {
        this.name = name; this.address = address; this.skills = skills;
    }

    Employee(Employee other) {
        this(other.name, new Address(other.address.city), new ArrayList<>(other.skills));
    }
}

public class DeepCopy {
    public static void main(String[] args) {
        Employee e1 = new Employee("ana", new Address("Pune"), new ArrayList<>(List.of("java")));
        Employee e2 = new Employee(e1);
        e2.address.city = "Oslo";
        e2.skills.add("k8s");
        System.out.println(e1.name + " " + e1.address.city + " " + e1.skills);
        System.out.println(e2.name + " " + e2.address.city + " " + e2.skills);
        System.out.println("shares address? " + (e1.address == e2.address));
    }
}
```

`String` (immutable) can be shared safely, so a deep copy only needs to copy **mutable** state.
The best answer is often to make the components immutable (records, `List.copyOf`) so no copying is
needed. Serialization round-trips or JSON mappers can deep-copy generic graphs but are slow.

## Interview check

- **What does `Object.clone()` do by default?**
  > If the class implements Cloneable, it creates a new instance of the same runtime class and copies all fields shallowly without calling a constructor; otherwise it throws CloneNotSupportedException.
- **Why is Cloneable considered broken?**
  > It is a marker with no clone method, clone is protected with a checked exception, it bypasses constructors, and it conflicts with final fields needed for a deep copy.
- **Shallow vs deep copy?**
  > Shallow copies references, so mutable sub-objects are shared; deep copies recursively duplicate mutable state so the copies are independent.
- **What do you use instead?**
  > A copy constructor or static copy factory, or immutable objects that never need copying. `clone()` remains fine for arrays.
- **Is `array.clone()` deep for a 2D array?**
  > No. It copies the outer array; the row arrays are shared.
