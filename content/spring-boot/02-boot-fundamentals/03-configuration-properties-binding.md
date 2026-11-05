---
title: "@ConfigurationProperties and type-safe binding"
description: Why @ConfigurationProperties beats @Value, constructor binding, validation of configuration at startup, and a hand-rolled binder.
minutes: 12
objectives:
  - Choose between @Value and @ConfigurationProperties
  - Bind nested properties into an immutable object with validation
  - Implement a reflective property binder
---

## Explain it like I'm 10

Instead of pulling settings one by one, you can describe a group of settings as a small class and let Spring fill it in and check it when the app starts.

Think of a permission slip with boxes for name, age and allergies. Rather than asking each question separately all over school, you hand over one form, it gets filled in neatly, and the office checks no box is left blank before the trip.

Tiny example: settings app.pool.max-size=20 and app.pool.timeout=2s fill a PoolProperties class, and "2s" is turned into a real time length. If someone sets max-size=0 but the class says it must be at least 1 (@Min(1)), the app refuses to start, so you find out at once instead of on the first request.

**Words to know**
- **@Value**: injects one setting into one field.
- **@ConfigurationProperties**: binds a group of settings with a common prefix onto a class.
- **Prefix**: the shared start of setting names, like app.pool.
- **Binding**: copying setting values into object fields, converting types.
- **Constructor binding**: binding through the constructor, so the object can be immutable.
- **Validation**: checking values with rules like @NotBlank at startup.
- **Type-safe**: the compiler knows each setting's type.

## `@Value` vs `@ConfigurationProperties`

```java
// @Value: one key at a time, SpEL allowed, no validation, scattered through the codebase
@Value("${app.pool.max-size:10}") int maxSize;

// @ConfigurationProperties: a prefix bound to a typed object, validated, documented, IDE-completed
@ConfigurationProperties(prefix = "app.pool")
@Validated
public class PoolProperties {
    @Min(1) @Max(200) private final int maxSize;
    @NotNull private final Duration timeout;
    private final List<String> tags;

    public PoolProperties(@DefaultValue("10") int maxSize, Duration timeout, List<String> tags) { ... }  // constructor binding
    // getters
}
```

Register it with `@EnableConfigurationProperties(PoolProperties.class)` on a configuration class, or
`@ConfigurationPropertiesScan`. Type conversion is rich: `timeout: 2s` → `Duration`, `size: 10MB` → `DataSize`,
`tags: a,b` or a YAML list → `List<String>`, enums by name (case-insensitive).

Why it wins in interviews and in production:

* **Fail fast**: `@Validated` + Bean Validation constraints reject a bad config at startup, not at first request.
* **Immutability**: constructor binding gives `final` fields; no setters needed.
* **Discoverability**: `spring-boot-configuration-processor` generates metadata so IDEs autocomplete keys in YAML.
* **Testability**: `new PoolProperties(20, Duration.ofSeconds(2), List.of())` in tests, no context.

## A reflective binder in plain Java

The real `Binder` walks the target's constructor (or setters), finds a property per parameter name using relaxed binding,
converts the string to the parameter type and then validates. Here is that loop with three converters.

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface Name { String value(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface Min { int value(); }

class PoolProperties {
    final int maxSize; final long timeoutMillis; final List<String> tags;
    PoolProperties(@Name("max-size") @Min(1) int maxSize, @Name("timeout") long timeoutMillis, @Name("tags") List<String> tags) {
        this.maxSize = maxSize; this.timeoutMillis = timeoutMillis; this.tags = tags;
    }
    public String toString() { return "PoolProperties{maxSize=" + maxSize + ", timeoutMillis=" + timeoutMillis + ", tags=" + tags + "}"; }
}

class Binder {
    static Object convert(String raw, Class<?> target) {
        if (target == int.class) return Integer.parseInt(raw);
        if (target == long.class) {                                   // "2s" / "250ms" / "3" -> millis, like Duration binding
            if (raw.endsWith("ms")) return Long.parseLong(raw.substring(0, raw.length() - 2));
            if (raw.endsWith("s")) return Long.parseLong(raw.substring(0, raw.length() - 1)) * 1000;
            return Long.parseLong(raw);
        }
        if (target == List.class) return raw.isEmpty() ? new ArrayList<String>() : Arrays.asList(raw.split(","));
        return raw;
    }

    static <T> T bind(String prefix, Map<String, String> props, Class<T> type) throws Exception {
        @SuppressWarnings("unchecked") Constructor<T> ctor = (Constructor<T>) type.getDeclaredConstructors()[0];
        Parameter[] params = ctor.getParameters();
        Object[] args = new Object[params.length];
        for (int i = 0; i < params.length; i++) {
            String key = prefix + "." + params[i].getAnnotation(Name.class).value();
            String raw = props.get(key);
            if (raw == null) throw new IllegalStateException("Binding to target " + type.getSimpleName() + " failed: missing " + key);
            args[i] = convert(raw, params[i].getType());
            Min min = params[i].getAnnotation(Min.class);
            if (min != null && ((Integer) args[i]) < min.value())
                throw new IllegalStateException("Binding validation failed: " + key + " must be >= " + min.value() + " but was " + raw);
        }
        return ctor.newInstance(args);
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        Map<String, String> props = new HashMap<>();
        props.put("app.pool.max-size", "20");
        props.put("app.pool.timeout", "2s");
        props.put("app.pool.tags", "primary,eu");
        System.out.println(Binder.bind("app.pool", props, PoolProperties.class));

        props.put("app.pool.max-size", "0");
        try { Binder.bind("app.pool", props, PoolProperties.class); }
        catch (IllegalStateException e) { System.out.println(e.getMessage()); }
    }
}
```

## Exercise: `@DefaultValue` support

Boot's constructor binding honours `@DefaultValue("...")` when the key is missing. Add the annotation to the binder: when the
property is absent, use the default; only throw when neither exists.

```java exercise id=default-value
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface Name { String value(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface DefaultValue { String value(); }

class ServerProperties {
    final int port; final String host; final boolean http2;
    ServerProperties(@Name("port") @DefaultValue("8080") int port, @Name("host") String host, @Name("http2") @DefaultValue("false") boolean http2) {
        this.port = port; this.host = host; this.http2 = http2;
    }
    public String toString() { return host + ":" + port + " http2=" + http2; }
}

class Binder {
    static Object convert(String raw, Class<?> target) {
        if (target == int.class) return Integer.parseInt(raw);
        if (target == boolean.class) return Boolean.parseBoolean(raw);
        return raw;
    }

    static <T> T bind(String prefix, Map<String, String> props, Class<T> type) throws Exception {
        @SuppressWarnings("unchecked") Constructor<T> ctor = (Constructor<T>) type.getDeclaredConstructors()[0];
        Parameter[] params = ctor.getParameters();
        Object[] args = new Object[params.length];
        for (int i = 0; i < params.length; i++) {
            String key = prefix + "." + params[i].getAnnotation(Name.class).value();
            String raw = props.get(key);
            // TODO: if raw == null and the parameter has @DefaultValue, use it
            if (raw == null) throw new IllegalStateException("missing " + key);
            args[i] = convert(raw, params[i].getType());
        }
        return ctor.newInstance(args);
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        Map<String, String> props = new HashMap<>();
        props.put("server.host", "0.0.0.0");
        System.out.println(Binder.bind("server", props, ServerProperties.class));
        props.put("server.port", "9443");
        props.put("server.http2", "true");
        System.out.println(Binder.bind("server", props, ServerProperties.class));
        props.remove("server.host");
        try { Binder.bind("server", props, ServerProperties.class); } catch (IllegalStateException e) { System.out.println(e.getMessage()); }
    }
}
```

```text expect id=default-value
0.0.0.0:8080 http2=false
0.0.0.0:9443 http2=true
missing server.host
```

```java solution id=default-value
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface Name { String value(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface DefaultValue { String value(); }

class ServerProperties {
    final int port; final String host; final boolean http2;
    ServerProperties(@Name("port") @DefaultValue("8080") int port, @Name("host") String host, @Name("http2") @DefaultValue("false") boolean http2) {
        this.port = port; this.host = host; this.http2 = http2;
    }
    public String toString() { return host + ":" + port + " http2=" + http2; }
}

class Binder {
    static Object convert(String raw, Class<?> target) {
        if (target == int.class) return Integer.parseInt(raw);
        if (target == boolean.class) return Boolean.parseBoolean(raw);
        return raw;
    }

    static <T> T bind(String prefix, Map<String, String> props, Class<T> type) throws Exception {
        @SuppressWarnings("unchecked") Constructor<T> ctor = (Constructor<T>) type.getDeclaredConstructors()[0];
        Parameter[] params = ctor.getParameters();
        Object[] args = new Object[params.length];
        for (int i = 0; i < params.length; i++) {
            String key = prefix + "." + params[i].getAnnotation(Name.class).value();
            String raw = props.get(key);
            DefaultValue dv = params[i].getAnnotation(DefaultValue.class);
            if (raw == null && dv != null) raw = dv.value();
            if (raw == null) throw new IllegalStateException("missing " + key);
            args[i] = convert(raw, params[i].getType());
        }
        return ctor.newInstance(args);
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        Map<String, String> props = new HashMap<>();
        props.put("server.host", "0.0.0.0");
        System.out.println(Binder.bind("server", props, ServerProperties.class));
        props.put("server.port", "9443");
        props.put("server.http2", "true");
        System.out.println(Binder.bind("server", props, ServerProperties.class));
        props.remove("server.host");
        try { Binder.bind("server", props, ServerProperties.class); } catch (IllegalStateException e) { System.out.println(e.getMessage()); }
    }
}
```

## Interview check

**Q: When would you still use `@Value`?**
> For a single simple value in a class that is not configuration-centric, or when you need SpEL (`#{...}`).
> For groups of related settings, `@ConfigurationProperties` is strictly better.

**Q: How do you make invalid configuration fail at startup?**
> `@Validated` on the properties class plus Bean Validation constraints (`@Min`, `@NotBlank`, `@Valid` on nested
> objects). Boot's `Binder` validates after binding and the context refresh fails with a readable report.

**Q: What is constructor binding and why prefer it?**
> Binding through a single constructor (implicit since Boot 3 when there is exactly one constructor, or `@ConstructorBinding`
> to pick one). It yields immutable objects; `@DefaultValue` supplies defaults for missing keys.

**Q: Can a `@ConfigurationProperties` class be reloaded at runtime?**
> Not by core Boot; properties bind once at startup. Spring Cloud's `@RefreshScope` re-creates the bean on `/actuator/refresh`.
