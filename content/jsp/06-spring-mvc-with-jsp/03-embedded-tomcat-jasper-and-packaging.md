---
title: Embedded Tomcat, Jasper and WAR packaging
description: The dependencies JSP needs in Spring Boot 3, the jakarta JSTL namespaces, and why executable JARs cannot serve JSPs.
minutes: 11
objectives:
  - List the dependencies needed for JSP in Spring Boot 3
  - Explain the javax → jakarta migration for JSTL
  - Explain why Spring Boot recommends war packaging for JSP
---

## Explain it like I'm 10

Spring Boot apps usually come with a server built inside them, called embedded Tomcat. JSP needs extra pieces added: the part that compiles JSPs and the tag library. Java also renamed its web package names from "javax" to "jakarta", so old and new parts must match. And JSPs are happiest packed as a WAR file, not a single runnable JAR.

Think of a lunchbox that comes with a built-in mini fridge. To make toast you still have to pack a toaster yourself. If your toaster uses old plugs and the box has new sockets, nothing works until the plugs match.

Tiny example: the app needs the JSP compiler (Jasper) plus JSTL in their jakarta versions. Mixing a javax JSTL with Spring Boot 3 gives errors like "class not found". Packed as a WAR, pages under /WEB-INF/jsp are found normally; a runnable JAR does not even pack the JSP files in, so the page gives "404 not found".

Words to know:
- **Embedded Tomcat**: a Tomcat server bundled inside your application.
- **Jasper**: Tomcat's JSP engine that translates and compiles JSP files.
- **javax / jakarta**: the old and new package names for Java web APIs; Spring Boot 3 uses jakarta.
- **WAR**: web application archive, the standard folder layout for web apps.
- **Executable JAR**: one file you start with "java -jar", which does not suit JSPs.
- **Graceful shutdown**: letting requests in progress finish before the server stops.


## Dependencies

Spring Boot's `spring-boot-starter-web` embeds Tomcat **without** the JSP engine. You add Jasper
and a JSTL implementation (see `workbench/spring-lab/pom.xml`):

```xml
<packaging>war</packaging>
<dependency>
  <groupId>org.apache.tomcat.embed</groupId>
  <artifactId>tomcat-embed-jasper</artifactId>
  <scope>provided</scope>
</dependency>
<dependency>
  <groupId>jakarta.servlet.jsp.jstl</groupId>
  <artifactId>jakarta.servlet.jsp.jstl-api</artifactId>
</dependency>
<dependency>
  <groupId>org.glassfish.web</groupId>
  <artifactId>jakarta.servlet.jsp.jstl</artifactId>
</dependency>
```

## javax → jakarta

Spring Boot 3 = Jakarta EE 10 = Servlet 6.0 / JSP 3.1 / JSTL 3.0 on Tomcat 10.1. Spring Boot 4 (November 2025)
= Jakarta EE 11 = Servlet 6.1 / JSP 4.0 / EL 6.0 on Tomcat 11 (or Jetty 12.1); JSTL stays 3.0. All packages moved from `javax.*` to
`jakarta.*`. Symptoms of a half-migrated app:

* `The absolute uri: [http://java.sun.com/jsp/jstl/core] cannot be resolved` → old `javax` JSTL jar on the classpath;
* `ClassNotFoundException: javax.servlet.jsp.tagext.TagSupport` → a custom tag library compiled against javax.

Use `uri="jakarta.tags.core"` (as `books.jsp` does) and jakarta-compiled taglibs.

## Why WAR, not an executable JAR

Jasper finds JSPs as **files** under the document root (`src/main/webapp` → the war's root). In a
fat JAR, `src/main/webapp` is not packaged and Tomcat's resource lookup does not read JSPs from
nested jars in `BOOT-INF/lib`. Spring Boot documents this as a known limitation: JSP works with
`war` packaging — either `java -jar app.war` (executable war) or deploy to an external Tomcat — and
**does not work** in a jar. Other limitations: no custom `error.jsp` override of `/error` in some
setups, and Undertow does not support JSP at all (Spring Boot 4 drops Undertow entirely, because it does
not implement Servlet 6.1).

For external Tomcat deployment you extend `SpringBootServletInitializer` and mark
`spring-boot-starter-tomcat` as `provided` so the container's own libs are used.

## Modelling resource lookup

```java run
import java.util.*;

public class Main {
    static Optional<String> findJsp(String packaging, String path) {
        Map<String, Set<String>> roots = Map.of(
            "war", Set.of("/WEB-INF/jsp/books.jsp", "/WEB-INF/classes/application.properties"),
            "jar", Set.of("/BOOT-INF/classes/application.properties"));   // webapp/ never copied in
        return roots.get(packaging).contains(path) ? Optional.of(path) : Optional.empty();
    }
    public static void main(String[] args) {
        for (String p : List.of("war", "jar")) {
            System.out.println(p + ": " + findJsp(p, "/WEB-INF/jsp/books.jsp")
                .map(f -> "Jasper compiles " + f).orElse("404 - JSP not found"));
        }
    }
}
```

## Exercise: diagnose the classpath

Given a list of dependency coordinates, print a diagnosis: `missing jasper` if no artifact contains
`tomcat-embed-jasper`, `javax jstl on classpath` if any starts with `javax.servlet`, else `ok`.
Print one line per project.

```java exercise id=jsp-boot-diagnose
import java.util.*;

public class Main {
    static String diagnose(List<String> deps) {
        // TODO
        return "";
    }
    public static void main(String[] args) {
        System.out.println(diagnose(List.of("spring-boot-starter-web")));
        System.out.println(diagnose(List.of("tomcat-embed-jasper", "javax.servlet:jstl:1.2")));
        System.out.println(diagnose(List.of("tomcat-embed-jasper", "jakarta.servlet.jsp.jstl:jakarta.servlet.jsp.jstl-api")));
    }
}
```

```text expect id=jsp-boot-diagnose
missing jasper
javax jstl on classpath
ok
```

```java solution id=jsp-boot-diagnose
import java.util.*;

public class Main {
    static String diagnose(List<String> deps) {
        if (deps.stream().noneMatch(d -> d.contains("tomcat-embed-jasper"))) return "missing jasper";
        if (deps.stream().anyMatch(d -> d.startsWith("javax.servlet"))) return "javax jstl on classpath";
        return "ok";
    }
    public static void main(String[] args) {
        System.out.println(diagnose(List.of("spring-boot-starter-web")));
        System.out.println(diagnose(List.of("tomcat-embed-jasper", "javax.servlet:jstl:1.2")));
        System.out.println(diagnose(List.of("tomcat-embed-jasper", "jakarta.servlet.jsp.jstl:jakarta.servlet.jsp.jstl-api")));
    }
}
```

## Connection limits, keep-alive and graceful shutdown

The embedded Tomcat is tuned with `server.tomcat.threads.max`, `server.tomcat.max-connections`,
`server.tomcat.accept-count`, `server.tomcat.keep-alive-timeout` and
`server.tomcat.max-keep-alive-requests`, and `server.shutdown=graceful` drains in-flight requests on
stop. The full model, with a saturation simulation, is in
`07-security-and-performance/04-container-threading-model`.

## Interview check

- **Why does my JSP 404 when I run the Boot fat jar?**
  > JSPs are looked up as files in the web root; jar packaging doesn't include `src/main/webapp`. Use war packaging (executable or deployed).
- **What is Jasper?**
  > Tomcat's JSP engine: translates `.jsp` to a Java servlet source, compiles it (Eclipse JDT), and reloads on change in development.
- **What changed for JSTL in Spring Boot 3?**
  > Jakarta namespace: JSTL 3.0, `jakarta.tags.core` URIs, jakarta-compiled taglibs; javax jars silently fail.
- **Which embedded servers support JSP?**
  > Tomcat and Jetty; Undertow does not.
