---
title: "Creational patterns: singleton, builder, factory"
description: Every singleton variant and its trade-offs, the builder for many-parameter objects, and static factories vs factory method vs abstract factory.
minutes: 14
objectives:
  - Implement thread-safe singletons and explain why enum is the safest
  - Write a builder with validation and an immutable product
  - Distinguish static factory methods, Factory Method and Abstract Factory
---

## Explain it like I'm 10

Creational patterns are well-known recipes for making objects. This lesson covers three. A singleton makes sure there is only ever one of something. A builder helps you make an object that has lots of options. A factory decides which kind of object to make for you.

A singleton is like a school having exactly one head teacher. Everyone who asks "who is the head?" gets the same person. Java's enum is the safest way to guarantee this, because sneaky tricks like reflection or copying cannot make a second one.

A builder is like ordering a pizza step by step: "large, no cheese, add olives, add basil, done". At "done" the shop checks the order makes sense, for example no more than 3 toppings, and then hands you a finished pizza that cannot be changed.

A factory is a post office counter: say "by email" or "by text", and the clerk picks the right service.

Example: asking the notifier factory for "SMS" gives a text sender that says "sms: hello"; asking for "pigeon" is refused.

Words to know:
- **Design pattern**: a reusable, named solution to a common design problem.
- **Singleton**: a class with exactly one instance.
- **Lazy initialization**: creating something only when it is first needed.
- **Builder**: an object that collects options step by step, then builds the result.
- **Factory**: code that decides which concrete class to create.
- **Immutable**: cannot be changed after it is built.

## Singleton variants

| Variant | Lazy | Thread-safe | Notes |
|---|---|---|---|
| Eager `static final` field | no | yes (class init) | simplest; fine unless construction is expensive |
| `synchronized getInstance()` | yes | yes | lock on every call |
| Double-checked locking | yes | yes **with `volatile`** | see the concurrency module |
| **Initialization-on-demand holder** | yes | yes | JVM class init guarantees; no locking cost |
| **`enum` singleton** | at first use of the enum | yes | serialization- and reflection-proof (Effective Java item 3) |

Breaking non-enum singletons: **reflection** (`setAccessible(true)` on the private constructor),
**serialization** (deserialising creates a new instance unless you add `readResolve`), **cloning**,
and multiple **class loaders**. In DI frameworks you rarely hand-roll singletons: Spring beans
are singletons per container by default, and they're easier to test.

```java run
import java.lang.reflect.Constructor;

class EagerConfig {
    private static final EagerConfig INSTANCE = new EagerConfig();
    private EagerConfig() { }
    static EagerConfig get() { return INSTANCE; }
}

class HolderConfig {
    private HolderConfig() { System.out.println("HolderConfig created"); }
    private static class Holder { static final HolderConfig INSTANCE = new HolderConfig(); }
    static HolderConfig get() { return Holder.INSTANCE; }    // Holder initialised on first call
}

enum Registry {
    INSTANCE;
    private int counter;
    int next() { return ++counter; }
}

public class Singletons {
    public static void main(String[] args) throws Exception {
        System.out.println(EagerConfig.get() == EagerConfig.get());
        System.out.println("before first HolderConfig.get()");
        System.out.println(HolderConfig.get() == HolderConfig.get());
        System.out.println(Registry.INSTANCE.next() + " " + Registry.INSTANCE.next());

        Constructor<EagerConfig> c = EagerConfig.class.getDeclaredConstructor();
        c.setAccessible(true);
        System.out.println("reflection broke eager singleton: " + (c.newInstance() != EagerConfig.get()));
        try {
            Constructor<?> ec = Registry.class.getDeclaredConstructors()[0];
            ec.setAccessible(true);
            ec.newInstance("X", 1);
        } catch (Exception e) {
            System.out.println("enum resists reflection: " + e.getClass().getSimpleName());
        }
    }
}
```

## Builder

Use a builder when a constructor has many parameters, several optional (the *telescoping
constructor* problem). It reads like named arguments, validates in `build()`, and yields an
**immutable** object.

```java run
import java.util.*;

final class HttpRequest {
    private final String method, url;
    private final Map<String, String> headers;
    private final int timeoutMs;

    private HttpRequest(Builder b) {
        this.method = b.method; this.url = b.url;
        this.headers = Collections.unmodifiableMap(new TreeMap<>(b.headers));
        this.timeoutMs = b.timeoutMs;
    }
    static Builder builder(String url) { return new Builder(url); }
    @Override public String toString() { return method + " " + url + " " + headers + " timeout=" + timeoutMs; }

    static final class Builder {
        private final String url;                 // required
        private String method = "GET";             // optional with defaults
        private final Map<String, String> headers = new HashMap<>();
        private int timeoutMs = 1000;

        private Builder(String url) { this.url = Objects.requireNonNull(url); }
        Builder method(String m) { this.method = m; return this; }
        Builder header(String k, String v) { headers.put(k, v); return this; }
        Builder timeoutMs(int t) { this.timeoutMs = t; return this; }
        HttpRequest build() {
            if (timeoutMs <= 0) throw new IllegalStateException("timeout must be positive");
            if (method.equals("GET") && headers.containsKey("Content-Type"))
                throw new IllegalStateException("GET with a body type?");
            return new HttpRequest(this);
        }
    }
}

public class BuilderDemo {
    public static void main(String[] args) {
        System.out.println(HttpRequest.builder("/users").build());
        System.out.println(HttpRequest.builder("/users").method("POST")
            .header("Content-Type", "application/json").header("Accept", "*/*").timeoutMs(500).build());
        try {
            HttpRequest.builder("/x").timeoutMs(0).build();
        } catch (IllegalStateException e) {
            System.out.println("invalid: " + e.getMessage());
        }
    }
}
```

## Factories

* **Static factory method** (`List.of`, `Integer.valueOf`, `Optional.empty`): named, can cache
  instances, can return a subtype. Not the GoF pattern but the most common.
* **Factory Method** (GoF): a superclass defines `createX()`, subclasses decide the concrete type.
* **Abstract Factory**: an interface producing *families* of related objects (e.g. `UiFactory`
  with `button()` and `checkbox()` for each theme).

## Exercise: notification factory

Implement `NotifierFactory.create(String channel)` returning an `EmailNotifier`, `SmsNotifier` or
`PushNotifier` for `"email"`, `"sms"`, `"push"` (case-insensitive) and throwing
`IllegalArgumentException("unknown channel: <c>")` otherwise. Use a switch expression.

```java exercise id=notifier-factory
interface Notifier { String send(String msg); }
class EmailNotifier implements Notifier { public String send(String m) { return "email: " + m; } }
class SmsNotifier implements Notifier { public String send(String m) { return "sms: " + m; } }
class PushNotifier implements Notifier { public String send(String m) { return "push: " + m; } }

class NotifierFactory {
    static Notifier create(String channel) {
        // TODO
        return m -> "";
    }
}

public class NotifierFactoryDemo {
    public static void main(String[] args) {
        for (String c : new String[] { "email", "SMS", "push", "pigeon" }) {
            try {
                System.out.println(NotifierFactory.create(c).send("hello"));
            } catch (IllegalArgumentException e) {
                System.out.println(e.getMessage());
            }
        }
    }
}
```

```text expect id=notifier-factory
email: hello
sms: hello
push: hello
unknown channel: pigeon
```

```java solution id=notifier-factory
interface Notifier { String send(String msg); }
class EmailNotifier implements Notifier { public String send(String m) { return "email: " + m; } }
class SmsNotifier implements Notifier { public String send(String m) { return "sms: " + m; } }
class PushNotifier implements Notifier { public String send(String m) { return "push: " + m; } }

class NotifierFactory {
    static Notifier create(String channel) {
        return switch (channel.toLowerCase()) {
            case "email" -> new EmailNotifier();
            case "sms" -> new SmsNotifier();
            case "push" -> new PushNotifier();
            default -> throw new IllegalArgumentException("unknown channel: " + channel);
        };
    }
}

public class NotifierFactoryDemo {
    public static void main(String[] args) {
        for (String c : new String[] { "email", "SMS", "push", "pigeon" }) {
            try {
                System.out.println(NotifierFactory.create(c).send("hello"));
            } catch (IllegalArgumentException e) {
                System.out.println(e.getMessage());
            }
        }
    }
}
```

## Exercise: pizza builder

Complete the `Pizza.Builder`: `size` is required (constructor), `cheese` defaults to `true`,
`toppings` accumulate in insertion order; `build()` throws
`IllegalStateException("too many toppings")` beyond 3.

```java exercise id=pizza-builder
import java.util.*;

final class Pizza {
    private final String size;
    private final boolean cheese;
    private final List<String> toppings;

    private Pizza(Builder b) {
        this.size = b.size; this.cheese = b.cheese; this.toppings = List.copyOf(b.toppings);
    }
    @Override public String toString() { return size + " cheese=" + cheese + " " + toppings; }

    static final class Builder {
        private final String size;
        private boolean cheese = true;
        private final List<String> toppings = new ArrayList<>();
        Builder(String size) { this.size = size; }
        Builder noCheese() { /* TODO */ return this; }
        Builder topping(String t) { /* TODO */ return this; }
        Pizza build() { /* TODO: validate */ return new Pizza(this); }
    }
}

public class PizzaBuilder {
    public static void main(String[] args) {
        System.out.println(new Pizza.Builder("large").topping("olive").topping("basil").build());
        System.out.println(new Pizza.Builder("small").noCheese().build());
        try {
            new Pizza.Builder("medium").topping("a").topping("b").topping("c").topping("d").build();
            System.out.println("built");
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

```text expect id=pizza-builder
large cheese=true [olive, basil]
small cheese=false []
too many toppings
```

```java solution id=pizza-builder
import java.util.*;

final class Pizza {
    private final String size;
    private final boolean cheese;
    private final List<String> toppings;

    private Pizza(Builder b) {
        this.size = b.size; this.cheese = b.cheese; this.toppings = List.copyOf(b.toppings);
    }
    @Override public String toString() { return size + " cheese=" + cheese + " " + toppings; }

    static final class Builder {
        private final String size;
        private boolean cheese = true;
        private final List<String> toppings = new ArrayList<>();
        Builder(String size) { this.size = size; }
        Builder noCheese() { this.cheese = false; return this; }
        Builder topping(String t) { toppings.add(t); return this; }
        Pizza build() {
            if (toppings.size() > 3) throw new IllegalStateException("too many toppings");
            return new Pizza(this);
        }
    }
}

public class PizzaBuilder {
    public static void main(String[] args) {
        System.out.println(new Pizza.Builder("large").topping("olive").topping("basil").build());
        System.out.println(new Pizza.Builder("small").noCheese().build());
        try {
            new Pizza.Builder("medium").topping("a").topping("b").topping("c").topping("d").build();
            System.out.println("built");
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

## Interview check

- **What is the best way to implement a singleton in Java?**
  > A single-element `enum`: thread-safe via class initialization, and immune to reflection and serialization attacks. If laziness matters and an enum doesn't fit, use the initialization-on-demand holder idiom.
- **How can a singleton be broken?**
  > Reflection calling the private constructor, deserialization without `readResolve`, `clone`, and loading the class in multiple class loaders. Enum singletons avoid the first three.
- **Why are singletons considered an anti-pattern sometimes?**
  > They are global mutable state, hide dependencies, and make unit testing hard. Prefer dependency injection with container-managed single instances.
- **When would you use a builder?**
  > For objects with many parameters, especially optional ones, to avoid telescoping constructors and to build immutable objects with validation in one place. Lombok `@Builder` or records with static factories are common alternatives.
- **Static factory method vs constructor?**
  > Factories have descriptive names, can return cached instances or subtypes, and can hide implementation classes. Downsides: not discoverable as constructors, and classes with only private constructors can't be subclassed.
