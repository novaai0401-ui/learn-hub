---
title: Wildcards and PECS
description: Invariance, ? extends, ? super, unbounded wildcards and the Producer-Extends Consumer-Super rule.
minutes: 13
objectives:
  - Explain why List<Integer> is not a List<Number>
  - Choose ? extends vs ? super using PECS
  - Read signatures like Collections.copy and Comparator.comparing
---

## Generics are invariant

`Integer` is a subtype of `Number`, but `List<Integer>` is **not** a subtype of `List<Number>`.
If it were, you could add a `Double` to a list of integers through the `List<Number>` view.
Arrays are covariant and pay for it at runtime with `ArrayStoreException`.

```java run
import java.util.ArrayList;
import java.util.List;

public class Invariance {
    public static void main(String[] args) {
        Object[] objs = new String[1];       // arrays are covariant: compiles
        try {
            objs[0] = 42;                     // fails at RUNTIME
        } catch (ArrayStoreException e) {
            System.out.println("ArrayStoreException: arrays check at runtime");
        }
        List<Integer> ints = new ArrayList<>();
        // List<Number> nums = ints;          // compile error: generics are invariant
        List<? extends Number> view = ints;  // OK: read-only-ish view
        ints.add(5);
        Number n = view.get(0);
        System.out.println("read through ? extends: " + n);
        // view.add(1);                       // compile error: cannot add to ? extends
    }
}
```

## PECS: Producer Extends, Consumer Super

* A parameter you **read from** (it *produces* `T`s) → `? extends T`.
* A parameter you **write into** (it *consumes* `T`s) → `? super T`.
* Both → plain `T`. Neither (just size, clear) → `?`.

`Collections.copy(List<? super T> dest, List<? extends T> src)` is the textbook example.

```java run
import java.util.ArrayList;
import java.util.List;

public class Pecs {
    static double sum(List<? extends Number> src) {           // producer
        double s = 0;
        for (Number n : src) s += n.doubleValue();
        return s;
    }

    static void fillInts(List<? super Integer> dest, int n) {  // consumer
        for (int i = 1; i <= n; i++) dest.add(i);
    }

    static <T> void copy(List<? super T> dest, List<? extends T> src) {
        for (T t : src) dest.add(t);
    }

    static int size(List<?> anything) { return anything.size(); }

    public static void main(String[] args) {
        System.out.println(sum(List.of(1, 2, 3)));
        System.out.println(sum(List.of(1.5, 2.5)));

        List<Number> nums = new ArrayList<>();
        List<Object> objs = new ArrayList<>();
        fillInts(nums, 3);
        fillInts(objs, 2);
        System.out.println(nums + " " + objs);

        List<Object> all = new ArrayList<>();
        copy(all, List.of("x", "y"));
        copy(all, List.of(7));
        System.out.println(all + " size=" + size(all));
    }
}
```

> Reading from `List<? super Integer>` only gives you `Object`. Writing to `List<? extends Number>`
> is impossible except `null`. That asymmetry is the whole rule.

## Exercise: apply PECS

`pushAll` adds every element of `src` into `dest`; `maxOf` returns the largest element of a list
using a comparator that may be declared for a supertype. Their signatures are too strict. Add
wildcards to the TODO signatures, then uncomment the lines in `main`.

```java exercise id=pecs-push
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class PecsPush {
    // TODO: generalise with wildcards so main compiles
    static <T> void pushAll(List<T> dest, List<T> src) {
        for (T t : src) dest.add(t);
    }

    // TODO: generalise with wildcards so main compiles
    static <T> T maxOf(List<T> src, Comparator<T> cmp) {
        T best = src.get(0);
        for (T t : src) if (cmp.compare(t, best) > 0) best = t;
        return best;
    }

    public static void main(String[] args) {
        List<Number> sink = new ArrayList<>();
        List<Integer> ints = List.of(4, 9, 2);
        // pushAll(sink, ints);
        // Comparator<Number> byDouble = Comparator.comparingDouble(Number::doubleValue);
        // Integer m = maxOf(ints, byDouble);
        System.out.println(sink);
        // System.out.println(m);
    }
}
```

```text expect id=pecs-push
[4, 9, 2]
9
```

```java solution id=pecs-push
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class PecsPush {
    static <T> void pushAll(List<? super T> dest, List<? extends T> src) {
        for (T t : src) dest.add(t);
    }

    static <T> T maxOf(List<? extends T> src, Comparator<? super T> cmp) {
        T best = src.get(0);
        for (T t : src) if (cmp.compare(t, best) > 0) best = t;
        return best;
    }

    public static void main(String[] args) {
        List<Number> sink = new ArrayList<>();
        List<Integer> ints = List.of(4, 9, 2);
        pushAll(sink, ints);
        Comparator<Number> byDouble = Comparator.comparingDouble(Number::doubleValue);
        Integer m = maxOf(ints, byDouble);
        System.out.println(sink);
        System.out.println(m);
    }
}
```

## Interview check

- **Why is `List<Integer>` not assignable to `List<Number>`?**
  > Generics are invariant. Allowing it would let you add a `Double` through the `List<Number>` reference into a list of `Integer`s, breaking type safety.
- **Explain PECS.**
  > Producer Extends, Consumer Super: use `? extends T` for parameters you read `T`s from, `? super T` for parameters you write `T`s into. It maximises the set of argument types a method accepts.
- **What can you add to a `List<? extends Number>`?**
  > Only `null`. The compiler does not know the exact element type, so any concrete `Number` might be wrong.
- **`List<?>` vs `List<Object>`?**
  > `List<Object>` accepts only a list declared with `Object` but you can add anything to it. `List<?>` accepts a list of any type but you cannot add (except `null`); it is for type-agnostic operations.
- **Why does `Comparator.comparing` take `Function<? super T, ? extends U>`?**
  > The key extractor consumes `T` (so a function on a supertype works) and produces `U` (so a subtype result works), PECS on both type parameters.
