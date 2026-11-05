---
title: ServletConfig vs ServletContext, web.xml vs annotations
description: Per-servlet configuration versus application-wide state, and the two ways to declare servlets and their mappings.
minutes: 12
objectives:
  - Distinguish ServletConfig (one per servlet) from ServletContext (one per web app)
  - Read init-params from both and know where each is declared
  - Compare web.xml with @WebServlet and know when web.xml still wins
---

## Explain it like I'm 10

A web app needs settings. Some settings belong to one servlet only, and some are shared by the whole app. Java keeps these in two different boxes. You also have to tell the container which web address goes to which servlet, and there are two ways to write that down: a settings file or a little label right on the class.

Think of a school. Each classroom has its own note on the door ("Room 4: art, bring aprons"). The whole school also has one notice board everyone shares ("Sports day is Friday"). The office has a map saying which room each subject is in.

Tiny example: the BookServlet's own note says pageSize = 20. The school-wide board says appName = "Spring Lab". A visitor asks for /books/42; the map checks exact addresses first, then folder-style addresses like /books/*, then endings like *.do, then the catch-all /.

Words to know:
- **ServletConfig**: settings for one single servlet.
- **ServletContext**: one shared space for the whole web app, used for app-wide settings and data.
- **web.xml**: an XML settings file that lists servlets and their addresses.
- **Annotation**: a label written on the Java class itself, like @WebServlet("/books"), doing the same job.
- **URL mapping**: the rule connecting a web address pattern to a servlet.


## Two configuration objects

| | `ServletConfig` | `ServletContext` |
|---|---|---|
| Scope | one per **servlet** | one per **web application** (per JVM, per context) |
| Obtained via | `getServletConfig()` (passed to `init`) | `getServletContext()` (also from request, session, config) |
| Init params | `<init-param>` inside `<servlet>` / `@WebInitParam` on `@WebServlet` | `<context-param>` at top level of `web.xml` |
| Attributes | none | `setAttribute/getAttribute` — the **application scope** |
| Also gives | servlet name | `getRealPath`, `getResourceAsStream`, `getRequestDispatcher`, `log`, `getMajorVersion`, listeners/filters registration |

`ServletContext` attributes are shared by **every servlet and JSP in the app and every thread**, so
they must be thread-safe objects (a `ConcurrentHashMap`, an immutable config, a connection pool).

```xml
<web-app>
  <context-param>
    <param-name>appName</param-name>
    <param-value>Spring Lab</param-value>
  </context-param>

  <servlet>
    <servlet-name>books</servlet-name>
    <servlet-class>dev.learnhub.BookServlet</servlet-class>
    <init-param>
      <param-name>pageSize</param-name>
      <param-value>20</param-value>
    </init-param>
    <load-on-startup>1</load-on-startup>
  </servlet>
  <servlet-mapping>
    <servlet-name>books</servlet-name>
    <url-pattern>/books/*</url-pattern>
  </servlet-mapping>
</web-app>
```

The same servlet with annotations (Servlet 3.0+, no `web.xml` needed):

```java
@WebServlet(urlPatterns = "/books/*", loadOnStartup = 1,
            initParams = @WebInitParam(name = "pageSize", value = "20"))
public class BookServlet extends HttpServlet { ... }
```

## Modelling both scopes

```java run
import java.util.*;

class ServletContext {
    private final Map<String, String> contextParams;
    private final Map<String, Object> attributes = new HashMap<>();   // application scope
    ServletContext(Map<String, String> contextParams) { this.contextParams = contextParams; }
    String getInitParameter(String n) { return contextParams.get(n); }
    void setAttribute(String n, Object v) { attributes.put(n, v); }
    Object getAttribute(String n) { return attributes.get(n); }
}

class ServletConfig {
    final String servletName;
    private final Map<String, String> initParams;
    private final ServletContext context;
    ServletConfig(String name, Map<String, String> initParams, ServletContext ctx) {
        this.servletName = name; this.initParams = initParams; this.context = ctx;
    }
    String getInitParameter(String n) { return initParams.get(n); }
    ServletContext getServletContext() { return context; }
}

class BookServlet {
    private int pageSize;
    void init(ServletConfig config) {
        pageSize = Integer.parseInt(config.getInitParameter("pageSize"));
        ServletContext ctx = config.getServletContext();
        System.out.println(config.servletName + " init: pageSize=" + pageSize
            + ", app=" + ctx.getInitParameter("appName"));
        ctx.setAttribute("startedBy", config.servletName);          // visible app-wide
    }
}

class ReportServlet {
    void init(ServletConfig config) {
        // pageSize belongs to the *other* servlet's config -> null here
        System.out.println(config.servletName + " init: pageSize=" + config.getInitParameter("pageSize")
            + ", startedBy=" + config.getServletContext().getAttribute("startedBy"));
    }
}

public class ConfigDemo {
    public static void main(String[] args) {
        ServletContext app = new ServletContext(Map.of("appName", "Spring Lab"));   // one per app
        new BookServlet().init(new ServletConfig("books", Map.of("pageSize", "20"), app));
        new ReportServlet().init(new ServletConfig("report", Map.of(), app));
    }
}
```

## web.xml vs annotations

* Annotations are convenient and keep config next to code, but **`web.xml` still wins** for:
  overriding a library's annotated servlet, ordering filters (annotations cannot express order —
  a classic interview trap), declaring `<error-page>`, `<session-config>`, `<welcome-file-list>`,
  security constraints, and `<absolute-ordering>` of web fragments.
* `metadata-complete="true"` on `<web-app>` tells the container to **skip annotation scanning**
  (faster startup, deterministic config).
* Spring Boot uses neither: it registers servlets programmatically via `ServletContext.addServlet`
  (`ServletRegistrationBean`) inside `onStartup` — the Servlet 3.0 programmatic API.

## URL pattern matching order

1. Exact match (`/books/list`)
2. Longest path-prefix match (`/books/*`)
3. Extension match (`*.jsp`, `*.do`)
4. The default servlet (`/`) — Tomcat's `DefaultServlet` serves static files

`/*` is a prefix match that swallows everything including JSPs and static files; `/` is the default
servlet that only sees what nothing else matched. Spring's `DispatcherServlet` maps to `/` for
exactly this reason.

## Exercise: implement the matching order

```java exercise id=url-mapping
import java.util.*;

public class Main {
    // mappings: pattern -> servlet name
    static final LinkedHashMap<String, String> MAPPINGS = new LinkedHashMap<>();
    static {
        MAPPINGS.put("/books/list", "listServlet");
        MAPPINGS.put("/books/*", "bookServlet");
        MAPPINGS.put("/api/v1/*", "apiServlet");
        MAPPINGS.put("*.jsp", "jspServlet");
        MAPPINGS.put("/", "default");
    }

    static String resolve(String path) {
        // TODO 1: exact match
        // TODO 2: longest prefix match for patterns ending in "/*"
        //         ("/books/*" matches "/books" and "/books/anything")
        // TODO 3: extension match for patterns starting with "*."
        // TODO 4: fall back to "/"
        return MAPPINGS.get("/");
    }

    public static void main(String[] args) {
        for (String p : List.of("/books/list", "/books/42", "/books", "/api/v1/books/7",
                                "/WEB-INF/jsp/books.jsp", "/css/site.css", "/books/x.jsp")) {
            System.out.println(p + " -> " + resolve(p));
        }
    }
}
```

```text expect id=url-mapping
/books/list -> listServlet
/books/42 -> bookServlet
/books -> bookServlet
/api/v1/books/7 -> apiServlet
/WEB-INF/jsp/books.jsp -> jspServlet
/css/site.css -> default
/books/x.jsp -> bookServlet
```

```java solution id=url-mapping
import java.util.*;

public class Main {
    static final LinkedHashMap<String, String> MAPPINGS = new LinkedHashMap<>();
    static {
        MAPPINGS.put("/books/list", "listServlet");
        MAPPINGS.put("/books/*", "bookServlet");
        MAPPINGS.put("/api/v1/*", "apiServlet");
        MAPPINGS.put("*.jsp", "jspServlet");
        MAPPINGS.put("/", "default");
    }

    static String resolve(String path) {
        if (MAPPINGS.containsKey(path) && !path.equals("/")) return MAPPINGS.get(path);
        String best = null; int bestLen = -1;
        for (String pattern : MAPPINGS.keySet()) {
            if (!pattern.endsWith("/*")) continue;
            String prefix = pattern.substring(0, pattern.length() - 2);
            if ((path.equals(prefix) || path.startsWith(prefix + "/")) && prefix.length() > bestLen) {
                best = pattern; bestLen = prefix.length();
            }
        }
        if (best != null) return MAPPINGS.get(best);
        for (String pattern : MAPPINGS.keySet()) {
            if (pattern.startsWith("*.") && path.endsWith(pattern.substring(1))) return MAPPINGS.get(pattern);
        }
        return MAPPINGS.get("/");
    }

    public static void main(String[] args) {
        for (String p : List.of("/books/list", "/books/42", "/books", "/api/v1/books/7",
                                "/WEB-INF/jsp/books.jsp", "/css/site.css", "/books/x.jsp")) {
            System.out.println(p + " -> " + resolve(p));
        }
    }
}
```

## Interview check

- **ServletConfig vs ServletContext in one sentence each?**
  > `ServletConfig`: per-servlet, read-only init-params plus the servlet name. `ServletContext`: per-application, context-params plus a mutable, shared attribute map (application scope) and access to resources and dispatchers.
- **Can two servlets share data through `ServletConfig`?**
  > No. Each servlet has its own `ServletConfig`. Share through `ServletContext` attributes (and make the value thread-safe).
- **Why might you still need `web.xml` in a Servlet 3+ app?**
  > Filter ordering, `<error-page>`, `<session-config>` (timeout, cookie flags), security constraints, overriding third-party annotated components, `metadata-complete` to disable scanning.
- **Why does Spring's `DispatcherServlet` map to `/` rather than `/*`?**
  > `/` replaces the container's default servlet and is consulted only after exact, prefix and extension matches fail — so `*.jsp` still goes to Jasper. `/*` is a prefix match that would also intercept forwarded JSP requests and static files.
- **What is `load-on-startup` and when is it worth using?**
  > A non-negative integer making the container instantiate and `init()` the servlet at deployment instead of on first request, ordered by value. Use it for servlets with expensive init so the first user does not pay for it, and so init failures appear at deploy time.
