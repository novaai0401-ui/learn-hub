---
title: "Graceful shutdown with SIGTERM in containers"
description: The Kubernetes termination sequence, why Node as PID 1 ignores SIGTERM, the endpoint-removal race, a correct shutdown handler, and a timeline simulation.
minutes: 17
objectives:
  - Describe the pod termination sequence and the race between SIGTERM and endpoint removal
  - Make sure the signal reaches Node (exec-form CMD, no npm wrapper, init process)
  - Write a shutdown handler that drains HTTP, closes keep-alive sockets and dependencies within a deadline
  - Reason about grace periods with a timeline model
---

## Explain it like I'm 10

When a server is being replaced, it should finish the requests it has, stop taking new ones, close connections cleanly, then exit. Kubernetes signals this by sending SIGTERM, then kills the process after a grace period. Some setups stop Node from receiving that signal, and there is a short race where traffic still arrives after the signal.

Think of closing a shop at night. You flip the sign to "closed", serve the customers already inside, lock the till, then turn off the lights, rather than switching the lights off with people still shopping.

Example: on SIGTERM, make the readiness check answer 503 and keep serving for about 5 seconds while the load balancer stops sending traffic. Then call server.close(), drop idle keep-alive connections, wait for in-flight requests, close the database pool, and exit. If all that is not done within the grace period (30 seconds by default, counted from when the pod started terminating), Kubernetes sends SIGKILL and the exit code is 137.

**Words to know**
- **Graceful shutdown**: finishing work cleanly before exiting.
- **SIGTERM / SIGKILL**: polite stop signal / forced kill that cannot be caught.
- **Grace period**: time allowed between SIGTERM and SIGKILL.
- **PID 1**: the first process in a container, which by default ignores signals without handlers.
- **Endpoint removal race**: traffic still arriving because the load balancer has not updated yet.

## What Kubernetes does

When a pod is deleted (rolling update, scale-down, node drain):

```text
t=0   Pod marked Terminating
      ├─ in parallel: endpoint controller removes the pod IP from Services/EndpointSlices
      │               → kube-proxy / ingress controllers / service mesh update over the next ~1-10 s
      └─ kubelet runs the preStop hook (if any), THEN sends SIGTERM to PID 1 of each container
t=terminationGracePeriodSeconds (default 30, counted from t=0, preStop included)
      kubelet sends SIGKILL (exit 137), uncatchable
```

The **race**: SIGTERM can arrive before every load balancer has stopped sending traffic. If Node closes its listener instantly, requests still in flight to this pod get connection refused → 502/503 for users during every deploy. The fix is to **keep serving for a few seconds after SIGTERM** (or use a `preStop` sleep) while failing readiness, then drain.

## Make sure the signal arrives

* **Exec-form CMD**: `CMD ["node", "server.js"]`. Shell form (`CMD node server.js`) runs `/bin/sh -c`, which becomes PID 1 and does not forward SIGTERM.
* **Avoid `npm start` as the entrypoint**: npm is an extra process layer and historically has not forwarded signals reliably; it also adds startup time.
* **PID 1 semantics**: the kernel does not apply default signal actions to PID 1, so a Node process **without a SIGTERM handler** running as PID 1 ignores SIGTERM and is SIGKILLed after the grace period (a 30 s hang on every deploy). Either install a handler (you should anyway) or run an init: `docker run --init`, `tini` in the image, or `shareProcessNamespace`. An init also reaps zombie child processes.

```dockerfile
FROM node:22-alpine
RUN apk add --no-cache tini
WORKDIR /app
COPY --chown=node:node . .
USER node
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
```

## A correct handler

```js
import http from "node:http";
const server = http.createServer(app);
server.listen(3000);
let shuttingDown = false;

app.get("/readyz", (req, res) => res.status(shuttingDown ? 503 : 200).end());   // readiness
app.get("/livez", (req, res) => res.status(200).end());                          // liveness: never fail it for shutdown

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "shutdown started");
  const hardDeadline = setTimeout(() => { logger.error("forced exit"); process.exit(1); }, 25_000);
  hardDeadline.unref();                      // must be < terminationGracePeriodSeconds

  await sleep(5_000);                        // keep serving while LBs notice (or use preStop sleep instead)
  server.close();                            // stop accepting; resolves when all connections end
  server.closeIdleConnections();             // Node 18.2+: drop idle keep-alive sockets now (19+ does this in close())
  // optionally: set "Connection: close" on responses to in-flight keep-alive requests
  await once(server, "close");               // in-flight requests have finished
  await Promise.allSettled([db.end(), redis.quit(), consumer.disconnect(), otelSdk.shutdown()]);
  logger.info("shutdown complete");
  clearTimeout(hardDeadline);
  process.exitCode = 0;                      // let the loop empty and exit naturally (flushes logs)
}
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
```

```yaml
spec:
  terminationGracePeriodSeconds: 45          # > preStop + drain + dependency close
  containers:
    - name: api
      lifecycle:
        preStop: { exec: { command: ["sleep", "5"] } }     # or the in-process sleep above, not both blindly
      readinessProbe: { httpGet: { path: /readyz, port: 3000 }, periodSeconds: 2, failureThreshold: 1 }
```

`server.close()` alone waits forever for idle keep-alive connections on Node versions before 19, which is the classic "shutdown always hits SIGKILL" bug. `server.closeAllConnections()` is the last resort at the deadline. Long-lived connections (WebSockets, SSE) need an explicit close message so clients reconnect elsewhere. Queue consumers should stop fetching, finish or nack the current message, then commit offsets.

## Timeline model

This simulation replays the sequence on a virtual clock. Requests arrive every 0.5 s and take `reqDuration` seconds; the load balancer keeps routing to the pod until `lbLag` seconds after t=0. Simplifications: one LB, deterministic timings, the listener closes instantly and dependencies close in a fixed time.

```js setup
function simulateShutdown({ grace, preStop = 0, drainDelay = 0, lbLag, reqDuration, closeDeps = 1, handler = true }) {
  const events = [], arrivals = [];
  for (let t = -2; t < lbLag; t += 0.5) arrivals.push(+t.toFixed(1));
  const sigterm = preStop;
  events.push(`t=0 pod Terminating; endpoints removal starts (LB stops routing at t=${lbLag})`);
  if (preStop) events.push(`t=0 preStop hook sleeps ${preStop}s`);
  events.push(`t=${sigterm} SIGTERM`);
  if (!handler) {
    events.push(`t=${grace} SIGKILL: no handler on PID 1, process ignored SIGTERM`);
    const dropped = arrivals.filter(a => a + reqDuration > grace).length;
    return { events, dropped, exit: 137 };
  }
  const listenerClosedAt = sigterm + drainDelay;
  events.push(`t=${listenerClosedAt} server.close(): stop accepting`);
  const refused = arrivals.filter(a => a >= listenerClosedAt).length;
  const accepted = arrivals.filter(a => a < listenerClosedAt);
  const lastDone = Math.max(listenerClosedAt, ...accepted.map(a => a + reqDuration));
  events.push(`t=${lastDone} in-flight requests drained`);
  const exitAt = lastDone + closeDeps;
  if (exitAt > grace) {
    events.push(`t=${grace} SIGKILL before cleanup finished`);
    const killed = accepted.filter(a => a + reqDuration > grace).length;
    return { events, dropped: refused + killed, exit: 137 };
  }
  events.push(`t=${exitAt} dependencies closed, exit 0`);
  return { events, dropped: refused, exit: 0 };
}
```

```js run
const show = (name, r) => console.log(`-- ${name}: exit ${r.exit}, failed requests ${r.dropped}\n${r.events.join("\n")}`);
show("naive (close on SIGTERM)", simulateShutdown({ grace: 30, lbLag: 4, reqDuration: 1 }));
show("no SIGTERM handler as PID 1", simulateShutdown({ grace: 30, lbLag: 4, reqDuration: 1, handler: false }));
show("preStop sleep 5", simulateShutdown({ grace: 30, preStop: 5, lbLag: 4, reqDuration: 1 }));
```

```js exercise id=shutdown-budget
// A report endpoint takes 20 s. The LB lag is 4 s and you use a preStop sleep of 5 s.
// Using simulateShutdown (from the hidden setup), find the SMALLEST integer
// terminationGracePeriodSeconds from 20..60 that gives exit 0 and 0 failed requests,
// with closeDeps 2. Print: "grace=<n> exit=<code> failed=<n>"
// TODO
```

```text expect id=shutdown-budget
grace=26 exit=0 failed=0
```

```js solution id=shutdown-budget
for (let grace = 20; grace <= 60; grace++) {
  const r = simulateShutdown({ grace, preStop: 5, lbLag: 4, reqDuration: 20, closeDeps: 2 });
  if (r.exit === 0 && r.dropped === 0) { console.log(`grace=${grace} exit=${r.exit} failed=${r.dropped}`); break; }
}
```

(The last request arrives at 3.5 s and finishes at 23.5 s, plus 2 s of cleanup is 25.5 s, so 26 is the first whole second that fits; the model has no slack, but in real life add margin, e.g. 35-45 s.)

## Interview check

**Q: Walk me through what happens when Kubernetes terminates a pod.**
> The pod is marked Terminating; endpoint removal propagates to kube-proxy/ingress asynchronously while kubelet runs preStop then sends SIGTERM; after `terminationGracePeriodSeconds` (default 30, including preStop) it sends SIGKILL.

**Q: Why do users get 502s during deploys even with a SIGTERM handler?**
> The handler closes the listener immediately, but load balancers still route to the pod for a few seconds. Keep serving (fail readiness, preStop or in-process sleep) until traffic stops, then drain. Also check keep-alive timeouts vs the LB idle timeout.

**Q: Your container takes exactly 30 s to stop on every deploy. Why?**
> SIGTERM never reaches or is ignored by Node: shell-form CMD or npm as PID 1 not forwarding, or Node as PID 1 without a SIGTERM handler (PID 1 has no default signal actions). Or `server.close()` waiting on idle keep-alive sockets. Kubelet then SIGKILLs at 30 s.

**Q: What should a graceful shutdown handler do, in order?**
> Mark not-ready, keep serving briefly for LB propagation, stop accepting, close idle keep-alive connections, wait for in-flight requests with a deadline below the grace period, close consumers, DB pools and telemetry exporters, then exit 0 (or 1 if forced).

**Q: Should liveness fail during shutdown?**
> No. Only readiness should fail; a failing liveness probe would make kubelet kill the container early, cutting the drain short.
