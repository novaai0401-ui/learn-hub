---
title: "Profiling, memory leaks, heap snapshots and GC"
description: CPU profiling with --inspect, --cpu-prof and clinic, how V8's generational GC works, the common Node leak patterns, and the three-snapshot technique.
minutes: 17
objectives:
  - Profile CPU with --cpu-prof, --inspect and flame graphs and read the result
  - Explain V8's young/old generations, scavenges vs mark-compact, and the GC flags that matter
  - Recognise the common leak patterns and find them with heap snapshots
  - Interpret process.memoryUsage() fields against a container limit
---

## Explain it like I'm 10

Profiling measures where a program spends its time. Memory leaks are when memory keeps growing because the program holds on to things it no longer needs. Node's engine frees unreachable memory automatically, sorting objects by age. To find a leak, you take several snapshots of memory over time and compare them.

Think of a messy desk. Profiling is timing which jobs take you longest. A leak is keeping every old worksheet in a pile that never shrinks. Three photos of the desk taken an hour apart show which pile keeps growing.

Example: a cache object adds every user request and never removes any. After 1 million requests it holds 1 million entries. Comparing snapshots shows that Map growing.

**Words to know**
- **CPU profile**: a recording of which functions used CPU time.
- **--inspect / --cpu-prof**: flags for debugging and profiling.
- **Heap**: the memory area holding JavaScript objects.
- **Heap snapshot**: a record of all objects in the heap at a moment.
- **Generational GC**: frequent collection of new objects, rarer for old ones.
- **Retainer**: the reference keeping an object alive.

## CPU profiling

```bash
node --cpu-prof --cpu-prof-dir=/tmp/prof server.js     # writes .cpuprofile on exit; open in Chrome DevTools
node --inspect=127.0.0.1:9229 server.js                # attach DevTools (chrome://inspect) or VS Code
kill -USR1 <pid>                                       # enable the inspector on a running process
npx clinic doctor -- node server.js                    # triage: event loop, CPU, memory, handles
npx clinic flame  -- node server.js                    # flame graph (0x under the hood)
node --prof server.js && node --prof-process isolate-*.log   # V8 tick profiler, no DevTools needed
```

In Kubernetes: `kubectl port-forward pod/orders-7d9 9229` after enabling the inspector, bound to localhost only (an exposed inspector is remote code execution). For always-on production profiling use a sampling continuous profiler (Pyroscope, Datadog, Google Cloud Profiler) rather than attaching DevTools to a live pod.

Reading a flame graph: width = time on CPU; look for wide plateaus at the top (the functions actually burning CPU), e.g. `JSON.stringify` of a huge response, a regex, `bcrypt` sync, or a lodash `cloneDeep` in a hot path.

## V8's garbage collector

```text
 V8 heap
 ┌─────────────── young generation (semi-spaces, ~16-64 MB) ─────────────┐
 │ new objects allocated here; "scavenge" (copying, parallel) is fast      │
 │ objects surviving two scavenges are promoted                            │
 └──────────────────────────────────┬──────────────────────────────────────┘
                                    ▼
 ┌──────────────── old generation (up to --max-old-space-size) ───────────┐
 │ mark-sweep-compact, mostly concurrent/incremental (Orinoco)             │
 │ when it is near the limit: frequent full GCs, then                      │
 │ "FATAL ERROR: Reached heap limit Allocation failed - JS heap out of memory" │
 └─────────────────────────────────────────────────────────────────────────┘
 Outside the heap: Buffers/ArrayBuffers (external), native addon memory, code, stacks
```

* Generational hypothesis: most objects die young, so scavenges are cheap and frequent; promotion of request-scoped objects (because they live across awaits for a slow request) makes old-gen GCs more frequent.
* Flags: `--max-old-space-size=<MiB>` (heap cap; set to ~75% of the container memory limit), `--max-semi-space-size=<MiB>` (bigger young gen can reduce scavenges for allocation-heavy services; measure), `--trace-gc` (one line per GC), `--heapsnapshot-near-heap-limit=2` (auto-write snapshots before OOM), `--expose-gc` (tests only).
* `process.memoryUsage()`: `rss` (what the container limit counts), `heapTotal`/`heapUsed` (V8 heap), `external` and `arrayBuffers` (Buffers). RSS growing while `heapUsed` is flat means native or Buffer memory, not a JS leak.

## Leak patterns

1. **Unbounded caches**: a module-level `Map` keyed by user/request with no eviction. Use an LRU with max size and TTL.
2. **Listeners never removed**: per-request `emitter.on` (see the EventEmitter lesson). Symptom: `MaxListenersExceededWarning`.
3. **Closures capturing large objects**: a timer or callback that holds a reference to a whole request/response.
4. **Timers and intervals never cleared**, each holding its closure.
5. **Global arrays for "metrics"/"debug"** that only grow.
6. **Promises that never settle** stored in a map (e.g. request coalescing without timeouts).
7. **Unconsumed HTTP response bodies** and sockets kept by agents.

`WeakMap`/`WeakRef`/`FinalizationRegistry` help for metadata keyed by objects you do not own, not as a general cache.

## Finding a leak: three snapshots

1. Warm up the service, take heap snapshot **A** (DevTools Memory tab, `v8.writeHeapSnapshot()`, or `kill -USR2` with `--heapsnapshot-signal=SIGUSR2`).
2. Apply load that you suspect leaks, force or wait for GC, snapshot **B**.
3. Repeat, snapshot **C**.
4. In **C**, use "Objects allocated between A and B" / the Comparison view: objects that keep growing across snapshots, sorted by **retained size**. Follow the **retainers** path to the GC root (e.g. `Map` in `cache.js` ← module scope).

Snapshots pause the process and need roughly the heap size again in memory: take them on one instance pulled from the load balancer.

```js run
// Model of leak detection: compare object counts by type across three snapshots and
// flag types that grew monotonically by more than a threshold.
function diffSnapshots(snaps, threshold = 100) {
  const types = new Set(snaps.flatMap(s => Object.keys(s)));
  const rows = [];
  for (const t of types) {
    const counts = snaps.map(s => s[t] ?? 0);
    const monotonic = counts.every((c, i) => i === 0 || c >= counts[i - 1]);
    const growth = counts.at(-1) - counts[0];
    if (monotonic && growth > threshold) rows.push(`${t.padEnd(22)} ${counts.join(" -> ")}  (+${growth})`);
  }
  return rows.length ? rows.join("\n") : "no suspicious growth";
}
const A = { "(closure)": 18200, "Array": 9100, "IncomingMessage": 12, "SessionEntry": 1500, "Timeout": 40 };
const B = { "(closure)": 19900, "Array": 9050, "IncomingMessage": 9, "SessionEntry": 6500, "Timeout": 42 };
const C = { "(closure)": 21700, "Array": 9120, "IncomingMessage": 14, "SessionEntry": 11500, "Timeout": 41 };
console.log(diffSnapshots([A, B, C]));
```

`SessionEntry` growing by ~5,000 per load run (with closures growing alongside, held by them) is your suspect; its retainer path leads to the code that never evicts.

```js exercise id=lru-cache
// Fix the classic unbounded cache: implement an LRU with max entries using Map's
// insertion order. get() refreshes recency. Expected:
// keys after inserts: b,c,d
// get b -> 2
// keys after get b and set e: d,b,e
class LRU {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(k) {
    // TODO: refresh recency
    return this.map.get(k);
  }
  set(k, v) {
    // TODO: evict the least recently used when over max
    this.map.set(k, v);
  }
  keys() { return [...this.map.keys()].join(","); }
}
const c = new LRU(3);
for (const [k, v] of [["a", 1], ["b", 2], ["c", 3], ["d", 4]]) c.set(k, v);
console.log(`keys after inserts: ${c.keys()}`);
console.log(`get b -> ${c.get("b")}`);
c.set("e", 5);
console.log(`keys after get b and set e: ${c.keys()}`);
```

```text expect id=lru-cache
keys after inserts: b,c,d
get b -> 2
keys after get b and set e: d,b,e
```

```js solution id=lru-cache
class LRU {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(k) {
    if (!this.map.has(k)) return undefined;
    const v = this.map.get(k);
    this.map.delete(k); this.map.set(k, v);      // move to most-recent end
    return v;
  }
  set(k, v) {
    if (this.map.has(k)) this.map.delete(k);
    this.map.set(k, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);  // oldest first
  }
  keys() { return [...this.map.keys()].join(","); }
}
const c = new LRU(3);
for (const [k, v] of [["a", 1], ["b", 2], ["c", 3], ["d", 4]]) c.set(k, v);
console.log(`keys after inserts: ${c.keys()}`);
console.log(`get b -> ${c.get("b")}`);
c.set("e", 5);
console.log(`keys after get b and set e: ${c.keys()}`);
```

## Quick performance wins that come up in reviews

* Avoid sync APIs and big `JSON.stringify` in hot paths; stream large responses.
* Reuse connections (keep-alive agents, DB pools sized to the DB, not to request concurrency).
* Cache at the right layer (HTTP caching headers, CDN, Redis) with explicit invalidation.
* Keep functions monomorphic in hot loops (consistent object shapes), avoid `delete` on hot objects; V8's inline caches reward consistency.
* Measure with `autocannon` or k6 before and after; report p50/p99 and throughput, not averages.

## Interview check

**Q: How do you find a memory leak in a Node service?**
> Confirm it (heap used or RSS trending up across GCs), then take three heap snapshots under load on an isolated instance, compare object counts and retained sizes, and follow the retainer chain of the growing type to the code. `--heapsnapshot-near-heap-limit` captures one automatically before an OOM.

**Q: RSS grows but heapUsed is flat. What is it?**
> Memory outside the V8 heap: Buffers/ArrayBuffers (`external`, `arrayBuffers`), native addons, or allocator fragmentation. Look for buffered streams ignoring backpressure, large Buffer caches, or native modules.

**Q: Explain V8's generational GC in two sentences.**
> New objects go into a small young generation collected by fast copying scavenges; survivors are promoted to the old generation, collected by mostly concurrent mark-sweep-compact. Long-lived request objects and big caches increase old-gen pressure and pause times.

**Q: How do you size `--max-old-space-size` in a container?**
> Leave headroom for non-heap memory: about 75% of the container memory limit (e.g. 1536 MiB for a 2 GiB limit), then verify with RSS metrics under load.

**Q: How do you profile CPU in production safely?**
> A continuous sampling profiler, or `--cpu-prof` / an inspector session on one instance drained from the load balancer, accessed through port-forwarding with the inspector bound to localhost, never exposed.
