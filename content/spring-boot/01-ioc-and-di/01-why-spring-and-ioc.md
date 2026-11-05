---
title: Why Spring? Inversion of Control in 40 lines
description: What problem the Spring container solves, what "inversion of control" means concretely, and a tiny container you can read in one sitting.
minutes: 12
objectives:
  - Explain IoC and DI without buzzwords
  - Distinguish a bean, the container and the ApplicationContext
  - Build a minimal registry-based container in plain Java
---

## Explain it like I'm 10

A real program is made of many objects that need each other: a shop service needs a price list, which needs a database. Somebody has to build them in the right order and hand each one what it needs. Spring is a helper, called a container, that does that building for you.

Think of a school play. Each actor needs a costume and props. Instead of every actor hunting for their own, a stage manager prepares everything and hands it over before the curtain rises. The actors just act. That flip, where the manager hands things to you instead of you fetching them, is "inversion of control".

Tiny example: OrderService needs a PriceList. Without a container, you write new PriceList() yourself inside OrderService. With one, OrderService just says "I need a PriceList", and the container builds one and passes it in.

**Words to know**
- **Object graph**: all the objects in a program and who needs whom.
- **Dependency**: an object that another object needs to work.
- **Container**: the part of Spring that creates and connects objects.
- **Bean**: an object the container creates and manages.
- **Inversion of control (IoC)**: the framework controls creating and wiring objects, not your code.
- **Dependency injection (DI)**: handing an object its dependencies from outside.

## The problem: who builds the object graph?

A real service has dependencies, which have dependencies. Without a framework, *somebody* has to
write the code that constructs everything in the right order and hands each object what it needs:

```java
// "main wires everything" style — fine for 3 classes, a nightmare for 300
DataSource ds = new HikariDataSource(config);
BookRepository repo = new JdbcBookRepository(ds);
PriceService pricing = new PriceService(new FxClient(httpClient), clock);
BookService service = new BookService(repo, pricing, metrics);
BookController controller = new BookController(service);
```

Three things go wrong at scale:

1. **Construction logic is scattered or duplicated** (tests build the same graph slightly differently).
2. **Cross-cutting concerns** (transactions, caching, security, metrics) have to be hand-woven into every class.
3. **Lifecycle** (connection pools opened at start, closed at shutdown) is managed ad hoc.

**Inversion of Control** means the *framework* calls *your* code and builds *your* objects, not the
other way round. **Dependency Injection** is the specific IoC technique where an object receives its
collaborators from outside (constructor, setter or field) instead of creating them with `new`.

> Vocabulary an interviewer expects: a **bean** is any object the container instantiates, wires and
> manages. The **container** (`BeanFactory`) creates them; the **ApplicationContext** is the richer
> interface on top (events, i18n, resource loading, AOP integration). In Boot you almost always talk
> to an `ApplicationContext`.

## A container in plain Java

The browser cannot run Spring, so throughout this track we rebuild the *mechanism* in plain Java.
Here is the essence of a container: a registry mapping a type to a recipe for creating it.

```java run
import java.util.*;
import java.util.function.Supplier;

interface Greeter { String greet(String name); }

class PoliteGreeter implements Greeter {
    public String greet(String name) { return "Good day, " + name + "."; }
}

class GreetingService {
    private final Greeter greeter;
    GreetingService(Greeter greeter) { this.greeter = greeter; }   // dependency injected, not created
    String welcome(String who) { return greeter.greet(who); }
}

class TinyContainer {
    private final Map<Class<?>, Supplier<?>> recipes = new LinkedHashMap<>();

    <T> void register(Class<T> type, Supplier<T> recipe) { recipes.put(type, recipe); }

    @SuppressWarnings("unchecked")
    <T> T getBean(Class<T> type) {
        Supplier<?> recipe = recipes.get(type);
        if (recipe == null) throw new IllegalStateException("No bean of type " + type.getSimpleName());
        return (T) recipe.get();
    }
}

public class Main {
    public static void main(String[] args) {
        TinyContainer ctx = new TinyContainer();
        // The "configuration": recipes, not objects. Nothing is built yet.
        ctx.register(Greeter.class, PoliteGreeter::new);
        ctx.register(GreetingService.class, () -> new GreetingService(ctx.getBean(Greeter.class)));

        GreetingService svc = ctx.getBean(GreetingService.class);
        System.out.println(svc.welcome("Ada"));
        System.out.println("same instance twice? " + (ctx.getBean(Greeter.class) == ctx.getBean(Greeter.class)));
    }
}
```

Notice the last line: `false`. Our container hands out a **new object per request** — that is what Spring
calls *prototype* scope. Spring's default is **singleton**: one instance per container. You will fix that in the exercise.

## What Spring adds on top of this

| Our toy | Spring |
|---|---|
| `register(type, supplier)` | `@Component` scanning, `@Bean` methods in `@Configuration` classes, XML |
| `getBean(type)` | `ApplicationContext.getBean`, or simply declaring a constructor parameter |
| map of suppliers | `BeanDefinition` registry (name, class, scope, dependencies, init/destroy methods) |
| nothing | lifecycle callbacks, AOP proxies, events, profiles, property binding |

The Spring equivalent of the example above:

```java
@Component
class PoliteGreeter implements Greeter {
    public String greet(String name) { return "Good day, " + name + "."; }
}

@Service
class GreetingService {
    private final Greeter greeter;
    GreetingService(Greeter greeter) { this.greeter = greeter; }  // single constructor: @Autowired is implicit
    String welcome(String who) { return greeter.greet(who); }
}
```

No wiring code at all: `@SpringBootApplication` triggers component scanning of the package it sits in
(and sub-packages), finds both classes, sees that `GreetingService` needs a `Greeter`, finds exactly
one bean of that type, and injects it.

> **Practice in the workbench:** open `workbench/spring-lab`, read `SpringLabApplication.java` and
> `book/BookService.java`. Start the app with `mvn spring-boot:run` and look at the first log lines:
> the context is being *refreshed* — that is the container building the graph you just simulated.

## Exercise: make the container a singleton container

Spring's default scope is singleton. Change `getBean` so each type is created **once** and then cached.
Creation must be lazy (only when first requested) and the log line `creating X` must print exactly once per type.

```java exercise id=singleton-container
import java.util.*;
import java.util.function.Supplier;

class Clock { Clock() { System.out.println("creating Clock"); } }
class Repo  { Repo(Clock c) { System.out.println("creating Repo"); } }
class Service { Service(Repo r, Clock c) { System.out.println("creating Service"); } }

class TinyContainer {
    private final Map<Class<?>, Supplier<?>> recipes = new LinkedHashMap<>();
    private final Map<Class<?>, Object> singletons = new HashMap<>();

    <T> void register(Class<T> type, Supplier<T> recipe) { recipes.put(type, recipe); }

    @SuppressWarnings("unchecked")
    <T> T getBean(Class<T> type) {
        Supplier<?> recipe = recipes.get(type);
        if (recipe == null) throw new IllegalStateException("No bean of type " + type.getSimpleName());
        // TODO: return the cached instance from `singletons` if present; otherwise create, cache, return
        return (T) recipe.get();
    }
}

public class Main {
    public static void main(String[] args) {
        TinyContainer ctx = new TinyContainer();
        ctx.register(Clock.class, Clock::new);
        ctx.register(Repo.class, () -> new Repo(ctx.getBean(Clock.class)));
        ctx.register(Service.class, () -> new Service(ctx.getBean(Repo.class), ctx.getBean(Clock.class)));
        System.out.println("context ready (nothing created yet)");
        Service s1 = ctx.getBean(Service.class);
        Service s2 = ctx.getBean(Service.class);
        System.out.println("same service? " + (s1 == s2));
        System.out.println("same clock? " + (ctx.getBean(Clock.class) == ctx.getBean(Clock.class)));
    }
}
```

```text expect id=singleton-container
context ready (nothing created yet)
creating Clock
creating Repo
creating Service
same service? true
same clock? true
```

```java solution id=singleton-container
import java.util.*;
import java.util.function.Supplier;

class Clock { Clock() { System.out.println("creating Clock"); } }
class Repo  { Repo(Clock c) { System.out.println("creating Repo"); } }
class Service { Service(Repo r, Clock c) { System.out.println("creating Service"); } }

class TinyContainer {
    private final Map<Class<?>, Supplier<?>> recipes = new LinkedHashMap<>();
    private final Map<Class<?>, Object> singletons = new HashMap<>();

    <T> void register(Class<T> type, Supplier<T> recipe) { recipes.put(type, recipe); }

    @SuppressWarnings("unchecked")
    <T> T getBean(Class<T> type) {
        Supplier<?> recipe = recipes.get(type);
        if (recipe == null) throw new IllegalStateException("No bean of type " + type.getSimpleName());
        Object existing = singletons.get(type);
        if (existing != null) return (T) existing;
        Object created = recipe.get();
        singletons.put(type, created);
        return (T) created;
    }
}

public class Main {
    public static void main(String[] args) {
        TinyContainer ctx = new TinyContainer();
        ctx.register(Clock.class, Clock::new);
        ctx.register(Repo.class, () -> new Repo(ctx.getBean(Clock.class)));
        ctx.register(Service.class, () -> new Service(ctx.getBean(Repo.class), ctx.getBean(Clock.class)));
        System.out.println("context ready (nothing created yet)");
        Service s1 = ctx.getBean(Service.class);
        Service s2 = ctx.getBean(Service.class);
        System.out.println("same service? " + (s1 == s2));
        System.out.println("same clock? " + (ctx.getBean(Clock.class) == ctx.getBean(Clock.class)));
    }
}
```

> Real Spring creates singletons **eagerly** during context refresh (unless `@Lazy`), so misconfiguration
> fails at startup rather than at first request. Prototype beans are created on each `getBean`.

## Interview check

**Q: What is Inversion of Control and how does Dependency Injection relate to it?**
> IoC is the general principle that the framework controls flow and object creation; DI is the concrete
> pattern of supplying an object's collaborators from the outside. DI is one way to achieve IoC (service
> locator is another, less favoured one because it hides dependencies).

**Q: `BeanFactory` vs `ApplicationContext`?**
> `BeanFactory` is the minimal container contract (instantiate, configure, wire, lazy by default).
> `ApplicationContext` extends it with eager singleton instantiation, event publishing, resource loading,
> message sources and automatic `BeanPostProcessor` registration (needed for AOP, `@Autowired`, etc.).

**Q: What is a bean definition and why does the container need it before creating anything?**
> A `BeanDefinition` is metadata: class, scope, constructor args, property values, init/destroy methods,
> lazy flag, dependencies. The container first collects all definitions (from scanning, `@Bean` methods,
> auto-configuration), lets `BeanFactoryPostProcessor`s modify them, and only then instantiates. That
> ordering is what lets `@ConfigurationProperties`, profiles and conditions influence creation.

**Q: Is the Spring singleton the same as the GoF singleton pattern?**
> No. Spring singleton means one instance *per container* for a given bean name. Two contexts yield two
> instances; nothing stops you writing `new` yourself. The GoF pattern enforces one instance per classloader.
