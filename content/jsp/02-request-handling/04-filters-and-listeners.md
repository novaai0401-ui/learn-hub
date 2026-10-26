---
title: Filters, the filter chain and listeners
description: Filters wrap servlets with cross-cutting behaviour via chain.doFilter; listeners react to context, session and request lifecycle events.
minutes: 14
objectives:
  - Implement a Filter and explain the recursion of FilterChain.doFilter
  - Know how filter order is determined and what happens if a filter does not call the chain
  - Name the listener interfaces and typical uses
---

## Filters

A `Filter` sits in front of one or more servlets. The container builds a **chain** of all filters
whose mapping matches the URL (plus the servlet at the end) and calls the first one. Each filter
decides whether to call `chain.doFilter(req, resp)` — which invokes the next filter, and eventually
the servlet — and can do work **before** and **after** that call.

```java
@WebFilter("/*")
public class TimingFilter implements Filter {
    public void doFilter(ServletRequest req, ServletResponse resp, FilterChain chain)
            throws IOException, ServletException {
        long t0 = System.nanoTime();            // before
        chain.doFilter(req, resp);              // the rest of the chain + servlet
        log((System.nanoTime() - t0) / 1_000_000 + " ms");   // after
    }
}
```

Uses: authentication/authorization, CORS, compression, character encoding, logging, caching
headers, request wrapping (`HttpServletRequestWrapper` to add headers or decode a body), CSRF.
Spring Security is a single `DelegatingFilterProxy` → `FilterChainProxy` with its own inner chain.

**Order:** by the order of `<filter-mapping>` elements in `web.xml`. `@WebFilter` provides **no
ordering** — this is the standard trap. Spring Boot orders `FilterRegistrationBean`s with `@Order`.

**Dispatcher types:** by default a filter runs only for `REQUEST`; add `FORWARD`, `INCLUDE`,
`ERROR`, `ASYNC` to also run on internal dispatches (e.g. to filter forwarded JSP requests).

## The chain as recursion

```java run
import java.util.*;

interface Filter { void doFilter(Map<String, String> req, StringBuilder resp, FilterChain chain); }

class FilterChain {
    private final List<Filter> filters; private final Runnable servlet; private int pos = 0;
    private final Map<String, String> req; private final StringBuilder resp;
    FilterChain(List<Filter> filters, Runnable servlet, Map<String, String> req, StringBuilder resp) {
        this.filters = filters; this.servlet = servlet; this.req = req; this.resp = resp;
    }
    void doFilter(Map<String, String> req, StringBuilder resp) {
        if (pos < filters.size()) filters.get(pos++).doFilter(req, resp, this);   // next filter
        else servlet.run();                                                        // end of chain
    }
}

public class ChainDemo {
    public static void main(String[] args) {
        Filter logging = (req, resp, chain) -> {
            System.out.println("[log] -> " + req.get("path"));
            chain.doFilter(req, resp);
            System.out.println("[log] <- " + resp);           // after: response is complete
        };
        Filter auth = (req, resp, chain) -> {
            if (!"ann".equals(req.get("user"))) { resp.append("401 Unauthorized"); return; }  // short-circuit
            req.put("role", "ADMIN");                           // enrich for downstream
            chain.doFilter(req, resp);
        };
        Filter gzip = (req, resp, chain) -> {
            chain.doFilter(req, resp);
            resp.insert(0, "gzip(").append(")");                // wrap the output
        };

        for (String user : List.of("ann", "mallory")) {
            Map<String, String> req = new HashMap<>(Map.of("path", "/admin", "user", user));
            StringBuilder resp = new StringBuilder();
            Runnable servlet = () -> resp.append("200 admin page for role " + req.get("role"));
            new FilterChain(List.of(logging, auth, gzip), servlet, req, resp).doFilter(req, resp);
            System.out.println();
        }
    }
}
```

Note the nesting: *log before → auth → gzip before → servlet → gzip after → log after*. When
`auth` does not call `chain.doFilter`, nothing downstream runs — the servlet never sees the request
and `gzip` never wraps anything.

## Listeners

Listeners are observers of container events; declared with `<listener>` or `@WebListener`.

| Interface | Events | Typical use |
|---|---|---|
| `ServletContextListener` | `contextInitialized/Destroyed` | bootstrap: start a DI container (Spring's `ContextLoaderListener`), create pools |
| `ServletContextAttributeListener` | attribute added/replaced/removed | auditing |
| `HttpSessionListener` | `sessionCreated/Destroyed` | count active users, clean up |
| `HttpSessionAttributeListener` | session attribute changes | |
| `HttpSessionBindingListener` | implemented by the *value* stored in a session: `valueBound/Unbound` | release resources held by the object |
| `HttpSessionActivationListener` | passivate/activate (serialization in clusters) | |
| `ServletRequestListener` / `ServletRequestAttributeListener` | request begin/end | MDC logging, request-scoped cleanup |

## Exercise: a rate-limiting filter plus a session counter

1. `RateLimitFilter`: allow at most 2 requests per user; the 3rd returns `429 Too Many Requests`
   and must not reach the servlet.
2. `SessionCounter` (an `HttpSessionListener`): track live sessions.

```java exercise id=rate-limit-filter
import java.util.*;

interface Filter { void doFilter(Map<String, String> req, StringBuilder resp, FilterChain chain); }

class FilterChain {
    private final List<Filter> filters; private final Runnable servlet; private int pos = 0;
    FilterChain(List<Filter> filters, Runnable servlet) { this.filters = filters; this.servlet = servlet; }
    void doFilter(Map<String, String> req, StringBuilder resp) {
        if (pos < filters.size()) filters.get(pos++).doFilter(req, resp, this); else servlet.run();
    }
}

class RateLimitFilter implements Filter {
    private final Map<String, Integer> hits = new HashMap<>();
    public void doFilter(Map<String, String> req, StringBuilder resp, FilterChain chain) {
        // TODO: count hits per req.get("user"); if this is the 3rd or later, append "429 Too Many Requests" and return
        chain.doFilter(req, resp);
    }
}

class SessionCounter {           // models HttpSessionListener
    int live;
    void sessionCreated()   { /* TODO */ }
    void sessionDestroyed() { /* TODO */ }
}

public class Main {
    public static void main(String[] args) {
        RateLimitFilter limiter = new RateLimitFilter();
        int[] servletCalls = {0};
        for (String user : List.of("ann", "ann", "ann", "bob")) {
            Map<String, String> req = new HashMap<>(Map.of("user", user));
            StringBuilder resp = new StringBuilder();
            new FilterChain(List.of(limiter), () -> { servletCalls[0]++; resp.append("200 OK"); }).doFilter(req, resp);
            System.out.println(user + ": " + resp);
        }
        System.out.println("servlet calls: " + servletCalls[0]);

        SessionCounter counter = new SessionCounter();
        counter.sessionCreated(); counter.sessionCreated(); counter.sessionDestroyed();
        System.out.println("live sessions: " + counter.live);
    }
}
```

```text expect id=rate-limit-filter
ann: 200 OK
ann: 200 OK
ann: 429 Too Many Requests
bob: 200 OK
servlet calls: 3
live sessions: 1
```

```java solution id=rate-limit-filter
import java.util.*;

interface Filter { void doFilter(Map<String, String> req, StringBuilder resp, FilterChain chain); }

class FilterChain {
    private final List<Filter> filters; private final Runnable servlet; private int pos = 0;
    FilterChain(List<Filter> filters, Runnable servlet) { this.filters = filters; this.servlet = servlet; }
    void doFilter(Map<String, String> req, StringBuilder resp) {
        if (pos < filters.size()) filters.get(pos++).doFilter(req, resp, this); else servlet.run();
    }
}

class RateLimitFilter implements Filter {
    private final Map<String, Integer> hits = new HashMap<>();
    public void doFilter(Map<String, String> req, StringBuilder resp, FilterChain chain) {
        int n = hits.merge(req.get("user"), 1, Integer::sum);
        if (n > 2) { resp.append("429 Too Many Requests"); return; }
        chain.doFilter(req, resp);
    }
}

class SessionCounter {
    int live;
    void sessionCreated()   { live++; }
    void sessionDestroyed() { live--; }
}

public class Main {
    public static void main(String[] args) {
        RateLimitFilter limiter = new RateLimitFilter();
        int[] servletCalls = {0};
        for (String user : List.of("ann", "ann", "ann", "bob")) {
            Map<String, String> req = new HashMap<>(Map.of("user", user));
            StringBuilder resp = new StringBuilder();
            new FilterChain(List.of(limiter), () -> { servletCalls[0]++; resp.append("200 OK"); }).doFilter(req, resp);
            System.out.println(user + ": " + resp);
        }
        System.out.println("servlet calls: " + servletCalls[0]);

        SessionCounter counter = new SessionCounter();
        counter.sessionCreated(); counter.sessionCreated(); counter.sessionDestroyed();
        System.out.println("live sessions: " + counter.live);
    }
}
```

## Interview check

- **What happens if a filter does not call `chain.doFilter()`?**
  > The chain stops: downstream filters and the servlet never run. The filter must then produce the whole response itself (e.g. 401/429). Forgetting the call is a common "my servlet is never reached" bug.
- **Filter vs servlet vs Spring interceptor?**
  > Filters are Servlet-API level and wrap everything (including static resources and other frameworks); they see raw request/response. Spring `HandlerInterceptor`s run inside `DispatcherServlet`, after handler mapping, so they know which controller will run and can access the `ModelAndView` — but not for non-Spring resources.
- **How do you control filter order?**
  > `web.xml` `<filter-mapping>` order; in Spring Boot, `@Order`/`FilterRegistrationBean.setOrder`. `@WebFilter` alone cannot express order.
- **Which listener does Spring's classic `ContextLoaderListener` implement, and why?**
  > `ServletContextListener`. `contextInitialized` is the earliest hook in the web app lifecycle, so the Spring `ApplicationContext` is built there and stored as a `ServletContext` attribute for `DispatcherServlet` to find.
- **How do you modify a request in a filter if `HttpServletRequest` is read-only?**
  > Wrap it in an `HttpServletRequestWrapper` subclass overriding `getHeader`, `getParameter`, `getInputStream` etc., and pass the wrapper down the chain. Same for responses (`HttpServletResponseWrapper`) to capture or compress output.
