---
title: Constructor vs field injection (and a reflection-based container)
description: Build a container that scans classes and injects constructors with reflection, then see exactly why field injection is discouraged.
minutes: 15
objectives:
  - Implement constructor injection with reflection
  - Explain the three injection styles and when each applies
  - State the concrete failure modes of field injection
---

## Explain it like I'm 10

There are three ways an object can be given what it needs: through its constructor, through a setter method, or by Spring writing straight into a field. This lesson builds a mini container to show how it works, and why the constructor way is best.

Think of a new pupil joining a class. Constructor injection is handing them their books at the classroom door, so they never sit down without them. Field injection is someone sneaking books onto their desk later; until then the desk is empty, and you cannot easily check what is missing.

Tiny example: a Greeter needs a Clock. With a constructor, new Greeter(clock) cannot be made without a clock, and a test can pass in a fake clock that always says 9 o'clock. With field injection, a plain new Greeter() has a null clock and crashes when used.

**Words to know**
- **Constructor injection**: dependencies passed in when the object is created.
- **Setter injection**: dependencies set later through methods.
- **Field injection**: the container writes dependencies directly into fields.
- **Reflection**: Java code inspecting and calling other code at runtime, which is how containers find constructors.
- **Immutable / final**: a field that cannot change once set.
- **Scanning**: the container looking through classes to find which ones to manage.

## Three ways to receive a dependency

```java
@Service
class BookService {
    // 1. Field injection — Spring sets the field reflectively AFTER construction
    @Autowired private BookRepository repo;

    // 2. Setter injection — optional / reconfigurable collaborators
    private Clock clock = Clock.systemUTC();
    @Autowired(required = false) void setClock(Clock clock) { this.clock = clock; }

    // 3. Constructor injection — mandatory, immutable collaborators (the recommended default)
    private final PriceService pricing;
    BookService(PriceService pricing) { this.pricing = pricing; }
}
```

Since Spring 4.3, if a class has **exactly one constructor** the container uses it automatically; `@Autowired`
is only needed to pick between several. Lombok's `@RequiredArgsConstructor` on `final` fields is the common shorthand.

### Why constructor injection wins

| Concern | Constructor | Field |
|---|---|---|
| Immutability (`final`) | yes | impossible (set after construction) |
| Object valid after `new` | yes | no — fields are `null` until the container runs |
| Unit test without Spring | `new BookService(mockPricing)` | needs reflection (`ReflectionTestUtils`) or a Spring context |
| Hides too many dependencies? | a 9-arg constructor *screams* "split this class" | 9 silent fields look harmless |
| Circular dependency | fails fast at startup | silently "works" via early references |
| Works without the container | yes | no |

> The field-injection NPE classic: a developer reads `repo` inside the constructor (or in a field
> initialiser). It is `null` because injection has not happened yet. With constructor injection this
> ordering bug cannot exist.

## A reflection-based container

Spring does not know your classes in advance. It finds candidates (component scanning), looks at their
constructors, and resolves each parameter type against the registry — recursively. Here is that algorithm
in plain Java. Read `getBean` carefully; it is the heart of the whole framework.

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE)
@interface Component {}

interface Greeter { String greet(String n); }

@Component class CasualGreeter implements Greeter {
    public String greet(String n) { return "Hey " + n + "!"; }
}
@Component class Clock { String now() { return "12:00"; } }
@Component class GreetingService {
    private final Greeter greeter; private final Clock clock;
    GreetingService(Greeter greeter, Clock clock) { this.greeter = greeter; this.clock = clock; }
    String welcome(String n) { return clock.now() + " " + greeter.greet(n); }
}

class MiniContext {
    private final List<Class<?>> definitions = new ArrayList<>();
    private final Map<Class<?>, Object> singletons = new LinkedHashMap<>();

    MiniContext(Class<?>... scanned) {
        for (Class<?> c : scanned) if (c.isAnnotationPresent(Component.class)) definitions.add(c);
        for (Class<?> c : definitions) getBean(c);                // eager singleton instantiation
    }

    @SuppressWarnings("unchecked")
    <T> T getBean(Class<T> wanted) {
        // 1. already created?
        for (Object o : singletons.values()) if (wanted.isInstance(o)) return (T) o;
        // 2. find the single definition assignable to the wanted type
        Class<?> impl = null;
        for (Class<?> c : definitions) if (wanted.isAssignableFrom(c)) {
            if (impl != null) throw new IllegalStateException("expected single bean of " + wanted.getSimpleName());
            impl = c;
        }
        if (impl == null) throw new IllegalStateException("No qualifying bean of type " + wanted.getSimpleName());
        // 3. pick the constructor and resolve its parameters recursively
        Constructor<?> ctor = impl.getDeclaredConstructors()[0];
        Object[] args = new Object[ctor.getParameterCount()];
        Class<?>[] types = ctor.getParameterTypes();
        for (int i = 0; i < args.length; i++) args[i] = getBean(types[i]);
        try {
            ctor.setAccessible(true);
            Object bean = ctor.newInstance(args);
            singletons.put(impl, bean);
            System.out.println("created " + impl.getSimpleName() + " with " + args.length + " dependencies");
            return (T) bean;
        } catch (ReflectiveOperationException e) { throw new RuntimeException(e); }
    }
}

public class Main {
    public static void main(String[] args) {
        MiniContext ctx = new MiniContext(GreetingService.class, CasualGreeter.class, Clock.class);
        System.out.println(ctx.getBean(GreetingService.class).welcome("Ada"));
    }
}
```

Two details worth noticing, because interviewers ask about both:

* **Order of creation follows dependencies, not declaration order.** We listed `GreetingService` first, but its
  collaborators were created first because resolving its constructor arguments recursed into them.
* **Lookup is by type**, and the type can be an interface. `GreetingService` asked for a `Greeter`; the
  container found the one class assignable to it. Two candidates would throw — that is Spring's
  `NoUniqueBeanDefinitionException`, which the next lessons resolve with `@Primary` / `@Qualifier`.

> **Practice in the workbench:** this is exactly Lab 01. Open `workbench/spring-lab`, read the Javadoc of
> `src/test/java/dev/learnhub/labs/Lab01_BeanWiring.java`, create the `greeting` package it describes,
> remove `@Disabled` and run `mvn -Dtest=Lab01* test`. Come back to it after the `@Primary` lesson if the
> two-greeter part is unclear.

## Exercise 1: a helpful error for a missing bean

Spring's error for an unsatisfiable constructor parameter names *both* sides:
`Parameter 1 of constructor in ReportService required a bean of type 'Mailer' that could not be found.`
Catch the failure inside the loop that resolves constructor arguments and rethrow with that message.
Use `IllegalStateException`; print `e.getMessage()` in `main`.

```java exercise id=missing-bean-message
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE)
@interface Component {}

@Component class Repo {}
interface Mailer {}
@Component class ReportService {
    ReportService(Repo repo, Mailer mailer) {}
}

class MiniContext {
    private final List<Class<?>> definitions = new ArrayList<>();
    private final Map<Class<?>, Object> singletons = new LinkedHashMap<>();

    MiniContext(Class<?>... scanned) {
        for (Class<?> c : scanned) if (c.isAnnotationPresent(Component.class)) definitions.add(c);
        for (Class<?> c : definitions) getBean(c);
    }

    @SuppressWarnings("unchecked")
    <T> T getBean(Class<T> wanted) {
        for (Object o : singletons.values()) if (wanted.isInstance(o)) return (T) o;
        Class<?> impl = null;
        for (Class<?> c : definitions) if (wanted.isAssignableFrom(c)) impl = c;
        if (impl == null) throw new IllegalStateException("No qualifying bean of type '" + wanted.getSimpleName() + "'");
        Constructor<?> ctor = impl.getDeclaredConstructors()[0];
        Class<?>[] types = ctor.getParameterTypes();
        Object[] args = new Object[types.length];
        for (int i = 0; i < args.length; i++) {
            // TODO: wrap the failure: "Parameter <i> of constructor in <Impl> required a bean of type '<Type>' that could not be found."
            args[i] = getBean(types[i]);
        }
        try {
            ctor.setAccessible(true);
            Object bean = ctor.newInstance(args);
            singletons.put(impl, bean);
            return (T) bean;
        } catch (ReflectiveOperationException e) { throw new RuntimeException(e); }
    }
}

public class Main {
    public static void main(String[] args) {
        try {
            new MiniContext(Repo.class, ReportService.class);
            System.out.println("context started");
        } catch (IllegalStateException e) {
            System.out.println("startup failed: " + e.getMessage());
        }
    }
}
```

```text expect id=missing-bean-message
startup failed: Parameter 1 of constructor in ReportService required a bean of type 'Mailer' that could not be found.
```

```java solution id=missing-bean-message
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.TYPE)
@interface Component {}

@Component class Repo {}
interface Mailer {}
@Component class ReportService {
    ReportService(Repo repo, Mailer mailer) {}
}

class MiniContext {
    private final List<Class<?>> definitions = new ArrayList<>();
    private final Map<Class<?>, Object> singletons = new LinkedHashMap<>();

    MiniContext(Class<?>... scanned) {
        for (Class<?> c : scanned) if (c.isAnnotationPresent(Component.class)) definitions.add(c);
        for (Class<?> c : definitions) getBean(c);
    }

    @SuppressWarnings("unchecked")
    <T> T getBean(Class<T> wanted) {
        for (Object o : singletons.values()) if (wanted.isInstance(o)) return (T) o;
        Class<?> impl = null;
        for (Class<?> c : definitions) if (wanted.isAssignableFrom(c)) impl = c;
        if (impl == null) throw new IllegalStateException("No qualifying bean of type '" + wanted.getSimpleName() + "'");
        Constructor<?> ctor = impl.getDeclaredConstructors()[0];
        Class<?>[] types = ctor.getParameterTypes();
        Object[] args = new Object[types.length];
        for (int i = 0; i < args.length; i++) {
            try {
                args[i] = getBean(types[i]);
            } catch (IllegalStateException e) {
                throw new IllegalStateException("Parameter " + i + " of constructor in " + impl.getSimpleName()
                        + " required a bean of type '" + types[i].getSimpleName() + "' that could not be found.");
            }
        }
        try {
            ctor.setAccessible(true);
            Object bean = ctor.newInstance(args);
            singletons.put(impl, bean);
            return (T) bean;
        } catch (ReflectiveOperationException e) { throw new RuntimeException(e); }
    }
}

public class Main {
    public static void main(String[] args) {
        try {
            new MiniContext(Repo.class, ReportService.class);
            System.out.println("context started");
        } catch (IllegalStateException e) {
            System.out.println("startup failed: " + e.getMessage());
        }
    }
}
```

## Exercise 2: reproduce the field-injection NPE

`AuditService` uses field injection and reads the field in its constructor. Implement `inject(Object bean)`
so it sets every `@Autowired` field reflectively (use `Field.setAccessible(true)` and `field.set`). The point of
the exercise is the output order: the constructor sees `null`, and only afterwards the field is populated.

```java exercise id=field-injection-order
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD)
@interface Autowired {}

class Logger { String tag() { return "LOG"; } }

class AuditService {
    @Autowired Logger logger;
    AuditService() {
        System.out.println("in constructor, logger is " + (logger == null ? "null" : "set"));
    }
    void audit() { System.out.println("audit via " + logger.tag()); }
}

class FieldInjector {
    private final Map<Class<?>, Object> beans = new HashMap<>();
    FieldInjector() { beans.put(Logger.class, new Logger()); }

    void inject(Object bean) throws Exception {
        // TODO: for each declared field annotated @Autowired, set it from `beans` by the field's type
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        AuditService svc = new AuditService();          // step 1: instantiate
        new FieldInjector().inject(svc);                // step 2: populate fields
        System.out.println("after injection, logger is " + (svc.logger == null ? "null" : "set"));
        svc.audit();
    }
}
```

```text expect id=field-injection-order
in constructor, logger is null
after injection, logger is set
audit via LOG
```

```java solution id=field-injection-order
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.FIELD)
@interface Autowired {}

class Logger { String tag() { return "LOG"; } }

class AuditService {
    @Autowired Logger logger;
    AuditService() {
        System.out.println("in constructor, logger is " + (logger == null ? "null" : "set"));
    }
    void audit() { System.out.println("audit via " + logger.tag()); }
}

class FieldInjector {
    private final Map<Class<?>, Object> beans = new HashMap<>();
    FieldInjector() { beans.put(Logger.class, new Logger()); }

    void inject(Object bean) throws Exception {
        for (Field f : bean.getClass().getDeclaredFields()) {
            if (!f.isAnnotationPresent(Autowired.class)) continue;
            f.setAccessible(true);
            f.set(bean, beans.get(f.getType()));
        }
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        AuditService svc = new AuditService();
        new FieldInjector().inject(svc);
        System.out.println("after injection, logger is " + (svc.logger == null ? "null" : "set"));
        svc.audit();
    }
}
```

## Interview check

**Q: Why is constructor injection recommended over field injection?**
> Immutability (`final` fields), the object is never in a half-initialised state, dependencies are explicit
> and testable with plain `new`, and circular dependencies fail fast instead of being papered over.
> Field injection also couples the class to the container because nothing else can set private fields.

**Q: Do I need `@Autowired` on the constructor?**
> Not when there is a single constructor (Spring 4.3+). With multiple constructors you must mark one,
> otherwise Spring falls back to the default no-arg constructor or fails.

**Q: When is setter injection legitimate?**
> For optional dependencies with a sensible default, or when a collaborator must be re-configurable at
> runtime (rare). `@Autowired(required = false)` or `Optional<T>` / `ObjectProvider<T>` parameters are the
> modern alternatives.

**Q: How does Spring pick which constructor to call?**
> One constructor: use it. Several: the one marked `@Autowired` (only one may be `required = true`);
> otherwise it tries the default constructor. Candidate constructors are resolved by
> `AutowiredAnnotationBeanPostProcessor.determineCandidateConstructors`.

**Q: What does `@Autowired` on a field actually do under the hood?**
> A `BeanPostProcessor` (`AutowiredAnnotationBeanPostProcessor`) runs after instantiation, finds annotated
> fields/methods via reflection, resolves each by type (then qualifier, then name) and sets them with
> `Field.set`. That is why the constructor cannot see them.
