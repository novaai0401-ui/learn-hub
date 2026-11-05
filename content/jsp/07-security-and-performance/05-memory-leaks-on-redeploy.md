---
title: "Web-app memory leaks: ThreadLocals, drivers and classloader pinning"
description: Why redeploying a WAR can leak the entire old application, and how ThreadLocals, JDBC drivers, static references, stray threads and session bloat cause it.
minutes: 16
objectives:
  - Explain the per-webapp classloader and what "pinning" it means
  - Fix ThreadLocal leaks in filters with try/finally remove
  - List the cleanup a ServletContextListener must do on contextDestroyed
---

## Explain it like I'm 10

In a Java server, each web app is loaded by its own class loader, a sort of owner for all its code. When you redeploy, the old app should be thrown away completely. But if anything still points at even one old object, like a value left in a thread, a database driver or a running background thread, the whole old app stays stuck in memory. Redeploy a few times and memory runs out.

Think of moving out of a flat. You must hand back every key. If one key is still hanging on a neighbour's hook, the landlord cannot re-let the flat, and all your old furniture has to stay inside it.

Tiny example: version 1 of the app uses 50 MB. A filter leaves a value in a server thread and never removes it. After redeploying twice, the old versions 1 and 2 are still stuck in memory next to the running version 3: 150 MB instead of 50.

Words to know:
- **Class loader**: the part of Java that loads an app's classes; each web app has its own.
- **Redeploy**: replacing a running web app with a new version without restarting the server.
- **ThreadLocal**: a value stored per thread; pooled threads live on, so it must be removed.
- **JDBC driver**: the library that talks to a database; it must be deregistered at shutdown.
- **contextDestroyed**: the listener method called when the app stops, the right place for cleanup.
- **Memory leak**: memory that should be freed but stays held.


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

## Exercise: a connection pool owned by a ServletContextListener

The classic way to give every servlet a `DataSource` without Spring: a `ServletContextListener`
creates the pool in `contextInitialized`, stores it as a context attribute, and closes it in
`contextDestroyed`. The container guarantees the order. Listeners are initialised in declaration
order **before** filters and load-on-startup servlets. At undeploy, servlets and filters are
destroyed **first**, then `contextDestroyed` runs in **reverse** declaration order. So the pool
exists for every `init()` and outlives every `destroy()`.

1. Implement `PoolListener`: create a `Pool(2)`, store it as `pool` and print
   `PoolListener: pool of 2 stored as 'pool'`; on destroy, remove the attribute and `close()` the pool.
2. `BookServlet.service` leaks a connection whenever the query fails. After two failures the pool is
   exhausted and the healthy request after them dies. Return the connection in every case.

```java exercise id=pool-listener
import java.util.*;

class ServletContext { final Map<String, Object> attrs = new HashMap<>(); }

/** A tiny fixed-size connection pool. */
class Pool {
    private final Deque<String> idle = new ArrayDeque<>(); private boolean closed;
    Pool(int size) { for (int i = 1; i <= size; i++) idle.add("conn-" + i); }
    String borrow() {
        if (closed) throw new IllegalStateException("pool closed");
        if (idle.isEmpty()) throw new IllegalStateException("pool exhausted");
        return idle.poll();
    }
    void giveBack(String c) { idle.push(c); }
    void close() { closed = true; System.out.println("pool closed, " + idle.size() + " idle connections released"); }
}

interface ServletContextListener {
    void contextInitialized(ServletContext ctx);
    void contextDestroyed(ServletContext ctx);
}

class PoolListener implements ServletContextListener {
    public void contextInitialized(ServletContext ctx) {
        // TODO: create Pool(2), store it as "pool", print the message
    }
    public void contextDestroyed(ServletContext ctx) {
        // TODO: remove "pool" and close it
    }
}

class AuditListener implements ServletContextListener {
    public void contextInitialized(ServletContext ctx) { System.out.println("AuditListener: started"); }
    public void contextDestroyed(ServletContext ctx)   { System.out.println("AuditListener: stopped"); }
}

class BookServlet {
    private Pool pool;
    void init(ServletContext ctx) { pool = (Pool) ctx.attrs.get("pool"); System.out.println("BookServlet.init: got pool " + (pool != null)); }
    String service(boolean fails) {
        String c;
        try { c = pool.borrow(); } catch (IllegalStateException e) { return "503 " + e.getMessage(); }
        try {
            if (fails) throw new RuntimeException("SQL error");
            pool.giveBack(c);                      // TODO: only the happy path returns the connection
            return "200 via " + c;
        } catch (RuntimeException e) {
            return "500 " + e.getMessage() + " (" + c + ")";
        }
    }
    void destroy() { System.out.println("BookServlet.destroy"); }
}

public class Main {
    public static void main(String[] args) {
        ServletContext ctx = new ServletContext();
        List<ServletContextListener> listeners = List.of(new AuditListener(), new PoolListener());  // web.xml order
        BookServlet servlet = new BookServlet();

        System.out.println("-- deploy");
        for (ServletContextListener l : listeners) l.contextInitialized(ctx);   // listeners first, in order
        servlet.init(ctx);                                                   // then load-on-startup servlets

        System.out.println("-- requests");
        for (boolean fails : new boolean[] {false, true, true, false, false}) System.out.println(servlet.service(fails));

        System.out.println("-- undeploy");
        servlet.destroy();                                                   // servlets and filters first
        List<ServletContextListener> reversed = new ArrayList<>(listeners);
        Collections.reverse(reversed);
        for (ServletContextListener l : reversed) l.contextDestroyed(ctx);   // then listeners, reverse order
    }
}
```

```text expect id=pool-listener
-- deploy
AuditListener: started
PoolListener: pool of 2 stored as 'pool'
BookServlet.init: got pool true
-- requests
200 via conn-1
500 SQL error (conn-1)
500 SQL error (conn-1)
200 via conn-1
200 via conn-1
-- undeploy
BookServlet.destroy
pool closed, 2 idle connections released
AuditListener: stopped
```

```java solution id=pool-listener
import java.util.*;

class ServletContext { final Map<String, Object> attrs = new HashMap<>(); }

/** A tiny fixed-size connection pool. */
class Pool {
    private final Deque<String> idle = new ArrayDeque<>(); private boolean closed;
    Pool(int size) { for (int i = 1; i <= size; i++) idle.add("conn-" + i); }
    String borrow() {
        if (closed) throw new IllegalStateException("pool closed");
        if (idle.isEmpty()) throw new IllegalStateException("pool exhausted");
        return idle.poll();
    }
    void giveBack(String c) { idle.push(c); }
    void close() { closed = true; System.out.println("pool closed, " + idle.size() + " idle connections released"); }
}

interface ServletContextListener {
    void contextInitialized(ServletContext ctx);
    void contextDestroyed(ServletContext ctx);
}

class PoolListener implements ServletContextListener {
    public void contextInitialized(ServletContext ctx) {
        ctx.attrs.put("pool", new Pool(2));
        System.out.println("PoolListener: pool of 2 stored as 'pool'");
    }
    public void contextDestroyed(ServletContext ctx) {
        ((Pool) ctx.attrs.remove("pool")).close();
    }
}

class AuditListener implements ServletContextListener {
    public void contextInitialized(ServletContext ctx) { System.out.println("AuditListener: started"); }
    public void contextDestroyed(ServletContext ctx)   { System.out.println("AuditListener: stopped"); }
}

class BookServlet {
    private Pool pool;
    void init(ServletContext ctx) { pool = (Pool) ctx.attrs.get("pool"); System.out.println("BookServlet.init: got pool " + (pool != null)); }
    String service(boolean fails) {
        String c = pool.borrow();
        try {
            if (fails) throw new RuntimeException("SQL error");
            return "200 via " + c;
        } catch (RuntimeException e) {
            return "500 " + e.getMessage() + " (" + c + ")";
        } finally {
            pool.giveBack(c);                      // without finally, a failing request leaks the connection
        }
    }
    void destroy() { System.out.println("BookServlet.destroy"); }
}

public class Main {
    public static void main(String[] args) {
        ServletContext ctx = new ServletContext();
        List<ServletContextListener> listeners = List.of(new AuditListener(), new PoolListener());  // web.xml order
        BookServlet servlet = new BookServlet();

        System.out.println("-- deploy");
        for (ServletContextListener l : listeners) l.contextInitialized(ctx);   // listeners first, in order
        servlet.init(ctx);                                                   // then load-on-startup servlets

        System.out.println("-- requests");
        for (boolean fails : new boolean[] {false, true, true, false, false}) System.out.println(servlet.service(fails));

        System.out.println("-- undeploy");
        servlet.destroy();                                                   // servlets and filters first
        List<ServletContextListener> reversed = new ArrayList<>(listeners);
        Collections.reverse(reversed);
        for (ServletContextListener l : reversed) l.contextDestroyed(ctx);   // then listeners, reverse order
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
