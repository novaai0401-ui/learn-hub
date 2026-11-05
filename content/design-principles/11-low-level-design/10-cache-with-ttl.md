---
title: A cache with TTL
description: The LLD walk-through for a time-based cache - lazy and active expiry, a min-heap of deadlines, capacity eviction combined with TTL, an injected clock, stale-while-revalidate and single-flight loading.
minutes: 20
objectives:
  - Implement per-entry TTL with lazy expiry plus a heap-based sweeper, driven by an injected clock
  - Combine TTL with LRU capacity eviction and explain which wins
  - Add read-through loading with single-flight and stale-while-revalidate, and name the failure modes
---

## Explain it like I'm 10

A TTL cache stores values for a limited time, then treats them as expired. This lesson designs one, including how to remove old items and how to avoid many callers fetching the same thing at once.

**Picture it:** a fridge where each item has a use-by sticker. You can check stickers when you open the fridge (lazy expiry), or do a weekly clean-out (active expiry). If the fridge is full, you also throw out the item you used least recently. And if five people want milk and there is none, only one goes to the shop and the others wait for them.

**Tiny example:** put "user 1" with a 10-second TTL at time 0. At time 5 it is returned. At time 11 it is treated as missing and removed. With stale-while-revalidate, at time 11 you can still serve the old value while fetching a fresh one in the background.

**Words to know:**
- **TTL**: time to live, how long a value stays valid.
- **Lazy expiry**: checking expiry when an item is read.
- **Active expiry**: a background sweeper removing expired items.
- **Min-heap**: a structure that always gives the earliest deadline first.
- **Injected clock**: time passed in, for testing.
- **Stale-while-revalidate**: serve old data while refreshing.
- **Single-flight**: only one load runs per key; others wait for it.

## 1. Requirements

`set(key, value, ttlMs?)` (a default TTL when omitted), `get(key)` returns the value only if it has
not expired, `delete(key)`, `size`; a maximum number of entries with LRU eviction; expired entries
must not be returned and must not leak memory forever; optional **read-through** `getOrLoad(key,
loader)` that calls the loader once per miss even under concurrent requests.

Ask about: absolute vs sliding expiry (does reading extend the TTL?), memory bound (entries or
bytes), stale serving (may we return an expired value while refreshing?), single process or
distributed (Redis already does TTL; this question is about the in-process design), thread safety in
Java.

## 2. Entities

```text
Entry(key, value, expiresAt)                «Clock» now()
TtlCache(capacity, defaultTtlMs, clock)
  map: key -> Entry                          O(1) lookup (and insertion order for LRU)
  expiryHeap: min-heap of (expiresAt, key)   cheapest next deadline first
«EvictionPolicy» (LRU by default)            «Loader» (key) -> Promise<value>
Stats: hits, misses, expirations, evictions
```

## 3. Interfaces

```text
get(key): V | undefined          set(key, value, ttlMs?)        delete(key)
getOrLoad(key, loader, ttlMs?): Promise<V>                      sweep(): number (expired removed)
```

## 4. Patterns and design decisions

- **Injected clock** (strategy for time) so expiry is testable without sleeping. This is the most
  important testability point in the question.
- **Lazy expiry**: check `expiresAt` on every `get`; expired means delete and miss. Cheap, but keys
  nobody reads again stay in memory.
- **Active expiry**: a periodic `sweep()` removes expired entries. Scanning everything is O(n); a
  **min-heap of deadlines** makes each sweep O(k log n) for k expired entries. When a key is
  overwritten, its old heap node becomes stale: store `expiresAt` in the entry and ignore heap nodes
  whose deadline no longer matches (lazy deletion), instead of searching the heap. Redis combines
  lazy expiry with sampling-based active expiry for the same reason.
- **Capacity + TTL**: TTL handles staleness, capacity handles memory. On insert at capacity, first
  drop expired entries, then evict the LRU one. A `Map` gives LRU order for free (delete and
  re-insert on access).
- **Decorator / proxy** for read-through (`getOrLoad`), metrics and logging, so the core stays
  simple.
- **Single-flight**: concurrent misses for the same key share one in-flight promise (prevents a cache
  stampede when a hot key expires).
- **Stale-while-revalidate**: serve the expired value for a grace period while one background
  refresh runs (what HTTP `Cache-Control: stale-while-revalidate`, SWR and TanStack Query do).

```typescript run
interface Clock { now(): number }
class MinHeap<T> {
  private a: T[] = [];
  constructor(private less: (x: T, y: T) => boolean) {}
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  push(x: T) { this.a.push(x); let i = this.a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!this.less(this.a[i], this.a[p])) break; [this.a[i], this.a[p]] = [this.a[p], this.a[i]]; i = p; } }
  pop(): T | undefined {
    const top = this.a[0], last = this.a.pop();
    if (this.a.length && last !== undefined) {
      this.a[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < this.a.length && this.less(this.a[l], this.a[m])) m = l;
        if (r < this.a.length && this.less(this.a[r], this.a[m])) m = r;
        if (m === i) break;
        [this.a[i], this.a[m]] = [this.a[m], this.a[i]]; i = m;
      }
    }
    return top;
  }
}
class TtlCache<V> {
  private map = new Map<string, { value: V; expiresAt: number }>();
  private heap = new MinHeap<{ key: string; expiresAt: number }>((x, y) => x.expiresAt < y.expiresAt);
  stats = { hits: 0, misses: 0, expired: 0, evicted: 0 };
  constructor(private capacity: number, private defaultTtl: number, private clock: Clock) {}
  get(key: string): V | undefined {
    const e = this.map.get(key);
    if (!e) { this.stats.misses++; return undefined; }
    if (e.expiresAt <= this.clock.now()) { this.map.delete(key); this.stats.expired++; this.stats.misses++; return undefined; }   // lazy expiry
    this.map.delete(key); this.map.set(key, e);          // LRU touch
    this.stats.hits++;
    return e.value;
  }
  set(key: string, value: V, ttl = this.defaultTtl) {
    const expiresAt = this.clock.now() + ttl;
    this.map.delete(key);
    if (this.map.size >= this.capacity) this.sweep();
    if (this.map.size >= this.capacity) { const lru = this.map.keys().next().value!; this.map.delete(lru); this.stats.evicted++; }
    this.map.set(key, { value, expiresAt });
    this.heap.push({ key, expiresAt });
  }
  sweep(): number {                                     // active expiry, O(k log n)
    let removed = 0;
    const now = this.clock.now();
    while (this.heap.size && this.heap.peek()!.expiresAt <= now) {
      const { key, expiresAt } = this.heap.pop()!;
      const e = this.map.get(key);
      if (e && e.expiresAt === expiresAt) { this.map.delete(key); removed++; this.stats.expired++; }   // ignore stale heap nodes
    }
    return removed;
  }
  keys() { return [...this.map.keys()]; }
}

let t = 0;
const cache = new TtlCache<string>(3, 1000, { now: () => t });
cache.set("a", "A"); cache.set("b", "B", 300); cache.set("c", "C", 5000);
t = 299; console.log(cache.get("b"), cache.get("a"));
t = 300; console.log(cache.get("b"), "| keys", cache.keys().join(","));
cache.set("a", "A2", 2000);                             // overwrite: the old heap node for "a" is now stale
t = 1500; console.log("sweep removed", cache.sweep(), "| a still", cache.get("a"));
cache.set("d", "D"); cache.set("e", "E");               // capacity 3: c is the LRU
console.log("keys", cache.keys().join(","), cache.stats);
```

## Read-through, single-flight and stale-while-revalidate

```typescript run
interface Clock { now(): number }
class LoadingCache<V> {
  private map = new Map<string, { value: V; freshUntil: number; staleUntil: number }>();
  private inflight = new Map<string, Promise<V>>();
  loads = 0;
  constructor(private ttl: number, private staleFor: number, private clock: Clock) {}
  private load(key: string, loader: (k: string) => Promise<V>): Promise<V> {
    const running = this.inflight.get(key);
    if (running) return running;                         // single-flight: share the in-flight load
    this.loads++;
    const p = loader(key).then((value) => {
      const now = this.clock.now();
      this.map.set(key, { value, freshUntil: now + this.ttl, staleUntil: now + this.ttl + this.staleFor });
      return value;
    }).finally(() => this.inflight.delete(key));          // a failed load is not cached
    this.inflight.set(key, p);
    return p;
  }
  async get(key: string, loader: (k: string) => Promise<V>): Promise<{ value: V; source: string }> {
    const e = this.map.get(key), now = this.clock.now();
    if (e && now < e.freshUntil) return { value: e.value, source: "fresh" };
    if (e && now < e.staleUntil) { void this.load(key, loader); return { value: e.value, source: "stale, refreshing" }; }
    return { value: await this.load(key, loader), source: "loaded" };
  }
  settled() { return Promise.all([...this.inflight.values()]); }
}

let t = 0, version = 1;
const loader = async (k: string) => { await Promise.resolve(); return `${k}@v${version}`; };
const c = new LoadingCache<string>(1000, 500, { now: () => t });
const burst = await Promise.all([1, 2, 3, 4, 5].map(() => c.get("price", loader)));
console.log(burst.map((r) => r.source).join(","), "| loads", c.loads);
version = 2; t = 1200;
console.log(await c.get("price", loader), "| loads", c.loads);
await c.settled();
console.log(await c.get("price", loader));
t = 5000;
console.log(await c.get("price", loader), "| loads", c.loads);
```

## 5. Extensions and failure modes

| Change or risk | Answer |
|---|---|
| Sliding expiry | on `get`, set `expiresAt = now + ttl` and push a new heap node (old nodes become stale) |
| Memory bound in bytes | track a size per entry; evict until under the budget; the capacity check becomes a loop |
| LFU or W-TinyLFU instead of LRU | an `EvictionPolicy` strategy; Caffeine (Java) uses W-TinyLFU for better hit rates |
| Thundering herd when many keys expire together | add jitter to TTLs (`ttl * (0.9 + 0.2 * rand)`), single-flight, stale-while-revalidate |
| Loader failures | do not cache the error (or cache briefly as negative caching), keep serving stale data if allowed |
| Invalidation on writes | write-through or delete-on-write; for multiple instances publish invalidation events, or keep TTLs short |
| Thread safety (Java) | `ConcurrentHashMap.compute` per key, or a lock striped by key; Caffeine and Guava `CacheBuilder` already solve it |
| Distributed | Redis with `SET key value PX ttl`; the local cache becomes a near-cache in front of it with a short TTL |

## Exercise: lazy expiry with an injected clock

Implement `get` and `set` so that an entry is returned only while `now < expiresAt`, expired entries
are deleted on access, and `ttlMs = 0` means "never expire". Count expirations.

```typescript exercise id=ttl-lazy
class Cache {
  private m = new Map<string, { v: string; exp: number }>();
  expirations = 0;
  constructor(private now: () => number) {}
  set(k: string, v: string, ttlMs: number) { /* TODO */ }
  get(k: string): string | undefined { return undefined; /* TODO */ }
  get size() { return this.m.size; }
}
let t = 0;
const c = new Cache(() => t);
c.set("session", "s1", 100); c.set("config", "cfg", 0); c.set("token", "tk", 50);
t = 49; console.log(c.get("token"), c.get("session"), c.get("config"));
t = 50; console.log(c.get("token"), c.size);
t = 1_000_000; console.log(c.get("session"), c.get("config"), c.size, c.expirations);
```

```text expect id=ttl-lazy
tk s1 cfg
undefined 2
undefined cfg 1 2
```

```typescript solution id=ttl-lazy
class Cache {
  private m = new Map<string, { v: string; exp: number }>();
  expirations = 0;
  constructor(private now: () => number) {}
  set(k: string, v: string, ttlMs: number) { this.m.set(k, { v, exp: ttlMs === 0 ? Infinity : this.now() + ttlMs }); }
  get(k: string): string | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (this.now() >= e.exp) { this.m.delete(k); this.expirations++; return undefined; }
    return e.v;
  }
  get size() { return this.m.size; }
}
let t = 0;
const c = new Cache(() => t);
c.set("session", "s1", 100); c.set("config", "cfg", 0); c.set("token", "tk", 50);
t = 49; console.log(c.get("token"), c.get("session"), c.get("config"));
t = 50; console.log(c.get("token"), c.size);
t = 1_000_000; console.log(c.get("session"), c.get("config"), c.size, c.expirations);
```

## Exercise: a sweeper that ignores stale deadlines

Keys can be overwritten with a new TTL. Implement `sweep(now)` using the sorted `deadlines` list (a
stand-in for the min-heap): pop deadlines `<= now` from the front, and delete the key **only if** its
current `exp` equals that deadline (otherwise the deadline is stale from an earlier `set`). Return the
deleted keys in deadline order.

```typescript exercise id=ttl-sweep
const entries = new Map<string, { v: string; exp: number }>();
let deadlines: { key: string; exp: number }[] = [];
function set(k: string, v: string, exp: number) {
  entries.set(k, { v, exp });
  deadlines.push({ key: k, exp });
  deadlines.sort((a, b) => a.exp - b.exp || a.key.localeCompare(b.key));
}
function sweep(now: number): string[] {
  return []; // TODO
}
set("a", "1", 10); set("b", "2", 20); set("c", "3", 30);
set("a", "1b", 40);                       // a's old deadline 10 is now stale
console.log(sweep(25).join(","), "|", [...entries.keys()].join(","));
console.log(sweep(45).join(","), "|", [...entries.keys()].join(","), "| pending deadlines", deadlines.length);
```

```text expect id=ttl-sweep
b | a,c
c,a | | pending deadlines 0
```

```typescript solution id=ttl-sweep
const entries = new Map<string, { v: string; exp: number }>();
let deadlines: { key: string; exp: number }[] = [];
function set(k: string, v: string, exp: number) {
  entries.set(k, { v, exp });
  deadlines.push({ key: k, exp });
  deadlines.sort((a, b) => a.exp - b.exp || a.key.localeCompare(b.key));
}
function sweep(now: number): string[] {
  const removed: string[] = [];
  while (deadlines.length && deadlines[0].exp <= now) {
    const { key, exp } = deadlines.shift()!;
    if (entries.get(key)?.exp === exp) { entries.delete(key); removed.push(key); }
  }
  return removed;
}
set("a", "1", 10); set("b", "2", 20); set("c", "3", 30);
set("a", "1b", 40);
console.log(sweep(25).join(","), "|", [...entries.keys()].join(","));
console.log(sweep(45).join(","), "|", [...entries.keys()].join(","), "| pending deadlines", deadlines.length);
```

## Exercise: single-flight loading

Implement `getOrLoad(key, loader)` so that concurrent calls for the same missing key share **one**
loader call, the value is cached after success, and a **failed** load is not cached (the next call
retries). Print the number of loader calls.

```typescript exercise id=single-flight
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
let calls = 0;
async function getOrLoad(key: string, loader: (k: string) => Promise<string>): Promise<string> {
  return loader(key); // TODO
}
let fail = true;
const loader = async (k: string) => { calls++; await Promise.resolve(); if (k === "flaky" && fail) { fail = false; throw new Error("db timeout"); } return k.toUpperCase(); };
const r1 = await Promise.all([getOrLoad("user", loader), getOrLoad("user", loader), getOrLoad("user", loader)]);
console.log(r1.join(","), "calls", calls);
console.log(await getOrLoad("user", loader), "calls", calls);
const r2 = await Promise.allSettled([getOrLoad("flaky", loader), getOrLoad("flaky", loader)]);
console.log(r2.map((r) => r.status).join(","), "calls", calls);
console.log(await getOrLoad("flaky", loader), "calls", calls, "inflight", inflight.size);
```

```text expect id=single-flight
USER,USER,USER calls 1
USER calls 1
rejected,rejected calls 2
FLAKY calls 3 inflight 0
```

```typescript solution id=single-flight
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
let calls = 0;
async function getOrLoad(key: string, loader: (k: string) => Promise<string>): Promise<string> {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let p = inflight.get(key);
  if (!p) {
    p = loader(key)
      .then((v) => { cache.set(key, v); return v; })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}
let fail = true;
const loader = async (k: string) => { calls++; await Promise.resolve(); if (k === "flaky" && fail) { fail = false; throw new Error("db timeout"); } return k.toUpperCase(); };
const r1 = await Promise.all([getOrLoad("user", loader), getOrLoad("user", loader), getOrLoad("user", loader)]);
console.log(r1.join(","), "calls", calls);
console.log(await getOrLoad("user", loader), "calls", calls);
const r2 = await Promise.allSettled([getOrLoad("flaky", loader), getOrLoad("flaky", loader)]);
console.log(r2.map((r) => r.status).join(","), "calls", calls);
console.log(await getOrLoad("flaky", loader), "calls", calls, "inflight", inflight.size);
```

## Interview check

**Q: Lazy vs active expiry: which do you implement?**
> Both. Lazy expiry (check on read) guarantees you never return a stale value and costs O(1), but
> keys that are never read again leak memory. An active sweeper removes them; a min-heap of
> deadlines makes it proportional to the number of expired keys, and stale heap nodes from
> overwritten keys are skipped by comparing deadlines. Redis does the same: lazy on access plus
> periodic sampling.

**Q: How do TTL and capacity eviction interact?**
> They solve different problems: TTL bounds staleness, capacity bounds memory. On insert at capacity,
> remove expired entries first, then evict by the policy (LRU via a `Map`'s insertion order, or LFU).
> An entry can leave either because it expired or because it was evicted, so track both in stats.

**Q: Why inject a clock into a cache?**
> Expiry depends on time. With a fake clock, tests move time forward instantly and check boundaries
> (exactly at the deadline, one millisecond before) deterministically, with no sleeps or flaky timers.

**Q: What is a cache stampede and how do you prevent it?**
> When a hot key expires, many concurrent requests miss together and all hit the database. Prevent it
> with single-flight (concurrent misses share one load), stale-while-revalidate (serve the old value
> while one refresh runs), jittered TTLs so keys do not expire together, and early probabilistic
> refresh.

**Q: Should a cache store failed loads?**
> Usually not, or only briefly (negative caching with a short TTL, useful for "not found" on a hot
> key). Remove the in-flight entry on failure so the next request retries, and if stale data is
> allowed, keep serving it while the source is down.
