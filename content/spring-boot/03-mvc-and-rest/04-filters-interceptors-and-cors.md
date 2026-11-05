---
title: Filters vs interceptors, and CORS
description: Where servlet filters and HandlerInterceptors sit relative to DispatcherServlet, how a filter chain is really implemented, and how CORS preflight is decided.
minutes: 13
objectives:
  - Place filters and interceptors on the request timeline and choose between them
  - Implement a filter chain as a list of lambdas with short-circuiting
  - Explain CORS preflight and the headers Spring emits
---

## Explain it like I'm 10

Before a request reaches your code, it can pass through checkpoints. Filters sit outside Spring MVC and see every request; interceptors sit inside and know which handler will run. CORS rules decide whether a web page from another site may call your API.

Think of an airport. The outer security gate checks everyone entering the building (filters). The gate desk checks your boarding pass for your specific flight (interceptors). CORS is like a list saying which other airlines' passengers may board this flight.

Tiny example: a logging filter records every request's time. An interceptor checks that the user owns the account in /accounts/7. When a page on app.example.com makes a non-simple call to your API on another origin (say, a POST with an Authorization header), the browser first sends a "may I?" OPTIONS preflight, and the server must answer yes for that origin.

**Words to know**
- **Servlet filter**: code that runs around every request, before Spring MVC.
- **Filter chain**: filters run one after another, each choosing to pass the request on.
- **HandlerInterceptor**: Spring MVC hooks that run before and after a handler.
- **CORS**: cross-origin resource sharing, browser rules for calls to another site.
- **Origin**: the scheme, host and port of a page, like https://shop.com.
- **Preflight**: an OPTIONS request the browser sends first to ask permission.

## Two interception layers

```
client ──> [Filter 1] ──> [Filter 2] ──> DispatcherServlet ──> [Interceptor.preHandle] ──> Controller
                                                            <── [postHandle] <── view/body
       <── [Filter 1 after] <── [Filter 2 after]           <── [afterCompletion]
```

| | Servlet `Filter` | `HandlerInterceptor` |
|---|---|---|
| Owned by | servlet container (Tomcat) | Spring MVC |
| Sees | raw `ServletRequest/Response`; can wrap/replace them | `HttpServletRequest` **and the resolved handler** (`HandlerMethod`) |
| Runs for | everything at its URL pattern, incl. static files, errors, Actuator | only requests that reached a handler mapping |
| Typical use | security (Spring Security is a filter chain), compression, request logging, CORS, request-ID/MDC | auth on specific controllers, timing per handler, locale/theme, model enrichment |
| Short-circuit | don't call `chain.doFilter` | return `false` from `preHandle` |
| Ordering | `@Order` / `FilterRegistrationBean.setOrder` | registration order in `WebMvcConfigurer.addInterceptors` |

Boot auto-registers any `Filter` bean. `OncePerRequestFilter` guarantees a single execution per request even with forwards/async
dispatch. Interceptors are *not* for AOP on service methods — that is the AOP module.

## A filter chain in plain Java

The servlet `FilterChain` is just an index into a list; each filter decides whether to call the next one.

```java run
import java.util.*;

class Request { final String path; final Map<String, String> headers = new HashMap<>(); final Map<String, String> attrs = new HashMap<>(); Request(String p) { path = p; } }
class Response { int status = 200; String body = ""; final Map<String, String> headers = new LinkedHashMap<>(); }

interface Filter { void doFilter(Request req, Response res, FilterChain chain); }

class FilterChain {
    private final List<Filter> filters; private final Runnable servlet; private int index = 0;
    FilterChain(List<Filter> filters, Runnable servlet) { this.filters = filters; this.servlet = servlet; }
    void doFilter(Request req, Response res) {
        if (index < filters.size()) filters.get(index++).doFilter(req, res, this);   // next filter
        else servlet.run();                                                           // end of chain: DispatcherServlet
    }
}

public class Main {
    static void handle(Request req, Response res, List<Filter> filters) {
        new FilterChain(filters, () -> { System.out.println("    DispatcherServlet handles " + req.path + " as " + req.attrs.get("user")); res.body = "ok"; }).doFilter(req, res);
        System.out.println("    -> " + res.status + " " + res.body + " " + res.headers);
    }

    public static void main(String[] args) {
        Filter requestId = (req, res, chain) -> {
            res.headers.put("X-Request-Id", "req-1");
            System.out.println("  [requestId] before");
            chain.doFilter(req, res);
            System.out.println("  [requestId] after (status " + res.status + ")");
        };
        Filter auth = (req, res, chain) -> {
            String token = req.headers.get("Authorization");
            if (token == null) { res.status = 401; res.body = "unauthorized"; System.out.println("  [auth] short-circuit"); return; }  // no chain.doFilter
            req.attrs.put("user", token.substring("Bearer ".length()));
            chain.doFilter(req, res);
        };
        Filter timing = (req, res, chain) -> { chain.doFilter(req, res); System.out.println("  [timing] handled " + req.path); };

        List<Filter> chain = Arrays.asList(requestId, auth, timing);

        System.out.println("GET /api/books with token:");
        Request ok = new Request("/api/books"); ok.headers.put("Authorization", "Bearer ada");
        handle(ok, new Response(), chain);

        System.out.println("GET /api/books without token:");
        handle(new Request("/api/books"), new Response(), chain);
    }
}
```

Two properties to call out in an interview: the chain is **recursive**, so code after `chain.doFilter` runs on the way *out*
(that is where you log the status); and a filter that does not call `chain.doFilter` **ends the request** — Spring Security's
authentication filters work exactly like this.

## CORS

Browsers enforce the same-origin policy. For a cross-origin request, the browser either sends it directly (a "simple" request:
GET/HEAD/POST with safe headers) and checks `Access-Control-Allow-Origin` on the response, or first sends a **preflight**
`OPTIONS` with `Origin`, `Access-Control-Request-Method` and `Access-Control-Request-Headers`. The server must answer with the
allowed origin, methods, headers and optionally `Access-Control-Max-Age` and `Allow-Credentials`.

```java
@CrossOrigin(origins = "https://app.example.com")            // per controller or method
@RestController class BookController { ... }

@Configuration class CorsConfig implements WebMvcConfigurer {   // global
    @Override public void addCorsMappings(CorsRegistry r) {
        r.addMapping("/api/**").allowedOrigins("https://app.example.com").allowedMethods("GET", "POST", "PATCH", "DELETE")
         .allowedHeaders("Content-Type", "Authorization").allowCredentials(true).maxAge(3600);
    }
}
```

With Spring Security on, configure CORS through `http.cors(...)` too, otherwise the security filter rejects the preflight before
MVC sees it (preflights carry no credentials). `allowCredentials(true)` with `allowedOrigins("*")` is rejected — use `allowedOriginPatterns`.
CORS is a **browser** protection; curl ignores it, so it is not an authorisation mechanism.

## Exercise 1: interceptor lifecycle with early return

Implement `HandlerExecutionChain.execute`: run `preHandle` of each interceptor in order; if one returns `false`, stop, run
`afterCompletion` for the interceptors that *already* passed (in reverse) and return. Otherwise run the handler, then `postHandle`
in reverse, then `afterCompletion` in reverse. This is precisely Spring's `DispatcherServlet` logic.

```java exercise id=interceptor-chain
import java.util.*;

interface HandlerInterceptor {
    default boolean preHandle(String req) { return true; }
    default void postHandle(String req) {}
    default void afterCompletion(String req) {}
}

class LoggingInterceptor implements HandlerInterceptor {
    public boolean preHandle(String r) { System.out.println("log.pre " + r); return true; }
    public void postHandle(String r) { System.out.println("log.post"); }
    public void afterCompletion(String r) { System.out.println("log.after"); }
}
class AuthInterceptor implements HandlerInterceptor {
    public boolean preHandle(String r) { boolean ok = !r.contains("admin"); System.out.println("auth.pre " + (ok ? "allow" : "deny")); return ok; }
    public void postHandle(String r) { System.out.println("auth.post"); }
    public void afterCompletion(String r) { System.out.println("auth.after"); }
}

class HandlerExecutionChain {
    final List<HandlerInterceptor> interceptors; final Runnable handler;
    HandlerExecutionChain(List<HandlerInterceptor> i, Runnable h) { interceptors = i; handler = h; }

    void execute(String req) {
        // TODO: implement the preHandle / handler / postHandle / afterCompletion protocol described above
        handler.run();
    }
}

public class Main {
    public static void main(String[] args) {
        List<HandlerInterceptor> list = Arrays.asList(new LoggingInterceptor(), new AuthInterceptor());
        System.out.println("GET /books");
        new HandlerExecutionChain(list, () -> System.out.println("handler")).execute("GET /books");
        System.out.println("GET /admin");
        new HandlerExecutionChain(list, () -> System.out.println("handler")).execute("GET /admin");
    }
}
```

```text expect id=interceptor-chain
GET /books
log.pre GET /books
auth.pre allow
handler
auth.post
log.post
auth.after
log.after
GET /admin
log.pre GET /admin
auth.pre deny
log.after
```

```java solution id=interceptor-chain
import java.util.*;

interface HandlerInterceptor {
    default boolean preHandle(String req) { return true; }
    default void postHandle(String req) {}
    default void afterCompletion(String req) {}
}

class LoggingInterceptor implements HandlerInterceptor {
    public boolean preHandle(String r) { System.out.println("log.pre " + r); return true; }
    public void postHandle(String r) { System.out.println("log.post"); }
    public void afterCompletion(String r) { System.out.println("log.after"); }
}
class AuthInterceptor implements HandlerInterceptor {
    public boolean preHandle(String r) { boolean ok = !r.contains("admin"); System.out.println("auth.pre " + (ok ? "allow" : "deny")); return ok; }
    public void postHandle(String r) { System.out.println("auth.post"); }
    public void afterCompletion(String r) { System.out.println("auth.after"); }
}

class HandlerExecutionChain {
    final List<HandlerInterceptor> interceptors; final Runnable handler;
    HandlerExecutionChain(List<HandlerInterceptor> i, Runnable h) { interceptors = i; handler = h; }

    void execute(String req) {
        int passed = 0;
        for (HandlerInterceptor i : interceptors) {
            if (!i.preHandle(req)) { afterCompletion(req, passed); return; }
            passed++;
        }
        handler.run();
        for (int k = interceptors.size() - 1; k >= 0; k--) interceptors.get(k).postHandle(req);
        afterCompletion(req, passed);
    }

    private void afterCompletion(String req, int upTo) {
        for (int k = upTo - 1; k >= 0; k--) interceptors.get(k).afterCompletion(req);
    }
}

public class Main {
    public static void main(String[] args) {
        List<HandlerInterceptor> list = Arrays.asList(new LoggingInterceptor(), new AuthInterceptor());
        System.out.println("GET /books");
        new HandlerExecutionChain(list, () -> System.out.println("handler")).execute("GET /books");
        System.out.println("GET /admin");
        new HandlerExecutionChain(list, () -> System.out.println("handler")).execute("GET /admin");
    }
}
```

## Exercise 2: CORS preflight decision

Implement `preflight`: given the configured allowed origins/methods/headers, return the response headers for an `OPTIONS` preflight,
or `403 Invalid CORS request` when the origin, the requested method or any requested header is not allowed.

Match what Spring's `DefaultCorsProcessor` really sends. An accepted preflight is a plain **`200`** (the MVC pre-flight handler writes no body
and sets no status). `Access-Control-Allow-Methods` lists the **configured** methods. `Access-Control-Allow-Headers` echoes only the headers the
browser **asked for** in `Access-Control-Request-Headers`, not the whole configured list.

```java exercise id=cors-preflight
import java.util.*;

class CorsConfig {
    final Set<String> origins, methods, headers; final int maxAge;
    CorsConfig(Set<String> o, Set<String> m, Set<String> h, int maxAge) { origins = o; methods = m; headers = h; this.maxAge = maxAge; }
}

public class Main {
    static String preflight(CorsConfig cfg, String origin, String requestMethod, List<String> requestHeaders) {
        // TODO: reject when origin not in cfg.origins, or requestMethod not in cfg.methods, or any header not in cfg.headers
        // TODO: otherwise return "200 Access-Control-Allow-Origin: <origin>; Access-Control-Allow-Methods: <sorted configured methods joined ", ">;
        //       Access-Control-Allow-Headers: <the requested headers joined ", ">; Access-Control-Max-Age: <maxAge>"
        return "";
    }

    public static void main(String[] args) {
        CorsConfig cfg = new CorsConfig(new HashSet<>(Arrays.asList("https://app.example.com")),
                new HashSet<>(Arrays.asList("GET", "POST", "DELETE")),
                new HashSet<>(Arrays.asList("Content-Type", "Authorization")), 3600);
        System.out.println(preflight(cfg, "https://app.example.com", "POST", Arrays.asList("Content-Type")));
        System.out.println(preflight(cfg, "https://evil.example.com", "GET", Collections.emptyList()));
        System.out.println(preflight(cfg, "https://app.example.com", "PUT", Collections.emptyList()));
        System.out.println(preflight(cfg, "https://app.example.com", "GET", Arrays.asList("X-Custom")));
    }
}
```

```text expect id=cors-preflight
200 Access-Control-Allow-Origin: https://app.example.com; Access-Control-Allow-Methods: DELETE, GET, POST; Access-Control-Allow-Headers: Content-Type; Access-Control-Max-Age: 3600
403 Invalid CORS request
403 Invalid CORS request
403 Invalid CORS request
```

```java solution id=cors-preflight
import java.util.*;

class CorsConfig {
    final Set<String> origins, methods, headers; final int maxAge;
    CorsConfig(Set<String> o, Set<String> m, Set<String> h, int maxAge) { origins = o; methods = m; headers = h; this.maxAge = maxAge; }
}

public class Main {
    static String preflight(CorsConfig cfg, String origin, String requestMethod, List<String> requestHeaders) {
        if (!cfg.origins.contains(origin)) return "403 Invalid CORS request";
        if (!cfg.methods.contains(requestMethod)) return "403 Invalid CORS request";
        for (String h : requestHeaders) if (!cfg.headers.contains(h)) return "403 Invalid CORS request";
        return "200 Access-Control-Allow-Origin: " + origin
                + "; Access-Control-Allow-Methods: " + String.join(", ", new TreeSet<>(cfg.methods))
                + "; Access-Control-Allow-Headers: " + String.join(", ", requestHeaders)
                + "; Access-Control-Max-Age: " + cfg.maxAge;
    }

    public static void main(String[] args) {
        CorsConfig cfg = new CorsConfig(new HashSet<>(Arrays.asList("https://app.example.com")),
                new HashSet<>(Arrays.asList("GET", "POST", "DELETE")),
                new HashSet<>(Arrays.asList("Content-Type", "Authorization")), 3600);
        System.out.println(preflight(cfg, "https://app.example.com", "POST", Arrays.asList("Content-Type")));
        System.out.println(preflight(cfg, "https://evil.example.com", "GET", Collections.emptyList()));
        System.out.println(preflight(cfg, "https://app.example.com", "PUT", Collections.emptyList()));
        System.out.println(preflight(cfg, "https://app.example.com", "GET", Arrays.asList("X-Custom")));
    }
}
```

> **Practice in the workbench:** add a `OncePerRequestFilter` bean to `workbench/spring-lab` that puts a generated request id into
> the MDC and an `X-Request-Id` response header, then add a `HandlerInterceptor` that logs the `HandlerMethod` name and elapsed time.
> Hit `/api/books` and `/actuator/health` and note which of the two fires for Actuator.

## Exercise 3: a rate-limiting filter

Rate limiting per API key is a classic `OncePerRequestFilter` task (Bucket4j, or `RequestRateLimiter` in Spring Cloud Gateway).
Implement a **token bucket**: each key starts with `capacity` tokens and regains `refillPerSecond` tokens per second, never above
capacity. A request takes one token and continues down the chain with `X-RateLimit-Remaining`; with no token the filter does **not**
call the chain and answers `429` with `Retry-After` in whole seconds, rounded up. Time is a virtual clock in milliseconds.

```java exercise id=rate-limit-filter
import java.util.*;

class TokenBucket {
    final long capacityMilli, refillPerSecondMilli;   // tokens kept in thousandths to avoid floating point
    long tokensMilli, lastRefillMs;
    TokenBucket(int capacity, int refillPerSecond, long now) {
        capacityMilli = capacity * 1000L; refillPerSecondMilli = refillPerSecond * 1000L;
        tokensMilli = capacityMilli; lastRefillMs = now;
    }
    void refill(long now) {
        tokensMilli = Math.min(capacityMilli, tokensMilli + (now - lastRefillMs) * refillPerSecondMilli / 1000);
        lastRefillMs = now;
    }
}

class RateLimitFilter {
    private final Map<String, TokenBucket> buckets = new HashMap<>();
    private final int capacity, refillPerSecond;
    RateLimitFilter(int capacity, int refillPerSecond) { this.capacity = capacity; this.refillPerSecond = refillPerSecond; }

    // doFilterInternal: one bucket per API key; consume a token or answer 429 without calling the chain
    String doFilter(String apiKey, long now) {
        TokenBucket b = buckets.computeIfAbsent(apiKey, k -> new TokenBucket(capacity, refillPerSecond, now));
        // TODO: refill, then take 1000 milli-tokens and return "200 X-RateLimit-Remaining: <whole tokens left>",
        //       or return "429 Retry-After: <seconds until one token, rounded up>"
        return "200";
    }

}

public class Main {
    public static void main(String[] args) {
        RateLimitFilter f = new RateLimitFilter(3, 1);
        Object[][] reqs = { {"A", 0L}, {"A", 0L}, {"A", 0L}, {"A", 0L}, {"A", 500L}, {"A", 1000L}, {"B", 1000L}, {"A", 5000L} };
        for (Object[] r : reqs) System.out.println("t=" + r[1] + " key=" + r[0] + " -> " + f.doFilter((String) r[0], (Long) r[1]));
    }
}
```

```text expect id=rate-limit-filter
t=0 key=A -> 200 X-RateLimit-Remaining: 2
t=0 key=A -> 200 X-RateLimit-Remaining: 1
t=0 key=A -> 200 X-RateLimit-Remaining: 0
t=0 key=A -> 429 Retry-After: 1
t=500 key=A -> 429 Retry-After: 1
t=1000 key=A -> 200 X-RateLimit-Remaining: 0
t=1000 key=B -> 200 X-RateLimit-Remaining: 2
t=5000 key=A -> 200 X-RateLimit-Remaining: 2
```

```java solution id=rate-limit-filter
import java.util.*;

class TokenBucket {
    final long capacityMilli, refillPerSecondMilli;   // tokens kept in thousandths to avoid floating point
    long tokensMilli, lastRefillMs;
    TokenBucket(int capacity, int refillPerSecond, long now) {
        capacityMilli = capacity * 1000L; refillPerSecondMilli = refillPerSecond * 1000L;
        tokensMilli = capacityMilli; lastRefillMs = now;
    }
    void refill(long now) {
        tokensMilli = Math.min(capacityMilli, tokensMilli + (now - lastRefillMs) * refillPerSecondMilli / 1000);
        lastRefillMs = now;
    }
}

class RateLimitFilter {
    private final Map<String, TokenBucket> buckets = new HashMap<>();
    private final int capacity, refillPerSecond;
    RateLimitFilter(int capacity, int refillPerSecond) { this.capacity = capacity; this.refillPerSecond = refillPerSecond; }

    // doFilterInternal: one bucket per API key; consume a token or answer 429 without calling the chain
    String doFilter(String apiKey, long now) {
        TokenBucket b = buckets.computeIfAbsent(apiKey, k -> new TokenBucket(capacity, refillPerSecond, now));
        b.refill(now);
        if (b.tokensMilli >= 1000) {
            b.tokensMilli -= 1000;
            return "200 X-RateLimit-Remaining: " + b.tokensMilli / 1000;
        }
        long waitMs = (1000 - b.tokensMilli) * 1000 / b.refillPerSecondMilli;
        long retryAfter = (waitMs + 999) / 1000;
        return "429 Retry-After: " + retryAfter;
    }
}

public class Main {
    public static void main(String[] args) {
        RateLimitFilter f = new RateLimitFilter(3, 1);
        Object[][] reqs = { {"A", 0L}, {"A", 0L}, {"A", 0L}, {"A", 0L}, {"A", 500L}, {"A", 1000L}, {"B", 1000L}, {"A", 5000L} };
        for (Object[] r : reqs) System.out.println("t=" + r[1] + " key=" + r[0] + " -> " + f.doFilter((String) r[0], (Long) r[1]));
    }
}
```

In a cluster an in-memory bucket limits **per pod**, so N replicas allow N times the rate. Use a shared store (Bucket4j with Redis,
or the gateway's Redis rate limiter) when the limit is a contract, and key by authenticated client rather than IP behind a proxy.

## Interview check

**Q: Filter or interceptor for authentication?**
> Filter. Authentication must apply to every request including static resources and errors, must be able to wrap the request,
> and Spring Security is itself a filter chain (`FilterChainProxy`). Interceptors are for handler-aware concerns.

**Q: Why does `OncePerRequestFilter` exist?**
> Servlet forwards, includes, error dispatches and async re-dispatch can run filters again for the same request.
> `OncePerRequestFilter` records an attribute to ensure `doFilterInternal` runs once.

**Q: What happens if a filter does not call `chain.doFilter`?**
> The request ends there; nothing downstream (other filters, DispatcherServlet, controller) runs. The filter must write the response itself.

**Q: Explain CORS preflight.**
> For non-simple cross-origin requests the browser sends `OPTIONS` with `Origin`, `Access-Control-Request-Method/Headers`. The server replies
> with `Access-Control-Allow-*` headers (and `Max-Age` so the browser caches the decision). If they do not cover the real request, the browser
> blocks it — the server never sees it. CORS protects users in browsers; it is not server-side authorisation.

**Q: Where should CORS be configured when Spring Security is present?**
> In both: `http.cors(Customizer.withDefaults())` with a `CorsConfigurationSource` bean so the `CorsFilter` runs early in the security chain
> and preflights (which carry no credentials) are not rejected as unauthenticated.
