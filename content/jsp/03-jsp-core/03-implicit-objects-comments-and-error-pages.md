---
title: Implicit objects, comments and error pages
description: The nine implicit objects every JSP gets for free, JSP vs HTML comments, and how errorPage/isErrorPage and web.xml error-page declarations work.
minutes: 12
objectives:
  - Name the nine implicit objects and what each maps to in the servlet API
  - Choose between JSP comments and HTML comments
  - Configure error pages per page and application-wide and read the exception in them
---

## Explain it like I'm 10

Every JSP page automatically gets a set of ready-to-use helpers, without you creating them: the request, the response, the session, an output writer and more. There are nine. The lesson also covers two kinds of comments (one the visitor can see in the page source, one they cannot) and how to show a friendly page when something breaks.

Think of a classroom desk that always comes stocked: pencil, ruler, eraser, worksheet. You never have to fetch them. Comments are like sticky notes: one kind stays in the teacher's planner only, the other gets photocopied onto the worksheet everyone takes home.

Tiny example: a page divides 10 by 0 and crashes. Instead of a scary error, the visitor is sent to oops.jsp, which says "Sorry, something went wrong", and that page can read the exception to log what happened.

Words to know:
- **Implicit objects**: the nine variables every JSP has for free, such as request, response, session, application, out, page, pageContext, config and exception.
- **out**: the buffered writer that sends text to the browser.
- **JSP comment**: <%-- ... --%>, removed before the page is sent, so visitors never see it.
- **HTML comment**: <!-- ... -->, sent to the browser and visible in page source.
- **Error page**: a page shown when an error happens, set with errorPage, isErrorPage or web.xml.


## The nine implicit objects

Jasper declares these as locals at the top of `_jspService`, so scriptlets can use them unqualified.

| Object | Type | Notes |
|---|---|---|
| `request` | `HttpServletRequest` | parameters, headers, attributes (request scope) |
| `response` | `HttpServletResponse` | rarely needed in a view |
| `out` | `JspWriter` | buffered writer; **not** `response.getWriter()` |
| `session` | `HttpSession` | absent if `<%@ page session="false" %>` |
| `application` | `ServletContext` | application scope |
| `config` | `ServletConfig` | init-params of this JSP's servlet |
| `pageContext` | `PageContext` | page scope + `findAttribute` across all scopes + access to all the others |
| `page` | `Object` (this) | the servlet instance; practically unused |
| `exception` | `Throwable` | **only** in pages with `isErrorPage="true"` |

`pageContext` is the one worth knowing in depth: EL's `${name}` without a scope prefix is
`pageContext.findAttribute("name")`, which searches **page → request → session → application**
and returns the first hit (the full EL lesson models this).

```java run
import java.util.*;

/** Models PageContext: four scopes and findAttribute's search order. */
class PageContext {
    static final int PAGE = 1, REQUEST = 2, SESSION = 3, APPLICATION = 4;
    private final Map<Integer, Map<String, Object>> scopes = new TreeMap<>();
    PageContext() { for (int s = PAGE; s <= APPLICATION; s++) scopes.put(s, new HashMap<>()); }

    void setAttribute(String name, Object value, int scope) { scopes.get(scope).put(name, value); }
    Object getAttribute(String name, int scope) { return scopes.get(scope).get(name); }
    Object findAttribute(String name) {
        for (int s = PAGE; s <= APPLICATION; s++) {           // narrowest first
            Object v = scopes.get(s).get(name);
            if (v != null) return v;
        }
        return null;
    }
}

public class ImplicitDemo {
    public static void main(String[] args) {
        PageContext pc = new PageContext();
        pc.setAttribute("title", "App title", PageContext.APPLICATION);
        pc.setAttribute("title", "Session title", PageContext.SESSION);
        pc.setAttribute("user", "ann", PageContext.SESSION);
        pc.setAttribute("books", List.of("Dune"), PageContext.REQUEST);

        System.out.println("findAttribute(title) = " + pc.findAttribute("title"));   // session shadows application
        System.out.println("getAttribute(title, APPLICATION) = " + pc.getAttribute("title", PageContext.APPLICATION));
        System.out.println("findAttribute(books) = " + pc.findAttribute("books"));
        System.out.println("findAttribute(missing) = " + pc.findAttribute("missing"));
        pc.setAttribute("title", "Page title", PageContext.PAGE);
        System.out.println("after page-scope set: " + pc.findAttribute("title"));
    }
}
```

## `out` vs `response.getWriter()`

`out` is a `JspWriter` that buffers into the page buffer; `response.getWriter()` bypasses that
buffer. Mixing them scrambles output order (and may throw if the output stream was already
obtained). In a JSP always use `out` (or just template text).

## Comments

```jsp
<%-- JSP comment: stripped at translation, never sent to the browser.
     Can hide <%= dangerous() %> completely. --%>
<!-- HTML comment: SENT to the browser; <%= this %> still executes. -->
<% /* Java comment inside a scriptlet, also invisible */ %>
```

Interview trap: an HTML comment containing a scriptlet still runs the Java and leaks the result in
the page source. Use `<%-- --%>` for anything you want out of the response.

## Error pages

Per page:

```jsp
<%-- books.jsp --%>
<%@ page errorPage="/WEB-INF/jsp/error.jsp" %>

<%-- error.jsp --%>
<%@ page isErrorPage="true" %>
<h1>Sorry</h1>
<p>${pageContext.exception.message}</p>          <%-- or scriptlet: exception.getMessage() --%>
<p>${pageContext.errorData.requestURI} -> ${pageContext.errorData.statusCode}</p>
```

Application-wide (`web.xml`), which also catches servlet exceptions and HTTP status codes:

```xml
<error-page><error-code>404</error-code><location>/WEB-INF/jsp/404.jsp</location></error-page>
<error-page><exception-type>java.lang.Throwable</exception-type><location>/WEB-INF/jsp/error.jsp</location></error-page>
<error-page><location>/WEB-INF/jsp/default-error.jsp</location></error-page>  <!-- Servlet 3.0 default -->
```

The container forwards to the location with the `ERROR` dispatcher type and sets request
attributes `jakarta.servlet.error.exception`, `.status_code`, `.request_uri`, `.servlet_name`,
`.message`. Spring Boot replaces this with its `/error` `BasicErrorController` + `ErrorViewResolver`
(`error/404.jsp`, `error/5xx.jsp` under the view prefix).

An error page cannot help if the response was already **committed** — the user sees a half page
plus a stack trace. Keep buffers large enough or fail before output.

## Exercise: error dispatch

Model the container's error handling: `dispatch` runs the page; on an exception it looks up an
error page by **exact exception class**, then by **superclass**, then the default, and renders it
with the error attributes set. If the response is already committed, it must print
`"cannot dispatch: committed"` and leave the partial output.

```java exercise id=error-dispatch
import java.util.*;

class Response { final StringBuilder body = new StringBuilder(); boolean committed; }

public class Main {
    static final Map<Class<?>, String> ERROR_PAGES = new HashMap<>();
    static String DEFAULT_PAGE = "default-error.jsp";
    interface Page { void render(Response r) throws Exception; }

    static String dispatch(Page page, Response r) {
        try { page.render(r); return r.body.toString(); }
        catch (Exception e) {
            // TODO: if r.committed -> return r.body + " | cannot dispatch: committed"
            // TODO: walk e.getClass() up through superclasses looking in ERROR_PAGES; fall back to DEFAULT_PAGE
            // TODO: clear r.body and return "<page> exception=<simple class name> message=<message>"
            return "TODO";
        }
    }

    public static void main(String[] args) {
        ERROR_PAGES.put(IllegalArgumentException.class, "bad-request.jsp");
        ERROR_PAGES.put(RuntimeException.class, "runtime.jsp");

        System.out.println(dispatch(r -> r.body.append("<h1>ok</h1>"), new Response()));
        System.out.println(dispatch(r -> { throw new IllegalArgumentException("bad id"); }, new Response()));
        System.out.println(dispatch(r -> { throw new IllegalStateException("oops"); }, new Response()));   // superclass match
        System.out.println(dispatch(r -> { throw new Exception("checked"); }, new Response()));            // default
        System.out.println(dispatch(r -> { r.body.append("<h1>partial"); r.committed = true; throw new RuntimeException("late"); }, new Response()));
    }
}
```

```text expect id=error-dispatch
<h1>ok</h1>
bad-request.jsp exception=IllegalArgumentException message=bad id
runtime.jsp exception=IllegalStateException message=oops
default-error.jsp exception=Exception message=checked
<h1>partial | cannot dispatch: committed
```

```java solution id=error-dispatch
import java.util.*;

class Response { final StringBuilder body = new StringBuilder(); boolean committed; }

public class Main {
    static final Map<Class<?>, String> ERROR_PAGES = new HashMap<>();
    static String DEFAULT_PAGE = "default-error.jsp";
    interface Page { void render(Response r) throws Exception; }

    static String dispatch(Page page, Response r) {
        try { page.render(r); return r.body.toString(); }
        catch (Exception e) {
            if (r.committed) return r.body + " | cannot dispatch: committed";
            String location = DEFAULT_PAGE;
            for (Class<?> c = e.getClass(); c != null; c = c.getSuperclass()) {
                if (ERROR_PAGES.containsKey(c)) { location = ERROR_PAGES.get(c); break; }
            }
            r.body.setLength(0);
            return location + " exception=" + e.getClass().getSimpleName() + " message=" + e.getMessage();
        }
    }

    public static void main(String[] args) {
        ERROR_PAGES.put(IllegalArgumentException.class, "bad-request.jsp");
        ERROR_PAGES.put(RuntimeException.class, "runtime.jsp");

        System.out.println(dispatch(r -> r.body.append("<h1>ok</h1>"), new Response()));
        System.out.println(dispatch(r -> { throw new IllegalArgumentException("bad id"); }, new Response()));
        System.out.println(dispatch(r -> { throw new IllegalStateException("oops"); }, new Response()));
        System.out.println(dispatch(r -> { throw new Exception("checked"); }, new Response()));
        System.out.println(dispatch(r -> { r.body.append("<h1>partial"); r.committed = true; throw new RuntimeException("late"); }, new Response()));
    }
}
```

## Interview check

- **List the JSP implicit objects.**
  > `request`, `response`, `out`, `session`, `application`, `config`, `pageContext`, `page`, `exception` (error pages only). EL has its *own* set (`pageScope`, `param`, `header`, `cookie`…) — do not mix them up.
- **Difference between `out` and `response.getWriter()`?**
  > `out` is the page-buffered `JspWriter`; the response writer bypasses the buffer. Mixing them reorders output or throws. Use `out`.
- **Why is `<!-- <%= secret %> -->` dangerous?**
  > HTML comments are sent to the client and the expression inside still executes, so the value is visible in page source. JSP comments `<%-- --%>` are removed at translation.
- **How does `isErrorPage="true"` change a page?**
  > It makes the `exception` implicit object available (and `${pageContext.exception}` in EL); the page is the target of other pages' `errorPage` or `web.xml` `<error-page>` forwards.
- **An error page is configured but users still see a stack trace. Why?**
  > The response was already committed when the exception occurred (buffer flushed), so the container cannot reset and forward. Increase the page buffer, do work before output, or fail fast in the controller.
