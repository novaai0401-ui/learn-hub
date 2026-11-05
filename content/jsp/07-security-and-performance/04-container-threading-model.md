---
title: "Container threading model: pools, connectors and saturation"
description: How Tomcat accepts connections and dispatches requests onto a worker pool, why shared fields race, and how maxThreads, acceptCount and NIO connectors behave under load.
minutes: 16
objectives:
  - Describe acceptor, poller and worker threads in Tomcat's NIO connector
  - Explain thread-per-request and why servlet instance fields are unsafe
  - Reason about maxThreads, maxConnections, acceptCount and what happens when the pool saturates
---

## Explain it like I'm 10

A server like Tomcat has a fixed number of worker threads to run requests. Connections arrive, wait in a queue, then a free worker picks each one up. If too many arrive, the queue fills and new visitors are turned away. Also, because workers share the same servlet, shared values can get mixed up between them.

Think of a theme park ride with a limited number of seats (the workers) and a queue line with ropes (the waiting list). When the line is full, staff close the entrance. Each ride takes a few minutes, so the line moves at a steady speed.

Tiny example: 4 workers, each request takes 1 second. 8 people arrive at once: 4 go now, 4 wait 1 second. If the queue only holds 2, then 2 of the waiting people are refused.

Where the picture stops working: with NIO connectors, an idle open connection does not hold a worker, so the number of open connections can be much bigger than the number of workers.

Words to know:
- **Connector**: the Tomcat part that accepts network connections, such as the NIO connector.
- **Thread pool / maxThreads**: the set of reusable workers and its size limit.
- **acceptCount**: how many connections can wait in the operating system's queue when all workers are busy.
- **maxConnections**: how many connections Tomcat keeps open at once.
- **Saturation**: when the server is fully busy, so requests queue or get refused.
- **Queueing delay**: time a request waits before any worker starts on it.


## From socket to servlet

```text
client ──TCP──> [OS accept backlog = acceptCount]
                     │
                 Acceptor thread         accepts sockets, up to maxConnections
                     │
                 Poller thread(s)        NIO selector: watches idle keep-alive sockets without a thread each
                     │  socket readable
                 Worker pool             "http-nio-8080-exec-N", size up to maxThreads (default 200)
                     │
                 Filter chain -> Servlet.service()   one worker thread for the whole request (unless async)
```

* **Thread-per-request**, not thread-per-connection. With the NIO connector (the default since
  Tomcat 8.5; BIO was removed) an idle keep-alive connection costs a selector registration, not a
  thread. That is why `maxConnections` (default 8192 for NIO) can be far larger than `maxThreads`.
* There is **one servlet instance** and every worker calls `service()` on it at the same time. Any
  instance field is shared by all concurrent requests. That is the whole thread-safety story.
* When all `maxThreads` workers are busy, new requests wait in the executor queue. When
  `maxConnections` is reached, the acceptor stops accepting and the OS backlog (`acceptCount`,
  default 100) fills. Past that, clients get connection refused or timeouts.

```properties
# Spring Boot embedded Tomcat
server.tomcat.threads.max=200
server.tomcat.threads.min-spare=10
server.tomcat.max-connections=8192
server.tomcat.accept-count=100
server.tomcat.connection-timeout=20s
server.tomcat.keep-alive-timeout=20s
server.tomcat.max-keep-alive-requests=100
server.shutdown=graceful                       # stop accepting, let in-flight requests finish
spring.lifecycle.timeout-per-shutdown-phase=30s
```

```xml
<!-- standalone Tomcat: conf/server.xml -->
<Connector port="8080" protocol="org.apache.coyote.http11.Http11NioProtocol"
           maxThreads="200" minSpareThreads="10" maxConnections="8192"
           acceptCount="100" connectionTimeout="20000" keepAliveTimeout="20000" />
```

**Tuning, briefly.** More threads is not free: each has a stack (around 1 MB reserved) and adds
context switching and contention on whatever downstream they all hit (often the JDBC pool, which
is smaller than 200). If requests are slow because they wait on I/O, use async servlets or
virtual threads (Spring Boot 3.2+ on Java 21: `spring.threads.virtual.enabled=true`) rather than raising `maxThreads` without limit. Size the
pool from measured throughput times latency (Little's law: concurrency = arrival rate x time in
system).

## The race on a shared field, step by step

Real races are nondeterministic. Here two "requests" are interleaved by an explicit scheduler so
the lost update happens every time. Each step is one machine-level action of a thread.

```java run
import java.util.*;

class CounterServlet {
    int hits;                       // instance field: shared by every request thread
}

public class RaceDemo {
    public static void main(String[] args) {
        CounterServlet servlet = new CounterServlet();
        int[] local = new int[2];   // each thread's register / local variable
        // schedule: T0 read, T1 read, T0 write, T1 write  (the classic lost update)
        String[] schedule = {"0:read", "1:read", "0:write", "1:write"};
        for (String step : schedule) {
            int t = step.charAt(0) - '0';
            if (step.endsWith("read")) { local[t] = servlet.hits; System.out.println("T" + t + " reads hits=" + local[t]); }
            else { servlet.hits = local[t] + 1; System.out.println("T" + t + " writes hits=" + servlet.hits); }
        }
        System.out.println("two requests, hits=" + servlet.hits + " (expected 2)");
    }
}
```

`hits++` is read-modify-write. The fix is to keep per-request data in locals or the request, and to
make truly shared counters atomic (`AtomicInteger`, `LongAdder`). See
`01-servlet-fundamentals/04-thread-safety` for the full set of fixes.

## Saturation, simulated

```java run
import java.util.*;

public class PoolDemo {
    public static void main(String[] args) {
        int maxThreads = 2, queueCap = 2;          // worker pool + accept queue (simplified)
        int[] busyUntil = new int[maxThreads];
        Deque<String> queue = new ArrayDeque<>();
        String[] arrivals = {"A", "B", "C", "D", "E"};   // all arrive at t=0, each needs 100 ms
        for (String r : arrivals) {
            int free = -1;
            for (int i = 0; i < maxThreads; i++) if (busyUntil[i] == 0) { free = i; break; }
            if (free >= 0) { busyUntil[free] = 100; System.out.println(r + " -> exec-" + (free + 1)); }
            else if (queue.size() < queueCap) { queue.add(r); System.out.println(r + " -> queued"); }
            else System.out.println(r + " -> refused (backlog full)");
        }
        int t = 100;
        while (!queue.isEmpty()) {
            for (int i = 0; i < maxThreads && !queue.isEmpty(); i++)
                System.out.println("t=" + t + " " + queue.poll() + " -> exec-" + (i + 1) + ", waited " + t + " ms");
            t += 100;
        }
    }
}
```

> **Workbench.** Run `workbench/spring-lab` with `server.tomcat.threads.max=2` and hit an endpoint
> with `ab -n 50 -c 20` or `hey`; thread names in the log are only `exec-1` and `exec-2`, and
> latency grows with queueing even though each request is fast.

## Exercise: compute queueing delay

Requests arrive at the times given, each takes `work` ms, and there are `threads` workers. A request
starts on the worker that becomes free earliest (lowest index on ties) or at its arrival, whichever
is later. Print each request's wait.

```java exercise id=pool-wait
import java.util.*;

public class Main {
    static int[] waits(int threads, int[] arrivals, int work) {
        int[] freeAt = new int[threads];
        int[] result = new int[arrivals.length];
        // TODO: for each arrival, pick the worker with the smallest freeAt (lowest index on ties),
        // start = max(arrival, freeAt), wait = start - arrival, freeAt = start + work
        return result;
    }

    public static void main(String[] args) {
        int[] arr = {0, 0, 0, 10, 250};
        System.out.println(Arrays.toString(waits(2, arr, 100)));
        System.out.println(Arrays.toString(waits(4, arr, 100)));
    }
}
```

```text expect id=pool-wait
[0, 0, 100, 90, 0]
[0, 0, 0, 0, 0]
```

```java solution id=pool-wait
import java.util.*;

public class Main {
    static int[] waits(int threads, int[] arrivals, int work) {
        int[] freeAt = new int[threads];
        int[] result = new int[arrivals.length];
        for (int r = 0; r < arrivals.length; r++) {
            int best = 0;
            for (int i = 1; i < threads; i++) if (freeAt[i] < freeAt[best]) best = i;
            int start = Math.max(arrivals[r], freeAt[best]);
            result[r] = start - arrivals[r];
            freeAt[best] = start + work;
        }
        return result;
    }

    public static void main(String[] args) {
        int[] arr = {0, 0, 0, 10, 250};
        System.out.println(Arrays.toString(waits(2, arr, 100)));
        System.out.println(Arrays.toString(waits(4, arr, 100)));
    }
}
```

## Interview check

- **Describe the servlet container's threading model.**
  > Thread-per-request on a bounded worker pool. Tomcat's NIO connector has an acceptor that accepts sockets, pollers that watch idle connections with a selector, and `maxThreads` workers that run the filter chain and `service()` on the single servlet instance.
- **Why are servlet instance fields unsafe?**
  > One instance serves all concurrent requests, so fields are shared memory between worker threads. Read-modify-write sequences like `hits++` lose updates, and per-request values stored in fields leak between users.
- **What is the difference between `maxThreads`, `maxConnections` and `acceptCount`?**
  > `maxThreads` caps concurrently processed requests; `maxConnections` caps sockets Tomcat holds open (including idle keep-alive ones); `acceptCount` is the OS backlog used once `maxConnections` is reached. Beyond all three, connections are refused.
- **The pool is saturated and latency is high. Do you raise `maxThreads`?**
  > First find what the threads wait on (thread dump). If it is a 20-connection DB pool, more threads only add contention. Fix the slow dependency, add timeouts and bulkheads, go async or use virtual threads for I/O-bound waits, and scale out.
- **What does graceful shutdown do?**
  > `server.shutdown=graceful` stops the connector accepting new requests, lets in-flight ones finish within `timeout-per-shutdown-phase`, then stops. Combined with a Kubernetes `preStop` delay it avoids dropping requests during rollouts.
