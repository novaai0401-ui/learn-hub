---
title: Type erasure and its consequences
description: What the compiler erases, bridge methods, why you cannot new T(), generic arrays, and the type-token workaround.
minutes: 12
objectives:
  - Describe what type erasure removes and what survives
  - List the things you cannot do with a type parameter
  - Use a Class<T> type token to recover runtime type information
---

## Explain it like I'm 10

Java checks generic labels while it compiles your code, and then throws the labels away. When the program runs, a list of Strings and a list of Integers look exactly the same. This throwing-away is called type erasure.

Think of a teacher checking that every student has the right name tag before boarding the bus. Once everyone is checked and seated, the tags are collected. So anything that needs the tag during the ride, like "make me a new student of this tag's kind", cannot work.

That is why, inside generic code, you cannot say "make a new T" or "is this thing a T?". The fix is to carry the tag yourself: pass in a class object, like String.class, or a little factory that knows how to make one.

Example: a bag told "String.class" can sort the mixed pile "a", 1, "b", 2.0 and keep only "a" and "b", because it still holds the real tag.

Where the picture stops working: some label information is kept on the class's own written plans, which tools like reflection can read; only the labels on individual objects are gone.

Words to know:
- **Type erasure**: removing generic type information after compiling.
- **Type token**: a Class object passed in to remember a type at runtime.
- **Bridge method**: a hidden method Java adds so overriding still works after erasure.
- **Reified**: keeps its real type at runtime, as arrays do.
- **Runtime**: while the program is actually running.

## What erasure does

Generics are a **compile-time** feature. After checking, `javac` replaces each type parameter with
its bound (`Object` if unbounded), inserts casts at use sites, and emits **bridge methods** to keep
polymorphism working. At runtime `List<String>` and `List<Integer>` are the same class.

```java run
import java.util.ArrayList;
import java.util.List;

public class Erasure {
    public static void main(String[] args) {
        List<String> a = new ArrayList<>();
        List<Integer> b = new ArrayList<>();
        System.out.println(a.getClass() == b.getClass());    // true: one runtime class
        System.out.println(a.getClass().getName());

        // instanceof with a parameterized type is illegal; only the raw / wildcard form works
        Object o = a;
        System.out.println(o instanceof List<?>);
        // if (o instanceof List<String>) {}   // compile error: cannot check erased type
    }
}
```

## Things you cannot do with `T`

| Illegal | Why | Workaround |
|---|---|---|
| `new T()` | `T` is erased to `Object` | pass a `Supplier<T>` or `Class<T>` |
| `new T[n]` | arrays need their element type at runtime | `(T[]) new Object[n]` internally, or `Array.newInstance(cls, n)` |
| `x instanceof T` | no `T` at runtime | `cls.isInstance(x)` |
| `static T field` | `T` is per-instance | make the method generic instead |
| overload `m(List<String>)` and `m(List<Integer>)` | same erasure: name clash | different method names |
| `catch (T e)` | exception handling is runtime | none |

```java run
import java.lang.reflect.Array;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

class TypedBag<T> {
    private final Class<T> type;               // type token keeps T alive at runtime
    private final List<T> items = new ArrayList<>();
    TypedBag(Class<T> type) { this.type = type; }

    void addIfMatches(Object o) {
        if (type.isInstance(o)) items.add(type.cast(o));
    }

    @SuppressWarnings("unchecked")
    T[] toArray() {
        T[] arr = (T[]) Array.newInstance(type, items.size());
        return items.toArray(arr);
    }
}

public class TypeTokens {
    static <T> List<T> nCopies(int n, Supplier<T> factory) {
        List<T> out = new ArrayList<>();
        for (int i = 0; i < n; i++) out.add(factory.get());   // instead of new T()
        return out;
    }

    public static void main(String[] args) {
        TypedBag<String> bag = new TypedBag<>(String.class);
        for (Object o : new Object[] { "a", 1, "b", 2.0 }) bag.addIfMatches(o);
        String[] arr = bag.toArray();
        System.out.println(arr.length + " " + String.join(",", arr) + " " + arr.getClass().getSimpleName());

        List<StringBuilder> sbs = nCopies(3, StringBuilder::new);
        System.out.println(sbs.size() + " distinct=" + (sbs.get(0) != sbs.get(1)));
    }
}
```

> **What survives erasure?** Generic signatures of classes, fields and methods are kept in class
> file metadata, which is why reflection and frameworks like Jackson (`TypeReference<List<User>>`)
> and Spring (`ParameterizedTypeReference`) can read them via an anonymous subclass. The type
> arguments of a *local variable's object* are gone.

## Exercise: type-safe heterogeneous container

Implement a `Favorites` container (Effective Java item 33) where keys are `Class<T>` objects and
`get` returns a correctly typed value without casts at the call site.

```java exercise id=hetero-container
import java.util.HashMap;
import java.util.Map;

class Favorites {
    private final Map<Class<?>, Object> map = new HashMap<>();

    <T> void put(Class<T> type, T value) {
        // TODO
    }

    <T> T get(Class<T> type) {
        // TODO: use type.cast
        return null;
    }
}

public class HeteroContainer {
    public static void main(String[] args) {
        Favorites f = new Favorites();
        f.put(String.class, "Java");
        f.put(Integer.class, 17);
        String s = f.get(String.class);
        Integer i = f.get(Integer.class);
        System.out.println(s + " " + i);
        System.out.println(f.get(Double.class));
    }
}
```

```text expect id=hetero-container
Java 17
null
```

```java solution id=hetero-container
import java.util.HashMap;
import java.util.Map;

class Favorites {
    private final Map<Class<?>, Object> map = new HashMap<>();

    <T> void put(Class<T> type, T value) {
        map.put(type, type.cast(value));
    }

    <T> T get(Class<T> type) {
        return type.cast(map.get(type));
    }
}

public class HeteroContainer {
    public static void main(String[] args) {
        Favorites f = new Favorites();
        f.put(String.class, "Java");
        f.put(Integer.class, 17);
        String s = f.get(String.class);
        Integer i = f.get(Integer.class);
        System.out.println(s + " " + i);
        System.out.println(f.get(Double.class));
    }
}
```

## Interview check

- **What is type erasure?**
  > The compiler checks generic types, then replaces type parameters with their bounds, inserts casts and bridge methods. The runtime has no knowledge of type arguments; it was chosen for backward compatibility with pre-generics bytecode.
- **Why can't you create `new T[]`?**
  > Arrays are reified: they check element stores at runtime and need the concrete component type, which erasure removed. Use `Array.newInstance(Class<T>, n)` or a `List<T>`.
- **What is a bridge method?**
  > A synthetic method the compiler generates when a subclass overrides a generic method with a more specific type (e.g. `compareTo(Object)` delegating to `compareTo(String)`), so dynamic dispatch still works after erasure.
- **How does Jackson deserialize into `List<User>` if types are erased?**
  > You pass an anonymous subclass `new TypeReference<List<User>>(){}`; the superclass's generic signature is stored in the class file and read via `getGenericSuperclass()`.
- **Can you overload `void f(List<String>)` and `void f(List<Integer>)`?**
  > No, both erase to `f(List)`, a name clash at compile time.
