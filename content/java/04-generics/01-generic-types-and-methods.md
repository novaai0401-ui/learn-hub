---
title: Generic types and methods
description: Why generics exist, writing generic classes and methods, type inference, and bounded type parameters.
minutes: 12
objectives:
  - Write a generic class and a generic method
  - Use bounded type parameters such as <T extends Comparable<T>>
  - Explain what the compiler checks that raw types do not
---

## Explain it like I'm 10

Generics let you write one container or one helper that works for many kinds of things, while Java still checks that you only put the right kind in. You write the kind in angle brackets, like a list of Strings.

Think of labelled storage jars. A jar labelled "marbles" will refuse a sock at the door. Without labels, anything goes in, and you only find the sock much later when you reach in expecting a marble. Generics are the labels, and Java checks them before the program runs.

You can also say "this jar is for anything that can be compared", so a helper can safely ask "which one is bigger?" That is a bounded type.

Example: a Box of String holds "hello" and gives back a String, no guessing. A helper "max" works on [3, 9, 4] giving 9, and on ["pear", "apple", "zebra"] giving "zebra", because numbers and words both know how to compare themselves.

Words to know:
- **Generic type**: a class with a type slot, such as Box of T.
- **Type parameter (T)**: the placeholder for the real type you pick later.
- **Generic method**: a method with its own type slot.
- **Bounded type**: a type slot limited to certain kinds, such as "must be Comparable".
- **Raw type**: using a generic class without a label, which turns the checks off.
- **Compile time**: when Java checks your code, before it runs.

## Why generics

Before Java 5, collections held `Object`, so every read needed a cast and a wrong element blew up
far from where it was inserted. Generics move that check to **compile time**: a `List<String>`
cannot accept an `Integer`, and reads need no cast.

```java run
import java.util.ArrayList;
import java.util.List;

class Box<T> {
    private T value;
    Box(T value) { this.value = value; }
    T get() { return value; }
    <R> Box<R> map(java.util.function.Function<T, R> f) { return new Box<>(f.apply(value)); }
}

class Pair<K, V> {
    final K key; final V value;
    Pair(K key, V value) { this.key = key; this.value = value; }
    @Override public String toString() { return "(" + key + ", " + value + ")"; }
}

public class GenericsIntro {
    // Generic method: the type parameter is declared before the return type
    static <T> T firstOrDefault(List<T> list, T fallback) {
        return list.isEmpty() ? fallback : list.get(0);
    }

    public static void main(String[] args) {
        Box<String> b = new Box<>("hello");          // diamond: T inferred as String
        Box<Integer> len = b.map(String::length);
        System.out.println(b.get().toUpperCase() + " " + len.get());

        Pair<String, Integer> p = new Pair<>("age", 42);
        System.out.println(p);

        List<String> names = new ArrayList<>();
        System.out.println(firstOrDefault(names, "nobody"));
        names.add("Ada");
        System.out.println(firstOrDefault(names, "nobody"));

        // Raw types compile with a warning and defeat the check:
        List raw = names;
        raw.add(7);                                     // heap pollution
        try {
            String s = names.get(1);                    // ClassCastException here, far from the bug
        } catch (ClassCastException e) {
            System.out.println("CCE from raw type");
        }
    }
}
```

## Bounded type parameters

`<T extends Bound>` restricts `T` and lets you call the bound's methods. Multiple bounds use `&`,
with a class first: `<T extends Number & Comparable<T>>`.

```java run
import java.util.List;

public class Bounded {
    static <T extends Comparable<T>> T max(List<T> items) {
        T best = items.get(0);
        for (T t : items) if (t.compareTo(best) > 0) best = t;
        return best;
    }

    static <T extends Number> double sum(List<T> nums) {
        double s = 0;
        for (T n : nums) s += n.doubleValue();       // allowed: T is a Number
        return s;
    }

    public static void main(String[] args) {
        System.out.println(max(List.of(3, 9, 4)));
        System.out.println(max(List.of("pear", "apple", "zebra")));
        System.out.println(sum(List.of(1, 2.5, 3L)));
        // max(List.of(new Object()));   // compile error: Object is not Comparable
    }
}
```

> Generic type parameters must be reference types: `List<int>` is illegal, use `List<Integer>`
> (and mind autoboxing costs). Static fields cannot use the class's `T`, because `T` belongs to
> instances.

## Exercise: generic swap and count

Implement `swap` to exchange two positions in any array, and `countGreater` to count elements
strictly greater than `threshold` for any `Comparable` type.

```java exercise id=generic-swap
import java.util.Arrays;

public class GenericSwap {
    static <T> void swap(T[] arr, int i, int j) {
        // TODO
    }

    static <T extends Comparable<T>> int countGreater(T[] arr, T threshold) {
        // TODO
        return 0;
    }

    public static void main(String[] args) {
        String[] s = { "a", "b", "c" };
        swap(s, 0, 2);
        System.out.println(Arrays.toString(s));
        Integer[] n = { 5, 1, 8, 3, 9 };
        System.out.println(countGreater(n, 4));
        System.out.println(countGreater(s, "a"));
    }
}
```

```text expect id=generic-swap
[c, b, a]
3
2
```

```java solution id=generic-swap
import java.util.Arrays;

public class GenericSwap {
    static <T> void swap(T[] arr, int i, int j) {
        T tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }

    static <T extends Comparable<T>> int countGreater(T[] arr, T threshold) {
        int c = 0;
        for (T t : arr) if (t.compareTo(threshold) > 0) c++;
        return c;
    }

    public static void main(String[] args) {
        String[] s = { "a", "b", "c" };
        swap(s, 0, 2);
        System.out.println(Arrays.toString(s));
        Integer[] n = { 5, 1, 8, 3, 9 };
        System.out.println(countGreater(n, 4));
        System.out.println(countGreater(s, "a"));
    }
}
```

## Interview check

- **What problem do generics solve?**
  > Compile-time type safety for containers and algorithms: wrong element types are rejected by the compiler and reads need no casts, instead of a `ClassCastException` at runtime far from the bug.
- **What is a raw type and why avoid it?**
  > Using a generic type without arguments (`List`). It disables generic checks, allows heap pollution, and exists only for pre-Java-5 compatibility.
- **What does `<T extends Comparable<T>>` mean?**
  > `T` must implement `Comparable` of itself, so the method can call `compareTo` on `T` values. Often relaxed to `<T extends Comparable<? super T>>` so subclasses of a comparable type also work.
- **Can you write `List<int>`?**
  > No, type arguments must be reference types. Use the wrapper (`List<Integer>`) or a primitive specialization like `IntStream`.
