---
title: "@Primary, @Qualifier and circular dependencies"
description: How the container chooses among several candidates, how it detects a cycle, and why Boot 2.6+ refuses to start on circular references.
minutes: 13
objectives:
  - Resolve ambiguity with @Primary, @Qualifier and parameter names
  - Explain how singleton cycles were historically "resolved" and why Boot now forbids them
  - Implement cycle detection in the mini container
---

## Explain it like I'm 10

Sometimes Spring finds two beans that could fill the same need and has to pick one. And sometimes two beans need each other, which makes a loop. This lesson covers how Spring chooses and how it notices loops.

Think of asking for "a pen" when there is a blue pen and a red pen. Marking one as the usual choice (@Primary) or saying "the red one" by name (@Qualifier) settles it. A loop is like two children each refusing to sit until the other sits first; nobody ever sits.

Tiny example: PoliteGreeter and CasualGreeter both fit the Greeter role. Without a hint, Spring stops with an error. Mark CasualGreeter @Primary and it is chosen. If A needs B in its constructor and B needs A, neither can ever be built, so startup fails. Old Spring could patch up loops made with fields or setters, but Spring Boot 2.6 and later refuses those too by default.

**Words to know**
- **Candidate**: a bean that matches the type being asked for.
- **@Primary**: marks the default bean when there are several candidates.
- **@Qualifier**: picks a bean by a name or label.
- **Injection point**: the constructor parameter or field that needs a bean.
- **Circular dependency**: beans that depend on each other in a loop.
- **Cycle detection**: noticing a loop while building beans.

## Several beans, one injection point

`GreetingService` needs a `Greeter`; two components implement it. Resolution order:

1. **Type** — collect all beans assignable to the parameter type.
2. If more than one: prefer the one marked **`@Primary`**.
3. If still ambiguous: a **`@Qualifier("name")`** on the injection point must match a qualifier or bean name.
4. Last resort: a bean whose **name equals the parameter name** (fragile; relies on `-parameters` compiler flag).
5. Otherwise `NoUniqueBeanDefinitionException`.

```java
@Component("politeGreeter") class PoliteGreeter implements Greeter { ... }
@Component("casualGreeter") @Primary class CasualGreeter implements Greeter { ... }

@Service class GreetingService {
    GreetingService(Greeter greeter) { ... }                     // gets CasualGreeter (primary)
}
@Service class FormalLetters {
    FormalLetters(@Qualifier("politeGreeter") Greeter g) { ... } // explicit override
}
@Service class Broadcast {
    Broadcast(List<Greeter> all) { ... }                         // ALL implementations, ordered by @Order
    Broadcast(Map<String, Greeter> byName) { ... }               // bean name -> bean
}
```

Custom qualifiers (`@interface Polite { }` meta-annotated with `@Qualifier`) are type-safe and refactor-friendly.

> **Practice in the workbench:** Lab 01 requires exactly this. Two `Greeter` components, one `@Primary`,
> and a `GreetingService` that receives the primary one. `mvn -Dtest=Lab01* test`.

## Circular dependencies

`A` needs `B`, `B` needs `A`. With constructor injection it is impossible to construct either, and Spring throws
`BeanCurrentlyInCreationException`. With field/setter injection, old Spring would "resolve" it: create `A` (empty),
put a reference in an *early singleton cache*, create `B` with that half-built `A`, then finish `A`. It works —
until `A` is proxied (AOP), at which point `B` may hold the raw object rather than the proxy, and `@Transactional`
on `A` silently stops working for calls from `B`.

Spring Boot 2.6 therefore set `spring.main.allow-circular-references=false` by default. The cure is design:
extract the shared piece into a third bean, use events, or inject `ObjectProvider<B>` / `@Lazy B b` to defer the lookup.

## Resolution and cycle detection in plain Java

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE) @interface Component { String value() default ""; }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE) @interface Primary {}
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface Qualifier { String value(); }

interface Greeter { String greet(String n); }
@Component("politeGreeter") class PoliteGreeter implements Greeter { public String greet(String n) { return "Good day, " + n + "."; } }
@Component("casualGreeter") @Primary class CasualGreeter implements Greeter { public String greet(String n) { return "Hey " + n + "!"; } }
@Component class GreetingService { final Greeter g; GreetingService(Greeter g) { this.g = g; } }
@Component class FormalLetters { final Greeter g; FormalLetters(@Qualifier("politeGreeter") Greeter g) { this.g = g; } }

class Resolver {
    private final List<Class<?>> defs;
    Resolver(Class<?>... scanned) { defs = Arrays.asList(scanned); }

    static String nameOf(Class<?> c) {
        String v = c.getAnnotation(Component.class).value();
        if (!v.isEmpty()) return v;
        String s = c.getSimpleName();
        return Character.toLowerCase(s.charAt(0)) + s.substring(1);
    }

    Class<?> resolve(Class<?> wanted, Qualifier qualifier) {
        List<Class<?>> candidates = new ArrayList<>();
        for (Class<?> c : defs) if (wanted.isAssignableFrom(c)) candidates.add(c);
        if (candidates.isEmpty()) throw new IllegalStateException("NoSuchBeanDefinition: " + wanted.getSimpleName());
        if (qualifier != null) {
            for (Class<?> c : candidates) if (nameOf(c).equals(qualifier.value())) return c;
            throw new IllegalStateException("No bean named " + qualifier.value());
        }
        if (candidates.size() == 1) return candidates.get(0);
        List<Class<?>> primaries = new ArrayList<>();
        for (Class<?> c : candidates) if (c.isAnnotationPresent(Primary.class)) primaries.add(c);
        if (primaries.size() == 1) return primaries.get(0);
        throw new IllegalStateException("NoUniqueBeanDefinition: " + wanted.getSimpleName() + " expected single matching bean but found " + candidates.size());
    }

    Object create(Class<?> type) throws Exception {
        Constructor<?> ctor = type.getDeclaredConstructors()[0];
        Parameter[] params = ctor.getParameters();
        Object[] args = new Object[params.length];
        for (int i = 0; i < params.length; i++) {
            Class<?> impl = resolve(params[i].getType(), params[i].getAnnotation(Qualifier.class));
            System.out.println(type.getSimpleName() + " param " + params[i].getType().getSimpleName() + " -> " + nameOf(impl));
            args[i] = create(impl);
        }
        return ctor.newInstance(args);
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        Resolver r = new Resolver(PoliteGreeter.class, CasualGreeter.class, GreetingService.class, FormalLetters.class);
        GreetingService gs = (GreetingService) r.create(GreetingService.class);
        FormalLetters fl = (FormalLetters) r.create(FormalLetters.class);
        System.out.println(gs.g.greet("Ada"));
        System.out.println(fl.g.greet("Ada"));
    }
}
```

## Exercise 1: detect the cycle

Add an "in creation" set to `create`. If a type is requested while already being created, throw
`IllegalStateException("BeanCurrentlyInCreationException: " + chain)` where `chain` lists the simple names from the
first bean to the repeated one joined by `" -> "`. Remove the type from the set once created.

```java exercise id=cycle-detection
import java.lang.reflect.*;
import java.util.*;

class OrderService { OrderService(PaymentService p) {} }
class PaymentService { PaymentService(FraudService f) {} }
class FraudService { FraudService(OrderService o) {} }

class Container {
    private final LinkedHashSet<Class<?>> inCreation = new LinkedHashSet<>();

    Object create(Class<?> type) throws Exception {
        // TODO: if `type` is already in `inCreation`, build the chain (inCreation in order, then `type` again) and throw
        // TODO: add to inCreation before resolving constructor args; remove after instantiation
        Constructor<?> ctor = type.getDeclaredConstructors()[0];
        Object[] args = new Object[ctor.getParameterCount()];
        Class<?>[] types = ctor.getParameterTypes();
        for (int i = 0; i < args.length; i++) args[i] = create(types[i]);
        return ctor.newInstance(args);
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        try {
            new Container().create(OrderService.class);
            System.out.println("created");
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

```text expect id=cycle-detection
BeanCurrentlyInCreationException: OrderService -> PaymentService -> FraudService -> OrderService
```

```java solution id=cycle-detection
import java.lang.reflect.*;
import java.util.*;

class OrderService { OrderService(PaymentService p) {} }
class PaymentService { PaymentService(FraudService f) {} }
class FraudService { FraudService(OrderService o) {} }

class Container {
    private final LinkedHashSet<Class<?>> inCreation = new LinkedHashSet<>();

    Object create(Class<?> type) throws Exception {
        if (inCreation.contains(type)) {
            StringBuilder chain = new StringBuilder();
            for (Class<?> c : inCreation) chain.append(c.getSimpleName()).append(" -> ");
            chain.append(type.getSimpleName());
            throw new IllegalStateException("BeanCurrentlyInCreationException: " + chain);
        }
        inCreation.add(type);
        Constructor<?> ctor = type.getDeclaredConstructors()[0];
        Object[] args = new Object[ctor.getParameterCount()];
        Class<?>[] types = ctor.getParameterTypes();
        for (int i = 0; i < args.length; i++) args[i] = create(types[i]);
        inCreation.remove(type);
        return ctor.newInstance(args);
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        try {
            new Container().create(OrderService.class);
            System.out.println("created");
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

## Exercise 2: inject all implementations as a List

Spring injects `List<Greeter>` with every implementation, sorted by `@Order` (lower first). Complete `all()` so it returns
the candidates sorted by their `@Order` value (classes without the annotation get `Integer.MAX_VALUE`).

```java exercise id=inject-list
import java.lang.annotation.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE) @interface Order { int value(); }

interface Validator { String name(); }
@Order(2) class SizeValidator implements Validator { public String name() { return "size"; } }
@Order(1) class NotBlankValidator implements Validator { public String name() { return "notBlank"; } }
class FallbackValidator implements Validator { public String name() { return "fallback"; } }

class Container {
    private final List<Class<?>> defs = Arrays.asList(SizeValidator.class, FallbackValidator.class, NotBlankValidator.class);

    static int orderOf(Class<?> c) {
        Order o = c.getAnnotation(Order.class);
        return o == null ? Integer.MAX_VALUE : o.value();
    }

    <T> List<T> all(Class<T> type) throws Exception {
        List<T> out = new ArrayList<>();
        // TODO: collect every definition assignable to `type`, sort by orderOf(class), instantiate with the no-arg constructor
        return out;
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        for (Validator v : new Container().all(Validator.class)) System.out.println(v.name());
    }
}
```

```text expect id=inject-list
notBlank
size
fallback
```

```java solution id=inject-list
import java.lang.annotation.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE) @interface Order { int value(); }

interface Validator { String name(); }
@Order(2) class SizeValidator implements Validator { public String name() { return "size"; } }
@Order(1) class NotBlankValidator implements Validator { public String name() { return "notBlank"; } }
class FallbackValidator implements Validator { public String name() { return "fallback"; } }

class Container {
    private final List<Class<?>> defs = Arrays.asList(SizeValidator.class, FallbackValidator.class, NotBlankValidator.class);

    static int orderOf(Class<?> c) {
        Order o = c.getAnnotation(Order.class);
        return o == null ? Integer.MAX_VALUE : o.value();
    }

    @SuppressWarnings("unchecked")
    <T> List<T> all(Class<T> type) throws Exception {
        List<Class<?>> matching = new ArrayList<>();
        for (Class<?> c : defs) if (type.isAssignableFrom(c)) matching.add(c);
        matching.sort(Comparator.comparingInt(Container::orderOf));
        List<T> out = new ArrayList<>();
        for (Class<?> c : matching) out.add((T) c.getDeclaredConstructor().newInstance());
        return out;
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        for (Validator v : new Container().all(Validator.class)) System.out.println(v.name());
    }
}
```

## Interview check

**Q: `@Primary` vs `@Qualifier` — which wins?**
> `@Qualifier` at the injection point is more specific and wins. `@Primary` is the default when nothing more
> specific is said. Having two `@Primary` beans of the same type is itself an error.

**Q: What happens with a constructor-injection cycle `A -> B -> A`?**
> `BeanCurrentlyInCreationException` at startup. Spring tracks "singletons currently in creation"; re-entering
> one is a cycle. Field/setter cycles could be resolved through the early-reference cache, but Boot disables
> that (`spring.main.allow-circular-references=false`) because it breaks proxies and signals a design smell.

**Q: How do you break a genuine cycle?**
> Extract the shared responsibility into a third bean; use `ApplicationEventPublisher`; inject `@Lazy B`
> (a lazy-resolving proxy) or `ObjectProvider<B>`; or make one side setter-injected and enable the flag — the last
> option only as a temporary migration measure.

**Q: What does Spring inject for `List<Greeter>`, `Map<String, Greeter>` and `Optional<Greeter>`?**
> All beans of the type (sorted by `@Order`/`Ordered`), a map keyed by bean name, and an empty Optional when
> none exists instead of an exception. `ObjectProvider<Greeter>` gives lazy and conditional access.
