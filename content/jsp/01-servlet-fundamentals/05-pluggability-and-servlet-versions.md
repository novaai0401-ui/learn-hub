---
title: "Servlet 3 pluggability: web-fragment.xml and ServletContainerInitializer"
description: How libraries register their own servlets and filters, how the container discovers and orders them, and what changed from Servlet 3.0 to 6.1.
minutes: 15
objectives:
  - Explain web-fragment.xml, ordering and metadata-complete
  - Explain ServletContainerInitializer with @HandlesTypes, and how Spring uses it
  - Recite the Servlet version timeline including HTTP/2 push and the Jakarta rename
---

## Explain it like I'm 10

Libraries you add to a web app often need their own servlets or filters. Long ago you had to copy their setup into your one main settings file by hand. Since Servlet 3.0, a library can bring its own little settings piece, or a small start-up program, and the container finds and plugs it in automatically when the app starts.

Think of a LEGO set where each add-on pack comes with its own instruction page. You do not rewrite the main booklet; the builder collects every pack's page and follows them in a sensible order.

Tiny example: your app uses library A and library B. A brings a fragment saying "add my LoggingFilter". B says "run me after A". At start-up the container reads your main file, then A's piece, then B's piece, and plugs everything in.

Words to know:
- **Pluggability**: libraries registering their own parts without you editing the main config.
- **web-fragment.xml**: a mini settings file inside a library jar.
- **ServletContainerInitializer**: a small class the container runs at start-up so a library can register things in code.
- **Ordering**: rules (absolute or relative "before/after") deciding which fragments are applied first.
- **Servlet version**: the edition of the Servlet rules, such as 3.0, 4.0, 5.0 or 6.1; each adds features.
- **jar**: a zipped bundle of Java classes, like a library.


## Why pluggability exists

Before Servlet 3.0, every framework told you to paste its servlet and filter into **your**
`web.xml`. Servlet 3.0 lets a JAR in `WEB-INF/lib` contribute configuration itself, three ways:

1. **Annotations** (`@WebServlet`, `@WebFilter`, `@WebListener`) on classes in the JAR.
2. **`META-INF/web-fragment.xml`** inside the JAR: a partial `web.xml`.
3. **`ServletContainerInitializer`** (SCI): code that runs at startup and registers components
   programmatically.

```xml
<!-- inside monitoring-lib.jar: META-INF/web-fragment.xml -->
<web-fragment xmlns="https://jakarta.ee/xml/ns/jakartaee" version="6.0">
    <name>monitoring</name>
    <ordering>
        <after><name>security</name></after>      <!-- relative ordering between fragments -->
    </ordering>
    <filter>
        <filter-name>metrics</filter-name>
        <filter-class>com.acme.MetricsFilter</filter-class>
    </filter>
    <filter-mapping>
        <filter-name>metrics</filter-name>
        <url-pattern>/*</url-pattern>
    </filter-mapping>
</web-fragment>
```

```xml
<!-- the app's web.xml can override all of it -->
<web-app version="6.0" metadata-complete="true">   <!-- true: ignore annotations and fragments entirely -->
    <absolute-ordering>
        <name>security</name>
        <name>monitoring</name>
        <!-- <others/> would include fragments not named; omitting it excludes them -->
    </absolute-ordering>
</web-app>
```

Precedence: the app's `web.xml` wins over fragments, `<absolute-ordering>` in `web.xml` beats
`<ordering>` in fragments, and `metadata-complete="true"` turns scanning off (faster startup,
fewer surprises). Filter order across fragments follows the resolved fragment order.

## ServletContainerInitializer

```java
// META-INF/services/jakarta.servlet.ServletContainerInitializer  contains:  com.acme.AcmeInitializer
@HandlesTypes(WebModule.class)                 // container passes every class implementing/extending this
public class AcmeInitializer implements ServletContainerInitializer {
    public void onStartup(Set<Class<?>> modules, ServletContext ctx) throws ServletException {
        for (Class<?> c : modules) { /* instantiate and call module.configure(ctx) */ }
        ServletRegistration.Dynamic s = ctx.addServlet("api", new ApiServlet());
        s.addMapping("/api/*");
        s.setLoadOnStartup(1);
        s.setAsyncSupported(true);
        ctx.addFilter("cors", CorsFilter.class).addMappingForUrlPatterns(null, false, "/*");
    }
}
```

This is exactly how Spring replaced `web.xml`: `spring-web` ships `SpringServletContainerInitializer`
with `@HandlesTypes(WebApplicationInitializer.class)`; your `AbstractAnnotationConfigDispatcherServletInitializer`
subclass is found and registers the `DispatcherServlet`. A Spring Boot **WAR** uses
`SpringBootServletInitializer` through the same hook. Embedded Boot (fat JAR) skips SCI scanning and
uses `ServletContextInitializer` beans instead.

`addServlet`/`addFilter` may only be called during startup (from an SCI or
`ServletContextListener.contextInitialized`); afterwards they throw `IllegalStateException`.

## Modelling the startup sequence

```java run
import java.util.*;

interface WebModule { void configure(List<String> registry); }
class BooksModule implements WebModule { public void configure(List<String> r) { r.add("servlet books -> /books/*"); } }
class AdminModule implements WebModule { public void configure(List<String> r) { r.add("servlet admin -> /admin/*"); } }
class Helper {}                                    // does not implement WebModule: not passed in

interface Initializer { void onStartup(Set<Class<?>> types, List<String> registry) throws Exception; }

public class SciDemo {
    public static void main(String[] args) throws Exception {
        List<Class<?>> scannedJarClasses = List.of(BooksModule.class, Helper.class, AdminModule.class);
        Class<?> handlesTypes = WebModule.class;        // from @HandlesTypes

        Set<Class<?>> matched = new LinkedHashSet<>();  // container does the scan
        for (Class<?> c : scannedJarClasses) if (handlesTypes.isAssignableFrom(c)) matched.add(c);

        List<String> registry = new ArrayList<>();
        Initializer sci = (types, reg) -> {
            reg.add("filter cors -> /*");
            for (Class<?> t : types) ((WebModule) t.getDeclaredConstructor().newInstance()).configure(reg);
        };
        sci.onStartup(matched, registry);
        registry.add("-- startup done: further addServlet calls throw IllegalStateException");
        registry.forEach(System.out::println);
    }
}
```

## Servlet versions in one table

| Version | Year | Platform | Headline features |
|---|---|---|---|
| 2.5 | 2005 | Java EE 5 | annotations for injection (`@Resource`), Java 5 |
| 3.0 | 2009 | Java EE 6 | `@WebServlet`/`@WebFilter`/`@WebListener`, web fragments, SCI, `addServlet`, async (`startAsync`), `@MultipartConfig`, `HttpOnly` cookies |
| 3.1 | 2013 | Java EE 7 | non-blocking I/O (`ReadListener`/`WriteListener`), protocol upgrade (WebSocket), `changeSessionId()` |
| 4.0 | 2017 | Java EE 8 | HTTP/2, server push (`PushBuilder`), `HttpServletMapping` (runtime mapping discovery) |
| 5.0 | 2020 | Jakarta EE 9 | **package rename `javax.servlet` -> `jakarta.servlet`**, nothing else |
| 6.0 | 2022 | Jakarta EE 10 | Java 11+, removed deprecated APIs (`SingleThreadModel`, `HttpSessionContext`), cookie attributes API (`setAttribute("SameSite", ...)`), request/connection ids |
| 6.1 | 2024 | Jakarta EE 11 | Java 17+, **HTTP/2 push deprecated (and made a no-op)** since browsers removed it, `ByteBuffer` I/O, redirect/charset refinements |

Tomcat mapping: 9 = Servlet 4.0 (`javax`), 10.1 = 6.0 (`jakarta`), 11 = 6.1. Spring Boot 3 needs
`jakarta` (Tomcat 10.1+); Spring Boot 4 needs a Servlet 6.1 container (Tomcat 11, Jetty 12.1).

## Exercise: resolve fragment order

Implement `resolve`: given the fragments found on the classpath (in discovery order) and an
`absolute-ordering` list from `web.xml`, return the final order. Names listed come first in list
order; if the list contains `"others"`, the unlisted fragments are inserted at that position in
discovery order, otherwise they are excluded. A `null` list means no absolute ordering: keep
discovery order.

```java exercise id=fragment-order
import java.util.*;

public class Main {
    static List<String> resolve(List<String> discovered, List<String> absolute) {
        // TODO
        return discovered;
    }

    public static void main(String[] args) {
        List<String> found = List.of("monitoring", "spring-web", "security", "legacy");
        System.out.println(resolve(found, null));
        System.out.println(resolve(found, List.of("security", "monitoring")));
        System.out.println(resolve(found, List.of("security", "others", "monitoring")));
    }
}
```

```text expect id=fragment-order
[monitoring, spring-web, security, legacy]
[security, monitoring]
[security, spring-web, legacy, monitoring]
```

```java solution id=fragment-order
import java.util.*;

public class Main {
    static List<String> resolve(List<String> discovered, List<String> absolute) {
        if (absolute == null) return discovered;
        List<String> others = new ArrayList<>();
        for (String d : discovered) if (!absolute.contains(d)) others.add(d);
        List<String> out = new ArrayList<>();
        for (String name : absolute) {
            if (name.equals("others")) out.addAll(others);
            else if (discovered.contains(name)) out.add(name);
        }
        return out;
    }

    public static void main(String[] args) {
        List<String> found = List.of("monitoring", "spring-web", "security", "legacy");
        System.out.println(resolve(found, null));
        System.out.println(resolve(found, List.of("security", "monitoring")));
        System.out.println(resolve(found, List.of("security", "others", "monitoring")));
    }
}
```

## Interview check

- **What is a web fragment?**
  > A `META-INF/web-fragment.xml` inside a JAR in `WEB-INF/lib` that contributes servlets, filters and listeners as if they were in `web.xml`. Fragments can declare relative `<ordering>`; the app's `<absolute-ordering>` and its own `web.xml` override them.
- **What is a `ServletContainerInitializer` and how is it discovered?**
  > A class listed in `META-INF/services/jakarta.servlet.ServletContainerInitializer` (Java `ServiceLoader`). At startup the container calls `onStartup(classes, ctx)`, passing classes matching `@HandlesTypes`, and the SCI registers components with `addServlet`/`addFilter`/`addListener`.
- **How does Spring MVC start without `web.xml`?**
  > `SpringServletContainerInitializer` is an SCI that handles `WebApplicationInitializer`; your initializer subclass creates the application context and registers `DispatcherServlet` programmatically.
- **What does `metadata-complete="true"` do and why use it?**
  > Tells the container to skip annotation scanning and web fragments, using only `web.xml`. It speeds startup on large classpaths and prevents a library from silently adding filters.
- **What did Servlet 4.0 add and what happened to it later?**
  > HTTP/2 support with server push via `PushBuilder`. Browsers dropped push, so Servlet 6.1 deprecated it and containers treat it as a no-op; use `103 Early Hints` or preload links instead.
