---
title: Optional done right
description: What Optional is for, map/flatMap/filter/orElse chains, orElse vs orElseGet, and the anti-patterns interviewers look for.
minutes: 10
objectives:
  - Use Optional as a return type to model absence
  - Chain map, flatMap, filter and the orElse family
  - Avoid Optional fields, parameters and get() without a check
---

## Purpose

`Optional<T>` is a **return type** that says "there may be no result" so callers cannot forget the
empty case. It is *not* a general null replacement: don't use it for fields, method parameters,
or collections (return an empty list instead). It is not `Serializable`.

```java run
import java.util.*;

record User(String name, String email) {}

public class OptionalDemo {
    static final Map<Integer, User> DB = Map.of(
        1, new User("ada", "ada@x.com"),
        2, new User("bob", null));

    static Optional<User> findUser(int id) { return Optional.ofNullable(DB.get(id)); }

    static String expensiveDefault() {
        System.out.println("  (computing default)");
        return "default";
    }

    public static void main(String[] args) {
        for (int id : new int[] { 1, 2, 3 }) {
            String domain = findUser(id)
                .map(User::email)                     // Optional<String>, empty if email null
                .filter(e -> e.contains("@"))
                .map(e -> e.substring(e.indexOf('@') + 1))
                .orElse("no-domain");
            System.out.println(id + " -> " + domain);
        }

        System.out.println("orElse:");
        String a = Optional.of("present").orElse(expensiveDefault());          // ALWAYS evaluates
        System.out.println("orElseGet:");
        String b = Optional.of("present").orElseGet(OptionalDemo::expensiveDefault); // lazy
        System.out.println(a + " " + b);

        findUser(1).ifPresentOrElse(u -> System.out.println("hi " + u.name()), () -> System.out.println("none"));

        try {
            findUser(9).orElseThrow(() -> new NoSuchElementException("user 9 missing"));
        } catch (NoSuchElementException e) {
            System.out.println(e.getMessage());
        }

        // flatMap when the mapper already returns Optional
        Optional<Optional<User>> nested = Optional.of(1).map(OptionalDemo::findUser);
        Optional<User> flat = Optional.of(1).flatMap(OptionalDemo::findUser);
        System.out.println(nested.isPresent() + " " + flat.map(User::name).orElse("?"));

        // Optional.of(null) throws NPE: use ofNullable for maybe-null values
        try { Optional.of(null); } catch (NullPointerException e) { System.out.println("of(null) -> NPE"); }
    }
}
```

## Anti-patterns

| Smell | Better |
|---|---|
| `if (opt.isPresent()) return opt.get();` | `opt.map(...).orElse(...)` |
| `opt.get()` with no check | `orElseThrow()` (Java 10+ no-arg version reads honestly) |
| `Optional<List<T>>` | return an empty list |
| Optional fields / parameters | nullable field + Optional getter, or overloads |
| `orElse(computeSomething())` | `orElseGet(() -> computeSomething())` |
| `Optional<Integer>` in hot code | `OptionalInt` |

## Exercise: config lookup

`lookup` returns the value for a key or empty. Implement `port` so it returns the parsed port when
the key exists and is a number between 1 and 65535, otherwise `8080`. Use only Optional chaining
(no `if`, no `isPresent`).

```java exercise id=optional-port
import java.util.*;

public class OptionalPort {
    static Optional<String> lookup(Map<String, String> cfg, String key) {
        return Optional.ofNullable(cfg.get(key));
    }

    static boolean isNumber(String s) { return s.matches("\\d+"); }

    static int port(Map<String, String> cfg) {
        // TODO
        return 0;
    }

    public static void main(String[] args) {
        System.out.println(port(Map.of("port", "9000")));
        System.out.println(port(Map.of("port", "abc")));
        System.out.println(port(Map.of("port", "70000")));
        System.out.println(port(Map.of()));
    }
}
```

```text expect id=optional-port
9000
8080
8080
8080
```

```java solution id=optional-port
import java.util.*;

public class OptionalPort {
    static Optional<String> lookup(Map<String, String> cfg, String key) {
        return Optional.ofNullable(cfg.get(key));
    }

    static boolean isNumber(String s) { return s.matches("\\d+"); }

    static int port(Map<String, String> cfg) {
        return lookup(cfg, "port")
            .filter(OptionalPort::isNumber)
            .map(Integer::parseInt)
            .filter(p -> p >= 1 && p <= 65535)
            .orElse(8080);
    }

    public static void main(String[] args) {
        System.out.println(port(Map.of("port", "9000")));
        System.out.println(port(Map.of("port", "abc")));
        System.out.println(port(Map.of("port", "70000")));
        System.out.println(port(Map.of()));
    }
}
```

## Interview check

- **What is Optional for?**
  > A return type that makes possible absence explicit in the API, forcing the caller to decide what to do when there is no value. It is not meant to replace every null.
- **`orElse` vs `orElseGet`?**
  > `orElse(x)` evaluates `x` eagerly even when a value is present; `orElseGet(supplier)` calls the supplier only when empty. Use `orElseGet` for anything expensive or side-effecting.
- **`map` vs `flatMap` on Optional?**
  > `map` wraps the mapper's result in an Optional; if the mapper already returns Optional, `map` gives `Optional<Optional<T>>`, so use `flatMap` to flatten.
- **Why not use Optional as a field or parameter?**
  > It adds allocation and indirection, isn't Serializable, and as a parameter forces callers to wrap values while still allowing a null Optional. The designers intended it for return types.
