---
title: JSP vs Thymeleaf vs SPA, and planning a migration
description: Trade-offs between server-side JSP, natural templates in Thymeleaf and a React SPA, and the strangler-fig path off a legacy JSP app.
minutes: 12
objectives:
  - Compare JSP, Thymeleaf and an SPA on rendering, tooling and deployment
  - Argue a migration incrementally with the strangler-fig pattern
  - Translate common JSP constructs to Thymeleaf
---

## Explain it like I'm 10

There are several ways to build web pages. JSP builds the page on the server with Java. Thymeleaf also builds it on the server, but its templates are plain HTML files that open fine in a browser. A single-page app (SPA), such as one made with React, builds the page in the browser and only asks the server for data. Moving an old JSP app to something newer is best done a piece at a time.

Think of replacing an old bridge. You do not knock it down and leave everyone stranded. You build the new bridge alongside, move one lane of traffic at a time, and remove the old one only when nothing uses it.

Tiny example: an app has three pages: /home, /cart and /account. A gateway in front sends /cart to the new React app and the other two to the old JSP app. Next month /account moves too. Finally /home moves and the old app is switched off.

Words to know:
- **Thymeleaf**: a server-side template engine using natural HTML templates.
- **Natural template**: a template that is still valid HTML when opened directly.
- **SPA**: single-page application, where the browser renders pages with JavaScript.
- **Server-side rendering**: building the HTML on the server before sending it.
- **Strangler fig**: a migration pattern that replaces an old system route by route behind a router.
- **Gateway**: the front door that decides which system handles each address.


## Comparison

| | JSP | Thymeleaf | SPA (React) + REST |
|---|---|---|---|
| Rendering | server, compiled to servlet | server, interpreted natural HTML | client (or SSR via Next.js) |
| Escaping default | **none** for `${}` | escaped `th:text` | escaped JSX |
| Designer preview | no (tags break HTML) | yes, opens as static HTML | Storybook |
| Spring Boot packaging | war only | jar | separate static bundle / CDN |
| Testing views | hard (needs a container) | render in unit tests | component tests |
| Interactivity | full page reloads | same (+ htmx) | rich client state |

Same page in Thymeleaf:

```html
<tr th:each="book, st : ${books}" th:classappend="${book.author == highlight} ? 'hl'">
  <td th:text="${st.count}">1</td>
  <td th:text="${book.title}">Title</td>
  <td th:text="${#numbers.formatCurrency(book.price)}">$0</td>
</tr>
<tr th:if="${#lists.isEmpty(books)}"><td colspan="5">No books yet.</td></tr>
```

## Migration strategy (strangler fig)

1. Put a router/gateway in front; new routes go to the new stack, old ones keep hitting the JSP app.
2. Extract business logic from scriptlets into services; expose REST endpoints (`/api/books` already
   exists in the workbench beside the `/books` JSP — the same service backs both).
3. Move page by page: JSP → Thymeleaf (cheap, same controllers) or → SPA/micro-frontend for
   interactive screens. Share auth via the session cookie or tokens; watch CSRF on both sides.
4. Delete JSPs, switch packaging to jar.

Talking point: rewriting everything at once is the risk; a REST seam plus page-by-page replacement
keeps production shipping.

## Construct translator

```java run
import java.util.*;

public class Main {
    public static void main(String[] args) {
        Map<String, String> map = new LinkedHashMap<>();
        map.put("<c:out value=\"${x}\"/>", "<span th:text=\"${x}\"></span>");
        map.put("<c:forEach var=\"b\" items=\"${bs}\">", "<tr th:each=\"b : ${bs}\">");
        map.put("<c:if test=\"${cond}\">", "<div th:if=\"${cond}\">");
        map.put("<c:url value=\"/books\"/>", "@{/books}");
        map.put("<fmt:message key=\"title\"/>", "#{title}");
        map.forEach((jsp, th) -> System.out.println(jsp + "  =>  " + th));
    }
}
```

## Exercise: route a strangler gateway

Routes already migrated: `/books` (to `thymeleaf`) and anything under `/app/` (to `spa`). Everything
else goes to `legacy-jsp`. Print `path -> target` for the list given.

```java exercise id=jsp-migrate-strangler
import java.util.*;

public class Main {
    static String route(String path) {
        // TODO
        return "";
    }
    public static void main(String[] args) {
        for (String p : List.of("/books", "/app/cart", "/orders", "/books/7")) System.out.println(p + " -> " + route(p));
    }
}
```

```text expect id=jsp-migrate-strangler
/books -> thymeleaf
/app/cart -> spa
/orders -> legacy-jsp
/books/7 -> legacy-jsp
```

```java solution id=jsp-migrate-strangler
import java.util.*;

public class Main {
    static String route(String path) {
        if (path.equals("/books")) return "thymeleaf";
        if (path.startsWith("/app/")) return "spa";
        return "legacy-jsp";
    }
    public static void main(String[] args) {
        for (String p : List.of("/books", "/app/cart", "/orders", "/books/7")) System.out.println(p + " -> " + route(p));
    }
}
```

## Interview check

- **Why is Thymeleaf usually preferred over JSP in new Spring Boot apps?**
  > Works in jar packaging, escapes by default, templates are valid HTML designers can open, and views can be unit-tested without a servlet container.
- **When is JSP still reasonable?**
  > Existing large estates on a servlet container with stable pages; migration cost may outweigh benefit.
- **How would you migrate a JSP monolith to React?**
  > Strangler fig: introduce REST APIs over existing services, route new/rewritten screens to the SPA (or micro-frontends), keep shared auth/CSRF consistent, retire JSPs incrementally.
- **SSR vs SPA for SEO and first paint?**
  > Server rendering (JSP, Thymeleaf, Next.js SSR) sends HTML immediately; a pure SPA needs JS before content. Next.js gives SSR/SSG with React.
