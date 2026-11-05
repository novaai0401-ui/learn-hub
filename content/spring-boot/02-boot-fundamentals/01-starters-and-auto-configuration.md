---
title: Starters and how auto-configuration decides
description: What a starter is, how @SpringBootApplication triggers auto-configuration, and the @Conditional rules that make "convention over configuration" deterministic.
minutes: 14
objectives:
  - Explain what a starter contributes and what it does not
  - Describe the auto-configuration import mechanism (AutoConfiguration.imports)
  - Name the common @ConditionalOn* annotations and their evaluation order
---

## Explain it like I'm 10

Spring Boot sets up a lot for you automatically. Add a "starter" for web or databases, and Boot looks at what is on your project and configures sensible defaults, unless you have already configured it yourself.

Think of a smart lunch box. If it sees a sandwich inside, it adds a napkin. If it sees soup, it adds a spoon. If you already packed your own spoon, it leaves yours alone. Each rule is simple and checked the same way every time.

Tiny example: you add the web starter. Boot sees the Tomcat web server on the classpath and starts one on port 8080. If you define your own DataSource bean (your database connection), Boot's default in-memory one steps aside because of @ConditionalOnMissingBean.

**Words to know**
- **Spring Boot**: a layer on Spring that adds auto-configuration and easy startup.
- **Starter**: a dependency bundle for one feature, like spring-boot-starter-web.
- **Classpath**: the set of libraries your app can see.
- **Auto-configuration**: beans Boot creates automatically when conditions match.
- **@SpringBootApplication**: the annotation that turns on scanning and auto-configuration.
- **@Conditional**: a rule deciding whether a configuration applies, like "only if this class exists".
- **Convention over configuration**: sensible defaults, so you only write what is different.

## Spring vs Spring Boot

Spring Framework gives you the container, MVC, transactions, AOP. Spring **Boot** is an opinionated layer that:

* bundles compatible dependency versions (**starters** + the Boot BOM),
* **auto-configures** beans based on what is on the classpath and what you have configured,
* embeds a servlet container (Tomcat by default) so the app is a runnable jar,
* adds production features: externalized config, Actuator, metrics, graceful shutdown.

A **starter** (`spring-boot-starter-web`, `-data-jpa`, `-security`, `-validation`, `-actuator`, `-test`) is just a
`pom.xml` with curated transitive dependencies. It contains **no code** of its own. The code that creates beans lives in
`spring-boot-autoconfigure`, which every starter pulls in.

## The entry point

```java
@SpringBootApplication          // = @SpringBootConfiguration + @EnableAutoConfiguration + @ComponentScan
public class SpringLabApplication {
    public static void main(String[] args) { SpringApplication.run(SpringLabApplication.class, args); }
}
```

`@EnableAutoConfiguration` imports `AutoConfigurationImportSelector`, which reads every
`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` file on the classpath (before Boot 2.7
it was `spring.factories`). That is a plain text list of `@AutoConfiguration` class names — about 150 of them.
Each is then **filtered by its conditions**, and surviving ones register beans *after* your own configuration, which is
what lets your `@Bean DataSource` win over the auto-configured one.

## The @Conditional family

| Annotation | Bean is created when… |
|---|---|
| `@ConditionalOnClass(X.class)` | class `X` is on the classpath (evaluated on ASM metadata, so the class need not load) |
| `@ConditionalOnMissingClass` | …is not |
| `@ConditionalOnBean(X.class)` | a bean of type X already exists (order-sensitive!) |
| `@ConditionalOnMissingBean` | no bean of that type exists — the classic "user override" hook |
| `@ConditionalOnProperty(name="x", havingValue="true", matchIfMissing=true)` | property matches |
| `@ConditionalOnWebApplication(type = SERVLET)` | servlet web app |
| `@ConditionalOnExpression("${a} and ${b}")` | SpEL is true |
| `@Profile("prod")` | profile active (`@Conditional(ProfileCondition.class)` internally) |

Typical auto-configuration:

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass({ DataSource.class, JdbcTemplate.class })
@ConditionalOnSingleCandidate(DataSource.class)
@EnableConfigurationProperties(JdbcProperties.class)
public class JdbcTemplateAutoConfiguration {
    @Bean @Primary
    @ConditionalOnMissingBean(JdbcOperations.class)
    JdbcTemplate jdbcTemplate(DataSource dataSource, JdbcProperties properties) { ... }
}
```

Read it as: *if JDBC is on the classpath, and exactly one DataSource exists, and you did not define your own
JdbcTemplate, create one.* Add `--debug` (or `debug=true`) to print the **condition evaluation report** showing
every positive and negative match — the fastest way to answer "why did Boot (not) create this bean?".

## A hand-rolled conditional auto-configuration

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Bean {}
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface ConditionalOnMissingBean { Class<?> value(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface ConditionalOnProperty { String name(); String havingValue(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface ConditionalOnClass { String value(); }

class DataSource { final String url; DataSource(String url) { this.url = url; } }
class JdbcTemplate { final DataSource ds; JdbcTemplate(DataSource ds) { this.ds = ds; } }
class Cache {}

class UserConfig {                                   // the application's own @Configuration — processed FIRST
    @Bean DataSource dataSource() { return new DataSource("jdbc:postgresql://prod/app"); }
}

class AutoConfig {                                   // Boot's auto-configuration — processed AFTER user config
    @Bean @ConditionalOnMissingBean(DataSource.class)
    DataSource dataSource() { return new DataSource("jdbc:h2:mem:default"); }

    @Bean @ConditionalOnMissingBean(JdbcTemplate.class) @ConditionalOnClass("DataSource")
    JdbcTemplate jdbcTemplate() { return new JdbcTemplate(null); }

    @Bean @ConditionalOnProperty(name = "app.cache.enabled", havingValue = "true")
    Cache cache() { return new Cache(); }
}

class BootContext {
    final Map<Class<?>, Object> beans = new LinkedHashMap<>();
    final Properties env = new Properties();
    final Set<String> classpath = new HashSet<>(Arrays.asList("DataSource", "JdbcTemplate"));

    void process(Object config) throws Exception {
        Method[] methods = config.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));     // deterministic order (real Spring uses ASM declaration order)
        for (Method m : methods) {
            if (!m.isAnnotationPresent(Bean.class)) continue;
            String reason = evaluate(m);
            if (reason != null) { System.out.println("  skip   " + m.getName() + "  (" + reason + ")"); continue; }
            m.setAccessible(true);
            beans.put(m.getReturnType(), m.invoke(config));
            System.out.println("  create " + m.getName());
        }
    }

    String evaluate(Method m) {
        ConditionalOnMissingBean mb = m.getAnnotation(ConditionalOnMissingBean.class);
        if (mb != null && beans.containsKey(mb.value())) return "@ConditionalOnMissingBean: found " + mb.value().getSimpleName();
        ConditionalOnClass oc = m.getAnnotation(ConditionalOnClass.class);
        if (oc != null && !classpath.contains(oc.value())) return "@ConditionalOnClass: " + oc.value() + " missing";
        ConditionalOnProperty op = m.getAnnotation(ConditionalOnProperty.class);
        if (op != null && !op.havingValue().equals(env.getProperty(op.name()))) return "@ConditionalOnProperty: " + op.name() + " != " + op.havingValue();
        return null;
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        BootContext ctx = new BootContext();
        ctx.env.setProperty("app.cache.enabled", "false");
        System.out.println("user configuration:");
        ctx.process(new UserConfig());
        System.out.println("auto-configuration:");
        ctx.process(new AutoConfig());
        System.out.println("DataSource url = " + ((DataSource) ctx.beans.get(DataSource.class)).url);
    }
}
```

The user's `DataSource` wins because user configuration is processed first and the auto-config's `@ConditionalOnMissingBean`
sees it. Reverse the two `process` calls mentally: the auto-config would create H2 first, and the user bean would then
*override* it (or fail with "bean definition overriding is disabled" in Boot 2.1+). Order is the whole trick.

> **Practice in the workbench:** run `mvn spring-boot:run -Dspring-boot.run.arguments=--debug` in `workbench/spring-lab`
> and find `DataSourceAutoConfiguration`, `H2ConsoleAutoConfiguration` and `JpaRepositoriesAutoConfiguration` in the
> CONDITIONS EVALUATION REPORT. Then find one entry under *Negative matches* and explain why it was skipped.

## Exercise 1: honour `matchIfMissing`

Real `@ConditionalOnProperty` has `matchIfMissing`: when the property is absent, the condition passes if the flag is `true`.
Extend `evaluate` accordingly. `metrics` has `matchIfMissing = true` and the property is not set, so it must be created;
`tracing` has the default `false`, so it must be skipped.

```java exercise id=match-if-missing
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Bean {}
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD)
@interface ConditionalOnProperty { String name(); String havingValue() default "true"; boolean matchIfMissing() default false; }

class Metrics {} class Tracing {} class Audit {}

class ObservabilityAutoConfig {
    @Bean @ConditionalOnProperty(name = "management.metrics.enabled", matchIfMissing = true) Metrics metrics() { return new Metrics(); }
    @Bean @ConditionalOnProperty(name = "management.tracing.enabled") Tracing tracing() { return new Tracing(); }
    @Bean @ConditionalOnProperty(name = "app.audit", havingValue = "on") Audit audit() { return new Audit(); }
}

class BootContext {
    final Properties env = new Properties();

    String evaluate(Method m) {
        ConditionalOnProperty op = m.getAnnotation(ConditionalOnProperty.class);
        if (op == null) return null;
        String actual = env.getProperty(op.name());
        // TODO: if actual == null -> pass when op.matchIfMissing(), otherwise return "property " + name + " missing"
        // TODO: if actual != null -> pass when it equals havingValue(), otherwise return "property " + name + " = " + actual
        return null;
    }

    void process(Object config) {
        Method[] methods = config.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method m : methods) {
            if (!m.isAnnotationPresent(Bean.class)) continue;
            String reason = evaluate(m);
            System.out.println((reason == null ? "create " : "skip   ") + m.getName() + (reason == null ? "" : "  (" + reason + ")"));
        }
    }
}

public class Main {
    public static void main(String[] args) {
        BootContext ctx = new BootContext();
        ctx.env.setProperty("app.audit", "off");
        ctx.process(new ObservabilityAutoConfig());
    }
}
```

```text expect id=match-if-missing
skip   audit  (property app.audit = off)
create metrics
skip   tracing  (property management.tracing.enabled missing)
```

```java solution id=match-if-missing
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Bean {}
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD)
@interface ConditionalOnProperty { String name(); String havingValue() default "true"; boolean matchIfMissing() default false; }

class Metrics {} class Tracing {} class Audit {}

class ObservabilityAutoConfig {
    @Bean @ConditionalOnProperty(name = "management.metrics.enabled", matchIfMissing = true) Metrics metrics() { return new Metrics(); }
    @Bean @ConditionalOnProperty(name = "management.tracing.enabled") Tracing tracing() { return new Tracing(); }
    @Bean @ConditionalOnProperty(name = "app.audit", havingValue = "on") Audit audit() { return new Audit(); }
}

class BootContext {
    final Properties env = new Properties();

    String evaluate(Method m) {
        ConditionalOnProperty op = m.getAnnotation(ConditionalOnProperty.class);
        if (op == null) return null;
        String actual = env.getProperty(op.name());
        if (actual == null) return op.matchIfMissing() ? null : "property " + op.name() + " missing";
        return actual.equals(op.havingValue()) ? null : "property " + op.name() + " = " + actual;
    }

    void process(Object config) {
        Method[] methods = config.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method m : methods) {
            if (!m.isAnnotationPresent(Bean.class)) continue;
            String reason = evaluate(m);
            System.out.println((reason == null ? "create " : "skip   ") + m.getName() + (reason == null ? "" : "  (" + reason + ")"));
        }
    }
}

public class Main {
    public static void main(String[] args) {
        BootContext ctx = new BootContext();
        ctx.env.setProperty("app.audit", "off");
        ctx.process(new ObservabilityAutoConfig());
    }
}
```

> Note: `getDeclaredMethods()` order is not guaranteed by the JVM spec, which is why we sort by name. Real Spring reads
> `@Bean` methods in declaration order via ASM metadata, not reflection.

## Exercise 2: an `AutoConfiguration.imports`-style loader with exclusions

Boot reads the import list, removes anything in `spring.autoconfigure.exclude` (or `@SpringBootApplication(exclude=...)`), and
sorts by `@AutoConfigureOrder`/`before`/`after`. Implement `select`: split the text list by newline, trim, drop blanks and
`#` comments, drop excluded names, keep the original order.

```java exercise id=imports-loader
import java.util.*;

public class Main {
    static List<String> select(String importsFile, Set<String> excluded) {
        List<String> out = new ArrayList<>();
        // TODO: one class name per line; ignore blank lines and lines starting with '#'; skip excluded names
        return out;
    }

    public static void main(String[] args) {
        String file = "# Boot auto-configurations\n"
                + "org.boot.DataSourceAutoConfiguration\n"
                + "org.boot.HibernateJpaAutoConfiguration\n"
                + "\n"
                + "org.boot.SecurityAutoConfiguration\n"
                + "org.boot.WebMvcAutoConfiguration\n";
        Set<String> exclude = new HashSet<>(Arrays.asList("org.boot.SecurityAutoConfiguration"));
        for (String c : select(file, exclude)) System.out.println(c);
    }
}
```

```text expect id=imports-loader
org.boot.DataSourceAutoConfiguration
org.boot.HibernateJpaAutoConfiguration
org.boot.WebMvcAutoConfiguration
```

```java solution id=imports-loader
import java.util.*;

public class Main {
    static List<String> select(String importsFile, Set<String> excluded) {
        List<String> out = new ArrayList<>();
        for (String line : importsFile.split("\n")) {
            String s = line.trim();
            if (s.isEmpty() || s.startsWith("#")) continue;
            if (excluded.contains(s)) continue;
            out.add(s);
        }
        return out;
    }

    public static void main(String[] args) {
        String file = "# Boot auto-configurations\n"
                + "org.boot.DataSourceAutoConfiguration\n"
                + "org.boot.HibernateJpaAutoConfiguration\n"
                + "\n"
                + "org.boot.SecurityAutoConfiguration\n"
                + "org.boot.WebMvcAutoConfiguration\n";
        Set<String> exclude = new HashSet<>(Arrays.asList("org.boot.SecurityAutoConfiguration"));
        for (String c : select(file, exclude)) System.out.println(c);
    }
}
```

## Interview check

**Q: What does `@SpringBootApplication` expand to?**
> `@SpringBootConfiguration` (a `@Configuration`), `@EnableAutoConfiguration`, and `@ComponentScan` of the current
> package with filters excluding other auto-config classes. Place it in the root package so scanning covers everything.

**Q: How does Boot decide whether to create a bean during auto-configuration?**
> It loads the candidate list from `AutoConfiguration.imports`, excludes configured exclusions, orders them, then evaluates
> `@Conditional` annotations: class-level first (cheap, ASM-based `@ConditionalOnClass`), then method-level
> (`@ConditionalOnMissingBean` which needs the registry state). Auto-configs run after user configs so user beans take precedence.

**Q: Why is `@ConditionalOnBean` considered dangerous in your own `@Configuration` classes?**
> It depends on registration order. In user configuration the order of other beans is not guaranteed, so the condition may
> evaluate before the bean it looks for is registered. It is reliable only in auto-configuration, which runs last.

**Q: How do you override an auto-configured bean?**
> Define your own bean of the same type; `@ConditionalOnMissingBean` on the auto-config backs off. Or exclude the whole
> auto-config: `@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)` or `spring.autoconfigure.exclude`.

**Q: What is the difference between a starter and an auto-configuration?**
> A starter is a dependency descriptor (pom) that brings libraries onto the classpath. Auto-configuration is code
> (`@AutoConfiguration` classes) that reacts to those libraries being present. Starters have no code; auto-config has no dependencies of its own.
