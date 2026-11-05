---
title: Testing servlets, filters and controllers
description: Unit-test servlets with hand-rolled fakes or Mockito, use Spring's MockHttpServletRequest and MockMvc, and know when to start a real embedded container.
minutes: 14
objectives:
  - Test a servlet's doGet/doPost without a container
  - Compare fakes, Mockito mocks, Spring mock objects and MockMvc
  - Decide what belongs in an embedded-container integration test
---

## Explain it like I'm 10

To check that a servlet works, you do not want to start a whole server every time. Instead, you give the servlet pretend requests and responses and look at what it wrote back. Spring offers ready-made pretend objects and a tool that runs your controllers as if real requests arrived. Only some tests need a real server running.

Think of a fire drill. You do not need a real fire to check that everyone knows the way out; a pretend alarm is enough most of the time. Now and then you do one big full drill with the whole school, but that is slow, so not every day.

Tiny example: a fake request has the parameter user = "kim". You call doPost, then check the fake response: status 302, redirect to /home, and the session holds "kim". Next, a request without login asks for /secret and should get 401 or a redirect to the login page.

Words to know:
- **Unit test**: a small, fast test of one piece of code on its own.
- **Fake**: a simple hand-written stand-in object, like a pretend request.
- **Mock / Mockito**: a stand-in made by a library that can record and check calls.
- **MockHttpServletRequest**: Spring's ready-made fake request.
- **MockMvc**: a Spring tool for testing controllers without a real server.
- **Testing pyramid**: many fast small tests, fewer bigger ones, very few full-system tests.


## The testing pyramid for servlet code

| Level | Tool | What it proves | Speed |
|---|---|---|---|
| Unit, fakes | hand-written `FakeRequest`/`FakeResponse` or Spring's `MockHttpServletRequest`/`MockHttpServletResponse` | servlet logic, status codes, headers, body | ms |
| Unit, mocks | Mockito `mock(HttpServletRequest.class)` + `when(...).thenReturn(...)` | interactions (`verify(resp).sendRedirect("/login")`) | ms |
| Slice | Spring `MockMvc` (`@WebMvcTest`) | mapping, binding, validation, filters, view name, JSON | ~1 s context |
| Integration | `@SpringBootTest(webEnvironment = RANDOM_PORT)` + `TestRestTemplate`/`WebTestClient`, or embedded Jetty/Tomcat | real HTTP, real container, JSP compilation, encoding | seconds |

Mockito with `HttpServletRequest` gets verbose fast (a dozen `when` calls and a `StringWriter` for
the body). Spring's mock objects are real, stateful fakes and usually read better, even for plain
servlets with no Spring in them.

```java
class LoginServletTest {
    @Test
    void wrongPasswordShows401() throws Exception {
        var req = new MockHttpServletRequest("POST", "/login");
        req.addParameter("user", "ann");
        req.addParameter("password", "nope");
        var resp = new MockHttpServletResponse();

        new LoginServlet(new FakeUserStore(Map.of("ann", "s3cret"))).service(req, resp);

        assertEquals(401, resp.getStatus());
        assertNull(req.getSession(false));                   // no session created on failure
    }

    @Test
    void redirectsWithMockito() throws Exception {
        HttpServletRequest req = mock(HttpServletRequest.class);
        HttpServletResponse resp = mock(HttpServletResponse.class);
        when(req.getSession(false)).thenReturn(null);
        new ProtectedServlet().doGet(req, resp);
        verify(resp).sendRedirect("/login");
    }
}

@WebMvcTest(BookPageController.class)
class BookPageControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean BookService books;                           // @MockBean before Spring Boot 3.4

    @Test
    void listsBooks() throws Exception {
        when(books.findAll()).thenReturn(List.of(new Book(1L, "Dune")));
        mvc.perform(get("/books"))
           .andExpect(status().isOk())
           .andExpect(view().name("books"))
           .andExpect(model().attribute("books", hasSize(1)));
    }
}
```

MockMvc does **not** render JSPs (it records the forwarded URL: `forwardedUrl("/WEB-INF/jsp/books.jsp")`).
To test the rendered HTML of a JSP you need a real container: a `RANDOM_PORT` Boot test or an
embedded Tomcat with Jasper on the test classpath.

> **Workbench.** `workbench/spring-lab` has `BookPageController` rendering `books.jsp`. Write a
> `@WebMvcTest` asserting `forwardedUrl`, then a `RANDOM_PORT` test asserting the HTML contains a
> book title, and compare their run times.

## Fakes in plain Java

```java run
import java.util.*;

class FakeRequest {
    final String method; final Map<String, String> params = new HashMap<>(); Map<String, Object> session;
    FakeRequest(String method) { this.method = method; }
    String getParameter(String n) { return params.get(n); }
    Map<String, Object> getSession(boolean create) { if (session == null && create) session = new HashMap<>(); return session; }
}

class FakeResponse {
    int status = 200; String redirect; final StringBuilder body = new StringBuilder();
    void sendRedirect(String l) { status = 302; redirect = l; }
    void sendError(int s) { status = s; }
}

class ProtectedServlet {
    void doGet(FakeRequest req, FakeResponse resp) {
        Map<String, Object> s = req.getSession(false);
        if (s == null || s.get("user") == null) { resp.sendRedirect("/login"); return; }
        resp.body.append("Welcome ").append(s.get("user"));
    }
}

public class ServletTest {
    static void check(String name, boolean ok) { System.out.println((ok ? "PASS " : "FAIL ") + name); }

    public static void main(String[] args) {
        FakeRequest anon = new FakeRequest("GET");
        FakeResponse r1 = new FakeResponse();
        new ProtectedServlet().doGet(anon, r1);
        check("anonymous is redirected to /login", r1.status == 302 && "/login".equals(r1.redirect));
        check("no session created for anonymous", anon.session == null);

        FakeRequest ann = new FakeRequest("GET");
        ann.getSession(true).put("user", "ann");
        FakeResponse r2 = new FakeResponse();
        new ProtectedServlet().doGet(ann, r2);
        check("logged-in user sees page", r2.status == 200 && r2.body.toString().equals("Welcome ann"));
    }
}
```

## Exercise: a login, logout and protected-page flow under test

Implement `LoginServlet.doPost` and `LogoutServlet.doPost` so the tests pass. Login with the right
password stores `user` in a **new** session (call `req.newSession()` to model `changeSessionId`) and
redirects to `/home`; a wrong password gives 401 and creates no session. Logout invalidates the
session (set it to `null`) and redirects to `/login`.

```java exercise id=login-flow-test
import java.util.*;

class Req {
    final Map<String, String> params = new HashMap<>(); Map<String, Object> session; int sessionGen;
    Map<String, Object> newSession() { session = new HashMap<>(); sessionGen++; return session; }
}
class Resp { int status = 200; String redirect; String body = ""; }

class LoginServlet {
    final Map<String, String> users = Map.of("ann", "s3cret");
    void doPost(Req req, Resp resp) {
        // TODO
    }
}
class LogoutServlet {
    void doPost(Req req, Resp resp) {
        // TODO
    }
}
class HomeServlet {
    void doGet(Req req, Resp resp) {
        if (req.session == null || req.session.get("user") == null) { resp.status = 302; resp.redirect = "/login"; return; }
        resp.body = "home of " + req.session.get("user");
    }
}

public class Main {
    static void check(String n, boolean ok) { System.out.println((ok ? "PASS " : "FAIL ") + n); }
    public static void main(String[] args) {
        Req bad = new Req(); bad.params.put("user", "ann"); bad.params.put("password", "x");
        Resp r = new Resp(); new LoginServlet().doPost(bad, r);
        check("wrong password -> 401", r.status == 401);
        check("wrong password -> no session", bad.session == null);

        Req good = new Req(); good.params.put("user", "ann"); good.params.put("password", "s3cret");
        r = new Resp(); new LoginServlet().doPost(good, r);
        check("login redirects to /home", r.status == 302 && "/home".equals(r.redirect));
        check("login rotates session", good.sessionGen == 1);

        r = new Resp(); new HomeServlet().doGet(good, r);
        check("home shows user", r.body.equals("home of ann"));

        r = new Resp(); new LogoutServlet().doPost(good, r);
        check("logout redirects to /login", r.status == 302 && "/login".equals(r.redirect));
        r = new Resp(); new HomeServlet().doGet(good, r);
        check("home after logout redirects", r.status == 302);
    }
}
```

```text expect id=login-flow-test
PASS wrong password -> 401
PASS wrong password -> no session
PASS login redirects to /home
PASS login rotates session
PASS home shows user
PASS logout redirects to /login
PASS home after logout redirects
```

```java solution id=login-flow-test
import java.util.*;

class Req {
    final Map<String, String> params = new HashMap<>(); Map<String, Object> session; int sessionGen;
    Map<String, Object> newSession() { session = new HashMap<>(); sessionGen++; return session; }
}
class Resp { int status = 200; String redirect; String body = ""; }

class LoginServlet {
    final Map<String, String> users = Map.of("ann", "s3cret");
    void doPost(Req req, Resp resp) {
        String u = req.params.get("user"), p = req.params.get("password");
        if (u == null || p == null || !p.equals(users.get(u))) { resp.status = 401; return; }
        req.newSession().put("user", u);
        resp.status = 302; resp.redirect = "/home";
    }
}
class LogoutServlet {
    void doPost(Req req, Resp resp) {
        req.session = null;
        resp.status = 302; resp.redirect = "/login";
    }
}
class HomeServlet {
    void doGet(Req req, Resp resp) {
        if (req.session == null || req.session.get("user") == null) { resp.status = 302; resp.redirect = "/login"; return; }
        resp.body = "home of " + req.session.get("user");
    }
}

public class Main {
    static void check(String n, boolean ok) { System.out.println((ok ? "PASS " : "FAIL ") + n); }
    public static void main(String[] args) {
        Req bad = new Req(); bad.params.put("user", "ann"); bad.params.put("password", "x");
        Resp r = new Resp(); new LoginServlet().doPost(bad, r);
        check("wrong password -> 401", r.status == 401);
        check("wrong password -> no session", bad.session == null);

        Req good = new Req(); good.params.put("user", "ann"); good.params.put("password", "s3cret");
        r = new Resp(); new LoginServlet().doPost(good, r);
        check("login redirects to /home", r.status == 302 && "/home".equals(r.redirect));
        check("login rotates session", good.sessionGen == 1);

        r = new Resp(); new HomeServlet().doGet(good, r);
        check("home shows user", r.body.equals("home of ann"));

        r = new Resp(); new LogoutServlet().doPost(good, r);
        check("logout redirects to /login", r.status == 302 && "/login".equals(r.redirect));
        r = new Resp(); new HomeServlet().doGet(good, r);
        check("home after logout redirects", r.status == 302);
    }
}
```

## Interview check

- **How do you unit-test a servlet?**
  > Call `doGet`/`doPost` (or `service`) directly with fake request/response objects, typically Spring's `MockHttpServletRequest`/`MockHttpServletResponse` or Mockito mocks, and assert on status, headers, redirect target, body and session state. Inject collaborators so they can be faked.
- **Mockito mocks or Spring's mock objects?**
  > Spring's are stateful fakes: parameters, attributes, sessions and the body writer just work, so tests read as scenarios. Mockito suits verifying a specific interaction, such as `verify(resp).sendRedirect(...)`, or when the code uses only one or two request methods.
- **What does MockMvc test, and what does it not?**
  > The Spring MVC pipeline without a socket: mapping, binding, validation, filters you add, exception handlers, JSON and the chosen view or forwarded URL. It does not render JSPs or exercise the real container (encoding, Jasper, connector).
- **When do you need an embedded container test?**
  > For JSP rendering, container-specific behaviour (session cookies, multipart limits, async timeouts, error pages), and end-to-end HTTP. Use `@SpringBootTest(webEnvironment = RANDOM_PORT)` or embedded Jetty/Tomcat, and keep them few.
- **How do you test a filter?**
  > Pass a `MockFilterChain` (or a lambda chain) and assert both that the chain was or was not invoked and what the filter did to the request or response; for ThreadLocal-based filters, also assert the value is cleared afterwards.
