---
title: "Web-app memory leaks: ThreadLocals, drivers and classloader pinning"
description: Why redeploying a WAR can leak the entire old application, and how ThreadLocals, JDBC drivers, static references, stray threads and session bloat cause it.
minutes: 16
objectives:
  - Explain the per-webapp classloader and what "pinning" it means
  - Fix ThreadLocal leaks in filters with try/finally remove
  - List the cleanup a ServletContextListener must do on contextDestroyed
---

## One classloader per web app

Tomcat gives each web app its own `WebappClassLoader`. On undeploy, the container drops its
references and expects the loader, every class it loaded, and all their static fields to be
garbage collected. A **single** strong reference from outside the app to any object whose class
came from that loader keeps the whole graph alive: the loader pins every class, every class pins
its statics. Redeploy five times and you have six copies of your app in metaspace, then
`OutOfMemoryError: Metaspace`.

Typical external holders:

| Leak | Who holds the reference | Fix |
|---|---|---|
| `ThreadLocal` value set on a **pooled worker thread** | the container's thread, which outlives the app | `try { ... } finally { tl.remove(); }` |
| JDBC driver in `WEB-INF/lib` | `java.sql.DriverManager` (loaded by the system classloader) | `DriverManager.deregisterDriver` in `contextDestroyed`, or put the driver in Tomcat's `lib` |
| Threads you started (`Executors`, `Timer`) | the running thread's context classloader and `Runnable` | `shutdown()` executors in `contextDestroyed` |
| Static caches in shared libraries | a class in Tomcat's `lib` or the JDK holding your objects | do not register app objects in JVM-global registries, or unregister them |
| Shutdown hooks, MBeans, `java.beans.Introspector` caches, logging frameworks | JVM-global registries | unregister, `Introspector.flushCaches()`, `LogManager.shutdown()` |

Tomcat logs `The web application [app] appears to have started a thread named [...] but has failed
to stop it` and `created a ThreadLocal with key of type [...] ... but failed to remove it` exactly
for these. A heap dump (Eclipse MAT, "Path to GC roots" of the `WebappClassLoader` with
`state=DESTROYED`) proves which one.

**Session bloat** is the runtime cousin: large objects in `HttpSession` times thousands of users
times a 30-minute timeout. Keep sessions small (ids, not entity graphs), lower the timeout, and
watch `activeSessions` in JMX.

## The ThreadLocal leak in a filter

```java
public class TenantFilter implements Filter {
    static final ThreadLocal<Tenant> CURRENT = new ThreadLocal<>();

    public void doFilter(ServletRequest req, ServletResponse resp, FilterChain chain)
            throws IOException, ServletException {
        CURRENT.set(Tenant.from((HttpServletRequest) req));
        try {
            chain.doFilter(req, resp);
        } finally {
            CURRENT.remove();          // without this: the next request on this pooled thread sees the old tenant,
        }                              // and after redeploy the Tenant (and its classloader) is pinned
    }
}
```

The same `finally` belongs around `MDC.put` for correlation ids and any security-context holder.
Two bugs from one omission: a **data leak** between users and a **memory leak** across redeploys.

```java run
import java.util.*;

class PooledThread {                         // models a container worker: reused across requests
    final String name; final Map<String, Object> threadLocals = new HashMap<>();
    PooledThread(String name) { this.name = name; }
}

public class ThreadLocalLeakDemo {
    static void handle(PooledThread t, String user, boolean setTenant, boolean cleanup) {
        if (setTenant) t.threadLocals.put("tenant", "tenant-of-" + user);
        try {
            System.out.println(t.name + " serving " + user + ", sees tenant=" + t.threadLocals.get("tenant"));
        } finally {
            if (cleanup) t.threadLocals.remove("tenant");
        }
    }

    public static void main(String[] args) {
        PooledThread exec1 = new PooledThread("exec-1");
        System.out.println("-- without remove()");
        handle(exec1, "ann", true, false);
        handle(exec1, "anonymous", false, false);   // a path that skips set(): inherits ann's tenant
        exec1.threadLocals.clear();
        System.out.println("-- with finally remove()");
        handle(exec1, "ann", true, true);
        handle(exec1, "anonymous", false, true);
        System.out.println("after undeploy, exec-1 still holds: " + exec1.threadLocals);
    }
}
```

## Cleanup on contextDestroyed

```java
@WebListener
public class AppLifecycle implements ServletContextListener {
    private ScheduledExecutorService scheduler;

    public void contextInitialized(ServletContextEvent e) {
        scheduler = Executors.newSingleThreadScheduledExecutor();
        e.getServletContext().setAttribute("scheduler", scheduler);
    }

    public void contextDestroyed(ServletContextEvent e) {
        scheduler.shutdownNow();
        ClassLoader app = Thread.currentThread().getContextClassLoader();
        for (Driver d : Collections.list(DriverManager.getDrivers()))
            if (d.getClass().getClassLoader() == app) {
                try { DriverManager.deregisterDriver(d); } catch (SQLException ignored) {}
            }
        // MySQL Connector/J also needs AbandonedConnectionCleanupThread.checkedShutdown()
    }
}
```

Spring Boot fat JARs rarely redeploy in place (the JVM is replaced on each release), so classloader
leaks mostly bite traditional WAR deployments and dev-mode hot reload. ThreadLocal **data** leaks
bite everyone.

## Exercise: fix the leaking filter

`MdcFilter` puts a request id into the thread's context but never removes it, and when the servlet
throws, the next request on the same pooled thread logs the wrong id. Make it clean up in every case.

```java exercise id=threadlocal-filter
import java.util.*;

class Worker { final Map<String, String> mdc = new HashMap<>(); }

class MdcFilter {
    void doFilter(Worker w, String requestId, Runnable servlet) {
        if (requestId != null) w.mdc.put("rid", requestId);
        // TODO: run the servlet so that "rid" is always removed afterwards, even if it throws
        servlet.run();
    }
}

public class Main {
    public static void main(String[] args) {
        Worker exec1 = new Worker();
        MdcFilter f = new MdcFilter();
        Runnable ok = () -> System.out.println("log rid=" + exec1.mdc.get("rid"));
        Runnable boom = () -> { System.out.println("log rid=" + exec1.mdc.get("rid")); throw new IllegalStateException("db down"); };
        f.doFilter(exec1, "r-1", ok);
        try { f.doFilter(exec1, "r-2", boom); } catch (IllegalStateException e) { System.out.println("500 " + e.getMessage()); }
        f.doFilter(exec1, null, ok);           // health check with no id: must not see r-2
        System.out.println("left on thread: " + exec1.mdc);
    }
}
```

```text expect id=threadlocal-filter
log rid=r-1
log rid=r-2
500 db down
log rid=null
left on thread: {}
```

```java solution id=threadlocal-filter
import java.util.*;

class Worker { final Map<String, String> mdc = new HashMap<>(); }

class MdcFilter {
    void doFilter(Worker w, String requestId, Runnable servlet) {
        if (requestId != null) w.mdc.put("rid", requestId);
        try {
            servlet.run();
        } finally {
            w.mdc.remove("rid");
        }
    }
}

public class Main {
    public static void main(String[] args) {
        Worker exec1 = new Worker();
        MdcFilter f = new MdcFilter();
        Runnable ok = () -> System.out.println("log rid=" + exec1.mdc.get("rid"));
        Runnable boom = () -> { System.out.println("log rid=" + exec1.mdc.get("rid")); throw new IllegalStateException("db down"); };
        f.doFilter(exec1, "r-1", ok);
        try { f.doFilter(exec1, "r-2", boom); } catch (IllegalStateException e) { System.out.println("500 " + e.getMessage()); }
        f.doFilter(exec1, null, ok);
        System.out.println("left on thread: " + exec1.mdc);
    }
}
```

## Interview check

- **Why does a web app leak memory on redeploy?**
  > Each app has its own classloader. If anything outside the app (a pooled container thread's ThreadLocal, `DriverManager`, a non-stopped thread, a JVM-global cache) still references one object of an app class, the loader and every class and static it holds cannot be collected. Repeated redeploys exhaust metaspace.
- **How do ThreadLocals leak in servlets?**
  > Worker threads are pooled and outlive requests and apps. A value set and not removed survives into the next request (data leak) and pins the app's classloader after undeploy (memory leak). Always `remove()` in a `finally`.
- **How do you prevent the JDBC driver leak?**
  > Deregister drivers loaded by the app's classloader in `contextDestroyed`, stop driver cleanup threads, or put the driver jar in the container's shared `lib` and use a container-managed `DataSource`.
- **How do you find a classloader leak?**
  > Redeploy, force GC, take a heap dump, find `WebappClassLoader` instances in destroyed state and follow the shortest path to GC roots, excluding weak references. Tomcat's manager "Find leaks" button and its warnings in the log point at threads and ThreadLocals.
- **What is session bloat and how do you control it?**
  > Memory used by sessions grows with users times attribute size times timeout. Store small identifiers, cap the timeout, invalidate on logout, avoid caching query results in the session, and externalize sessions if they must be large.
