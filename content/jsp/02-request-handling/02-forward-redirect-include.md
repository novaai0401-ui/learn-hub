---
title: Forward vs redirect vs include
description: RequestDispatcher.forward and include stay inside the container; sendRedirect goes back through the browser. When to use each, and the POST-redirect-GET pattern.
minutes: 12
objectives:
  - Contrast forward (server-side, same request) with redirect (client-side, new request)
  - Use include to compose a page from fragments
  - Apply POST-redirect-GET and explain what survives each transition
---

## Explain it like I'm 10

Sometimes the servlet that receives a request wants someone else to finish the job. There are three ways. Forward passes the request on inside the server. Include borrows another page's output and drops it into yours. Redirect tells the browser "go ask over there instead", so the browser makes a brand new request.

Picture a shop. Forward is the cashier quietly passing your question to a colleague in the back; you never notice. Include is the cashier reading you a line from the price list and then carrying on. Redirect is the cashier saying "please go to counter 5", and you walk there yourself and ask again.

Tiny example: after you submit an order (POST /order), the server redirects you to GET /order/7. If you then press refresh, you only reload the page showing order 7, instead of placing the order twice.

Words to know:
- **Forward**: hand the same request to another servlet or JSP inside the server; the address bar does not change.
- **Include**: insert another resource's output into the current response.
- **Redirect**: send the browser a reply telling it to request a different address.
- **RequestDispatcher**: the Java object that performs forward and include.
- **POST-redirect-GET**: after a form post, redirect to a normal page so refresh is safe.
- **Flash attribute**: a short message kept just long enough to survive one redirect.


## Three ways to hand off

```
forward:   browser ──► /servlet ──(same request/response)──► /WEB-INF/jsp/page.jsp ──► browser
include:   browser ──► /servlet ──► [header.jsp output] + own output + [footer.jsp] ──► browser
redirect:  browser ──► /servlet ──► 302 Location: /other ──► browser ──► GET /other ──► browser
```

| | `RequestDispatcher.forward` | `RequestDispatcher.include` | `response.sendRedirect` |
|---|---|---|---|
| Round trips | 1 | 1 | 2 |
| URL in browser | unchanged | unchanged | changes to target |
| Request attributes survive? | yes (same request) | yes | **no** — new request |
| Can target `/WEB-INF/…`? | yes | yes | no (browser cannot reach it) |
| Target may be another app? | no (same context; `ServletContext.getContext` is usually disabled) | no | yes, any URL |
| Response already written? | must be **uncommitted**; buffer is cleared | caller keeps control; target cannot set headers/status | must be uncommitted |
| Method of target | same as original | same | always GET |

`forward` is the MVC workhorse: a servlet (or Spring's `DispatcherServlet`) prepares model objects as
**request attributes** and forwards to a JSP under `/WEB-INF` so it can never be requested directly.

```java
req.setAttribute("books", service.findAll());
req.getRequestDispatcher("/WEB-INF/jsp/books.jsp").forward(req, resp);
```

Spring MVC does exactly this: `InternalResourceView` copies the `Model` into request attributes and
calls `forward`. A view name starting with `redirect:` becomes `sendRedirect`.

## Modelling all three

```java run
import java.util.*;

class FakeRequest {
    final Map<String, Object> attributes = new HashMap<>();
    String path;
    FakeRequest(String path) { this.path = path; }
}
class FakeResponse {
    int status = 200; String location; final StringBuilder body = new StringBuilder(); boolean committed;
    void sendRedirect(String url) {
        if (committed) throw new IllegalStateException("response already committed");
        status = 302; location = url; body.setLength(0);
    }
}

class Container {
    final Map<String, Servlet> servlets = new HashMap<>();
    interface Servlet { void service(FakeRequest req, FakeResponse resp, Container c); }

    void forward(String path, FakeRequest req, FakeResponse resp) {
        if (resp.committed) throw new IllegalStateException("cannot forward after commit");
        resp.body.setLength(0);                 // forward discards anything written so far
        req.path = path;
        servlets.get(path).service(req, resp, this);
    }
    void include(String path, FakeRequest req, FakeResponse resp) {
        servlets.get(path).service(req, resp, this);   // appends; caller keeps control
    }
    FakeResponse browserGet(String path) {
        FakeRequest req = new FakeRequest(path);
        FakeResponse resp = new FakeResponse();
        servlets.get(path).service(req, resp, this);
        resp.committed = true;
        if (resp.status == 302) {                        // the browser follows the Location header
            FakeResponse next = browserGet(resp.location);    // a brand-new request object
            System.out.println("  browser followed 302 -> " + resp.location
                + " (old request had " + req.attributes.keySet() + ", the new GET started empty)");
            return next;
        }
        return resp;
    }
}

public class DispatchDemo {
    public static void main(String[] args) {
        Container c = new Container();
        c.servlets.put("/header.jsp", (q, r, k) -> r.body.append("<header/>"));
        c.servlets.put("/WEB-INF/jsp/books.jsp", (q, r, k) -> {
            k.include("/header.jsp", q, r);
            r.body.append("<ul>").append(q.attributes.get("books")).append("</ul>");
        });
        c.servlets.put("/books", (q, r, k) -> {
            r.body.append("this text is discarded by forward");
            q.attributes.put("books", List.of("Dune", "Emma"));
            k.forward("/WEB-INF/jsp/books.jsp", q, r);
        });
        c.servlets.put("/books/create", (q, r, k) -> {
            q.attributes.put("flash", "created!");     // will NOT survive
            r.sendRedirect("/books");                  // POST-redirect-GET
        });

        System.out.println("GET /books:");
        System.out.println("  " + c.browserGet("/books").body);
        System.out.println("POST /books/create:");
        FakeResponse r = c.browserGet("/books/create");
        System.out.println("  " + r.status + " " + r.body);
    }
}
```

## POST-redirect-GET

After a successful POST, respond with `302`/`303` to a GET URL. Refreshing the result page now
re-issues a harmless GET instead of resubmitting the form. The price: request attributes die with
the first request, so a "Saved!" message must travel another way — a **flash attribute** stored in
the session and removed on the next request (Spring's `RedirectAttributes.addFlashAttribute`).

Related: `sendRedirect("/books")` with a leading slash is relative to the **server root**, not the
context path — a classic bug on apps deployed under `/shop`. Prefix with `request.getContextPath()`.

## Exercise: flash attributes across a redirect

Implement a `FlashScope` that stores a message in the (fake) session on the POST and removes it
when the next GET reads it, so the message shows exactly once.

```java exercise id=flash-scope
import java.util.*;

class Session { final Map<String, Object> attrs = new HashMap<>(); }

class FlashScope {
    static final String KEY = "flash";
    static void put(Session s, String msg) {
        // TODO: store msg in the session under KEY
    }
    static String consume(Session s) {
        // TODO: return the message and remove it; null if none
        return null;
    }
}

public class Main {
    static String get(Session s) {
        String flash = FlashScope.consume(s);
        return "<p>" + (flash == null ? "" : flash) + "</p><ul>books</ul>";
    }
    static String post(Session s) {
        FlashScope.put(s, "Saved!");
        return "302 -> /books";
    }
    public static void main(String[] args) {
        Session s = new Session();
        System.out.println(post(s));
        System.out.println(get(s));   // shows the message once
        System.out.println(get(s));   // refresh: gone
        System.out.println("session empty: " + s.attrs.isEmpty());
    }
}
```

```text expect id=flash-scope
302 -> /books
<p>Saved!</p><ul>books</ul>
<p></p><ul>books</ul>
session empty: true
```

```java solution id=flash-scope
import java.util.*;

class Session { final Map<String, Object> attrs = new HashMap<>(); }

class FlashScope {
    static final String KEY = "flash";
    static void put(Session s, String msg) { s.attrs.put(KEY, msg); }
    static String consume(Session s) { return (String) s.attrs.remove(KEY); }
}

public class Main {
    static String get(Session s) {
        String flash = FlashScope.consume(s);
        return "<p>" + (flash == null ? "" : flash) + "</p><ul>books</ul>";
    }
    static String post(Session s) {
        FlashScope.put(s, "Saved!");
        return "302 -> /books";
    }
    public static void main(String[] args) {
        Session s = new Session();
        System.out.println(post(s));
        System.out.println(get(s));
        System.out.println(get(s));
        System.out.println("session empty: " + s.attrs.isEmpty());
    }
}
```

## Interview check

- **Forward vs redirect — the one-line answer?**
  > Forward is a server-side hand-off inside the same request (one round trip, URL unchanged, attributes kept); redirect sends a 302 so the browser makes a new GET (two trips, URL changes, attributes lost, can leave the app).
- **Why put JSPs under `/WEB-INF`?**
  > The container never serves `/WEB-INF` directly, so users cannot bypass the controller and hit a JSP with no model. Forward and include can still reach it.
- **What happens if you write to the response and then forward?**
  > If the response is not committed, the buffer is cleared and the target's output replaces yours. If it is committed (flushed), `forward` throws `IllegalStateException`.
- **What does `include` *not* let the included resource do?**
  > Change status or headers (including cookies and content type) — the response may already be partially written. It can only add body content and request attributes.
- **Why POST-redirect-GET?**
  > To make the browser's refresh/back behaviour safe (no duplicate submission dialog), and to give the result page a bookmarkable GET URL. Combine with flash attributes for one-time messages.
