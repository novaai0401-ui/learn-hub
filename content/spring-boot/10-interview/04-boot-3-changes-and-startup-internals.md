---
title: "Spring Boot 3: what changed, and how the app starts"
description: The javax-to-jakarta move, Java 17 baseline, AOT and native images, Micrometer Observation, ProblemDetail and HTTP interface clients, then the SpringApplication.run sequence, embedded servers, the executable jar and startup tuning.
minutes: 15
objectives:
  - List the Spring Boot 3 / Spring Framework 6 changes and how a migration is done
  - Order the SpringApplicationRunListener events and know where EnvironmentPostProcessor runs
  - Swap or disable the embedded server and explain the executable jar layout
  - Choose between lazy init, CDS, AOT and native image for startup time
---

## Explain it like I'm 10

Spring Boot 3 brought important changes, and interviewers expect you to know them. This lesson also explains what happens inside startup, how one jar file contains a whole web server, and how to start faster.

Think of a school moving to a new building. Signs changed name (javax became jakarta), everyone needs newer shoes (Java 17 at least), and new tools arrived, like a ready-made form for reporting problems. Knowing the new map helps you find your way.

Tiny example: import javax.persistence.Entity must become jakarta.persistence.Entity. An error reply can use ProblemDetail. An HTTP interface client lets you call another API by just writing an interface. java -jar app.jar starts Tomcat inside the jar.

**Words to know**
- **Jakarta EE**: the new name for Java enterprise APIs, with jakarta.* packages.
- **Java 17 baseline**: Boot 3 needs at least Java 17.
- **AOT**: ahead-of-time processing at build time to speed up startup.
- **Native image**: an app compiled into a standalone program with GraalVM.
- **Micrometer Observation**: one API for metrics and tracing.
- **ProblemDetail**: a built-in standard error reply.
- **Executable jar**: one file holding your app, its libraries and the embedded server.
- **Embedded server**: Tomcat, Jetty or Undertow running inside your app.

## Boot 3 / Spring 6 checklist

| Change | What it means in practice |
|---|---|
| **Java 17 baseline** | Records, sealed types, text blocks and `switch` patterns everywhere. Boot 3.2+ supports virtual threads on Java 21 (`spring.threads.virtual.enabled=true`). |
| **`javax.*` to `jakarta.*`** | Jakarta EE 9+ renamed the packages: `jakarta.persistence.Entity`, `jakarta.servlet.Filter`, `jakarta.validation.constraints.NotNull`. Every import and every library (Hibernate 6, Tomcat 10, Jetty 11/12) must be on the Jakarta versions. Mixing in an old `javax.servlet` library fails at runtime. |
| **AOT and GraalVM native image** | `spring-boot-maven-plugin` `process-aot` evaluates conditions at build time and generates bean definitions as source. `native:compile` then builds a closed-world binary that starts in tens of ms. |
| **Micrometer Observation** | One `Observation` API produces metrics and traces. Spring Cloud Sleuth is replaced by **Micrometer Tracing** (Brave or OpenTelemetry bridge). |
| **`ProblemDetail` (RFC 7807/9457)** | `spring.mvc.problemdetails.enabled=true`; `ErrorResponse`, `ResponseStatusException` and `@ExceptionHandler` can return `application/problem+json`. |
| **HTTP interface clients** | Declare `@HttpExchange` interfaces, backed by `RestClient` (Boot 3.2+) or `WebClient`. `RestTemplate` is deprecated from Spring Framework 7.1 (announced Sept 2025). |
| **Removed or changed** | `WebSecurityConfigurerAdapter` gone (use a `SecurityFilterChain` bean), `spring.factories` for auto-config replaced by `AutoConfiguration.imports`, trailing-slash matching off by default, Hibernate 6 sequence naming. |

```java
@HttpExchange("/books")
interface BookClient {
    @GetExchange("/{id}") BookDto get(@PathVariable long id);
}

@Bean
BookClient bookClient(RestClient.Builder builder) {
    RestClient rc = builder.baseUrl("http://catalog").build();
    return HttpServiceProxyFactory.builderFor(RestClientAdapter.create(rc)).build().createClient(BookClient.class);
}
```

**Migration path:** upgrade to the latest 2.7 and fix deprecations, move to Java 17, add
`spring-boot-properties-migrator` temporarily (it logs renamed properties), run OpenRewrite's
`UpgradeSpringBoot_3_0` recipe for the `jakarta` imports, then upgrade third-party libraries to their Jakarta releases.

## What `SpringApplication.run` does

1. Deduce `WebApplicationType` from the classpath: `SERVLET` if Spring MVC plus a servlet container, `REACTIVE` if only
   WebFlux, otherwise `NONE`.
2. Load `SpringApplicationRunListener`s and `ApplicationContextInitializer`s, then publish **`starting`**.
3. Build the `Environment` (property sources, profiles) and publish **`environmentPrepared`**. `EnvironmentPostProcessor`s
   run here, before any bean exists. This is how config-data, random values and vault-style sources are added.
4. Print the banner and create the context. Initializers run, then **`contextPrepared`**. The primary sources are loaded,
   then **`contextLoaded`**.
5. `refresh()`: invoke `BeanFactoryPostProcessor`s (component scan, auto-config import), register `BeanPostProcessor`s,
   create the embedded web server (`onRefresh`), instantiate the non-lazy singletons, then start the server listening
   (`finishRefresh`, via the `WebServerStartStopLifecycle`). Publish **`started`**.
6. Call the `ApplicationRunner` / `CommandLineRunner` beans, then publish **`ready`** (`ApplicationReadyEvent`; readiness
   goes to `ACCEPTING_TRAFFIC`). Any exception publishes **`failed`** instead.

```java run
import java.util.*;

interface RunListener {
    default void starting() {}
    default void environmentPrepared(Map<String, String> env) {}
    default void contextPrepared() {}
    default void contextLoaded() {}
    default void started() {}
    default void ready() {}
}

class LoggingListener implements RunListener {
    public void starting() { System.out.println("1 starting"); }
    public void environmentPrepared(Map<String, String> env) { System.out.println("2 environmentPrepared " + env); }
    public void contextPrepared() { System.out.println("3 contextPrepared"); }
    public void contextLoaded() { System.out.println("4 contextLoaded"); }
    public void started() { System.out.println("5 started (context refreshed, server up)"); }
    public void ready() { System.out.println("6 ready (runners done, accepting traffic)"); }
}

public class Main {
    static String deduce(Set<String> classpath) {
        if (classpath.contains("DispatcherServlet") && classpath.contains("Tomcat")) return "SERVLET";
        if (classpath.contains("DispatcherHandler")) return "REACTIVE";
        return "NONE";
    }

    public static void main(String[] args) {
        System.out.println("type=" + deduce(Set.of("DispatcherServlet", "Tomcat")));
        RunListener l = new LoggingListener();
        l.starting();
        Map<String, String> env = new TreeMap<>(Map.of("server.port", "8080"));
        env.put("app.region", "eu");          // what an EnvironmentPostProcessor would add
        l.environmentPrepared(env);
        l.contextPrepared();
        l.contextLoaded();
        System.out.println("  refresh(): BFPPs -> BPPs -> web server -> singletons");
        l.started();
        System.out.println("  CommandLineRunner beans");
        l.ready();
    }
}
```

Register a custom `EnvironmentPostProcessor` or `SpringApplicationRunListener` in
`META-INF/spring.factories`. They run before the context exists, so they cannot be beans.

```java exercise id=run-events
import java.util.*;

public class Main {
    // TODO: return the events in the order Spring Boot publishes them on a SUCCESSFUL start.
    static List<String> order(List<String> events) {
        return events;
    }

    public static void main(String[] args) {
        List<String> shuffled = List.of("ready", "contextLoaded", "starting", "started", "environmentPrepared", "contextPrepared");
        System.out.println(String.join(" -> ", order(shuffled)));
    }
}
```

```java solution id=run-events
import java.util.*;

public class Main {
    static final List<String> CANONICAL = List.of("starting", "environmentPrepared", "contextPrepared",
            "contextLoaded", "started", "ready");

    static List<String> order(List<String> events) {
        List<String> copy = new ArrayList<>(events);
        copy.sort(Comparator.comparingInt(CANONICAL::indexOf));
        return copy;
    }

    public static void main(String[] args) {
        List<String> shuffled = List.of("ready", "contextLoaded", "starting", "started", "environmentPrepared", "contextPrepared");
        System.out.println(String.join(" -> ", order(shuffled)));
    }
}
```

```text expect id=run-events
starting -> environmentPrepared -> contextPrepared -> contextLoaded -> started -> ready
```

## Embedded servers and the executable jar

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-web</artifactId>
  <exclusions>
    <exclusion><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-tomcat</artifactId></exclusion>
  </exclusions>
</dependency>
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-jetty</artifactId>   <!-- or spring-boot-starter-undertow -->
</dependency>
```

- **No web server at all** (a batch job or a Kafka consumer): `spring.main.web-application-type=none`, or
  `new SpringApplication(App.class).setWebApplicationType(WebApplicationType.NONE)`.
- **Executable ("fat") jar layout:** `BOOT-INF/classes` (your code), `BOOT-INF/lib/*.jar` (dependencies, nested and
  unextracted), `META-INF/MANIFEST.MF` with `Main-Class: org.springframework.boot.loader.launch.JarLauncher` and
  `Start-Class: com.example.App`. The launcher installs a classloader that can read the nested jars. Use
  `java -Djarmode=tools -jar app.jar extract --layers` to get Docker layers.
- **War deployment:** `<packaging>war</packaging>`, mark `spring-boot-starter-tomcat` as `provided`, and extend
  `SpringBootServletInitializer` so an external servlet container can bootstrap the app.
- **DevTools:** a *restart* classloader reloads only your classes (dependencies stay in the base loader), plus
  LiveReload. It switches itself off when the app runs from a packaged jar (`java -jar`) and is marked optional so it is
  not packaged.

## Startup performance

| Lever | Effect | Cost |
|---|---|---|
| `spring.main.lazy-initialization=true` | beans created on first use | errors and first-request latency move to runtime; keep it off in production, or use `@Lazy` selectively |
| Class Data Sharing / AppCDS (`-XX:SharedArchiveFile`, Boot 3.3 `-Dspring.context.exit=onRefresh` training run) | JVM loads pre-parsed classes, often 20-40% faster | an extra build step |
| AOT on the JVM (`-Dspring.aot.enabled=true`) | no condition evaluation or reflection scanning at startup | profiles and `@ConditionalOnProperty` are fixed at build time |
| GraalVM native image | ~50 ms start, low RSS | closed world: reflection, proxies and resources need hints (`RuntimeHintsRegistrar`, `@RegisterReflectionForBinding`); long builds; no runtime classpath changes |
| CRaC (`spring.context.checkpoint`) | restore a warmed JVM snapshot | Linux only, secrets in the snapshot |

```java
class MyHints implements RuntimeHintsRegistrar {
    public void registerHints(RuntimeHints hints, ClassLoader cl) {
        hints.reflection().registerType(LegacyDto.class, MemberCategory.INVOKE_PUBLIC_CONSTRUCTORS);
        hints.resources().registerPattern("templates/*.txt");
    }
}
@ImportRuntimeHints(MyHints.class) @Configuration class HintsConfig {}
```

## Interview check

**Q: What changed in Spring Boot 3?**
> Java 17 baseline; Jakarta EE 9+ with `javax` renamed to `jakarta`; AOT processing and GraalVM native images; Micrometer
> Observation with Micrometer Tracing replacing Sleuth; ProblemDetail error responses; HTTP interface clients and
> `RestClient`; auto-config registered in `AutoConfiguration.imports`; `WebSecurityConfigurerAdapter` removed.

**Q: How would you migrate a 2.7 service?**
> Clear deprecations on 2.7, move to Java 17, add `spring-boot-properties-migrator`, run the OpenRewrite Boot 3 recipe
> for `jakarta` imports, upgrade libraries to Jakarta versions (Hibernate 6 and so on), then test security config and
> URL matching (trailing slash), which changed behaviour.

**Q: Where would you add a property source that must exist before any bean is created?**
> An `EnvironmentPostProcessor` registered in `META-INF/spring.factories`. It runs during `environmentPrepared`, before
> the context is refreshed. A `@PropertySource` on a configuration class is processed too late for some properties, such
> as logging.

**Q: How do you run Boot without a web server, or on Jetty?**
> `spring.main.web-application-type=none`. For Jetty, exclude `spring-boot-starter-tomcat` and add
> `spring-boot-starter-jetty`; the servlet web server factory auto-config picks whichever container is on the classpath.

**Q: What are the trade-offs of a native image?**
> Fast start and low memory, which suits scale-to-zero and CLIs. But it is a closed world: no runtime class loading,
> reflection needs hints, profiles and conditions are fixed at build time, builds take minutes, and peak throughput can
> be below a JIT-warmed JVM.
