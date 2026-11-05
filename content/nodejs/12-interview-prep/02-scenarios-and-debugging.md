---
title: "Scenario and debugging questions"
description: Production incidents an interviewer will describe, with the questions to ask, the hypotheses to test, and the fix, plus a triage exercise.
minutes: 20
objectives:
  - Work through Node production incidents systematically (symptom, data, hypothesis, fix)
  - Map symptoms to root causes covered across the track
---

## Explain it like I'm 10

Interviewers describe production problems and want to hear how you investigate. This lesson covers sudden slow spikes, memory growing until the container is killed, errors during deployments, a service hanging after many requests to a partner, crashes without stack traces, and a login endpoint overwhelmed by traffic, each with questions to ask, guesses to test and the fix.

Think of a car mechanic. They ask when the noise happens, check the likely parts one by one, and only then replace something.

Example: "502s during every deployment." Hypothesis: pods are killed while still receiving traffic. Fix: handle SIGTERM gracefully, add a short delay before closing, and set keep-alive timeouts correctly.

**Words to know**
- **p99 latency**: the time 99 percent of requests finish within.
- **OOMKilled**: a container stopped for exceeding its memory limit.
- **Hypothesis**: a testable guess about the cause.
- **Connection pool exhaustion**: all pooled connections in use, so new requests wait.
- **Triage**: deciding what to check first.

Senior interviews are mostly "here is a symptom, what do you do?". A strong answer: clarify the symptom, say **what data you would look at**, give the **ranked hypotheses**, explain how to **confirm** one, then the fix and the **prevention**.

## Scenario 1: p99 latency spikes every few minutes

> An orders API has p50 20 ms, but p99 jumps to 3 s in bursts. CPU averages 40%.

* Data: event-loop delay p99 and ELU per pod, GC pause metrics, per-route latency, logs around the spikes.
* Hypotheses: (1) a route doing sync CPU work (a report endpoint `JSON.stringify`ing 30 MB, a regex on user input); (2) long GC pauses from a big heap or cache; (3) thread-pool saturation (bcrypt/zlib/fs bursts) delaying `dns.lookup` and file reads; (4) a downstream with no timeout.
* Confirm: correlate spikes with specific routes; `--cpu-prof` on one instance under replayed load; `--trace-gc`.
* Fix: stream or paginate the report, move CPU work to a worker pool, bound caches, timeouts everywhere. Prevent with an event-loop-delay alert.

## Scenario 2: memory climbs until OOMKilled every ~6 hours

* Data: `heapUsed` vs `rss` vs `external` over time; restart reason (`OOMKilled`, exit 137).
* If heap grows: leak in JS (unbounded Map cache, listeners, closures). Three heap snapshots, compare retained sizes, follow retainers.
* If RSS grows but heap is flat: Buffers (ignored backpressure, buffering uploads), native addon, or `--max-old-space-size` too close to the limit so the GC never gets pressure.
* Fix and prevent: LRU caches, `pipeline`, heap limit ~75% of container memory, `--heapsnapshot-near-heap-limit`, memory alerts below the limit.

## Scenario 3: 502s during every deployment

* Data: LB logs (which pod, connection reset vs refused), timing vs pod termination events.
* Hypotheses: SIGTERM closes the listener before endpoints are removed; or SIGTERM never handled (30 s hang then SIGKILL); or keep-alive timeout shorter than the LB idle timeout.
* Fix: readiness to 503 + preStop/in-process delay, drain with `server.close()` + `closeIdleConnections()`, `keepAliveTimeout` > LB idle timeout, exec-form CMD with tini.

## Scenario 4: the service "hangs" after N requests to a partner API

* Agent `maxSockets` reached with sockets never released (response bodies not consumed), or no request timeout on a partner that stopped responding.
* Confirm: count sockets per origin (`agent.sockets`), undici pool stats, lsof on the pod.
* Fix: always consume or cancel bodies, `AbortSignal.timeout`, circuit breaker, bulkhead (separate pool per partner).

## Scenario 5: process crashes with no stack trace in logs

* Unhandled rejection (Node 15+ exits 1) or an `'error'` event on a stream/socket with no listener; the log line may be lost if `process.exit()` was called before stdout flushed.
* Fix: `'error'` handlers or `pipeline`, centralised `uncaughtException`/`unhandledRejection` logging through a synchronous final log (pino `fatal` with `pino.destination({ sync: true })` or `final`), set `process.exitCode` instead of `exit()`.

## Scenario 6: login endpoint melts at 200 req/s

* Password hashing (`bcrypt`/`scrypt`) on the default 4-thread pool: throughput is capped at ~4 hashes per hash-duration per pod; sync variants would block the loop entirely.
* Fix: async APIs, tune cost so one hash is ~100-250 ms, raise `UV_THREADPOOL_SIZE` towards core count, scale pods, rate-limit login per account/IP with Redis, and do not let the BFF or SSR server do the hashing.

## Triage drill

```js run
// A tiny rules engine mapping observed signals to the most likely causes, the way you
// should reason out loud. Order of rules = ranking.
const rules = [
  { if: s => s.eventLoopP99 > 200 && s.cpu > 0.8, then: "sync CPU work on the event loop: profile with --cpu-prof, move to worker pool" },
  { if: s => s.eventLoopP99 > 200 && s.gcPauseMs > 100, then: "GC pauses: heap too big or a leak; check heap trend and cache sizes" },
  { if: s => s.rssMb > s.heapMb * 2, then: "off-heap growth: Buffers/backpressure or native memory" },
  { if: s => s.threadpoolQueue > 0, then: "thread-pool saturation: fs/crypto/zlib/dns.lookup competing; raise UV_THREADPOOL_SIZE or reduce pool work" },
  { if: s => s.upstreamP99 > 1000, then: "slow dependency: timeouts, circuit breaker, cache" },
];
const diagnose = s => rules.filter(r => r.if(s)).map((r, i) => `${i + 1}. ${r.then}`).join("\n") || "no rule matched: gather more data";
console.log(diagnose({ eventLoopP99: 850, cpu: 0.95, gcPauseMs: 20, rssMb: 400, heapMb: 300, threadpoolQueue: 0, upstreamP99: 120 }));
console.log("---");
console.log(diagnose({ eventLoopP99: 15, cpu: 0.3, gcPauseMs: 10, rssMb: 1900, heapMb: 250, threadpoolQueue: 0, upstreamP99: 90 }));
```

```js exercise id=triage
// Classify each incident report into one of the track's root-cause labels:
// "keepalive-timeout", "no-sigterm-handler", "unconsumed-bodies", "redos", "dual-package".
// Print "<id>: <label>" lines. Expected:
// A: keepalive-timeout
// B: no-sigterm-handler
// C: unconsumed-bodies
// D: redos
// E: dual-package
const incidents = {
  A: "random 502 from ALB, only on idle connections, no errors in app logs, Node keepAliveTimeout default",
  B: "every rollout each pod takes exactly 30s to stop and exits 137, CMD is node server.js as PID 1, no signal handlers",
  C: "outbound calls hang after exactly maxSockets requests; code never reads response bodies on 404",
  D: "one request with a 50-char email field pins CPU at 100% and all other requests time out",
  E: "instanceof MyError is false for errors thrown by our own package; both dist/index.cjs and dist/index.mjs are loaded",
};
function classify(text) {
  // TODO: map keywords to labels
  return "unknown";
}
for (const [id, text] of Object.entries(incidents)) console.log(`${id}: ${classify(text)}`);
```

```text expect id=triage
A: keepalive-timeout
B: no-sigterm-handler
C: unconsumed-bodies
D: redos
E: dual-package
```

```js solution id=triage
const incidents = {
  A: "random 502 from ALB, only on idle connections, no errors in app logs, Node keepAliveTimeout default",
  B: "every rollout each pod takes exactly 30s to stop and exits 137, CMD is node server.js as PID 1, no signal handlers",
  C: "outbound calls hang after exactly maxSockets requests; code never reads response bodies on 404",
  D: "one request with a 50-char email field pins CPU at 100% and all other requests time out",
  E: "instanceof MyError is false for errors thrown by our own package; both dist/index.cjs and dist/index.mjs are loaded",
};
function classify(text) {
  if (/keepAliveTimeout|idle connections/.test(text)) return "keepalive-timeout";
  if (/PID 1|no signal handlers|30s to stop/.test(text)) return "no-sigterm-handler";
  if (/maxSockets|response bodies/.test(text)) return "unconsumed-bodies";
  if (/CPU at 100%.*(email|regex)|email field pins/.test(text)) return "redos";
  if (/instanceof|\.cjs.*\.mjs/.test(text)) return "dual-package";
  return "unknown";
}
for (const [id, text] of Object.entries(incidents)) console.log(`${id}: ${classify(text)}`);
```

## Interview check

**Q: A Kubernetes liveness probe keeps restarting busy pods, which makes the outage worse. What happened and what do you change?**
> The event loop is blocked or saturated so the probe times out; restarts shed capacity and push load onto the rest (cascading failure). Make liveness trivial and tolerant (longer timeout, higher failure threshold), use readiness for load shedding, and fix the blocking work.

**Q: You suspect a thread-pool bottleneck. How do you confirm it?**
> Latency of fs/crypto/dns operations rises while CPU and event-loop delay stay moderate; temporarily raising `UV_THREADPOOL_SIZE` improves it; tracing shows time spent before the operation starts. Then reduce pool work or size the pool.

**Q: After upgrading Node from 14 to 18, the service now crashes occasionally. Why might that be?**
> Since Node 15, unhandled promise rejections terminate the process. Rejections that used to be warnings now crash. Find them from the crash logs and handle them; do not just set `--unhandled-rejections=warn`.

**Q: A Next.js SSR server's memory grows with traffic and never comes down. Where do you look?**
> Module-level caches keyed by request data (fetch caches, per-user maps), global singletons holding request objects, and libraries instantiated per request with listeners on global emitters. Heap snapshots on one pod under load to confirm.

**Q: How do you debug a production issue without SSH or a debugger?**
> Structured logs with trace IDs, distributed traces, runtime metrics, on-demand diagnostics (`--heapsnapshot-signal`, `--cpu-prof`, `process.report` via `--report-on-signal`), and reproducing with captured traffic in staging.
