---
title: HttpServlet, doGet and doPost
description: How HttpServlet.service() dispatches on the HTTP method, what the request and response objects give you, and what happens when you do not override a method.
minutes: 12
objectives:
  - Explain the template-method dispatch inside HttpServlet.service()
  - Write a doGet/doPost that reads the request and writes the response
  - Predict the status code for an unimplemented HTTP method
---

## Explain it like I'm 10

When a browser talks to a website it says what kind of thing it wants with a short word called a method. GET means "please show me something", POST means "here is something I am sending you". A servlet needs to react differently to each, so Java gives you a helper class that looks at the word and calls the right piece of your code.

Picture a school office with labelled trays: "Questions", "Homework handed in", "Lost and found". The office helper reads the note's label and drops it in the right tray. If there is no tray for that label, the helper hands the note back saying "we don't do that here".

Tiny example: a note says GET /books, so it goes to the "show" tray (doGet). A note says POST /books with a new book named "Matilda", so it goes to the "receive" tray (doPost). A note says DELETE but you made no tray, so the answer is "not allowed" (an error code, 405).

Words to know:
- **HTTP method**: the action word in a web request, like GET, POST, PUT or DELETE.
- **HttpServlet**: a ready-made servlet class that sorts requests by method for you.
- **doGet / doPost**: the methods you write to handle GET and POST requests.
- **Request and response objects**: the incoming note you read and the reply sheet you write on.
- **Status code**: a number in the reply saying how it went, such as 200 for OK or 405 for "method not allowed".


## GenericServlet → HttpServlet

`Servlet` is the interface. `GenericServlet` is a protocol-agnostic base that stores the
`ServletConfig` for you. `HttpServlet` extends it and implements `service()` as a **template
method**: it looks at `request.getMethod()` and calls `doGet`, `doPost`, `doPut`, `doDelete`,
`doHead`, `doOptions` or `doTrace`. You override the ones you support.

```java
public class BookServlet extends HttpServlet {
    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        resp.setContentType("text/html;charset=UTF-8");
        resp.getWriter().println("<h1>Books</h1>");
    }
    @Override
    protected void doPost(HttpServletRequest req, HttpServletResponse resp) throws IOException {
        String title = req.getParameter("title");
        resp.setStatus(HttpServletResponse.SC_CREATED);     // 201
    }
}
```

The default `doXxx` implementations in `HttpServlet` send **405 Method Not Allowed** (HTTP/1.1) —
and `doHead` by default calls `doGet` and discards the body. That is why a servlet with only `doGet`
answers `HEAD` correctly but rejects `POST`.

## Modelling the dispatch

```java run
import java.util.*;

class FakeRequest {
    final String method, path;
    final Map<String, String> params;
    FakeRequest(String method, String path, Map<String, String> params) {
        this.method = method; this.path = path; this.params = params;
    }
    String getParameter(String name) { return params.get(name); }
}

class FakeResponse {
    int status = 200;
    String contentType = "text/plain";
    final StringBuilder body = new StringBuilder();
    void sendError(int code, String msg) { status = code; body.setLength(0); body.append(msg); }
    public String toString() { return status + " " + contentType + " | " + body; }
}

abstract class HttpServlet {
    // template method: the container only ever calls service()
    void service(FakeRequest req, FakeResponse resp) {
        switch (req.method) {
            case "GET":  doGet(req, resp);  break;
            case "POST": doPost(req, resp); break;
            case "HEAD": doGet(req, resp); resp.body.setLength(0); break;   // HEAD = GET without body
            default:     resp.sendError(405, "Method " + req.method + " not allowed");
        }
    }
    void doGet(FakeRequest req, FakeResponse resp)  { resp.sendError(405, "GET not supported"); }
    void doPost(FakeRequest req, FakeResponse resp) { resp.sendError(405, "POST not supported"); }
}

class BookServlet extends HttpServlet {
    @Override void doGet(FakeRequest req, FakeResponse resp) {
        resp.contentType = "text/html";
        resp.body.append("<h1>Books</h1>");
    }
}

public class DispatchDemo {
    public static void main(String[] args) {
        HttpServlet s = new BookServlet();
        for (String m : List.of("GET", "HEAD", "POST", "DELETE")) {
            FakeResponse r = new FakeResponse();
            s.service(new FakeRequest(m, "/books", Map.of()), r);
            System.out.println(m + " -> " + r);
        }
    }
}
```

## The request and response objects

| `HttpServletRequest` | `HttpServletResponse` |
|---|---|
| `getMethod()`, `getRequestURI()`, `getContextPath()`, `getServletPath()`, `getPathInfo()`, `getQueryString()` | `setStatus(int)`, `sendError(int, msg)`, `sendRedirect(url)` |
| `getParameter(name)`, `getParameterValues(name)`, `getParameterMap()` | `setContentType(...)`, `setCharacterEncoding(...)`, `setHeader/addHeader` |
| `getHeader(name)`, `getHeaders(name)`, `getHeaderNames()`, `getCookies()` | `getWriter()` (text) **or** `getOutputStream()` (bytes) — never both |
| `getInputStream()` / `getReader()` for the body | `addCookie(Cookie)`, `encodeURL(...)` |
| `getSession()`, `getSession(false)`, `getAttribute/setAttribute` | `isCommitted()`, `flushBuffer()`, `setBufferSize()` |

Two classic traps:

* **`getWriter()` and `getOutputStream()` are mutually exclusive** — calling the second throws
  `IllegalStateException`. This matters when a servlet forwards to a JSP that already wrote output.
* **Once the response is committed** (buffer flushed, headers sent) you cannot change status,
  headers or redirect. `sendRedirect`/`sendError` after commit throw `IllegalStateException`.

## Exercise: a REST-ish servlet

Implement `doGet` and `doPost` so the main method prints the expected transcript. `doPost` should
read the `title` parameter, answer `201` with body `created <title>`, and a missing title should
be a `400` with body `title required` (use `sendError`).

```java exercise id=rest-servlet
import java.util.*;

class FakeRequest {
    final String method, path; final Map<String, String> params;
    FakeRequest(String method, String path, Map<String, String> params) { this.method = method; this.path = path; this.params = params; }
    String getParameter(String name) { return params.get(name); }
}
class FakeResponse {
    int status = 200; final StringBuilder body = new StringBuilder();
    void sendError(int code, String msg) { status = code; body.setLength(0); body.append(msg); }
    public String toString() { return status + " " + body; }
}
abstract class HttpServlet {
    void service(FakeRequest req, FakeResponse resp) {
        if (req.method.equals("GET")) doGet(req, resp);
        else if (req.method.equals("POST")) doPost(req, resp);
        else resp.sendError(405, "method not allowed");
    }
    void doGet(FakeRequest req, FakeResponse resp)  { resp.sendError(405, "GET not supported"); }
    void doPost(FakeRequest req, FakeResponse resp) { resp.sendError(405, "POST not supported"); }
}

class BookServlet extends HttpServlet {
    private final List<String> books = new ArrayList<>(List.of("Dune"));
    // TODO: doGet -> status 200, body = the list, e.g. "[Dune]"
    // TODO: doPost -> read "title"; null/blank => sendError(400, "title required");
    //       otherwise add it, status 201, body "created <title>"
}

public class Main {
    public static void main(String[] args) {
        HttpServlet s = new BookServlet();
        FakeRequest[] reqs = {
            new FakeRequest("GET", "/books", Map.of()),
            new FakeRequest("POST", "/books", Map.of("title", "Emma")),
            new FakeRequest("POST", "/books", Map.of()),
            new FakeRequest("GET", "/books", Map.of()),
            new FakeRequest("PUT", "/books", Map.of()),
        };
        for (FakeRequest r : reqs) {
            FakeResponse resp = new FakeResponse();
            s.service(r, resp);
            System.out.println(r.method + " " + resp);
        }
    }
}
```

```text expect id=rest-servlet
GET 200 [Dune]
POST 201 created Emma
POST 400 title required
GET 200 [Dune, Emma]
PUT 405 method not allowed
```

```java solution id=rest-servlet
import java.util.*;

class FakeRequest {
    final String method, path; final Map<String, String> params;
    FakeRequest(String method, String path, Map<String, String> params) { this.method = method; this.path = path; this.params = params; }
    String getParameter(String name) { return params.get(name); }
}
class FakeResponse {
    int status = 200; final StringBuilder body = new StringBuilder();
    void sendError(int code, String msg) { status = code; body.setLength(0); body.append(msg); }
    public String toString() { return status + " " + body; }
}
abstract class HttpServlet {
    void service(FakeRequest req, FakeResponse resp) {
        if (req.method.equals("GET")) doGet(req, resp);
        else if (req.method.equals("POST")) doPost(req, resp);
        else resp.sendError(405, "method not allowed");
    }
    void doGet(FakeRequest req, FakeResponse resp)  { resp.sendError(405, "GET not supported"); }
    void doPost(FakeRequest req, FakeResponse resp) { resp.sendError(405, "POST not supported"); }
}

class BookServlet extends HttpServlet {
    private final List<String> books = new ArrayList<>(List.of("Dune"));
    @Override void doGet(FakeRequest req, FakeResponse resp) {
        resp.status = 200;
        resp.body.append(books);
    }
    @Override void doPost(FakeRequest req, FakeResponse resp) {
        String title = req.getParameter("title");
        if (title == null || title.isBlank()) { resp.sendError(400, "title required"); return; }
        books.add(title);
        resp.status = 201;
        resp.body.append("created ").append(title);
    }
}

public class Main {
    public static void main(String[] args) {
        HttpServlet s = new BookServlet();
        FakeRequest[] reqs = {
            new FakeRequest("GET", "/books", Map.of()),
            new FakeRequest("POST", "/books", Map.of("title", "Emma")),
            new FakeRequest("POST", "/books", Map.of()),
            new FakeRequest("GET", "/books", Map.of()),
            new FakeRequest("PUT", "/books", Map.of()),
        };
        for (FakeRequest r : reqs) {
            FakeResponse resp = new FakeResponse();
            s.service(r, resp);
            System.out.println(r.method + " " + resp);
        }
    }
}
```

## Interview check

- **Should you override `service()` or `doGet()`?**
  > `doGet`/`doPost`. Overriding `service()` bypasses the method dispatch and the default `HEAD`, `OPTIONS` and `TRACE` handling. Override `service` only for a true catch-all (a front controller like Spring's `DispatcherServlet` does, via `FrameworkServlet.service`).
- **What does a servlet return for a POST if only `doGet` is implemented?**
  > `405 Method Not Allowed` (or `400` for HTTP/1.0 clients) from `HttpServlet`'s default `doPost`.
- **Difference between `getRequestURI()`, `getContextPath()`, `getServletPath()` and `getPathInfo()`?**
  > For `/shop/books/42` with context `/shop` and mapping `/books/*`: URI = `/shop/books/42`, context = `/shop`, servletPath = `/books`, pathInfo = `/42`. URI = context + servletPath + pathInfo.
- **Why can't you call both `getWriter()` and `getOutputStream()`?**
  > The response has one underlying byte stream; `getWriter` wraps it with a charset encoder. Mixing would corrupt the encoding, so the API throws `IllegalStateException` on the second call.
- **What does "the response is committed" mean?**
  > The status line and headers have been sent (the buffer filled or was flushed). After that, `setStatus`, `setHeader`, `sendRedirect` and `sendError` cannot take effect; `sendRedirect` throws `IllegalStateException`. Keep logic before output, or increase the buffer size.
