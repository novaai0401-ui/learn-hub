---
title: DispatcherServlet flow and request mapping
description: The exact path a request takes through Spring MVC, how handler mappings match paths and methods, and a tiny DispatcherServlet-style router in plain Java.
minutes: 14
objectives:
  - Walk through DispatcherServlet → HandlerMapping → HandlerAdapter → return value handling
  - Explain @RequestMapping matching rules including path variables and 404 vs 405
  - Build an annotation-driven router with reflection
---

## Explain it like I'm 10

When a web request arrives, one front door in Spring MVC receives it, works out which of your methods should handle it, runs it, and sends back the answer.

Think of a school reception desk. Every visitor comes to reception first. The receptionist reads "I need the music room, to drop off a violin" and sends them to the right room. Nobody wanders the corridors.

Tiny example: GET /api/books/7 arrives. The front door checks its list, finds the method marked @GetMapping("/{id}") under /api/books, passes 7 in as id, and turns the returned book into JSON. GET /api/books/search goes to the search method instead, because an exact word beats a {variable}. A POST to /api/books/7, where only GET and DELETE exist, gets 405 Method Not Allowed; a path nobody knows gets 404.

**Words to know**
- **DispatcherServlet**: Spring MVC's front controller that receives every request.
- **Front controller**: one entry point that routes all requests.
- **Handler**: the method that deals with a request.
- **Handler mapping**: the lookup from path and HTTP method to handler.
- **@RequestMapping / @GetMapping**: annotations that bind a path and method to a handler.
- **HTTP method**: the verb of a request, like GET, POST or DELETE.
- **Path variable**: a part of the URL that changes, like {id}.

## The front controller

Every request to a Spring MVC app hits **one servlet**: `DispatcherServlet` (Boot registers it at `/`). It does not
handle anything itself; it delegates through a chain of strategies:

1. **`HandlerMapping`** — finds the handler for the URL + method. For annotated controllers this is
   `RequestMappingHandlerMapping`, which indexes every `@RequestMapping` method at startup.
2. **`HandlerInterceptor`s** — `preHandle` runs before the handler (auth checks, logging, locale).
3. **`HandlerAdapter`** — knows how to *invoke* the handler. `RequestMappingHandlerAdapter` resolves method arguments with
   `HandlerMethodArgumentResolver`s (`@PathVariable`, `@RequestParam`, `@RequestBody` via `HttpMessageConverter`…).
4. The handler runs; its **return value** is processed by `HandlerMethodReturnValueHandler`s: a `String` means a view name
   (for `@Controller`), an object with `@ResponseBody` is serialized by a message converter (JSON via Jackson).
5. Exceptions go to **`HandlerExceptionResolver`s** — including your `@ControllerAdvice`.
6. For view-based controllers the **`ViewResolver`** turns the name into a `View` (JSP, Thymeleaf…) that renders the model.
7. Interceptors' `postHandle` (view-based only) and `afterCompletion` run.

`@RestController` = `@Controller` + `@ResponseBody` on every method: return values are *data*, never view names.

## Matching rules

```java
@RestController
@RequestMapping("/api/books")                 // class-level prefix
public class BookController {
    @GetMapping                                public List<Book> list() {...}                 // GET /api/books
    @GetMapping("/{id}")                       public Book get(@PathVariable Long id) {...}   // GET /api/books/42
    @GetMapping("/search")                     public List<Book> search(@RequestParam String author) {...}
    @PostMapping                               public ResponseEntity<Book> create(@RequestBody Book b) {...}
    @GetMapping(value = "/{id}", produces = "application/xml") public Book getXml(...) {...}  // narrower: Accept decides
}
```

* A **literal** segment beats a **variable** segment: `/api/books/search` wins over `/api/books/{id}` for `GET /api/books/search`.
* Path matched but **method** did not → `405 Method Not Allowed` (with an `Allow` header). Nothing matched → `404`.
* `params`, `headers`, `consumes`, `produces` narrow a mapping; two identical mappings fail at startup with
  "Ambiguous mapping" — Spring refuses to guess.
* Since Spring 6 the default path matcher is `PathPatternParser`: trailing-slash matching is **off** (`/books/` ≠ `/books`).

## A DispatcherServlet-style router

```java run
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface RequestMapping { String method(); String path(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface PathVariable {}

class BookController {
    @RequestMapping(method = "GET", path = "/api/books")             String list() { return "[all books]"; }
    @RequestMapping(method = "GET", path = "/api/books/{id}")        String get(@PathVariable String id) { return "book " + id; }
    @RequestMapping(method = "GET", path = "/api/books/search")      String search() { return "search results"; }
    @RequestMapping(method = "DELETE", path = "/api/books/{id}")     String delete(@PathVariable String id) { return "deleted " + id; }
}

class Dispatcher {
    static class Route { final String method; final String[] segments; final Method handler; final Object bean;
        Route(String m, String p, Method h, Object b) { method = m; segments = p.substring(1).split("/"); handler = h; bean = b; } }
    private final List<Route> routes = new ArrayList<>();

    void register(Object controller) {
        Method[] methods = controller.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method m : methods) {
            RequestMapping rm = m.getAnnotation(RequestMapping.class);
            if (rm != null) routes.add(new Route(rm.method(), rm.path(), m, controller));
        }
    }

    /** returns score: -1 no match, otherwise number of literal segments (higher = more specific) */
    static int match(Route r, String[] path, Map<String, String> vars) {
        if (r.segments.length != path.length) return -1;
        int literals = 0;
        for (int i = 0; i < path.length; i++) {
            String s = r.segments[i];
            if (s.startsWith("{")) vars.put(s.substring(1, s.length() - 1), path[i]);
            else if (s.equals(path[i])) literals++;
            else return -1;
        }
        return literals;
    }

    String dispatch(String method, String uri) throws Exception {
        String[] path = uri.substring(1).split("/");
        Route best = null; int bestScore = -1; boolean pathMatched = false; Map<String, String> bestVars = null;
        for (Route r : routes) {
            Map<String, String> vars = new HashMap<>();
            int score = match(r, path, vars);
            if (score < 0) continue;
            pathMatched = true;
            if (!r.method.equals(method)) continue;
            if (score > bestScore) { best = r; bestScore = score; bestVars = vars; }
        }
        if (best == null) return pathMatched ? "405 Method Not Allowed" : "404 Not Found";
        Object[] args = new Object[best.handler.getParameterCount()];
        Parameter[] params = best.handler.getParameters();
        for (int i = 0; i < params.length; i++)
            if (params[i].isAnnotationPresent(PathVariable.class)) args[i] = bestVars.get(params[i].getName());  // real Spring uses the declared name
        best.handler.setAccessible(true);
        return "200 " + best.handler.invoke(best.bean, args);
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        Dispatcher d = new Dispatcher();
        d.register(new BookController());
        String[][] requests = { {"GET", "/api/books"}, {"GET", "/api/books/42"}, {"GET", "/api/books/search"},
                                {"DELETE", "/api/books/42"}, {"POST", "/api/books/42"}, {"GET", "/api/authors"} };
        for (String[] r : requests) System.out.println(r[0] + " " + r[1] + " -> " + d.dispatch(r[0], r[1]));
    }
}
```

Note `GET /api/books/search` → `search results`, not `book search`: the literal route scores higher. And `POST /api/books/42`
gives 405 because the path exists for other methods.

Now look at the two lines that print `book null` and `deleted null`. The route matched and captured `id=42`, yet the handler got `null`.
This cell is compiled with a stock `javac`, without `-parameters`, so `Parameter.getName()` returns `arg0`, and
`bestVars.get("arg0")` finds nothing. That is exactly the failure Spring 6.1 turned into a hard error: it requires `-parameters` (or an
explicit `@PathVariable("id")`) and no longer falls back to bytecode debug info. Boot's Maven and Gradle plugins add `-parameters` for you;
a hand-rolled build does not. Exercise 1 fixes the mini-router the explicit-name way.

## Exercise 1: explicit path-variable names and 405 `Allow`

Make the router honour `@PathVariable("name")` so it no longer depends on compiler flags, and make the 405 response list the
allowed methods sorted alphabetically: `405 Method Not Allowed (Allow: DELETE, GET)`.

```java exercise id=router-allow-header
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface RequestMapping { String method(); String path(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface PathVariable { String value(); }

class BookController {
    @RequestMapping(method = "GET", path = "/api/books/{id}")    String get(@PathVariable("id") String bookId) { return "book " + bookId; }
    @RequestMapping(method = "DELETE", path = "/api/books/{id}") String delete(@PathVariable("id") String bookId) { return "deleted " + bookId; }
    @RequestMapping(method = "GET", path = "/api/authors/{a}/books/{b}") String byAuthor(@PathVariable("b") String book, @PathVariable("a") String author) { return author + "/" + book; }
}

class Dispatcher {
    static class Route { final String method; final String[] segments; final Method handler; final Object bean;
        Route(String m, String p, Method h, Object b) { method = m; segments = p.substring(1).split("/"); handler = h; bean = b; } }
    private final List<Route> routes = new ArrayList<>();

    void register(Object controller) {
        Method[] methods = controller.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method m : methods) { RequestMapping rm = m.getAnnotation(RequestMapping.class); if (rm != null) routes.add(new Route(rm.method(), rm.path(), m, controller)); }
    }

    static boolean match(Route r, String[] path, Map<String, String> vars) {
        if (r.segments.length != path.length) return false;
        for (int i = 0; i < path.length; i++) {
            String s = r.segments[i];
            if (s.startsWith("{")) vars.put(s.substring(1, s.length() - 1), path[i]);
            else if (!s.equals(path[i])) return false;
        }
        return true;
    }

    String dispatch(String method, String uri) throws Exception {
        String[] path = uri.substring(1).split("/");
        TreeSet<String> allowed = new TreeSet<>();
        for (Route r : routes) {
            Map<String, String> vars = new HashMap<>();
            if (!match(r, path, vars)) continue;
            if (!r.method.equals(method)) { allowed.add(r.method); continue; }
            Parameter[] params = r.handler.getParameters();
            Object[] args = new Object[params.length];
            for (int i = 0; i < params.length; i++) {
                // TODO: use the @PathVariable annotation's value() as the key into vars
                args[i] = null;
            }
            r.handler.setAccessible(true);
            return "200 " + r.handler.invoke(r.bean, args);
        }
        // TODO: if `allowed` is not empty return "405 Method Not Allowed (Allow: A, B)" joined with ", "
        return "404 Not Found";
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        Dispatcher d = new Dispatcher();
        d.register(new BookController());
        System.out.println(d.dispatch("GET", "/api/books/7"));
        System.out.println(d.dispatch("GET", "/api/authors/knuth/books/taocp"));
        System.out.println(d.dispatch("PUT", "/api/books/7"));
        System.out.println(d.dispatch("GET", "/api/nothing"));
    }
}
```

```text expect id=router-allow-header
200 book 7
200 knuth/taocp
405 Method Not Allowed (Allow: DELETE, GET)
404 Not Found
```

```java solution id=router-allow-header
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface RequestMapping { String method(); String path(); }
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.PARAMETER) @interface PathVariable { String value(); }

class BookController {
    @RequestMapping(method = "GET", path = "/api/books/{id}")    String get(@PathVariable("id") String bookId) { return "book " + bookId; }
    @RequestMapping(method = "DELETE", path = "/api/books/{id}") String delete(@PathVariable("id") String bookId) { return "deleted " + bookId; }
    @RequestMapping(method = "GET", path = "/api/authors/{a}/books/{b}") String byAuthor(@PathVariable("b") String book, @PathVariable("a") String author) { return author + "/" + book; }
}

class Dispatcher {
    static class Route { final String method; final String[] segments; final Method handler; final Object bean;
        Route(String m, String p, Method h, Object b) { method = m; segments = p.substring(1).split("/"); handler = h; bean = b; } }
    private final List<Route> routes = new ArrayList<>();

    void register(Object controller) {
        Method[] methods = controller.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method m : methods) { RequestMapping rm = m.getAnnotation(RequestMapping.class); if (rm != null) routes.add(new Route(rm.method(), rm.path(), m, controller)); }
    }

    static boolean match(Route r, String[] path, Map<String, String> vars) {
        if (r.segments.length != path.length) return false;
        for (int i = 0; i < path.length; i++) {
            String s = r.segments[i];
            if (s.startsWith("{")) vars.put(s.substring(1, s.length() - 1), path[i]);
            else if (!s.equals(path[i])) return false;
        }
        return true;
    }

    String dispatch(String method, String uri) throws Exception {
        String[] path = uri.substring(1).split("/");
        TreeSet<String> allowed = new TreeSet<>();
        for (Route r : routes) {
            Map<String, String> vars = new HashMap<>();
            if (!match(r, path, vars)) continue;
            if (!r.method.equals(method)) { allowed.add(r.method); continue; }
            Parameter[] params = r.handler.getParameters();
            Object[] args = new Object[params.length];
            for (int i = 0; i < params.length; i++) {
                PathVariable pv = params[i].getAnnotation(PathVariable.class);
                args[i] = pv == null ? null : vars.get(pv.value());
            }
            r.handler.setAccessible(true);
            return "200 " + r.handler.invoke(r.bean, args);
        }
        if (!allowed.isEmpty()) return "405 Method Not Allowed (Allow: " + String.join(", ", allowed) + ")";
        return "404 Not Found";
    }
}

public class Main {
    public static void main(String[] args) throws Exception {
        Dispatcher d = new Dispatcher();
        d.register(new BookController());
        System.out.println(d.dispatch("GET", "/api/books/7"));
        System.out.println(d.dispatch("GET", "/api/authors/knuth/books/taocp"));
        System.out.println(d.dispatch("PUT", "/api/books/7"));
        System.out.println(d.dispatch("GET", "/api/nothing"));
    }
}
```

## Exercise 2: detect ambiguous mappings at startup

Spring fails fast when two handler methods have the same method + path. Implement `register` so the second identical mapping
throws `IllegalStateException("Ambiguous mapping: GET /api/books")`.

```java exercise id=ambiguous-mapping
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface RequestMapping { String method(); String path(); }

class BookController {
    @RequestMapping(method = "GET", path = "/api/books") String list() { return "all"; }
    @RequestMapping(method = "GET", path = "/api/books") String listAgain() { return "all again"; }
    @RequestMapping(method = "POST", path = "/api/books") String create() { return "created"; }
}

class Dispatcher {
    private final Set<String> registered = new LinkedHashSet<>();

    void register(Object controller) {
        Method[] methods = controller.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method m : methods) {
            RequestMapping rm = m.getAnnotation(RequestMapping.class);
            if (rm == null) continue;
            String key = rm.method() + " " + rm.path();
            // TODO: throw IllegalStateException("Ambiguous mapping: " + key) when key is already registered
            registered.add(key);
            System.out.println("mapped " + key + " -> " + m.getName());
        }
    }
}

public class Main {
    public static void main(String[] args) {
        try { new Dispatcher().register(new BookController()); System.out.println("started"); }
        catch (IllegalStateException e) { System.out.println("startup failed: " + e.getMessage()); }
    }
}
```

```text expect id=ambiguous-mapping
mapped POST /api/books -> create
mapped GET /api/books -> list
startup failed: Ambiguous mapping: GET /api/books
```

```java solution id=ambiguous-mapping
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface RequestMapping { String method(); String path(); }

class BookController {
    @RequestMapping(method = "GET", path = "/api/books") String list() { return "all"; }
    @RequestMapping(method = "GET", path = "/api/books") String listAgain() { return "all again"; }
    @RequestMapping(method = "POST", path = "/api/books") String create() { return "created"; }
}

class Dispatcher {
    private final Set<String> registered = new LinkedHashSet<>();

    void register(Object controller) {
        Method[] methods = controller.getClass().getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method m : methods) {
            RequestMapping rm = m.getAnnotation(RequestMapping.class);
            if (rm == null) continue;
            String key = rm.method() + " " + rm.path();
            if (registered.contains(key)) throw new IllegalStateException("Ambiguous mapping: " + key);
            registered.add(key);
            System.out.println("mapped " + key + " -> " + m.getName());
        }
    }
}

public class Main {
    public static void main(String[] args) {
        try { new Dispatcher().register(new BookController()); System.out.println("started"); }
        catch (IllegalStateException e) { System.out.println("startup failed: " + e.getMessage()); }
    }
}
```

> **Practice in the workbench:** Lab 02 asks you to add `GET /api/books/search?author=X` next to the existing
> `GET /api/books/{id}` in `BookController`. Before running it, predict: does `/api/books/search` hit `get(@PathVariable Long id)`?
> Then remove `@Disabled` from `Lab02_SearchEndpoint` and run `mvn -Dtest=Lab02* test`.

## Interview check

**Q: Describe the request flow through Spring MVC.**
> DispatcherServlet receives the request → asks HandlerMappings for a HandlerExecutionChain (handler + interceptors) →
> runs `preHandle` → the HandlerAdapter resolves arguments and invokes the method → return value handlers write the body or pick a view →
> exceptions are routed to HandlerExceptionResolvers → `afterCompletion`.

**Q: `@Controller` vs `@RestController`?**
> `@RestController` is `@Controller` + `@ResponseBody`. In a `@Controller`, a returned `String` is a view name resolved by a
> `ViewResolver`; in a `@RestController` it is written to the response body through an `HttpMessageConverter`.

**Q: When does Spring return 405 instead of 404?**
> When at least one mapping matches the path but none matches the HTTP method. The response carries an `Allow` header.

**Q: `/api/books/search` and `/api/books/{id}` both exist. Which handles `GET /api/books/search`?**
> The literal one. `PathPattern` specificity ranks fewer variables/wildcards higher; literal segments always beat variables.

**Q: What is the difference between a servlet `Filter` and a `HandlerInterceptor` in this flow?**
> Filters belong to the servlet container and wrap the *entire* DispatcherServlet (they see raw request/response, can short-circuit,
> and run for static resources too). Interceptors are Spring MVC components that run around the *handler*, after mapping, so they know
> which controller method will execute. Covered in detail in the filters lesson.
