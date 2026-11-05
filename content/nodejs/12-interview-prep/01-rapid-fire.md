---
title: "Rapid-fire Node.js questions"
description: Forty short questions across the whole track with model answers, plus an output-prediction drill on nextTick, microtasks, timers and immediates.
minutes: 20
objectives:
  - Answer the most common Node questions in one or two sentences each
  - Predict async ordering puzzles under interview pressure
---

## Explain it like I'm 10

A quick-fire round of forty short Node.js questions covering the whole track, with model answers, plus a drill where you predict the order in which different kinds of scheduled callbacks run.

Think of a sports warm-up: lots of short, sharp drills to check every muscle before the real match.

Example: "Which runs first, process.nextTick or a resolved promise's then?" In plain CommonJS code, the nextTick queue runs before the promise microtask queue, so nextTick first.

Where the picture stops working: the rule is "all queued nextTicks, then all promise callbacks, repeat", not one of each in turn. A nextTick scheduled inside a .then waits until every promise callback already queued has run. And setImmediate beats setTimeout only when you start inside an I/O callback.

**Words to know**
- **Rapid-fire**: many short questions answered quickly.
- **process.nextTick**: a Node queue processed before promise microtasks.
- **Microtask**: promise callbacks and queueMicrotask.
- **setTimeout vs setImmediate**: timer phase versus check phase.
- **Ordering drill**: predicting output order of mixed async calls.

Answer out loud before reading the model answer. If you hesitate, go back to the lesson in brackets.

## Runtime (modules 01-02)

1. **Is Node single-threaded?** JS runs on one main thread; libuv's pool (4 by default), V8 helper threads and worker_threads exist. [01/01]
2. **What does libuv provide?** The event loop, async sockets over epoll/kqueue/IOCP, timers, signals, child processes and the thread pool. [01/01]
3. **What runs on the thread pool?** Async fs, `dns.lookup`, async crypto (pbkdf2, scrypt, randomBytes), async zlib. Not sockets. [02/01]
4. **How do you change the pool size?** `UV_THREADPOOL_SIZE` in the environment before start; max 1024. [02/01]
5. **Event loop phases?** timers, pending callbacks, idle/prepare, poll, check, close callbacks. [javascript/07-async/06]
6. **nextTick vs promise microtask?** nextTick queue drains first, then microtasks, between every callback. [javascript/07-async/06]
7. **setImmediate vs setTimeout(0)?** Random order in the main module; inside an I/O callback, immediate first. [javascript/07-async/06]
8. **What keeps a process alive?** Referenced handles and active requests; `unref()` opts out. [02/02]
9. **How do you measure event-loop blocking?** `monitorEventLoopDelay`, `eventLoopUtilization`, then `--cpu-prof`. [02/02]
10. **What is AsyncLocalStorage for?** Per-request context across async boundaries (trace IDs, tenant). [02/03]

## Modules and packages (03)

11. **CJS vs ESM?** Sync, dynamic, value copies vs statically linked, async, live bindings; ESM has top-level await. [03/01]
12. **Can `require` load ESM?** Yes from 22.12 / 20.19, unless the graph uses top-level await. [03/01]
13. **What does `exports` do?** Defines entry points with conditions and blocks unlisted deep imports. [03/02]
14. **Dual-package hazard?** CJS and ESM copies both loaded, duplicating state. [03/02]
15. **`^1.2.3` vs `~1.2.3`?** `<2.0.0` vs `<1.3.0`. [03/03]
16. **`npm ci`?** Clean, exact lockfile install that fails on mismatch. [03/03]

## Core APIs and streams (04-05)

17. **`emit` sync or async?** Synchronous. [04/02]
18. **Emit `'error'` with no listener?** Throws. [04/02]
19. **MaxListenersExceededWarning?** Likely a listener leak; >10 listeners on one event. [04/02]
20. **Buffer vs string length?** Bytes vs UTF-16 code units; use `Buffer.byteLength`. [04/03]
21. **What is backpressure?** `write()` returns false past `highWaterMark`; wait for `'drain'`. [05/01]
22. **pipe vs pipeline?** pipeline propagates errors and destroys all streams. [05/02]
23. **Default highWaterMark?** 64 KiB bytes since Node 22 on Linux/macOS (16 KiB on Windows and before 22), 16 objects. [05/01, 05/03]

## HTTP and frameworks (06-07)

24. **ALB 502s on idle connections?** Node `keepAliveTimeout` (5 s) shorter than LB idle timeout. [06/01]
25. **Does fetch reject on 500?** No; check `res.ok`. No default timeout either. [06/02]
26. **Express error middleware?** Four parameters, registered last. [07/01]
27. **Async errors in Express 4?** Lost unless wrapped; Express 5 forwards rejections. [07/01]
28. **Why is Fastify fast?** Schema-compiled validation and serialisation, radix routing. [07/02]
29. **Nest guard vs interceptor vs pipe?** Allow/deny; wrap before/after; transform/validate args. [07/03]

## Security and operations (08-10)

30. **JWT verification must check?** Pinned alg, signature, exp/nbf, iss, aud. [08/01]
31. **Where should a SPA keep tokens?** Server-side in a BFF; browser gets an HttpOnly cookie. [08/01]
32. **Prototype pollution?** Writing `__proto__` through merges pollutes `Object.prototype`. [08/02]
33. **ReDoS?** Exponential backtracking on nested quantifiers blocking the loop. [08/03]
34. **Unhandled rejection since Node 15?** Crashes with exit code 1. [09/01]
35. **Exit code 137?** SIGKILL: OOMKilled or grace period exceeded. [09/01]
36. **Why validate env at startup?** Fail fast with all errors, typed config. [09/02]
37. **Why pino?** Structured, low overhead, transports off-thread. [09/03]
38. **worker_threads vs cluster?** CPU-bound JS vs multi-process I/O server. [10/02]
39. **Node as PID 1 ignores SIGTERM. Why?** PID 1 has no default signal actions; install a handler or use tini. [10/03]
40. **Pool size with 20 replicas?** Divide DB connection budget by max replicas plus surge. [10/04]

## Ordering drill

```js run
// Node's queue model (nextTicks, then ALL microtasks, repeat), extended with close callbacks.
// We start INSIDE an I/O callback, so check (immediates) runs before the next timers phase.
function simulate(program) {
  const out = [], ticks = [], micro = [], timers = [], checks = [], closes = [];
  const api = { log: s => out.push(s), nextTick: f => ticks.push(f), then: f => micro.push(f),
    setTimeout: f => timers.push(f), setImmediate: f => checks.push(f), onClose: f => closes.push(f) };
  const drain = () => { while (ticks.length || micro.length) { while (ticks.length) ticks.shift()(api); while (micro.length) micro.shift()(api); } };
  program(api); drain();
  while (checks.length || timers.length || closes.length) {
    for (const f of checks.splice(0)) { f(api); drain(); }
    for (const f of closes.splice(0)) { f(api); drain(); }
    for (const f of timers.splice(0)) { f(api); drain(); }
  }
  return out.join(" ");
}
console.log(simulate(n => {
  n.onClose(n => n.log("close"));
  n.setTimeout(n => { n.log("T"); n.setImmediate(n => n.log("I-from-T")); });
  n.setImmediate(n => { n.log("I"); n.then(n => n.log("P-from-I")); n.nextTick(n => n.log("N-from-I")); });
  n.then(n => n.log("P"));
  n.nextTick(n => n.log("N"));
  n.log("S");
}));
```

```js exercise id=rapid-order
// Predict and then reproduce: write the expected output string yourself in `answer`,
// then the cell prints whether your prediction matches the model.
function simulate(program) {
  const out = [], ticks = [], micro = [], timers = [], checks = [];
  const api = { log: s => out.push(s), nextTick: f => ticks.push(f), then: f => micro.push(f),
    setTimeout: f => timers.push(f), setImmediate: f => checks.push(f) };
  const drain = () => { while (ticks.length || micro.length) { while (ticks.length) ticks.shift()(api); while (micro.length) micro.shift()(api); } };
  program(api); drain();
  while (checks.length || timers.length) {
    for (const f of checks.splice(0)) { f(api); drain(); }
    for (const f of timers.splice(0)) { f(api); drain(); }
  }
  return out.join(" ");
}
const actual = simulate(n => {
  n.then(n => { n.log("P1"); n.then(n => n.log("P2")); n.nextTick(n => n.log("N2")); });
  n.nextTick(n => { n.log("N1"); n.then(n => n.log("P3")); });
  n.setImmediate(n => n.log("I"));
  n.setTimeout(n => n.log("T"));
  n.log("S");
});
const answer = "TODO";            // e.g. "S ..."
console.log(answer === actual ? `correct: ${actual}` : `not yet`);
```

```text expect id=rapid-order
correct: S N1 P1 P3 P2 N2 I T
```

```js solution id=rapid-order
function simulate(program) {
  const out = [], ticks = [], micro = [], timers = [], checks = [];
  const api = { log: s => out.push(s), nextTick: f => ticks.push(f), then: f => micro.push(f),
    setTimeout: f => timers.push(f), setImmediate: f => checks.push(f) };
  const drain = () => { while (ticks.length || micro.length) { while (ticks.length) ticks.shift()(api); while (micro.length) micro.shift()(api); } };
  program(api); drain();
  while (checks.length || timers.length) {
    for (const f of checks.splice(0)) { f(api); drain(); }
    for (const f of timers.splice(0)) { f(api); drain(); }
  }
  return out.join(" ");
}
const actual = simulate(n => {
  n.then(n => { n.log("P1"); n.then(n => n.log("P2")); n.nextTick(n => n.log("N2")); });
  n.nextTick(n => { n.log("N1"); n.then(n => n.log("P3")); });
  n.setImmediate(n => n.log("I"));
  n.setTimeout(n => n.log("T"));
  n.log("S");
});
const answer = "S N1 P1 P3 P2 N2 I T";
console.log(answer === actual ? `correct: ${actual}` : `not yet`);
```

Why: sync `S`; the nextTick queue first (`N1`, which queues `P3` behind `P1`); then V8 drains the **whole** microtask queue: `P1` (which queues `P2` and `N2`), `P3`, `P2`; only then does Node return to the nextTick queue for `N2`; then check (`I`) before timers (`T`) because we are inside an I/O callback.

> Precision point: a `process.nextTick` scheduled *inside* a promise callback runs after every microtask already queued, because Node runs nextTicks, then calls V8 to drain microtasks to empty, then loops. The simplified model in the JavaScript track lesson interleaves one microtask at a time, which gets this edge case wrong; the model here matches Node's `processTicksAndRejections` loop.

## Interview check

**Q: In one sentence, how does Node achieve concurrency?**
> A single JS thread runs an event loop that delegates waiting to the OS (and blocking calls to a small thread pool) and runs callbacks when results are ready, so many operations overlap without many threads.

**Q: Name three things that block the event loop.**
> Sync APIs (`readFileSync`, `pbkdf2Sync`), CPU-heavy JS (big `JSON.parse`/`stringify`, loops over huge arrays), and catastrophic regexes. Also long GC pauses on huge heaps.

**Q: Three ways to use multiple cores?**
> worker_threads for CPU-bound JS, cluster (or more pods) for I/O servers, child_process for other programs.

**Q: What does `server.close()` do?**
> Stops accepting new connections and calls back when existing ones end; since Node 19 it also closes idle keep-alive connections. Active requests finish.

**Q: Three production must-haves for a Node API?**
> Graceful SIGTERM handling with readiness, structured logging with request correlation plus metrics/tracing, and validated configuration with fail-fast startup. (Also: timeouts on every outbound call.)
