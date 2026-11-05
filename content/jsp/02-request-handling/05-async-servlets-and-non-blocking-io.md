---
title: "Async servlets: AsyncContext, timeouts and non-blocking I/O"
description: Servlet 3.0 lets a request outlive its container thread with startAsync; Servlet 3.1 adds ReadListener/WriteListener for non-blocking bodies.
minutes: 18
objectives:
  - Explain why startAsync frees the container thread and what still holds the connection
  - Use AsyncContext.start, complete, dispatch, setTimeout and AsyncListener correctly
  - Describe Servlet 3.1 non-blocking I/O and when it matters
---

## Explain it like I'm 10

A server has a limited team of worker threads. If a request has to wait a long time, maybe for a slow service, a worker stands around doing nothing while others queue up. Async servlets let the worker hand the request off and go help someone else, and the answer is sent later when it is ready.

Think of a pizza shop with three counter staff. If each one stood at the oven watching a pizza for ten minutes, the queue would grow out the door. Instead they give you a buzzer, go back to the counter, and when the pizza is done the buzzer goes off and you get it.

Tiny example: 3 workers, 30 customers, each pizza takes 10 minutes. Waiting at the oven, only 3 are served per 10 minutes. With buzzers, workers just take orders, and the oven decides how fast pizzas come out. A buzzer that never rings needs a time limit, so after, say, 5 seconds you get a polite "sorry, timed out".

Words to know:
- **Async servlet**: a servlet that lets its request continue after the original thread is freed.
- **startAsync / AsyncContext**: the call that starts this, and the handle you use to finish later.
- **complete**: the call that says "the answer is finished"; it must happen exactly once.
- **Timeout**: the longest time an async request may wait before the container ends it.
- **Non-blocking I/O**: reading and writing data only when it is ready, using ReadListener and WriteListener, instead of waiting.


## The problem async solves

In the classic model a container thread is pinned for the whole request. A servlet that waits 2 s
for a slow downstream service holds one of Tomcat's 200 worker threads for 2 s doing nothing. With
200 such requests in flight the pool is exhausted and **fast** requests queue behind them.

`request.startAsync()` decouples the **request** from the **thread**: `service()` returns, the
worker goes back to the pool, but the response stays open. Some other thread (your executor, a
message callback, a timer) later writes the response and calls `complete()`.

```java
@WebServlet(urlPatterns = "/report", asyncSupported = true)   // every filter in the chain must also be asyncSupported
public class ReportServlet extends HttpServlet {
    private ExecutorService workers;

    @Override public void init() { workers = Executors.newFixedThreadPool(16); }
    @Override public void destroy() { workers.shutdown(); }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) {
        AsyncContext ctx = req.startAsync();
        ctx.setTimeout(5_000);                          // ms; 0 = never (default is container-specific, Tomcat 30 s)
        ctx.addListener(new AsyncListener() {
            public void onTimeout(AsyncEvent e) throws IOException {
                ((HttpServletResponse) e.getAsyncContext().getResponse()).sendError(503);
                e.getAsyncContext().complete();
            }
            public void onComplete(AsyncEvent e) { /* metrics */ }
            public void onError(AsyncEvent e)    { /* client went away, I/O error */ }
            public void onStartAsync(AsyncEvent e) {}
        });
        workers.submit(() -> {
            try {
                String body = slowReportService.build(req.getParameter("id"));
                ctx.getResponse().getWriter().write(body);
            } catch (Exception ex) {
                ((HttpServletResponse) ctx.getResponse()).setStatus(500);
            } finally {
                ctx.complete();                        // MUST happen exactly once, or the request hangs until timeout
            }
        });
        // returning here frees the container thread
    }
}
```

Key rules:

| API | Meaning |
|---|---|
| `asyncSupported = true` | required on the servlet **and every filter** it passes through, else `IllegalStateException` |
| `startAsync()` | puts the request in async mode; the response is not committed when `service()` returns |
| `ctx.start(Runnable)` | runs on a **container** thread; often just moves the blocking to another pool thread, so prefer your own executor |
| `ctx.complete()` | ends the response; call once |
| `ctx.dispatch("/view.jsp")` | hands back to the container to render a view on a container thread (filters run with `DispatcherType.ASYNC`) |
| `setTimeout` + `onTimeout` | if neither complete nor dispatch happens in time, listeners get `onTimeout`; if none of them completes, the container sends a 500 |

Async does **not** make one request faster. It raises **concurrency per thread**: the connection
stays open, but no thread is blocked while waiting. It only helps if the wait is itself non-blocking
(a callback, a future from a non-blocking client) or happens on a smaller, dedicated pool that you
can size and protect separately.

## Modelling the hand-off

The cell below uses a fake single-threaded executor and a virtual clock, so the order is fixed.
Watch the container thread go back to the pool before the work is done.

```java run
import java.util.*;

class FakeExecutor {                            // runs tasks only when told: deterministic
    final Deque<Runnable> queue = new ArrayDeque<>();
    void submit(Runnable r) { queue.add(r); }
    void runAll() { while (!queue.isEmpty()) queue.poll().run(); }
}

class AsyncContext {
    final String id; long deadline; boolean done; final List<String> log;
    AsyncContext(String id, long now, long timeout, List<String> log) { this.id = id; this.deadline = now + timeout; this.log = log; }
    void complete(String body) {
        if (done) { log.add(id + ": complete() ignored, already finished"); return; }
        done = true; log.add(id + ": 200 " + body);
    }
    void checkTimeout(long now) {
        if (!done && now >= deadline) { done = true; log.add(id + ": onTimeout -> 503"); }
    }
}

class Container {
    int freeThreads = 1; long now = 0;
    final List<String> log = new ArrayList<>();
    final List<AsyncContext> open = new ArrayList<>();

    void service(String id, FakeExecutor workers, long workMillis) {
        freeThreads--; log.add(id + ": container thread taken (free=" + freeThreads + ")");
        AsyncContext ctx = new AsyncContext(id, now, 1000, log);       // startAsync + setTimeout(1000)
        open.add(ctx);
        workers.submit(() -> { now += workMillis; ctx.checkTimeout(now); ctx.complete("report " + id); });
        freeThreads++; log.add(id + ": service() returned, thread back (free=" + freeThreads + ")");
    }
}

public class AsyncDemo {
    public static void main(String[] args) {
        Container c = new Container();
        FakeExecutor workers = new FakeExecutor();
        c.service("r1", workers, 300);
        c.service("r2", workers, 900);    // 300 + 900 = 1200 > r2's deadline of 1000
        c.log.add("both accepted with ONE container thread");
        workers.runAll();
        c.log.forEach(System.out::println);
    }
}
```

`r2` times out, and its late `complete()` is ignored. In a real container a late write after timeout
throws `IllegalStateException`, which is why the `finally { ctx.complete(); }` pattern must check a
flag or catch it.

## Servlet 3.1 non-blocking I/O

Async alone still reads the request body with a **blocking** `InputStream`. A slow uploader on a
3G link keeps a thread blocked in `read()`. Servlet 3.1 added listener-driven I/O:

```java
AsyncContext ctx = req.startAsync();
ServletInputStream in = req.getInputStream();
in.setReadListener(new ReadListener() {
    byte[] buf = new byte[8192];
    public void onDataAvailable() throws IOException {
        while (in.isReady() && !in.isFinished()) {    // read only what is available without blocking
            int n = in.read(buf);
            if (n > 0) sink.write(buf, 0, n);
        }
    }                                                  // returning means "call me again when more arrives"
    public void onAllDataRead() { ctx.complete(); }
    public void onError(Throwable t) { ctx.complete(); }
});
```

`WriteListener.onWritePossible()` mirrors it for output: write while `out.isReady()`, then return.
In practice almost nobody hand-writes these; Spring WebFlux on a servlet container uses them under
the hood, and Spring MVC's `DeferredResult`, `Callable` and `CompletableFuture` return types are
built on `startAsync`.

> **Workbench.** In `workbench/spring-lab`, a controller method returning `Callable<String>` or
> `DeferredResult<String>` is served through `startAsync`. Set `spring.mvc.async.request-timeout=2000`
> and add a `Thread.sleep(3000)` to see the timeout path return 503.

## Exercise: an async servlet with a timeout and a single complete

Implement `AsyncCtx.complete` and `AsyncCtx.timeout` so that the response is finished **exactly once**,
whichever comes first, and the late path is reported as ignored.

```java exercise id=async-complete-once
import java.util.*;

class AsyncCtx {
    final String id; final List<String> out;
    boolean finished;
    AsyncCtx(String id, List<String> out) { this.id = id; this.out = out; }
    void complete(String body) {
        // TODO: if already finished, add id + ": late complete ignored"; otherwise mark finished and add id + ": 200 " + body
    }
    void timeout() {
        // TODO: if already finished, do nothing; otherwise mark finished and add id + ": 503 timeout"
    }
}

public class Main {
    public static void main(String[] args) {
        List<String> out = new ArrayList<>();
        AsyncCtx fast = new AsyncCtx("fast", out), slow = new AsyncCtx("slow", out);
        // virtual timeline: fast work ends at t=200, timeout timer fires at t=1000 for both, slow work ends at t=1500
        fast.complete("ok");
        fast.timeout();
        slow.timeout();
        slow.complete("ok");
        out.forEach(System.out::println);
    }
}
```

```text expect id=async-complete-once
fast: 200 ok
slow: 503 timeout
slow: late complete ignored
```

```java solution id=async-complete-once
import java.util.*;

class AsyncCtx {
    final String id; final List<String> out;
    boolean finished;
    AsyncCtx(String id, List<String> out) { this.id = id; this.out = out; }
    void complete(String body) {
        if (finished) { out.add(id + ": late complete ignored"); return; }
        finished = true; out.add(id + ": 200 " + body);
    }
    void timeout() {
        if (finished) return;
        finished = true; out.add(id + ": 503 timeout");
    }
}

public class Main {
    public static void main(String[] args) {
        List<String> out = new ArrayList<>();
        AsyncCtx fast = new AsyncCtx("fast", out), slow = new AsyncCtx("slow", out);
        fast.complete("ok");
        fast.timeout();
        slow.timeout();
        slow.complete("ok");
        out.forEach(System.out::println);
    }
}
```

## Interview check

- **How do you implement an asynchronous servlet?**
  > Mark the servlet and its filters `asyncSupported = true`, call `req.startAsync()`, set a timeout and an `AsyncListener`, hand the work to an executor, and have that task write the response and call `ctx.complete()` (or `ctx.dispatch(path)`) in a `finally`. `service()` returns immediately and the container thread is reused.
- **Does an async servlet make the request faster?**
  > No. Latency is unchanged; the gain is that a waiting request no longer holds a container thread, so the server sustains far more concurrent slow requests. If your executor just blocks instead, you moved the bottleneck rather than removing it.
- **What happens if you never call `complete()`?**
  > The response stays open until the async timeout. Then `onTimeout` fires; if no listener completes or dispatches, the container generates an error (500). Leaked contexts also hold memory and the connection.
- **Why is `AsyncContext.start(Runnable)` often a poor choice?**
  > It typically runs on the container's own pool, so blocking work still consumes container threads. Use a dedicated, bounded executor you can size and monitor, or a non-blocking client callback.
- **What did Servlet 3.1 add on top of async?**
  > Non-blocking I/O: `ReadListener` and `WriteListener` with `isReady()`, so a slow client's body is read or written only when bytes are available, never blocking a thread in `read()` or `write()`. Also `HttpServletRequest.upgrade` for protocols like WebSocket.
