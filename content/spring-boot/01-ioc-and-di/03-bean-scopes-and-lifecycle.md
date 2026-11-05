---
title: Bean scopes and the lifecycle callbacks
description: Singleton, prototype, request/session scopes; the exact order of constructor, injection, @PostConstruct, InitializingBean, init-method, @PreDestroy — and the prototype-in-singleton trap.
minutes: 14
objectives:
  - List the bean scopes and when each applies
  - Recite the lifecycle callback order and explain why it matters
  - Recognise the prototype-injected-into-singleton problem and its fixes
---

## Explain it like I'm 10

A bean's scope says how many copies Spring makes and how long they live. Its lifecycle is the exact order of steps from being built to being thrown away, with hooks where your code can run.

Think of school equipment. The single school piano is shared by everyone all year (singleton). Pencils are handed out new each time someone asks (prototype). A class register is made fresh for each lesson (request scope). Before the piano is used, it gets tuned (an init hook), and before it is sold, it gets cleaned (a destroy hook).

Tiny example: a singleton holds a prototype. You expect a new pencil each time, but the piano grabbed one pencil when it was built and keeps reusing it. That is the prototype-in-singleton trap.

**Words to know**
- **Scope**: the rule for how many instances exist and for how long.
- **Singleton**: one shared instance per container, the default.
- **Prototype**: a new instance every time one is requested.
- **Request / session scope**: one instance per web request, or per user session.
- **Lifecycle**: the ordered steps of creating, initialising and destroying a bean.
- **@PostConstruct / @PreDestroy**: methods run right after setup, and just before shutdown.
- **InitializingBean / init-method**: other ways to run setup code.

## Scopes

| Scope | Instances | Notes |
|---|---|---|
| `singleton` (default) | one per container | created eagerly at refresh unless `@Lazy` |
| `prototype` | one per `getBean` / injection point | container does **not** call destroy callbacks |
| `request` | one per HTTP request | web contexts only; needs a scoped proxy when injected into a singleton |
| `session` | one per HTTP session | same |
| `application` | one per `ServletContext` | rarely used |
| `websocket` | one per WebSocket session | |

```java
@Component
@Scope(ConfigurableBeanFactory.SCOPE_PROTOTYPE)
class ReportBuilder { /* stateful, one per use */ }
```

## Lifecycle: the exact order

Interviewers love this because it exposes whether you know *which* hook runs *when*:

1. Bean definition loaded (scanning, `@Bean`, auto-config); `BeanFactoryPostProcessor`s may rewrite definitions.
2. **Instantiation** — constructor runs (constructor-injected dependencies already resolved).
3. **Populate properties** — field and setter injection (`@Autowired`, `@Value`).
4. **Aware callbacks** — `BeanNameAware`, `BeanFactoryAware`, `ApplicationContextAware`.
5. `BeanPostProcessor.postProcessBeforeInitialization`.
6. **`@PostConstruct`** method.
7. **`InitializingBean.afterPropertiesSet()`**.
8. Custom **`@Bean(initMethod = "...")`**.
9. `BeanPostProcessor.postProcessAfterInitialization` — **this is where AOP proxies are created**.
10. Bean is ready; stored in the singleton cache.
11. On context close: **`@PreDestroy`**, then `DisposableBean.destroy()`, then `@Bean(destroyMethod = "...")`.

Step 9 is the one to remember: because the proxy is created *after* `@PostConstruct`, calling a `@Transactional`
or `@Cacheable` method from inside `@PostConstruct` bypasses the proxy — no transaction.

## Simulating the lifecycle in plain Java

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface PostConstruct {}
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface PreDestroy {}
interface InitializingBean { void afterPropertiesSet(); }
interface DisposableBean { void destroy(); }
interface BeanPostProcessor {
    default Object before(Object bean, String name) { return bean; }
    default Object after(Object bean, String name) { return bean; }
}

class ConnectionPool implements InitializingBean, DisposableBean {
    ConnectionPool() { System.out.println("1 constructor"); }
    void setUrl(String url) { System.out.println("2 setter injection: " + url); }
    @PostConstruct void warmUp() { System.out.println("4 @PostConstruct"); }
    public void afterPropertiesSet() { System.out.println("5 afterPropertiesSet"); }
    void customInit() { System.out.println("6 init-method"); }
    @PreDestroy void drain() { System.out.println("8 @PreDestroy"); }
    public void destroy() { System.out.println("9 DisposableBean.destroy"); }
}

class LifecycleContainer {
    private final List<BeanPostProcessor> processors = new ArrayList<>();
    private final Map<String, Object> singletons = new LinkedHashMap<>();

    void addProcessor(BeanPostProcessor p) { processors.add(p); }

    Object create(String name, Class<?> type, String initMethod) throws Exception {
        Object bean = type.getDeclaredConstructor().newInstance();
        type.getDeclaredMethod("setUrl", String.class).invoke(bean, "jdbc:h2:mem:lab");   // populate
        for (BeanPostProcessor p : processors) bean = p.before(bean, name);
        invokeAnnotated(bean, PostConstruct.class);
        if (bean instanceof InitializingBean) ((InitializingBean) bean).afterPropertiesSet();
        if (initMethod != null) type.getDeclaredMethod(initMethod).invoke(bean);
        for (BeanPostProcessor p : processors) bean = p.after(bean, name);
        singletons.put(name, bean);
        return bean;
    }

    void close() throws Exception {
        List<String> names = new ArrayList<>(singletons.keySet());
        Collections.reverse(names);                      // destroyed in reverse creation order
        for (String n : names) {
            Object bean = singletons.get(n);
            invokeAnnotated(bean, PreDestroy.class);
            if (bean instanceof DisposableBean) ((DisposableBean) bean).destroy();
        }
    }

    private static void invokeAnnotated(Object bean, Class<? extends Annotation> ann) throws Exception {
        for (Method m : bean.getClass().getDeclaredMethods())
            if (m.isAnnotationPresent(ann)) { m.setAccessible(true); m.invoke(bean); }
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        LifecycleContainer ctx = new LifecycleContainer();
        ctx.addProcessor(new BeanPostProcessor() {
            public Object before(Object bean, String name) { System.out.println("3 postProcessBeforeInitialization"); return bean; }
            public Object after(Object bean, String name)  { System.out.println("7 postProcessAfterInitialization (proxy would be created here)"); return bean; }
        });
        ctx.create("pool", ConnectionPool.class, "customInit");
        System.out.println("-- context running --");
        ctx.close();
    }
}
```

## The prototype-in-singleton trap

```java
@Component @Scope("prototype") class ReportBuilder { StringBuilder buf = new StringBuilder(); }

@Service class ReportService {
    private final ReportBuilder builder;                 // injected ONCE when ReportService (singleton) is created
    ReportService(ReportBuilder builder) { this.builder = builder; }
    String build(String s) { return builder.buf.append(s).toString(); }   // state leaks between calls!
}
```

Injection happens once, at singleton creation; the "prototype" is effectively a singleton. Fixes:

* Inject `ObjectProvider<ReportBuilder>` (or `ObjectFactory`/`Provider`) and call `getObject()` per use.
* `@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)` — the injected object is a proxy that
  fetches a fresh target on every method call (this is also how `request` scope works).
* `@Lookup` method injection, or just `applicationContext.getBean(ReportBuilder.class)` (service locator — last resort).

## Exercise: implement prototype scope

Extend the container so `register(name, scope, supplier)` honours `"prototype"` (new object every `getBean`) while
`"singleton"` is cached. Then observe the trap: `ReportService` is a singleton that captured one builder.

```java exercise id=prototype-scope
import java.util.*;
import java.util.function.Supplier;

class ReportBuilder {
    static int created = 0;
    final int id = ++created;
}
class ReportService {
    final ReportBuilder builder;
    ReportService(ReportBuilder b) { builder = b; }
}

class ScopedContainer {
    private final Map<String, Supplier<?>> recipes = new HashMap<>();
    private final Map<String, String> scopes = new HashMap<>();
    private final Map<String, Object> singletons = new HashMap<>();

    void register(String name, String scope, Supplier<?> recipe) { recipes.put(name, recipe); scopes.put(name, scope); }

    @SuppressWarnings("unchecked")
    <T> T getBean(String name) {
        // TODO: if scope is "prototype" return recipes.get(name).get() every time;
        //       otherwise create once and cache in `singletons`
        return (T) recipes.get(name).get();
    }
}

public class Main {
    public static void main(String[] args) {
        ScopedContainer ctx = new ScopedContainer();
        ctx.register("builder", "prototype", ReportBuilder::new);
        ctx.register("service", "singleton", () -> new ReportService(ctx.getBean("builder")));

        ReportBuilder a = ctx.getBean("builder");
        ReportBuilder b = ctx.getBean("builder");
        System.out.println("prototype ids: " + a.id + " " + b.id);

        ReportService s1 = ctx.getBean("service");
        ReportService s2 = ctx.getBean("service");
        System.out.println("singleton same? " + (s1 == s2));
        System.out.println("builder inside singleton: id " + s1.builder.id + " then id " + s2.builder.id + " (trap!)");
        System.out.println("builders created: " + ReportBuilder.created);
    }
}
```

```text expect id=prototype-scope
prototype ids: 1 2
singleton same? true
builder inside singleton: id 3 then id 3 (trap!)
builders created: 3
```

```java solution id=prototype-scope
import java.util.*;
import java.util.function.Supplier;

class ReportBuilder {
    static int created = 0;
    final int id = ++created;
}
class ReportService {
    final ReportBuilder builder;
    ReportService(ReportBuilder b) { builder = b; }
}

class ScopedContainer {
    private final Map<String, Supplier<?>> recipes = new HashMap<>();
    private final Map<String, String> scopes = new HashMap<>();
    private final Map<String, Object> singletons = new HashMap<>();

    void register(String name, String scope, Supplier<?> recipe) { recipes.put(name, recipe); scopes.put(name, scope); }

    @SuppressWarnings("unchecked")
    <T> T getBean(String name) {
        if ("prototype".equals(scopes.get(name))) return (T) recipes.get(name).get();
        return (T) singletons.computeIfAbsent(name, n -> recipes.get(n).get());
    }
}

public class Main {
    public static void main(String[] args) {
        ScopedContainer ctx = new ScopedContainer();
        ctx.register("builder", "prototype", ReportBuilder::new);
        ctx.register("service", "singleton", () -> new ReportService(ctx.getBean("builder")));

        ReportBuilder a = ctx.getBean("builder");
        ReportBuilder b = ctx.getBean("builder");
        System.out.println("prototype ids: " + a.id + " " + b.id);

        ReportService s1 = ctx.getBean("service");
        ReportService s2 = ctx.getBean("service");
        System.out.println("singleton same? " + (s1 == s2));
        System.out.println("builder inside singleton: id " + s1.builder.id + " then id " + s2.builder.id + " (trap!)");
        System.out.println("builders created: " + ReportBuilder.created);
    }
}
```

## Interview check

**Q: Order of `@PostConstruct`, `afterPropertiesSet` and `init-method`?**
> `@PostConstruct` → `InitializingBean.afterPropertiesSet()` → `@Bean(initMethod)`. All run after dependency
> injection and before `postProcessAfterInitialization` (so before AOP proxying). Destroy mirrors it:
> `@PreDestroy` → `DisposableBean.destroy()` → `destroyMethod`.

**Q: Why can a `@Transactional` call inside `@PostConstruct` run without a transaction?**
> The transactional proxy is created in `postProcessAfterInitialization`, which happens *after* `@PostConstruct`.
> Inside `@PostConstruct`, `this` is the raw object. Use `ApplicationRunner`, `@EventListener(ApplicationReadyEvent)`
> or `TransactionTemplate` instead.

**Q: Does Spring call `@PreDestroy` on prototype beans?**
> No. The container hands the prototype over and forgets it; the client is responsible for cleanup.

**Q: You inject a prototype bean into a singleton. How many instances exist after 100 requests?**
> One. Injection happened once. Use `ObjectProvider<T>`, a scoped proxy (`proxyMode = TARGET_CLASS`) or `@Lookup`
> to get a fresh instance per use.

**Q: Why do singletons have to be thread-safe?**
> Because one instance serves all concurrent requests. Keep them stateless, or guard mutable state. This is why
> request-scoped data belongs in method parameters or request-scoped beans, not in service fields.
