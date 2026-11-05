---
title: "Custom starters, stereotypes and @Configuration modes"
description: Build a starter with @ConfigurationProperties, @ConditionalOnProperty, @ConditionalOnMissingBean and @AutoConfiguration(after=...), and understand stereotype annotations and full versus lite @Bean mode.
minutes: 14
objectives:
  - Structure an autoconfigure module and register it in AutoConfiguration.imports
  - Bind a properties record and let users override the default bean
  - Explain what @Repository, @Service and @Controller add beyond @Component
  - Predict the effect of proxyBeanMethods=false on inter-bean method calls
---

## Explain it like I'm 10

You can build your own starter, so other teams add one dependency and get your feature already set up. This lesson also explains labels that mark what a class is for, and two ways Spring handles bean-making methods.

Think of a party kit. Open it and you have balloons, plates and a game, ready to use. If a family already has plates, the kit does not force extras on them. The kit also reads a card saying "include the game: yes or no".

Tiny example: a greeting starter creates a GreetingService bean unless acme.greeting.enabled is set to false, and only if nobody has made their own GreetingService. It runs after Boot's JSON (Jackson) setup.

**Words to know**
- **Custom starter**: your own auto-configuration module others can add.
- **@ConditionalOnProperty**: apply only if a setting has a certain value.
- **@ConditionalOnMissingBean**: apply only if no bean of that type exists yet.
- **@AutoConfiguration(after=...)**: run this auto-configuration after another one.
- **Stereotype annotations**: @Component, @Service, @Repository, @Controller, labels that say a class is a bean and what role it plays.
- **@Bean**: a method that returns a bean.
- **Full vs lite mode**: in @Configuration classes, calls between @Bean methods return the same shared bean; in plain classes, each call makes a new object.

## Anatomy of a starter

```text
greeting-spring-boot-autoconfigure/
  src/main/java/com/acme/greeting/GreetingProperties.java
  src/main/java/com/acme/greeting/GreetingAutoConfiguration.java
  src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
      com.acme.greeting.GreetingAutoConfiguration
greeting-spring-boot-starter/      <- empty jar whose pom depends on the autoconfigure module plus its libraries
```

```java
@ConfigurationProperties("acme.greeting")
public record GreetingProperties(boolean enabled, @DefaultValue("Hello") String prefix) {}

@AutoConfiguration(after = JacksonAutoConfiguration.class)          // ordering between auto-configs
@ConditionalOnClass(ObjectMapper.class)
@ConditionalOnProperty(prefix = "acme.greeting", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties(GreetingProperties.class)
public class GreetingAutoConfiguration {
    @Bean
    @ConditionalOnMissingBean                                        // back off if the user defines one
    GreetingService greetingService(GreetingProperties props) { return new GreetingService(props.prefix()); }
}
```

Rules worth saying in an interview: auto-configurations are **not** component-scanned (they are imported from
`AutoConfiguration.imports`, which replaced `spring.factories` in Boot 2.7/3); user configuration is processed first, so
`@ConditionalOnMissingBean` sees the user's beans; ordering between auto-configs uses `after`/`before` (or
`@AutoConfigureAfter`), never `@Order`. Add `spring-boot-configuration-processor` to generate IDE metadata for the
properties, and test with `ApplicationContextRunner`.

The model below runs two auto-configs in dependency order, binds properties, and backs off when the user already defined the bean:

```java run
import java.util.*;
import java.util.function.*;

record GreetingProps(boolean enabled, String prefix) {
    static GreetingProps bind(Map<String, String> env) {
        return new GreetingProps(Boolean.parseBoolean(env.getOrDefault("acme.greeting.enabled", "true")),
                env.getOrDefault("acme.greeting.prefix", "Hello"));
    }
}

record AutoConfig(String name, List<String> after, Predicate<Map<String, String>> condition,
                  String beanName, Function<Map<String, String>, Object> factory) {}

public class Main {
    static Map<String, Object> boot(Map<String, String> env, Map<String, Object> userBeans, List<AutoConfig> configs) {
        Map<String, Object> ctx = new LinkedHashMap<>(userBeans);        // user config is processed first
        List<AutoConfig> ordered = new ArrayList<>();
        Set<String> placed = new HashSet<>();
        while (ordered.size() < configs.size())
            for (AutoConfig c : configs)
                if (!placed.contains(c.name()) && placed.containsAll(c.after())) { ordered.add(c); placed.add(c.name()); }
        for (AutoConfig c : ordered) {
            if (!c.condition().test(env)) { System.out.println(c.name() + ": condition did not match"); continue; }
            if (ctx.containsKey(c.beanName())) { System.out.println(c.name() + ": backs off, user bean present"); continue; }
            ctx.put(c.beanName(), c.factory().apply(env));
            System.out.println(c.name() + ": registered " + c.beanName());
        }
        return ctx;
    }

    public static void main(String[] args) {
        List<AutoConfig> configs = List.of(
            new AutoConfig("GreetingAutoConfiguration", List.of("JacksonAutoConfiguration"),
                env -> GreetingProps.bind(env).enabled(), "greetingService",
                env -> GreetingProps.bind(env).prefix() + ", world"),
            new AutoConfig("JacksonAutoConfiguration", List.of(), env -> true, "objectMapper", env -> "ObjectMapper"));

        System.out.println(boot(Map.of("acme.greeting.prefix", "Hi"), Map.of(), configs));
        System.out.println(boot(Map.of(), Map.of("greetingService", "custom"), configs));
        System.out.println(boot(Map.of("acme.greeting.enabled", "false"), Map.of(), configs));
    }
}
```

```java exercise id=starter-props
import java.util.*;

record CacheProps(int maxSize, long ttlSeconds) {}

public class Main {
    // TODO: bind "acme.cache.max-size" and "acme.cache.ttl-seconds" (relaxed binding: also accept "acme.cache.maxSize"
    // and the environment-variable form "ACME_CACHE_MAX_SIZE"). Defaults: maxSize=100, ttlSeconds=60.
    // If maxSize <= 0 throw IllegalArgumentException("acme.cache.max-size must be > 0") (what @Validated would do).
    static CacheProps bind(Map<String, String> env) {
        return new CacheProps(100, 60);
    }

    public static void main(String[] args) {
        System.out.println(bind(Map.of()));
        System.out.println(bind(Map.of("acme.cache.maxSize", "500", "acme.cache.ttl-seconds", "5")));
        System.out.println(bind(Map.of("ACME_CACHE_MAX_SIZE", "42")));
        try { bind(Map.of("acme.cache.max-size", "0")); }
        catch (IllegalArgumentException e) { System.out.println("startup failed: " + e.getMessage()); }
    }
}
```

```java solution id=starter-props
import java.util.*;

record CacheProps(int maxSize, long ttlSeconds) {}

public class Main {
    static String canonical(String key) {
        // simplified relaxed binding: ignore case, dashes, dots and underscores
        return key.toLowerCase().replace("_", "").replace("-", "").replace(".", "");
    }

    static Optional<String> lookup(Map<String, String> env, String key) {
        String want = canonical(key);
        return env.entrySet().stream().filter(e -> canonical(e.getKey()).equals(want))
                .map(Map.Entry::getValue).findFirst();
    }

    static CacheProps bind(Map<String, String> env) {
        int max = lookup(env, "acme.cache.max-size").map(Integer::parseInt).orElse(100);
        long ttl = lookup(env, "acme.cache.ttl-seconds").map(Long::parseLong).orElse(60L);
        if (max <= 0) throw new IllegalArgumentException("acme.cache.max-size must be > 0");
        return new CacheProps(max, ttl);
    }

    public static void main(String[] args) {
        System.out.println(bind(Map.of()));
        System.out.println(bind(Map.of("acme.cache.maxSize", "500", "acme.cache.ttl-seconds", "5")));
        System.out.println(bind(Map.of("ACME_CACHE_MAX_SIZE", "42")));
        try { bind(Map.of("acme.cache.max-size", "0")); }
        catch (IllegalArgumentException e) { System.out.println("startup failed: " + e.getMessage()); }
    }
}
```

```text expect id=starter-props
CacheProps[maxSize=100, ttlSeconds=60]
CacheProps[maxSize=500, ttlSeconds=5]
CacheProps[maxSize=42, ttlSeconds=60]
startup failed: acme.cache.max-size must be > 0
```

## Stereotype annotations

| Annotation | Beyond `@Component` |
|---|---|
| `@Service` | nothing functional; it documents the business layer and is a pointcut target |
| `@Repository` | `PersistenceExceptionTranslationPostProcessor` wraps it so `SQLException`/`PersistenceException` become Spring's `DataAccessException` hierarchy |
| `@Controller` / `@RestController` | detected as a handler by `RequestMappingHandlerMapping`; `@RestController` adds `@ResponseBody` |
| `@Configuration` | a source of `@Bean` methods, CGLIB-proxied by default (full mode) |

## Full versus lite `@Bean` mode

In a `@Configuration` class (`proxyBeanMethods = true`, the default), the class is CGLIB-subclassed, and a call from one
`@Bean` method to another returns the **container's singleton**. In lite mode (`@Configuration(proxyBeanMethods = false)`
or `@Bean` methods on a plain `@Component`), the call is an ordinary Java call, so it creates **another instance**.
Boot's own auto-configurations use `proxyBeanMethods = false` for faster startup, and inject dependencies as method
parameters instead.

```java run
import java.util.*;

class DataSource { static int created = 0; final int id = ++created; }
class Repo { final DataSource ds; Repo(DataSource ds) { this.ds = ds; } }

class AppConfig {
    DataSource dataSource() { return new DataSource(); }
    Repo repo() { return new Repo(dataSource()); }   // inter-bean method call
}

// What CGLIB generates for full mode: intercept the call and return the cached singleton
class AppConfigProxy extends AppConfig {
    private final Map<String, Object> singletons = new HashMap<>();
    @Override DataSource dataSource() {
        return (DataSource) singletons.computeIfAbsent("dataSource", k -> super.dataSource());
    }
}

public class Main {
    static void run(String mode, AppConfig cfg) {
        DataSource.created = 0;
        DataSource bean = cfg.dataSource();   // the container registers the dataSource bean
        Repo repo = cfg.repo();               // then builds repo, which calls dataSource() again
        System.out.println(mode + ": same instance=" + (bean == repo.ds) + ", DataSources created=" + DataSource.created);
    }

    public static void main(String[] args) {
        run("full (proxyBeanMethods=true)", new AppConfigProxy());
        run("lite (proxyBeanMethods=false)", new AppConfig());
    }
}
```

## Interview check

**Q: How do you write a custom starter?**
> An autoconfigure module with a `@AutoConfiguration` class guarded by `@ConditionalOnClass`/`@ConditionalOnProperty`,
> `@ConditionalOnMissingBean` default beans and an `@EnableConfigurationProperties` record, listed in
> `META-INF/spring/...AutoConfiguration.imports`. A starter module only brings in that module and its dependencies.
> Test it with `ApplicationContextRunner`.

**Q: Why does `@ConditionalOnMissingBean` work reliably in auto-configuration but not in your own `@Configuration`?**
> Auto-configurations are deferred imports processed after all user configuration, so the user's beans are already
> registered. Between two user configurations the order is not guaranteed, so the condition may evaluate too early.

**Q: How do you order two auto-configurations?**
> `@AutoConfiguration(after = X.class)` or `@AutoConfigureAfter`/`@AutoConfigureBefore`, or `@AutoConfigureOrder`.
> `@Order` does not affect auto-configuration ordering.

**Q: What does `@Repository` give you that `@Component` does not?**
> Exception translation: a post-processor proxies the bean and converts vendor exceptions into
> `DataAccessException` subclasses such as `DataIntegrityViolationException`. Spring Data repositories get this
> automatically.

**Q: What does `proxyBeanMethods = false` change?**
> The configuration class is not CGLIB-proxied, so calling one `@Bean` method from another creates a new object instead of
> returning the singleton. It starts faster and suits AOT. Inject collaborators as `@Bean` method parameters instead.
