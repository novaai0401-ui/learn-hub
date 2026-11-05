---
title: View resolvers and model attributes
description: How a Spring MVC controller's logical view name becomes a JSP forward, and how Model attributes turn into request attributes EL can read.
minutes: 12
objectives:
  - Trace DispatcherServlet → controller → ViewResolver → InternalResourceView → JSP
  - Configure prefix/suffix resolution in Spring Boot
  - Explain why model attributes are visible as ${name} in the JSP
---

## Explain it like I'm 10

In Spring MVC, a controller method handles a request and then just says a short name for the page to show, like "books". Something called a view resolver turns that short name into the real JSP file path. The data the controller wants to show is put in a model, and Spring copies it so the JSP can read it with ${...}.

Think of a library where you ask the desk for "dinosaurs" and the librarian knows that means shelf 5, row 2. You do not need the exact location; you give a simple name and they find it. The book cart you hand over with it is like the model.

Tiny example: the controller adds books = [Dune, Emma] to the model and returns "books". The resolver adds a front part and an end part: /WEB-INF/jsp/ + books + .jsp. The JSP then shows ${books} as two titles.

Words to know:
- **Controller**: the Spring class whose methods handle web requests.
- **Logical view name**: the short name a controller returns, like "books".
- **View resolver**: the Spring part that turns a logical name into a real view, usually by adding a prefix and suffix.
- **Model**: a map of data the controller hands to the view.
- **Request attribute**: data stored on the request; the model ends up here so EL can read it.
- **DispatcherServlet**: Spring's main servlet that receives requests and routes them to controllers.


## The request path

1. `DispatcherServlet` finds the handler (`@GetMapping("/books")`).
2. The controller fills a `Model` and returns a **logical view name**: `"books"`.
3. `InternalResourceViewResolver` builds `prefix + name + suffix` = `/WEB-INF/jsp/books.jsp`.
4. `InternalResourceView.render()` copies every model entry into **request attributes**
   (`exposeModelAsRequestAttributes`) and does a `RequestDispatcher.forward()`.
5. Jasper runs the JSP servlet; `${books}` resolves through page → **request** → session → application.

That is the workbench, exactly:

```properties
# workbench/spring-lab/src/main/resources/application.properties
spring.mvc.view.prefix=/WEB-INF/jsp/
spring.mvc.view.suffix=.jsp
```

```java
@GetMapping("/books")
public String books(@RequestParam(required = false) String highlight, Model model) {
    model.addAttribute("books", service.findAll());
    model.addAttribute("highlight", highlight);
    return "books";
}
```

Why `/WEB-INF/`? The container never serves files under `WEB-INF` directly, so a JSP there can only
be reached through a forward from a controller — users cannot hit `books.jsp` and see an empty page
without its model.

Special view names: `"redirect:/books"` (a `RedirectView`, 302 — use after POST) and
`"forward:/other"` bypass the resolver. `@ResponseBody`/`@RestController` skip views entirely.

> **Workbench:** `cd workbench/spring-lab && mvn spring-boot:run`, open http://localhost:8080/books
> and http://localhost:8080/books?highlight=Herbert. Then do **Lab06** (`Lab06_JspView`): add
> `GET /books/{id}` returning view `book-detail`. MockMvc cannot run Jasper, so the test checks view
> name and model only — check the HTML in the browser.

## Modelling the resolver

```java run
import java.util.*;

class Request { Map<String, Object> attributes = new LinkedHashMap<>(); String forwardedTo; }

class InternalResourceViewResolver {
    String prefix = "/WEB-INF/jsp/", suffix = ".jsp";
    String resolve(String viewName) {
        if (viewName.startsWith("redirect:")) return "302 Location: " + viewName.substring(9);
        return prefix + viewName + suffix;
    }
}

public class Main {
    static String controller(Map<String, Object> model, String highlight) {
        model.put("books", List.of("Dune", "Emma"));
        model.put("highlight", highlight);
        return "books";
    }

    public static void main(String[] args) {
        Map<String, Object> model = new LinkedHashMap<>();
        String view = controller(model, "Herbert");
        String target = new InternalResourceViewResolver().resolve(view);
        Request req = new Request();
        req.attributes.putAll(model);     // exposeModelAsRequestAttributes
        req.forwardedTo = target;          // RequestDispatcher.forward
        System.out.println("view=" + view + " -> " + target);
        System.out.println("request attrs=" + req.attributes);
        System.out.println(new InternalResourceViewResolver().resolve("redirect:/books"));
    }
}
```

## Exercise: resolver chain

Spring tries resolvers in order; the first non-null wins. Implement `resolve` so that names starting
with `redirect:` return `REDIRECT <url>`, names in the `thymeleaf` set return `THYMELEAF templates/<name>.html`,
and everything else falls back to `JSP /WEB-INF/jsp/<name>.jsp`.

```java exercise id=jsp-spring-resolver-chain
import java.util.*;

public class Main {
    static Set<String> thymeleaf = Set.of("home");
    static String resolve(String name) {
        // TODO
        return "";
    }
    public static void main(String[] args) {
        for (String n : List.of("books", "home", "redirect:/books", "book-detail")) System.out.println(resolve(n));
    }
}
```

```text expect id=jsp-spring-resolver-chain
JSP /WEB-INF/jsp/books.jsp
THYMELEAF templates/home.html
REDIRECT /books
JSP /WEB-INF/jsp/book-detail.jsp
```

```java solution id=jsp-spring-resolver-chain
import java.util.*;

public class Main {
    static Set<String> thymeleaf = Set.of("home");
    static String resolve(String name) {
        if (name.startsWith("redirect:")) return "REDIRECT " + name.substring("redirect:".length());
        if (thymeleaf.contains(name)) return "THYMELEAF templates/" + name + ".html";
        return "JSP /WEB-INF/jsp/" + name + ".jsp";
    }
    public static void main(String[] args) {
        for (String n : List.of("books", "home", "redirect:/books", "book-detail")) System.out.println(resolve(n));
    }
}
```

## Interview check

- **How does a model attribute reach `${books}`?**
  > `InternalResourceView` copies the model into request attributes before forwarding; EL finds it in request scope.
- **Why put JSPs under `/WEB-INF`?**
  > They cannot be requested directly, so every render goes through a controller that prepares the model.
- **Why is `InternalResourceViewResolver` usually last in the chain?**
  > It cannot tell whether a JSP exists (it just builds a path and forwards), so it never returns null; resolvers after it would never run.
- **What does `redirect:` do and when do you use it?**
  > Sends a 302 to the browser; use Post/Redirect/Get after form submissions so refresh doesn't resubmit. Flash attributes carry data across it.
