---
title: Rapid-fire JSP and Servlets interview
description: The questions legacy-stack interviews actually ask, with crisp answers, plus a final exercise tracing a whole request.
minutes: 14
objectives:
  - Answer core servlet/JSP questions in one or two sentences
  - Trace a request through filter, servlet, forward and JSP
---

## Explain it like I'm 10

This lesson is a quick revision round: short questions and crisp answers covering everything in the track, servlets and JSP alike, ending with tracing one whole request from start to finish. It is practice for answering confidently and briefly in an interview.

Think of a spelling bee practice the night before. You already learned the words; now you go fast, one after another, saying each answer cleanly. At the end you spell one long word letter by letter, which is like tracing a request step by step.

Tiny example: a request for /books passes through a filter, reaches a servlet that puts 2 books in the request, is forwarded to books.jsp (translated the first time only), and EL prints the 2 titles back to the browser.

Words to know:
- **Request trace**: following one request through every step: container, filters, servlet, JSP, response.
- **Filter**: code that runs before and after the servlet for things like logging or security.
- **Forward**: handing the request to a JSP inside the server without the browser knowing.
- **Translation**: the one-time conversion of a JSP into a servlet class.
- **EL**: the ${...} expression language that reads data in a JSP.
- **Scope**: where data is stored: page, request, session or application.


## Servlets

- **Servlet lifecycle?** `init()` once, `service()` per request on container threads, `destroy()` on undeploy. One instance per declaration → instance fields are shared, so not thread-safe.
- **`forward` vs `sendRedirect`?** Forward is server-side, same request, URL unchanged; redirect is a 302, new request, URL changes, request attributes lost.
- **`GET` vs `POST`?** GET is idempotent and safe, params in URL, cacheable; POST carries a body and changes state.
- **Filter vs listener vs interceptor?** Filter wraps requests (servlet spec); listener reacts to lifecycle events (context/session/request); Spring `HandlerInterceptor` wraps controller calls inside the DispatcherServlet.
- **`ServletConfig` vs `ServletContext`?** Per-servlet init params vs app-wide shared context.

## JSP

- **What is a JSP at runtime?** A servlet: translated to Java (`_jspService`), compiled and loaded on first use.
- **Include directive vs `jsp:include`?** `<%@ include %>` is translation-time copy-paste; `jsp:include` is a request-time call.
- **Four scopes?** page, request, session, application; EL searches in that order.
- **Is `${}` escaped?** No — use `c:out` / `fn:escapeXml`.
- **Why no scriptlets?** Untestable, unreusable logic in views; JSTL + EL + MVC controllers instead.
- **Why war in Spring Boot?** JSPs must be files in the web root; fat jars can't serve them.

## Final exercise: trace a request

Simulate: a logging filter prints `filter in`, then the `BookPageController` "servlet" puts `books`
into request attributes and forwards to `/WEB-INF/jsp/books.jsp`, which prints `render N books`; then
the filter prints `filter out`. Finally a redirect: print `302 /books (attributes lost: true)`.

```java exercise id=jsp-interview-trace
import java.util.*;

public class Main {
    public static void main(String[] args) {
        Map<String, Object> request = new HashMap<>();
        // TODO: print the four lines in order, using request.get("books") for N
        // then simulate a redirect with a brand-new request map
    }
}
```

```text expect id=jsp-interview-trace
filter in
forward /WEB-INF/jsp/books.jsp
render 2 books
filter out
302 /books (attributes lost: true)
```

```java solution id=jsp-interview-trace
import java.util.*;

public class Main {
    public static void main(String[] args) {
        Map<String, Object> request = new HashMap<>();
        System.out.println("filter in");
        request.put("books", List.of("Dune", "Emma"));
        System.out.println("forward /WEB-INF/jsp/books.jsp");
        System.out.println("render " + ((List<?>) request.get("books")).size() + " books");
        System.out.println("filter out");
        Map<String, Object> next = new HashMap<>();   // the browser's new GET
        System.out.println("302 /books (attributes lost: " + !next.containsKey("books") + ")");
    }
}
```

## Translation drill

```java run
public class Main {
    public static void main(String[] args) {
        String jsp = "<h1>Hi ${user}</h1>";
        // what Jasper emits, roughly
        System.out.println("out.write(\"<h1>Hi \");");
        System.out.println("out.write((String) PageContextImpl.proprietaryEvaluate(\"${user}\", String.class, pageContext, null));");
        System.out.println("out.write(\"</h1>\");");
        System.out.println("// source was: " + jsp);
    }
}
```

> **Workbench:** before an interview, run `mvn spring-boot:run` in `workbench/spring-lab`, open
> http://localhost:8080/books, and finish **Lab06** — being able to say "I added a JSP view to a
> Boot 3 app and here's why it's packaged as a war" is a strong answer.

## Interview check

- **Where do JSP-generated servlets live in Tomcat?**
  > Under `work/Catalina/localhost/<app>/org/apache/jsp/` — handy to read when debugging translation errors.
- **What happens if two requests modify a servlet instance field?**
  > Race condition: one instance serves all threads. Use locals, request attributes or thread-safe structures.
- **How do you handle errors in JSP apps?**
  > `<error-page>` in web.xml per status/exception, `isErrorPage="true"` with the `exception` object, or `@ControllerAdvice` in Spring MVC.
- **What is `pageContext`?**
  > The per-request object giving access to all scopes, the `JspWriter`, and forward/include; EL's `pageContext` implicit object.
