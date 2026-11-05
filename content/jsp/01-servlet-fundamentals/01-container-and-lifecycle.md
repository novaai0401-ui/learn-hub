---
title: The servlet container and the lifecycle
description: What Tomcat does for you, and the exact order of init, service and destroy calls on a servlet instance.
minutes: 12
objectives:
  - Describe what a servlet container (Tomcat, Jetty, Undertow) provides
  - State the init → service → destroy lifecycle and when each is called
  - Explain why there is one servlet instance but many request threads
---

## Explain it like I'm 10

A website has to answer people's requests, like "show me the book list". Writing all the plumbing for that (listening for visitors, reading their messages, juggling many at once) is hard, so Java splits the job. A big ready-made program called a container does the plumbing, and you write a small class, a servlet, that only decides what to answer.

Think of a restaurant. The restaurant building (the container) opens the doors, seats guests and hands orders to the kitchen. You are the cook (the servlet). You set up your station once in the morning, cook every order that arrives, and clean up once at closing time.

Tiny example: the restaurant opens, the cook sets up once, three guests order soup, so the cook cooks three times, and at night cleans up once. Setup 1, cooking 3, cleanup 1.

Where the picture stops working: there is only one cook, but many waiters (threads) can make that same cook work on several orders at the same moment.

Words to know:
- **Servlet**: a Java class that receives a web request and writes back an answer.
- **Container**: the program (such as Tomcat) that runs servlets and handles all the networking.
- **Lifecycle**: the fixed order of steps: init once, service for each request, destroy once.
- **Thread**: one worker inside the program that can run code at the same time as other workers.


## What a container is

A **servlet** is a Java class that handles HTTP requests. It does not open sockets, parse HTTP or
manage threads — the **servlet container** (Tomcat, Jetty, Undertow, WildFly's Undertow, WebLogic…)
does all of that and calls your code at the right moment. The contract between the two is the
**Servlet API** (`javax.servlet.*` up to Java EE 8, `jakarta.servlet.*` from Jakarta EE 9 / Spring 6 /
Spring Boot 3).

The container:

1. Listens on a port, parses the HTTP request into an `HttpServletRequest`.
2. Picks a servlet by URL mapping (`/books/*`, `*.do`, `/` …).
3. Creates **one instance** of the servlet class (lazily on first request, or at startup if
   `load-on-startup` is set) and calls `init(ServletConfig)` **once**.
4. For **every request**, takes a thread from its pool and calls `service(req, resp)`.
5. On shutdown or undeploy, calls `destroy()` **once**, then drops the instance.

## The lifecycle in plain Java

The browser cannot run Tomcat, so we model it: a `FakeContainer` that owns one servlet instance and
drives the three lifecycle methods. Watch the counters — `init` and `destroy` run once, `service`
once per request.

```java run
import java.util.*;

interface Servlet {
    void init(Map<String, String> config);
    void service(String method, String path, StringBuilder out);
    void destroy();
}

class HelloServlet implements Servlet {
    private String greeting;          // set once in init, read by every request

    public void init(Map<String, String> config) {
        greeting = config.getOrDefault("greeting", "Hello");
        System.out.println("init() called, greeting=" + greeting);
    }
    public void service(String method, String path, StringBuilder out) {
        out.append(greeting).append(" from ").append(path).append(" via ").append(method);
    }
    public void destroy() {
        System.out.println("destroy() called");
    }
}

class FakeContainer {
    private Servlet servlet;                 // exactly one instance per mapping
    private final Map<String, String> initParams;
    FakeContainer(Map<String, String> initParams) { this.initParams = initParams; }

    void handle(String method, String path) {
        if (servlet == null) {               // lazy instantiation: first request pays for init
            servlet = new HelloServlet();
            servlet.init(initParams);
        }
        StringBuilder response = new StringBuilder();
        servlet.service(method, path, response);
        System.out.println("200 OK: " + response);
    }
    void shutdown() { if (servlet != null) servlet.destroy(); }
}

public class LifecycleDemo {
    public static void main(String[] args) {
        FakeContainer tomcat = new FakeContainer(Map.of("greeting", "Hi"));
        tomcat.handle("GET", "/hello");
        tomcat.handle("GET", "/hello?x=1");
        tomcat.handle("POST", "/hello");
        tomcat.shutdown();
    }
}
```

Three requests, one `init`, one `destroy`. In a real container the three `service` calls would
usually run on **different pool threads, possibly at the same time** — that is the root of the
thread-safety rules covered later in this module.

## What each method is for

| Method | Called | Typical use |
|---|---|---|
| `init(ServletConfig)` | once, after construction, before first request | read init-params, open a connection pool, load a template cache |
| `service(req, resp)` | once per request, concurrently | `HttpServlet` dispatches to `doGet`/`doPost`… |
| `destroy()` | once, before the instance is discarded | close pools, stop threads, flush caches |

Do **not** do request-scoped work in `init` and do **not** keep per-request state in fields.
Also: the constructor runs before the container has given you a `ServletConfig`, so put setup in
`init`, not in the constructor.

> **Workbench.** Spring Boot embeds Tomcat. Run `mvn spring-boot:run` in `workbench/spring-lab` and
> watch the log: `Tomcat initialized with port 8080`, then `Initializing Servlet 'dispatcherServlet'`
> appears on the **first request** (lazy init), not at startup. That log line *is* `init()`.

## Exercise: load-on-startup and a request counter

Make the container support **eager** initialization (`load-on-startup`) and let the servlet count
requests. The counter is deliberately a plain `int` here; the thread-safety lesson will revisit it.

```java exercise id=lifecycle-counter
import java.util.*;

interface Servlet {
    void init(Map<String, String> config);
    void service(String method, String path, StringBuilder out);
    void destroy();
}

class CountingServlet implements Servlet {
    private int requests;
    public void init(Map<String, String> config) {
        System.out.println("init");
    }
    public void service(String method, String path, StringBuilder out) {
        // TODO: increment requests and append "request #<n> " + path to out
    }
    public void destroy() {
        System.out.println("destroy after " + requests + " requests");
    }
}

class FakeContainer {
    private Servlet servlet;
    private final boolean loadOnStartup;
    FakeContainer(boolean loadOnStartup) {
        this.loadOnStartup = loadOnStartup;
        // TODO: if loadOnStartup, create and init the servlet right here
    }
    void handle(String method, String path) {
        if (servlet == null) { servlet = new CountingServlet(); servlet.init(Map.of()); }
        StringBuilder out = new StringBuilder();
        servlet.service(method, path, out);
        System.out.println(out);
    }
    void shutdown() { if (servlet != null) servlet.destroy(); }
}

public class Main {
    public static void main(String[] args) {
        System.out.println("-- deploying");
        FakeContainer c = new FakeContainer(true);
        System.out.println("-- deployed, no request yet");
        c.handle("GET", "/a");
        c.handle("GET", "/b");
        c.shutdown();
    }
}
```

```text expect id=lifecycle-counter
-- deploying
init
-- deployed, no request yet
request #1 /a
request #2 /b
destroy after 2 requests
```

```java solution id=lifecycle-counter
import java.util.*;

interface Servlet {
    void init(Map<String, String> config);
    void service(String method, String path, StringBuilder out);
    void destroy();
}

class CountingServlet implements Servlet {
    private int requests;
    public void init(Map<String, String> config) {
        System.out.println("init");
    }
    public void service(String method, String path, StringBuilder out) {
        requests++;
        out.append("request #").append(requests).append(" ").append(path);
    }
    public void destroy() {
        System.out.println("destroy after " + requests + " requests");
    }
}

class FakeContainer {
    private Servlet servlet;
    private final boolean loadOnStartup;
    FakeContainer(boolean loadOnStartup) {
        this.loadOnStartup = loadOnStartup;
        if (loadOnStartup) { servlet = new CountingServlet(); servlet.init(Map.of()); }
    }
    void handle(String method, String path) {
        if (servlet == null) { servlet = new CountingServlet(); servlet.init(Map.of()); }
        StringBuilder out = new StringBuilder();
        servlet.service(method, path, out);
        System.out.println(out);
    }
    void shutdown() { if (servlet != null) servlet.destroy(); }
}

public class Main {
    public static void main(String[] args) {
        System.out.println("-- deploying");
        FakeContainer c = new FakeContainer(true);
        System.out.println("-- deployed, no request yet");
        c.handle("GET", "/a");
        c.handle("GET", "/b");
        c.shutdown();
    }
}
```

## Servlet vs CGI

| | CGI | Servlet |
|---|---|---|
| Per request | the web server **forks a new OS process** and runs the script | the container calls `service()` on an **already-loaded instance** on a pooled thread |
| Startup cost | process creation, interpreter start, re-reading config every time | paid once in `init()` |
| State across requests | none in memory (files or a DB only) | instance, context and session state, connection pools |
| Portability | any language, server-specific setup | Java, portable across containers via the spec |
| Risk | a crash kills one process | shared memory, so thread-safety matters |

The thread-per-request model is the trade: much cheaper and able to share pools and caches, at the
price of concurrency bugs in shared fields (see the thread-safety and threading-model lessons).

## Interview check

- **How many instances of a servlet does the container create?**
  > One per declared mapping (per `<servlet>` entry / `@WebServlet`), shared by all requests. The deprecated `SingleThreadModel` was the only exception. Two `<servlet>` entries for the same class give two instances.
- **When is `init()` called?**
  > After the container instantiates the servlet and before the first `service()` call: lazily on the first request, or at deployment when `load-on-startup` is a non-negative integer (lower values start first).
- **Is `destroy()` guaranteed to run?**
  > On a graceful shutdown or undeploy, yes — the container waits for in-flight `service()` calls to finish (up to a timeout) and then calls it once. On `kill -9` or a JVM crash, no. Treat it as best-effort cleanup.
- **Why not put initialization in the servlet's constructor?**
  > The constructor runs before `ServletConfig`/`ServletContext` are injected, so init-params and the context are unavailable. The container also expects a public no-arg constructor. `init()` is the designed hook.
- **What is the difference between `javax.servlet` and `jakarta.servlet`?**
  > Same API, renamed when Java EE moved to the Eclipse Foundation as Jakarta EE 9 (2020). Tomcat 10+, Spring 6 and Spring Boot 3 require `jakarta.*`; a library compiled against `javax.*` will not load in them without a bytecode-transforming migration tool.
