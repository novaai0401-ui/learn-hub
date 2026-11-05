---
title: "diagnostics_channel, event-loop utilisation, AbortSignal deadlines, container memory and native addons"
description: The observability hooks APMs use, computing ELU from perf_hooks, timeouts with AbortSignal.timeout and any, sizing the V8 heap inside a cgroup, and what a senior should know about Node-API addons.
minutes: 17
objectives:
  - Publish and subscribe with diagnostics_channel and tracingChannel, and explain why APMs prefer it to monkey-patching
  - Compute event-loop utilisation from perf_hooks samples and use it as a scaling and shedding signal
  - Build deadlines with AbortSignal.timeout and AbortSignal.any and tell TimeoutError from AbortError
  - Size --max-old-space-size against a container limit and check what Node detected
  - Explain Node-API, prebuilt binaries and the operational risks of native addons
---

## Explain it like I'm 10

Five advanced topics. diagnostics_channel lets monitoring tools listen to events inside libraries. Event-loop utilisation measures how busy the main thread is. AbortSignal helps set deadlines so slow work is cancelled. In containers, Node must be told how much memory it may use. Native addons let Node call compiled C or C++ code.

Think of a factory. Sensors report what each machine is doing (diagnostics). A gauge shows what fraction of the day the main worker is busy (ELU). Every job has a "must finish by" sticker (deadline). The building has a weight limit (memory). Some jobs are sent to a specialist machine built in another language (addons).

Example: ELU of 0.9 means the loop was busy 90 percent of the time, a sign it is near capacity even if CPU looks fine.

**Words to know**
- **diagnostics_channel**: a publish-subscribe API for internal diagnostic events.
- **ELU (event-loop utilisation)**: fraction of time the loop is busy.
- **perf_hooks**: Node's performance measurement module.
- **AbortSignal.timeout / any**: a signal that aborts after a time / when any of several abort.
- **cgroup**: the Linux feature that limits a container's memory and CPU.
- **Node-API**: a stable interface for native addons.

## diagnostics_channel

`node:diagnostics_channel` is a synchronous, in-process pub/sub for **diagnostic** data. Libraries publish named events; APM agents, OpenTelemetry instrumentations and your own code subscribe. Publishing to a channel with no subscribers costs almost nothing (`channel.hasSubscribers` lets you skip building the message).

```js
import dc from "node:diagnostics_channel";

// library side
const ch = dc.channel("acme:orders:created");
export function createOrder(o) { /* ... */ if (ch.hasSubscribers) ch.publish({ orderId: o.id, total: o.total }); }

// APM / app side
dc.subscribe("acme:orders:created", (msg, name) => metrics.increment("orders", { total: msg.total }));

// tracingChannel: start/end/asyncStart/asyncEnd/error events around an operation
const db = dc.tracingChannel("acme:db:query");
db.subscribe({ start(m) { m.t0 = performance.now(); }, asyncEnd(m) { hist.record(performance.now() - m.t0, { sql: m.sql }); }, error(m) { log.warn({ err: m.error }); } });
await db.tracePromise(() => pool.query(sql), { sql });
```

Real Node 24 run of the tracing part: `start select 1`, `end`, `asyncEnd 42` (the result is attached to the context object as `result`). For a rejected promise the order is `start`, `end`, `error`, `asyncStart`, `asyncEnd`, with `ctx.error` set.

Node core publishes on built-in channels: `http.client.request.start`, `http.server.request.start`, `undici:request:create`, `undici:request:headers`, `net.client.socket`, `worker_threads`, and the permission model's audit channels. Why it matters: classic APM agents monkey-patch `require`d modules, which breaks with ESM, bundling and `require(esm)`. Channels are a stable contract the library owns, which is why undici, fastify, pg and mysql2 publish them and OpenTelemetry uses them.

Subscribers run **synchronously inside** `publish`: a slow or throwing subscriber slows or breaks the publisher's code path (a throw is reported via `process.nextTick` as an uncaught exception). Keep subscribers cheap.

```js run
// A model of diagnostics_channel: named channels, synchronous delivery, hasSubscribers,
// and tracingChannel's start/end/asyncEnd/error events. Simplified: no WeakRef channel
// lifetime, and the tracer handles only promises.
function createDC() {
  const channels = new Map();
  const channel = (name) => {
    if (!channels.has(name)) channels.set(name, { subs: [], get hasSubscribers() { return this.subs.length > 0; },
      publish(msg) { for (const s of [...this.subs]) s(msg, name); }, subscribe(fn) { this.subs.push(fn); } });
    return channels.get(name);
  };
  const tracingChannel = (name) => {
    const ev = ["start", "end", "asyncStart", "asyncEnd", "error"].map(e => [e, channel(`tracing:${name}:${e}`)]);
    const c = Object.fromEntries(ev);
    return {
      subscribe(h) { for (const [e, ch] of ev) if (h[e]) ch.subscribe(h[e]); },
      async tracePromise(fn, ctx) {
        c.start.publish(ctx);
        const p = fn(); c.end.publish(ctx);
        try { ctx.result = await p; c.asyncStart.publish(ctx); c.asyncEnd.publish(ctx); return ctx.result; }
        catch (e) { ctx.error = e; c.error.publish(ctx); c.asyncStart.publish(ctx); c.asyncEnd.publish(ctx); throw e; }
      },
    };
  };
  return { channel, tracingChannel, subscribe: (n, fn) => channel(n).subscribe(fn) };
}
const dc = createDC();
const log = [];
const orders = dc.channel("acme:orders:created");
log.push(`hasSubscribers before: ${orders.hasSubscribers}`);
dc.subscribe("acme:orders:created", (m, name) => log.push(`${name} -> ${JSON.stringify(m)}`));
orders.publish({ orderId: "o1", total: 30 });
const db = dc.tracingChannel("acme:db:query");
db.subscribe({ start: m => log.push(`start ${m.sql}`), end: () => log.push("end (sync part done)"), asyncEnd: m => log.push(m.error ? `asyncEnd after error` : `asyncEnd result=${m.result}`), error: m => log.push(`error ${m.error.message}`) });
await db.tracePromise(async () => 42, { sql: "select 1" });
await db.tracePromise(async () => { throw new Error("deadlock"); }, { sql: "update x" }).catch(() => {});
console.log(log.join("\n"));
```

## Event-loop utilisation (ELU)

`performance.eventLoopUtilization()` returns cumulative `{ idle, active, utilization }` in milliseconds since start, where `idle` is time spent blocked in the poll phase and `active` is everything else. Pass a previous sample to get the delta: `performance.eventLoopUtilization(prev)` or `eventLoopUtilization(now, prev)`. Utilisation = `active / (idle + active)`.

* ELU near 1.0 means the loop never waits for I/O: CPU-saturated, so latency queues build up. It is a better HPA/KEDA signal than CPU% for Node because a pod with 1 CPU request can show "50% CPU" while its single JS thread is at 100%.
* ELU and event-loop **delay** (`monitorEventLoopDelay`, lesson 02/02) answer different questions: "how busy" vs "how late". A loop can be 95% busy with small tasks and low delay, or 30% busy with one 2-second task and huge delay.
* Worker threads have their own: `worker.performance.eventLoopUtilization()`.
* Load shedding: `@fastify/under-pressure` returns 503 when ELU, delay, heap or RSS cross thresholds, so the LB retries elsewhere instead of queueing.

```js exercise id=elu-delta
// Cumulative samples (ms) as performance.eventLoopUtilization() returns them, taken every 5 s.
// Compute the utilisation of each 5 s window from consecutive samples (delta active /
// delta total), rounded to 2 decimals, and flag windows above 0.9 with " SHED".
// Expected:
// 0-5s elu=0.20
// 5-10s elu=0.60
// 10-15s elu=0.96 SHED
// 15-20s elu=0.30
const samples = [
  { idle: 0, active: 0 },
  { idle: 4000, active: 1000 },
  { idle: 6000, active: 4000 },
  { idle: 6200, active: 8800 },
  { idle: 9700, active: 10300 },
];
// TODO: print one line per window
```

```text expect id=elu-delta
0-5s elu=0.20
5-10s elu=0.60
10-15s elu=0.96 SHED
15-20s elu=0.30
```

```js solution id=elu-delta
const samples = [
  { idle: 0, active: 0 },
  { idle: 4000, active: 1000 },
  { idle: 6000, active: 4000 },
  { idle: 6200, active: 8800 },
  { idle: 9700, active: 10300 },
];
for (let i = 1; i < samples.length; i++) {
  const idle = samples[i].idle - samples[i - 1].idle, active = samples[i].active - samples[i - 1].active;
  const elu = active / (idle + active);
  console.log(`${(i - 1) * 5}-${i * 5}s elu=${elu.toFixed(2)}${elu > 0.9 ? " SHED" : ""}`);
}
```

## Deadlines with AbortSignal

```js
// one call, 2 s budget
await fetch(url, { signal: AbortSignal.timeout(2_000) });

// the request's own deadline AND a per-call budget AND client disconnect
const ac = new AbortController();
req.on("close", () => ac.abort());                         // client went away
const signal = AbortSignal.any([ac.signal, AbortSignal.timeout(800)]);   // 20.3+
try { return await fetch(url, { signal }); }
catch (e) {
  if (e.name === "TimeoutError") throw new AppError("upstream timeout", { status: 504, cause: e });
  if (e.name === "AbortError") return;                     // cancelled on purpose: nothing to report
  throw e;
}
```

Facts checked on Node 24: `AbortSignal.timeout(ms)` aborts with a `DOMException` named **`TimeoutError`**; `controller.abort()` without a reason aborts with **`AbortError`**; `fetch` rejects with that reason, so `e.name` tells you which fired. `AbortSignal.timeout` timers are unref'd: they do not keep the process alive. Pass signals all the way down: `fs.promises.readFile(p, { signal })`, `stream.pipeline(..., { signal })`, `events.once(em, "x", { signal })`, `setTimeout` from `node:timers/promises`, and most database drivers.

Deadline propagation across services: send the remaining budget (`x-request-deadline` or gRPC's `grpc-timeout`) so downstreams do not keep working on requests the caller already gave up on.

```js exercise id=abort-any
// Model AbortSignal.any: given sources that each fire at a time (ms) with a reason
// (null time = never fires), return { at, reason } of the first, or "completed" if the work
// (taking workMs) finishes first. Ties go to the earlier source in the list.
// Expected:
// fast upstream: completed at 120
// slow upstream: TimeoutError at 800
// client left: AbortError at 300
function firstAbort(sources, workMs) {
  // TODO
  return "completed at " + workMs;
}
const deadline = { at: 800, reason: "TimeoutError" };
console.log(`fast upstream: ${firstAbort([{ at: null, reason: "AbortError" }, deadline], 120)}`);
console.log(`slow upstream: ${firstAbort([{ at: null, reason: "AbortError" }, deadline], 2500)}`);
console.log(`client left: ${firstAbort([{ at: 300, reason: "AbortError" }, deadline], 2500)}`);
```

```text expect id=abort-any
fast upstream: completed at 120
slow upstream: TimeoutError at 800
client left: AbortError at 300
```

```js solution id=abort-any
function firstAbort(sources, workMs) {
  let first = null;
  for (const s of sources) if (s.at !== null && (first === null || s.at < first.at)) first = s;
  if (first === null || workMs < first.at) return `completed at ${workMs}`;
  return `${first.reason} at ${first.at}`;
}
const deadline = { at: 800, reason: "TimeoutError" };
console.log(`fast upstream: ${firstAbort([{ at: null, reason: "AbortError" }, deadline], 120)}`);
console.log(`slow upstream: ${firstAbort([{ at: null, reason: "AbortError" }, deadline], 2500)}`);
console.log(`client left: ${firstAbort([{ at: 300, reason: "AbortError" }, deadline], 2500)}`);
```

## Memory limits in containers

A container's memory limit (cgroup `memory.max`) is enforced by the kernel on **RSS**, not by V8. V8 only knows its own heap limit:

* Without flags, V8 picks the old-generation limit from the memory it is told about. Node reads the cgroup limit (`process.constrainedMemory()`, 19.6+, returns 0 when there is none) and current Node lines take it into account, but older versions and some cgroup v1 setups used **host RAM**: a pod limited to 1 GiB on a 64 GiB node could get a 4 GB heap limit and be OOM-killed (exit 137) long before V8 ever collects aggressively.
* Do not guess: inside the container, `node -p "v8.getHeapStatistics().heap_size_limit / 2**20"` prints the effective limit in MiB, and `process.constrainedMemory()` what Node saw.
* Set it explicitly: `--max-old-space-size=<MiB>` (about 75% of the limit), or in recent Node 24 releases `--max-old-space-size-percentage=75`, which computes it from the detected limit. Put it in `NODE_OPTIONS` in the Deployment so the image stays generic.
* The remaining 25% is for everything outside the old space: young generation (`--max-semi-space-size`), Buffers, native addons, code, thread stacks, the libuv pool and glibc malloc arenas. Services that stream many large Buffers need more headroom than pure-JSON APIs.
* `os.cpus().length` reports the host's cores: with a limit of 2 CPUs on a 32-core node it says 32. `os.availableParallelism()` (18.14+) respects CPU affinity, and only recent libuv versions look at cgroup CPU quotas, so check it inside the pod. Size worker pools and `UV_THREADPOOL_SIZE` from the CPU limit you set.

```js exercise id=heap-budget
// Compute a safe --max-old-space-size (MiB, floored to a multiple of 64) for a container:
// heap = limit * 0.75, but also leave at least `offHeapMb` for Buffers/native memory,
// i.e. heap <= limit - offHeapMb - semiSpaceMb*3 (young gen is about 3 semi-spaces).
// Take the smaller value. Print "limit=<n>Mi -> --max-old-space-size=<m>". Expected:
// limit=512Mi -> --max-old-space-size=384
// limit=2048Mi -> --max-old-space-size=1536
// limit=2048Mi -> --max-old-space-size=1152
function maxOldSpace({ limitMb, offHeapMb, semiSpaceMb = 16 }) {
  // TODO
  return 0;
}
for (const c of [{ limitMb: 512, offHeapMb: 64 }, { limitMb: 2048, offHeapMb: 256 }, { limitMb: 2048, offHeapMb: 800, semiSpaceMb: 32 }])
  console.log(`limit=${c.limitMb}Mi -> --max-old-space-size=${maxOldSpace(c)}`);
```

```text expect id=heap-budget
limit=512Mi -> --max-old-space-size=384
limit=2048Mi -> --max-old-space-size=1536
limit=2048Mi -> --max-old-space-size=1152
```

```js solution id=heap-budget
function maxOldSpace({ limitMb, offHeapMb, semiSpaceMb = 16 }) {
  const byRatio = limitMb * 0.75;
  const byHeadroom = limitMb - offHeapMb - semiSpaceMb * 3;
  return Math.floor(Math.min(byRatio, byHeadroom) / 64) * 64;
}
for (const c of [{ limitMb: 512, offHeapMb: 64 }, { limitMb: 2048, offHeapMb: 256 }, { limitMb: 2048, offHeapMb: 800, semiSpaceMb: 32 }])
  console.log(`limit=${c.limitMb}Mi -> --max-old-space-size=${maxOldSpace(c)}`);
```

(512: min(384, 400) = 384. 2048 with 256 off-heap: min(1536, 1744) = 1536. 2048 with 800 off-heap and 32 MiB semi-spaces: min(1536, 1152) = 1152.)

## Native addons and Node-API

* A native addon is a shared library (`.node`) loaded with `require`. Examples you will meet: `bcrypt`, `argon2`, `sharp`, `better-sqlite3`, `canvas`, `re2`, some Kafka and Oracle drivers.
* **Node-API (N-API)** is the C ABI that is stable across Node majors: an addon built against Node-API version N loads on every later Node without recompiling. The older approach (NAN, raw V8 APIs) broke on every major. `node-addon-api` is the C++ wrapper; **napi-rs** (Rust) and **neon** are popular for new addons.
* Build tooling: `node-gyp` (needs Python and a C++ toolchain at install time) or, better, **prebuilt binaries** per platform shipped via `prebuildify`/`prebuild-install` or optional dependencies per OS/arch (how `sharp`, `esbuild` and `@swc/core` ship). Alpine uses musl: you need `linux-musl` prebuilds or a build toolchain in the image; this is a common reason teams use `node:22-slim` over Alpine.
* Operational risks: a segfault in an addon kills the **whole process** (no JS exception to catch); memory it allocates is invisible to the V8 heap (RSS grows, heap flat); blocking work inside it blocks the loop unless it uses the thread pool (`napi_create_async_work`); addons must be context-aware to load in `worker_threads`; the permission model denies them unless `--allow-addons`; and a native install step is another supply-chain execution point.
* Alternatives: WebAssembly (portable, sandboxed, no build per platform), a child process, or a pure-JS library if fast enough.

## Interview check

**Q: What is diagnostics_channel and why would a library publish to it?**
> A synchronous in-process pub/sub for diagnostic events (`channel().publish`, `subscribe`, and `tracingChannel` for start/end/error spans). Publishing is nearly free without subscribers, and it gives APMs and OpenTelemetry a stable contract instead of monkey-patching modules, which breaks with ESM and bundlers. undici and Node's http module publish their own channels.

**Q: Event-loop utilisation vs event-loop delay vs CPU%?**
> ELU is the fraction of time the loop was not idle in poll; delay is how late timers fire; CPU% is process CPU across all threads. ELU near 1 means saturated; high delay means individual long tasks. For a single-threaded Node pod, ELU or in-flight requests is a better autoscaling signal than CPU%.

**Q: How do you put a timeout on an outbound call and also cancel it when the client disconnects?**
> `AbortSignal.any([controllerTiedToReqClose.signal, AbortSignal.timeout(ms)])` passed to `fetch`. Distinguish by `err.name`: `TimeoutError` means map to 504 and log, `AbortError` means the client left, so drop it.

**Q: A pod with a 1 GiB limit is OOMKilled while the heap graph looks fine. What do you check?**
> `v8.getHeapStatistics().heap_size_limit` inside the pod (V8 may have sized its heap from host RAM on older Node), RSS vs `heapUsed` vs `external` (Buffers, native addons), and set `--max-old-space-size` (or `--max-old-space-size-percentage`) to about 75% of the limit so GC works before the kernel kills the container.

**Q: What should you know about native addons as a senior?**
> Prefer Node-API addons (ABI stable across majors) with prebuilt binaries; watch for musl vs glibc on Alpine; a crash in native code takes down the process and its memory is outside the V8 heap; heavy native work must use async work on the pool; consider WebAssembly or a child process to isolate risk.
