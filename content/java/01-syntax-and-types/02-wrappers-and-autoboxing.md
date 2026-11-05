---
title: Wrapper classes and autoboxing pitfalls
description: Integer vs int, the Integer cache, == vs equals on wrappers, NullPointerException on unboxing, and the cost of boxing in loops.
minutes: 12
objectives:
  - Explain when the compiler boxes and unboxes
  - Predict `==` results for Integer values inside and outside the -128..127 cache
  - Avoid NPE and performance traps caused by wrappers
---

## Explain it like I'm 10

Some parts of Java, like lists, can only hold "objects", not plain numbers. So every plain number type has a wrapper: a little object that holds one number inside it. Java wraps and unwraps numbers for you automatically, which is handy but hides a few traps.

Picture putting a coin into a small gift box so it can go on a shelf that only accepts boxes. To spend the coin, you take it back out. Java keeps a ready-made set of boxes for the small coins from -128 to 127 and hands out the same box each time; bigger coins always get a brand-new box.

That is why asking "is this the very same box?" says yes for two boxes holding 127 but no for two boxes holding 128, even though both hold equal coins. The right question is "do they hold the same value?" And if the box is empty (nothing there at all) and you try to take the coin out, the program crashes.

Example: a score board stores Mia = 5. Looking up Sam, who is not there, gives "nothing". Treating that nothing as a number fails.

Words to know:
- **Wrapper**: an object that holds one plain value, such as an Integer holding an int.
- **Autoboxing**: Java putting a plain value into its wrapper for you.
- **Unboxing**: Java taking the plain value back out.
- **null**: "no object here at all".
- **== versus equals**: same box versus same value inside.

## Why wrappers exist

Generics and collections work only with reference types, so every primitive has a wrapper class:
`Integer`, `Long`, `Double`, `Boolean`, `Character`, … Since Java 5 the compiler converts
automatically: **autoboxing** (`int → Integer` via `Integer.valueOf`) and **unboxing**
(`Integer → int` via `intValue()`).

```java run
import java.util.ArrayList;
import java.util.List;

public class Boxing {
    public static void main(String[] args) {
        List<Integer> nums = new ArrayList<>();
        nums.add(5);                 // autobox: Integer.valueOf(5)
        int first = nums.get(0);     // unbox: .intValue()
        System.out.println(first + 1);

        Integer boxed = 10;          // Integer.valueOf(10)
        int sum = boxed + 5;         // unboxed for arithmetic
        System.out.println(sum);

        // Wrappers are immutable: "modifying" one creates a new object
        Integer i = 1;
        Integer j = i;
        i++;                         // i = Integer.valueOf(i.intValue() + 1)
        System.out.println(i + " " + j);
    }
}
```

## The `Integer` cache and `==`

`Integer.valueOf` **caches** instances for `-128..127` (the `IntegerCache`; the upper bound is
tunable with `-XX:AutoBoxCacheMax`). Values in that range box to the *same* object, so `==`
appears to work. Outside the range you get distinct objects and `==` compares references → `false`.

`Long`, `Short`, `Byte`, `Character` (0..127) and `Boolean` have similar caches. `Double` and
`Float` do not.

```java run
public class IntegerCache {
    public static void main(String[] args) {
        Integer a = 127, b = 127;
        Integer c = 128, d = 128;
        System.out.println(a == b);          // true  — same cached object
        System.out.println(c == d);          // false — two different objects
        System.out.println(c.equals(d));     // true  — compares values

        Integer e = new Integer(127);        // deprecated: bypasses the cache
        System.out.println(a == e);          // false
        System.out.println(a.equals(e));     // true

        // Mixed comparison unboxes: wrapper == primitive compares values
        int prim = 128;
        System.out.println(c == prim);       // true

        Long l = 127L;
        System.out.println(l.equals(127));   // false! 127 boxes to Integer, not Long
        System.out.println(l.equals(127L));  // true
    }
}
```

> **Rule:** never compare wrappers with `==`. Use `equals`, or `Objects.equals(a, b)` when either
> may be `null`, or unbox to primitives when you know they are non-null.

## The unboxing NullPointerException

A `null` wrapper unboxed in arithmetic, a comparison, or an assignment to a primitive throws
`NullPointerException`. This is the classic "it worked in tests" bug: a `Map<String,Integer>`
lookup for a missing key returns `null`, and `int count = map.get(key);` explodes.

```java run
import java.util.HashMap;
import java.util.Map;

public class UnboxNpe {
    public static void main(String[] args) {
        Map<String, Integer> counts = new HashMap<>();
        counts.put("a", 1);

        Integer missing = counts.get("zzz");
        System.out.println(missing);                         // null is fine as a reference
        try {
            int n = missing;                                 // unboxing null -> NPE
            System.out.println(n);
        } catch (NullPointerException e) {
            System.out.println("NPE on unboxing");
        }

        // Safe alternatives
        int safe = counts.getOrDefault("zzz", 0);
        System.out.println(safe);
        counts.merge("a", 1, Integer::sum);                  // idiomatic counting
        counts.merge("b", 1, Integer::sum);
        System.out.println(counts.get("a") + " " + counts.get("b"));

        // Ternary trap: mixed Integer/int branches unbox the Integer
        Integer maybe = null;
        boolean flag = true;
        try {
            Integer r = flag ? maybe : 0;                    // type is int -> unboxes maybe
            System.out.println(r);
        } catch (NullPointerException e) {
            System.out.println("NPE in ternary");
        }
    }
}
```

## Performance: boxing in hot loops

Every box allocates (outside the cache). `Long sum = 0L; for (...) sum += i;` creates millions
of `Long` objects. Use primitives, primitive arrays, and primitive streams (`IntStream`,
`LongStream`, `mapToInt`) in hot paths. Collections of boxed numbers also cost ~4× the memory of a
primitive array (object header + pointer indirection).

```java run
import java.util.stream.IntStream;

public class BoxingCost {
    public static void main(String[] args) {
        Long boxedSum = 0L;                   // allocates a new Long per iteration
        long primSum = 0L;
        for (int i = 0; i < 1_000; i++) {
            boxedSum += i;
            primSum += i;
        }
        System.out.println(boxedSum + " " + primSum);

        // Primitive stream: no boxing
        int total = IntStream.rangeClosed(1, 100).sum();
        System.out.println(total);

        // Parsing / conversion utilities live on the wrappers
        System.out.println(Integer.parseInt("42") + Integer.valueOf("8"));
        System.out.println(Integer.toBinaryString(10) + " " + Integer.toHexString(255));
        System.out.println(Integer.MAX_VALUE + " " + Character.isDigit('7'));
        System.out.println(Integer.compare(3, 7) + " " + Boolean.parseBoolean("TRUE"));
    }
}
```

## Exercise: fix the comparison

The function `sameValue` is supposed to say whether two `Integer` values are equal, treating two
`null`s as equal and `null` vs non-null as different. It currently uses `==`. Fix it without
throwing an NPE.

```java exercise id=wrapper-equals
import java.util.Objects;

public class SameValue {
    static boolean sameValue(Integer a, Integer b) {
        // TODO: replace reference comparison with a null-safe value comparison
        return a == b;
    }
    public static void main(String[] args) {
        System.out.println(sameValue(127, 127));
        System.out.println(sameValue(1000, 1000));
        System.out.println(sameValue(null, null));
        System.out.println(sameValue(null, 5));
        System.out.println(sameValue(5, 6));
    }
}
```

```text expect id=wrapper-equals
true
true
true
false
false
```

```java solution id=wrapper-equals
import java.util.Objects;

public class SameValue {
    static boolean sameValue(Integer a, Integer b) {
        return Objects.equals(a, b);
    }
    public static void main(String[] args) {
        System.out.println(sameValue(127, 127));
        System.out.println(sameValue(1000, 1000));
        System.out.println(sameValue(null, null));
        System.out.println(sameValue(null, 5));
        System.out.println(sameValue(5, 6));
    }
}
```

## Exercise: word frequency without NPE

Count how many times each word appears, in alphabetical order, without ever unboxing `null`.
Use `merge` or `getOrDefault`.

```java exercise id=word-count
import java.util.Map;
import java.util.TreeMap;

public class WordCount {
    public static void main(String[] args) {
        String text = "to be or not to be that is the question to";
        Map<String, Integer> freq = new TreeMap<>();
        for (String w : text.split(" ")) {
            // TODO: increment the count for w safely
        }
        for (Map.Entry<String, Integer> e : freq.entrySet()) {
            if (e.getValue() > 1) System.out.println(e.getKey() + "=" + e.getValue());
        }
    }
}
```

```text expect id=word-count
be=2
to=3
```

```java solution id=word-count
import java.util.Map;
import java.util.TreeMap;

public class WordCount {
    public static void main(String[] args) {
        String text = "to be or not to be that is the question to";
        Map<String, Integer> freq = new TreeMap<>();
        for (String w : text.split(" ")) {
            freq.merge(w, 1, Integer::sum);
        }
        for (Map.Entry<String, Integer> e : freq.entrySet()) {
            if (e.getValue() > 1) System.out.println(e.getKey() + "=" + e.getValue());
        }
    }
}
```

## Interview check

- **Why does `Integer a = 127, b = 127; a == b` print `true` but with 128 it prints `false`?**
  > Autoboxing calls `Integer.valueOf`, which returns cached instances for -128..127. Inside the range both variables reference the same object; outside it two distinct objects are allocated and `==` compares references.
- **How do you compare two `Integer` objects correctly?**
  > `a.equals(b)` if `a` is non-null, or `Objects.equals(a, b)` to be null-safe. Or unbox both to `int` when nulls are impossible.
- **When can unboxing throw?**
  > Whenever a `null` wrapper is used where a primitive is needed: arithmetic, `int x = wrapper`, comparisons with `<`, a mixed `Integer`/`int` ternary, or passing it to a method with a primitive parameter. `NullPointerException` results.
- **Why is `Long.valueOf(127).equals(127)` false?**
  > The literal `127` boxes to `Integer`, and `Long.equals` requires the argument to be a `Long`. Type matters, not just numeric value.
- **What is the cost of using `List<Integer>` for a million numbers?**
  > Each element is a separate heap object (~16 bytes) plus a 4–8 byte reference, versus 4 bytes in an `int[]`; and every read/write boxes or unboxes. Use `int[]` or `IntStream` in hot paths.
