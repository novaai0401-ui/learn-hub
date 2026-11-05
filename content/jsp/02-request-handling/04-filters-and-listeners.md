---
title: Filters, the filter chain and listeners
description: Filters wrap servlets with cross-cutting behaviour via chain.doFilter; listeners react to context, session and request lifecycle events.
minutes: 14
objectives:
  - Implement a Filter and explain the recursion of FilterChain.doFilter
  - Know how filter order is determined and what happens if a filter does not call the chain
  - Name the listener interfaces and typical uses
---

## Explain it like I'm 10

Some jobs must happen for lots of pages: checking login, logging, setting the right letter encoding. Instead of repeating that code in every servlet, you write a filter that wraps around them. Listeners are different: they just get told when something happens, like the app starting or a session being created.

Think of airport security. Before you reach your gate (the servlet), you pass through checkpoints in a line: ticket check, bag scanner, passport desk. Each can let you through or stop you, and they also see you on the way back out. Listeners are like the announcer who simply calls out "Flight 12 has landed".

Tiny example: filter A logs, filter B checks login, then the servlet runs. The order goes A-in, B-in, servlet, B-out, A-out. If B stops a visitor with no login, the servlet never runs, but A still logged them.

Words to know:
- **Filter**: code that runs before and after a request reaches its servlet.
- **Filter chain**: the line of filters; each calls the next one with chain.doFilter.
- **Listener**: code that is notified of events like app start, session created or request finished.
- **Cross-cutting concern**: a job needed in many places, like security or logging.
- **Request wrapper**: an object that wraps the request to change or remember what it returns.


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

## Exercise: filter order decides what gets logged

`@WebFilter` cannot express order, so Spring Boot apps register filters with a
`FilterRegistrationBean` and `setOrder(int)`: the **lowest** order runs first and is the outermost
wrapper. `ordered` below ignores the order and runs filters in registration order. Make it sort by
`order()`, then compare the two configurations. With logging outside auth, rejected requests are
logged with their `401`. With auth outside logging, a rejected request never reaches the logging
filter, so your access log silently misses every failed login.

```java exercise id=filter-order
import java.util.*;

interface Filter { void doFilter(Map<String, String> req, List<String> log, Chain chain); }

class Chain {
    private final List<Filter> filters; private int pos = 0;
    Chain(List<Filter> filters) { this.filters = filters; }
    void doFilter(Map<String, String> req, List<String> log) {
        if (pos < filters.size()) filters.get(pos++).doFilter(req, log, this);
        else log.add("servlet " + req.get("path"));
    }
}

record Registration(String name, int order, Filter filter) {}   // models FilterRegistrationBean

public class Main {
    static final Filter LOGGING = (req, log, chain) -> {
        log.add("log in " + req.get("path"));
        chain.doFilter(req, log);
        log.add("log out " + req.getOrDefault("status", "200"));
    };
    static final Filter AUTH = (req, log, chain) -> {
        if (req.get("user") == null) { req.put("status", "401"); log.add("auth reject"); return; }
        chain.doFilter(req, log);
    };

    static List<Filter> ordered(List<Registration> regs) {
        List<Registration> sorted = new ArrayList<>(regs);
        // TODO: sort by order(): the lowest order runs first (outermost)
        List<Filter> out = new ArrayList<>();
        for (Registration r : sorted) out.add(r.filter());
        return out;
    }

    static void run(String label, List<Registration> regs) {
        System.out.println("-- " + label);
        for (String user : new String[] {"ann", null}) {
            Map<String, String> req = new HashMap<>();
            req.put("path", "/admin");
            if (user != null) req.put("user", user);
            List<String> log = new ArrayList<>();
            new Chain(ordered(regs)).doFilter(req, log);
            System.out.println(String.join(" | ", log));
        }
    }

    public static void main(String[] args) {
        run("logging=1, auth=2", List.of(new Registration("auth", 2, AUTH), new Registration("logging", 1, LOGGING)));
        run("auth=1, logging=2", List.of(new Registration("logging", 2, LOGGING), new Registration("auth", 1, AUTH)));
    }
}
```

```text expect id=filter-order
-- logging=1, auth=2
log in /admin | servlet /admin | log out 200
log in /admin | auth reject | log out 401
-- auth=1, logging=2
log in /admin | servlet /admin | log out 200
auth reject
```

```java solution id=filter-order
import java.util.*;

interface Filter { void doFilter(Map<String, String> req, List<String> log, Chain chain); }

class Chain {
    private final List<Filter> filters; private int pos = 0;
    Chain(List<Filter> filters) { this.filters = filters; }
    void doFilter(Map<String, String> req, List<String> log) {
        if (pos < filters.size()) filters.get(pos++).doFilter(req, log, this);
        else log.add("servlet " + req.get("path"));
    }
}

record Registration(String name, int order, Filter filter) {}   // models FilterRegistrationBean

public class Main {
    static final Filter LOGGING = (req, log, chain) -> {
        log.add("log in " + req.get("path"));
        chain.doFilter(req, log);
        log.add("log out " + req.getOrDefault("status", "200"));
    };
    static final Filter AUTH = (req, log, chain) -> {
        if (req.get("user") == null) { req.put("status", "401"); log.add("auth reject"); return; }
        chain.doFilter(req, log);
    };

    static List<Filter> ordered(List<Registration> regs) {
        List<Registration> sorted = new ArrayList<>(regs);
        sorted.sort(Comparator.comparingInt(Registration::order));   // lower order runs first (outermost)
        List<Filter> out = new ArrayList<>();
        for (Registration r : sorted) out.add(r.filter());
        return out;
    }

    static void run(String label, List<Registration> regs) {
        System.out.println("-- " + label);
        for (String user : new String[] {"ann", null}) {
            Map<String, String> req = new HashMap<>();
            req.put("path", "/admin");
            if (user != null) req.put("user", user);
            List<String> log = new ArrayList<>();
            new Chain(ordered(regs)).doFilter(req, log);
            System.out.println(String.join(" | ", log));
        }
    }

    public static void main(String[] args) {
        run("logging=1, auth=2", List.of(new Registration("auth", 2, AUTH), new Registration("logging", 1, LOGGING)));
        run("auth=1, logging=2", List.of(new Registration("logging", 2, LOGGING), new Registration("auth", 1, AUTH)));
    }
}
```

## Exercise: an encoding filter and a body-caching request wrapper

Two filter jobs that come up in every legacy app:

1. **Character encoding.** Browsers send a form body in the page's encoding but usually do not say
   so, and the container then decodes with ISO-8859-1. `ü` sent as UTF-8 comes out as two characters.
   Implement `encodingFilter` like Spring's `CharacterEncodingFilter`: set the encoding when the
   request has none, or always when `force` is true. It has to run **before** anything reads a
   parameter, which is why Spring Boot registers it with the highest precedence.
2. **Reading the body twice.** The request body is a stream that can be read only once. An audit
   filter that reads it leaves nothing for the servlet. Implement `CachingRequest.getInputStream()`
   (an `HttpServletRequestWrapper`) so that it reads the wrapped stream once, keeps the bytes and
   returns a fresh stream over them on every call. Spring's `ContentCachingRequestWrapper` does
   the same job.

Non-ASCII characters are printed as `{U+XX}` so the output is the same on every console.

```java exercise id=encoding-wrapper
import java.io.*;
import java.nio.charset.*;
import java.util.*;

/** Models HttpServletRequest: the body stream can be read only once. */
class Request {
    private final InputStream body; private String encoding;
    Request(byte[] bytes, String encoding) { this.body = new ByteArrayInputStream(bytes); this.encoding = encoding; }
    String getCharacterEncoding() { return encoding; }
    void setCharacterEncoding(String e) { encoding = e; }
    InputStream getInputStream() { return body; }
    /** What getReader()/getParameter() do: decode with the request encoding, ISO-8859-1 if none is set. */
    String readBody() throws IOException {
        String cs = getCharacterEncoding() == null ? "ISO-8859-1" : getCharacterEncoding();
        return new String(getInputStream().readAllBytes(), Charset.forName(cs));
    }
}

/** Models an HttpServletRequestWrapper that caches the body so every reader sees all of it. */
class CachingRequest extends Request {
    private final Request wrapped; private byte[] cached;
    CachingRequest(Request wrapped) { super(new byte[0], null); this.wrapped = wrapped; }
    @Override String getCharacterEncoding() { return wrapped.getCharacterEncoding(); }
    @Override void setCharacterEncoding(String e) { wrapped.setCharacterEncoding(e); }
    @Override InputStream getInputStream() {
        // TODO: read the wrapped stream once into cached, then return a new stream over cached on every call
        return wrapped.getInputStream();
    }
}

public class Main {
    /** Models Spring's CharacterEncodingFilter(encoding, forceRequestEncoding). */
    static void encodingFilter(Request req, String encoding, boolean force) {
        // TODO: set the encoding if the request has none, or always when force is true
    }

    /** Prints each non-ASCII character as its code point, so the output is the same on every console. */
    static String show(String s) {
        StringBuilder b = new StringBuilder();
        for (char c : s.toCharArray()) b.append(c < 128 ? String.valueOf(c) : "{U+" + Integer.toHexString(c).toUpperCase() + "}");
        return b.toString();
    }

    public static void main(String[] args) throws IOException {
        byte[] utf8 = ("name=J" + (char) 0xFC + "rgen").getBytes(StandardCharsets.UTF_8);   // the browser sent UTF-8

        Request plain = new Request(utf8, null);
        System.out.println("no filter       : " + show(plain.readBody()));

        Request fixed = new Request(utf8, null);
        encodingFilter(fixed, "UTF-8", false);
        System.out.println("filter          : " + show(fixed.readBody()));

        Request declared = new Request(utf8, "ISO-8859-1");
        encodingFilter(declared, "UTF-8", false);
        System.out.println("declared, soft  : " + show(declared.readBody()));
        Request forced = new Request(utf8, "ISO-8859-1");
        encodingFilter(forced, "UTF-8", true);
        System.out.println("declared, force : " + show(forced.readBody()));

        Request raw = new Request(utf8, "UTF-8");
        System.out.println("audit filter    : " + show(raw.readBody()));
        System.out.println("servlet         : [" + show(raw.readBody()) + "]");

        Request wrapped = new CachingRequest(new Request(utf8, "UTF-8"));
        System.out.println("audit filter    : " + show(wrapped.readBody()));
        System.out.println("servlet         : [" + show(wrapped.readBody()) + "]");
    }
}
```

```text expect id=encoding-wrapper
no filter       : name=J{U+C3}{U+BC}rgen
filter          : name=J{U+FC}rgen
declared, soft  : name=J{U+C3}{U+BC}rgen
declared, force : name=J{U+FC}rgen
audit filter    : name=J{U+FC}rgen
servlet         : []
audit filter    : name=J{U+FC}rgen
servlet         : [name=J{U+FC}rgen]
```

```java solution id=encoding-wrapper
import java.io.*;
import java.nio.charset.*;
import java.util.*;

/** Models HttpServletRequest: the body stream can be read only once. */
class Request {
    private final InputStream body; private String encoding;
    Request(byte[] bytes, String encoding) { this.body = new ByteArrayInputStream(bytes); this.encoding = encoding; }
    String getCharacterEncoding() { return encoding; }
    void setCharacterEncoding(String e) { encoding = e; }
    InputStream getInputStream() { return body; }
    /** What getReader()/getParameter() do: decode with the request encoding, ISO-8859-1 if none is set. */
    String readBody() throws IOException {
        String cs = getCharacterEncoding() == null ? "ISO-8859-1" : getCharacterEncoding();
        return new String(getInputStream().readAllBytes(), Charset.forName(cs));
    }
}

/** Models an HttpServletRequestWrapper that caches the body so every reader sees all of it. */
class CachingRequest extends Request {
    private final Request wrapped; private byte[] cached;
    CachingRequest(Request wrapped) { super(new byte[0], null); this.wrapped = wrapped; }
    @Override String getCharacterEncoding() { return wrapped.getCharacterEncoding(); }
    @Override void setCharacterEncoding(String e) { wrapped.setCharacterEncoding(e); }
    @Override InputStream getInputStream() {
        try {
            if (cached == null) cached = wrapped.getInputStream().readAllBytes();
        } catch (IOException e) { throw new UncheckedIOException(e); }
        return new ByteArrayInputStream(cached);
    }
}

public class Main {
    /** Models Spring's CharacterEncodingFilter(encoding, forceRequestEncoding). */
    static void encodingFilter(Request req, String encoding, boolean force) {
        if (force || req.getCharacterEncoding() == null) req.setCharacterEncoding(encoding);
    }

    /** Prints each non-ASCII character as its code point, so the output is the same on every console. */
    static String show(String s) {
        StringBuilder b = new StringBuilder();
        for (char c : s.toCharArray()) b.append(c < 128 ? String.valueOf(c) : "{U+" + Integer.toHexString(c).toUpperCase() + "}");
        return b.toString();
    }

    public static void main(String[] args) throws IOException {
        byte[] utf8 = ("name=J" + (char) 0xFC + "rgen").getBytes(StandardCharsets.UTF_8);   // the browser sent UTF-8

        Request plain = new Request(utf8, null);
        System.out.println("no filter       : " + show(plain.readBody()));

        Request fixed = new Request(utf8, null);
        encodingFilter(fixed, "UTF-8", false);
        System.out.println("filter          : " + show(fixed.readBody()));

        Request declared = new Request(utf8, "ISO-8859-1");
        encodingFilter(declared, "UTF-8", false);
        System.out.println("declared, soft  : " + show(declared.readBody()));
        Request forced = new Request(utf8, "ISO-8859-1");
        encodingFilter(forced, "UTF-8", true);
        System.out.println("declared, force : " + show(forced.readBody()));

        Request raw = new Request(utf8, "UTF-8");
        System.out.println("audit filter    : " + show(raw.readBody()));
        System.out.println("servlet         : [" + show(raw.readBody()) + "]");

        Request wrapped = new CachingRequest(new Request(utf8, "UTF-8"));
        System.out.println("audit filter    : " + show(wrapped.readBody()));
        System.out.println("servlet         : [" + show(wrapped.readBody()) + "]");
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
