---
title: Externalized configuration and profiles
description: application.properties vs YAML, the property-source precedence ladder, relaxed binding, placeholders, and profile-specific files.
minutes: 13
objectives:
  - Order the main property sources by precedence
  - Use profiles and profile-specific files correctly
  - Implement placeholder resolution and relaxed name matching
---

## Explain it like I'm 10

You want the same app to run on your laptop, in testing and in production, with different settings like database addresses. Spring Boot reads settings from outside the code, from files, environment variables and command-line flags, and decides which one wins.

Think of a recipe that says "oven temperature: see the note on the fridge". At home the note says 180, at Grandma's it says 170. Same recipe, different notes. If someone shouts a number across the kitchen, that beats the fridge note.

Tiny example: application.properties says server.port=8080. An environment variable SERVER_PORT=9090 overrides it. Turning on the "prod" profile also loads application-prod.properties, which can change the database address.

**Words to know**
- **Externalized configuration**: settings kept outside the code.
- **application.properties / application.yml**: the main settings files, in two formats.
- **Property source**: one place settings come from, like a file or environment variables.
- **Precedence**: the order deciding which source wins when two set the same setting.
- **Relaxed binding**: SERVER_PORT, server.port and server-port all mean the same setting.
- **Placeholder**: ${name} inside a setting, replaced with another setting's value.
- **Profile**: a named set of settings, like dev or prod.

## One binary, many environments

12-factor rule III: configuration lives outside the artifact. Boot's `Environment` is a layered stack of
**property sources**; the first one that defines a key wins. From highest to lowest precedence (abridged):

1. Command-line arguments `--server.port=9090`
2. `SPRING_APPLICATION_JSON` (inline JSON in an env var)
3. Java system properties `-Dserver.port=9090`
4. **OS environment variables** `SERVER_PORT=9090`
5. Profile-specific files **outside** the jar: `./config/application-prod.yml`
6. Profile-specific files inside the jar: `application-prod.yml`
7. `application.yml` outside the jar (`./config/`, `./`)
8. `application.yml` inside the jar
9. `@PropertySource` on configuration classes
10. Defaults from `SpringApplication.setDefaultProperties`

The practical consequence: a Kubernetes `env:` entry beats anything packaged in the jar, and a profile-specific file beats the
generic one. `application-{profile}.yml` is **merged over** `application.yml`, not replaced.

## Properties vs YAML

```properties
server.port=8080
spring.datasource.url=jdbc:h2:mem:lab;DB_CLOSE_DELAY=-1
app.greeting=Hello ${user.name:stranger}
```

```yaml
server:
  port: 8080
app:
  greeting: Hello ${user.name:stranger}
  tags: [a, b]           # lists
---
spring:
  config:
    activate:
      on-profile: prod   # a profile-specific document in the same file
server:
  port: 80
```

YAML supports lists and multi-document files; properties files are flatter but survive copy-paste into env vars better.
`${name:default}` placeholders resolve against the *whole* `Environment`, so a property can reference an env var.

## Relaxed binding

Boot maps names in different notations onto the same key, which is how `SERVER_PORT` becomes `server.port`:

| Source form | Canonical |
|---|---|
| `server.port`, `server-port`, `serverPort`, `SERVER_PORT` | `server.port` |
| `app.max-pool-size` | `app.maxPoolSize` field in `@ConfigurationProperties` |
| `APP_DATABASE_URL` | `app.database.url` |

Rule for env vars: lowercase, `_` → `.`, `__` is a list index separator in some contexts, dashes removed. Exactly what
the exercise below asks you to implement.

## Profiles

```java
@Profile("!prod")       // negation
@Component
class H2ConsoleTweaks { }

@Profile({"dev", "test"})
@Configuration
class StubClients { }
```

Activate with `spring.profiles.active=dev,local` (or `SPRING_PROFILES_ACTIVE`, `--spring.profiles.active`). Boot 2.4+
supports **profile groups**: `spring.profiles.group.prod=prod-db,prod-metrics`. The `default` profile is active when
nothing else is. Never put `spring.profiles.active` inside a profile-specific document — Boot rejects it.

> **Practice in the workbench:** `workbench/spring-lab/src/test/resources/application-test.properties` is a profile-specific
> file, selected by `@ActiveProfiles("test")` on every lab. Compare it with `src/main/resources/application.properties`
> and confirm which keys override and which are merged in from the base file.

## Property-source stack in plain Java

```java run
import java.util.*;

interface PropertySource { String name(); String get(String key); }

class MapSource implements PropertySource {
    private final String name; private final Map<String, String> map;
    MapSource(String name, Map<String, String> map) { this.name = name; this.map = map; }
    public String name() { return name; }
    public String get(String key) { return map.get(key); }
}

class Environment {
    private final List<PropertySource> sources = new ArrayList<>();   // highest precedence first
    void addLast(PropertySource s) { sources.add(s); }

    String getProperty(String key) {
        for (PropertySource s : sources) {
            String v = s.get(key);
            if (v != null) { System.out.println("  " + key + " <- " + s.name()); return resolvePlaceholders(v); }
        }
        return null;
    }

    String resolvePlaceholders(String value) {
        int start;
        while ((start = value.indexOf("${")) >= 0) {
            int end = value.indexOf('}', start);
            String expr = value.substring(start + 2, end);
            String key = expr, def = null;
            int colon = expr.indexOf(':');
            if (colon >= 0) { key = expr.substring(0, colon); def = expr.substring(colon + 1); }
            String resolved = getProperty(key);
            if (resolved == null) resolved = def;
            if (resolved == null) throw new IllegalArgumentException("Could not resolve placeholder '" + key + "'");
            value = value.substring(0, start) + resolved + value.substring(end + 1);
        }
        return value;
    }
}

public class Main {
    public static void main(String[] args) {
        Environment env = new Environment();
        Map<String, String> cli = new HashMap<>(); cli.put("server.port", "9090");
        Map<String, String> prodFile = new HashMap<>(); prodFile.put("db.host", "prod-db"); prodFile.put("server.port", "80");
        Map<String, String> baseFile = new HashMap<>();
        baseFile.put("server.port", "8080"); baseFile.put("db.host", "localhost"); baseFile.put("db.port", "5432");
        baseFile.put("db.url", "jdbc:postgresql://${db.host}:${db.port}/${db.name:app}");
        env.addLast(new MapSource("commandLineArgs", cli));
        env.addLast(new MapSource("application-prod.yml", prodFile));
        env.addLast(new MapSource("application.yml", baseFile));

        System.out.println("port = " + env.getProperty("server.port"));
        System.out.println("url  = " + env.getProperty("db.url"));
    }
}
```

## Exercise 1: relaxed binding of environment variables

Implement `normalize(name)` so that `lookup(key)` finds a value whether the source stored it as `app.max-pool-size`,
`app.maxPoolSize` or `APP_MAX_POOL_SIZE`. Reduce every name to one comparison form: lowercase with every `.`, `_` and `-`
removed, i.e. `appmaxpoolsize`. (Real Spring keeps the dots as structure and is stricter; this models the idea.)

```java exercise id=relaxed-binding
import java.util.*;

public class Main {
    static String normalize(String name) {
        // TODO: lowercase and drop every '.', '_' and '-' so all spellings compare equal
        return name;
    }

    static String lookup(Map<String, String> source, String key) {
        String wanted = normalize(key);
        for (Map.Entry<String, String> e : source.entrySet())
            if (normalize(e.getKey()).equals(wanted)) return e.getValue();
        return null;
    }

    public static void main(String[] args) {
        Map<String, String> source = new LinkedHashMap<>();
        source.put("APP_MAX_POOL_SIZE", "20");
        source.put("app.timeout-ms", "250");
        source.put("app.retryCount", "3");
        System.out.println(lookup(source, "app.max-pool-size"));
        System.out.println(lookup(source, "app.timeoutMs"));
        System.out.println(lookup(source, "APP_RETRY_COUNT"));
        System.out.println(lookup(source, "app.missing"));
    }
}
```

```text expect id=relaxed-binding
20
250
3
null
```

```java solution id=relaxed-binding
import java.util.*;

public class Main {
    static String normalize(String name) {
        return name.toLowerCase().replace("_", "").replace(".", "").replace("-", "");
    }

    static String lookup(Map<String, String> source, String key) {
        String wanted = normalize(key);
        for (Map.Entry<String, String> e : source.entrySet())
            if (normalize(e.getKey()).equals(wanted)) return e.getValue();
        return null;
    }

    public static void main(String[] args) {
        Map<String, String> source = new LinkedHashMap<>();
        source.put("APP_MAX_POOL_SIZE", "20");
        source.put("app.timeout-ms", "250");
        source.put("app.retryCount", "3");
        System.out.println(lookup(source, "app.max-pool-size"));
        System.out.println(lookup(source, "app.timeoutMs"));
        System.out.println(lookup(source, "APP_RETRY_COUNT"));
        System.out.println(lookup(source, "app.missing"));
    }
}
```

## Exercise 2: profile matching with negation

Implement `matches(expression, activeProfiles)` supporting a plain profile name and the `!name` negation, exactly like
`@Profile`. A bean annotated with several expressions is included if **any** matches (Spring semantics).

```java exercise id=profile-matching
import java.util.*;

public class Main {
    static boolean matches(String expression, Set<String> active) {
        // TODO: "!x" -> true when x is NOT active; "x" -> true when x IS active
        return false;
    }

    static boolean included(String[] expressions, Set<String> active) {
        for (String e : expressions) if (matches(e, active)) return true;
        return false;
    }

    public static void main(String[] args) {
        Set<String> active = new HashSet<>(Arrays.asList("prod", "metrics"));
        System.out.println("H2Console  @Profile(\"!prod\")        -> " + included(new String[]{"!prod"}, active));
        System.out.println("RealMailer @Profile(\"prod\")         -> " + included(new String[]{"prod"}, active));
        System.out.println("StubClient @Profile({\"dev\",\"test\"}) -> " + included(new String[]{"dev", "test"}, active));
        System.out.println("Exporter   @Profile(\"metrics\")      -> " + included(new String[]{"metrics"}, active));
    }
}
```

```text expect id=profile-matching
H2Console  @Profile("!prod")        -> false
RealMailer @Profile("prod")         -> true
StubClient @Profile({"dev","test"}) -> false
Exporter   @Profile("metrics")      -> true
```

```java solution id=profile-matching
import java.util.*;

public class Main {
    static boolean matches(String expression, Set<String> active) {
        if (expression.startsWith("!")) return !active.contains(expression.substring(1));
        return active.contains(expression);
    }

    static boolean included(String[] expressions, Set<String> active) {
        for (String e : expressions) if (matches(e, active)) return true;
        return false;
    }

    public static void main(String[] args) {
        Set<String> active = new HashSet<>(Arrays.asList("prod", "metrics"));
        System.out.println("H2Console  @Profile(\"!prod\")        -> " + included(new String[]{"!prod"}, active));
        System.out.println("RealMailer @Profile(\"prod\")         -> " + included(new String[]{"prod"}, active));
        System.out.println("StubClient @Profile({\"dev\",\"test\"}) -> " + included(new String[]{"dev", "test"}, active));
        System.out.println("Exporter   @Profile(\"metrics\")      -> " + included(new String[]{"metrics"}, active));
    }
}
```

## Interview check

**Q: An env var and `application-prod.yml` both set `server.port`. Which wins?**
> The environment variable. OS env vars sit above every file-based source. Only command-line args, `SPRING_APPLICATION_JSON`
> and system properties rank higher.

**Q: Does `application-prod.yml` replace `application.yml`?**
> No, it is layered on top: keys it defines override, everything else is inherited from the base file.

**Q: How would you keep secrets out of the jar?**
> Never in `application.yml`. Use env vars or mounted files (Kubernetes Secrets), a config server / Vault via
> Spring Cloud, or `spring.config.import=optional:configtree:/run/secrets/`. Placeholders `${DB_PASSWORD}` then pull them in.

**Q: What is relaxed binding and why does it exist?**
> It lets one logical key be written in kebab, camel, underscore or upper-case form. It exists because env vars cannot contain
> dots or dashes, and because Java fields are camelCase while files are kebab-case.

**Q: How do you make a bean exist only when a profile is *not* active?**
> `@Profile("!prod")`. Multiple values are OR-ed; for AND use a SpEL `@ConditionalOnExpression` or Spring 5.1 profile
> expressions such as `@Profile("prod & metrics")`.
