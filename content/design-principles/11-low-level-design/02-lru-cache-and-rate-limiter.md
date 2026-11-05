---
title: LRU cache and rate limiter
description: Two LLD favourites that mix data structures with design - an O(1) LRU cache with a pluggable eviction policy, and token-bucket and sliding-window rate limiters with an injected clock.
minutes: 18
objectives:
  - Implement an O(1) LRU with a hash map and doubly linked list (and the JS Map shortcut)
  - Implement token bucket and sliding window log limiters
  - Discuss distributed rate limiting trade-offs
---

## Explain it like I'm 10

Two classic design questions. An LRU cache keeps recently used things and throws out the least recently used when full. A rate limiter stops anyone making too many requests too quickly.

**Picture it:** an LRU cache is a small desk with room for three books. When you need a fourth, you put away the one you have not touched longest. A rate limiter is a sweet jar that refills one sweet every minute up to five; you can take sweets only if there are some in the jar.

**Tiny example:** cache size 2: add A, add B, use A, add C. B was least recently used, so B goes. For a fixed window of 5 per minute, someone can send 5 at 12:00:59 and 5 more at 12:01:00, 10 in two seconds, which is the boundary burst that sliding windows fix.

**Words to know:**
- **Cache**: fast storage for recently used data.
- **LRU**: least recently used, the eviction rule.
- **Eviction**: removing an item to make room.
- **O(1)**: takes the same time no matter how big.
- **Token bucket**: a bucket refilled at a steady rate; each request takes a token.
- **Fixed / sliding window**: count per clock period / per rolling period.
- **Injected clock**: time passed in, so tests can control it.

## LRU cache

Requirements: `get(key)` and `put(key, value)` in O(1); capacity N; evict the **least recently used**
on overflow; `get` counts as a use. Classic structure: a hash map from key to node, plus a doubly
linked list ordered by recency (head = most recent).

```text
map: { a -> node, b -> node, c -> node }
list: HEAD <-> c <-> a <-> b <-> TAIL     get(b): unlink b, insert after HEAD
                         evict = TAIL.prev
```

```typescript run
class LinkedNode<K, V> { prev?: LinkedNode<K, V>; next?: LinkedNode<K, V>; constructor(public key: K, public value: V) {} }

class LRUCache<K, V> {
  private map = new Map<K, LinkedNode<K, V>>();
  private head = new LinkedNode<K, V>(null as K, null as V);   // sentinels remove edge cases
  private tail = new LinkedNode<K, V>(null as K, null as V);
  constructor(private capacity: number, private onEvict?: (k: K, v: V) => void) {
    if (capacity < 1) throw new Error("capacity must be >= 1");
    this.head.next = this.tail; this.tail.prev = this.head;
  }
  get(key: K): V | undefined {
    const n = this.map.get(key);
    if (!n) return undefined;
    this.unlink(n); this.pushFront(n);
    return n.value;
  }
  put(key: K, value: V) {
    const existing = this.map.get(key);
    if (existing) { existing.value = value; this.unlink(existing); this.pushFront(existing); return; }
    if (this.map.size === this.capacity) {
      const lru = this.tail.prev!;
      this.unlink(lru); this.map.delete(lru.key); this.onEvict?.(lru.key, lru.value);
    }
    const n = new LinkedNode(key, value);
    this.map.set(key, n); this.pushFront(n);
  }
  keys() { const out: K[] = []; for (let n = this.head.next; n && n !== this.tail; n = n.next) out.push(n.key); return out; }
  private unlink(n: LinkedNode<K, V>) { n.prev!.next = n.next; n.next!.prev = n.prev; }
  private pushFront(n: LinkedNode<K, V>) { n.next = this.head.next; n.prev = this.head; this.head.next!.prev = n; this.head.next = n; }
}

const evicted: string[] = [];
const cache = new LRUCache<string, number>(3, (k) => evicted.push(k));
cache.put("a", 1); cache.put("b", 2); cache.put("c", 3);
cache.get("a");                 // a becomes most recent
cache.put("d", 4);              // evicts b
cache.put("c", 30);             // update moves c to front
cache.put("e", 5);              // evicts a
console.log(cache.keys().join(","), "evicted:", evicted.join(","), cache.get("b"));
```

**JS shortcut**: `Map` iterates in insertion order, so delete-and-reinsert on access and evict
`map.keys().next().value` gives an O(1) LRU in a few lines. Say so in an interview, then show you
know the linked-list version. Java's equivalent is `LinkedHashMap(cap, 0.75f, true)` with
`removeEldestEntry` overridden.

Design extensions: TTL per entry (store `expiresAt`, check on `get`, inject a clock), size-based
capacity (sum of byte sizes), **eviction policy as a strategy** (LRU, LFU, FIFO), thread safety in
Java (a lock, or Caffeine, which uses W-TinyLFU), stampede protection (single-flight: concurrent misses
for one key share one load).

## Rate limiter

Requirements: limit each client to N requests per window; respond 429 with `Retry-After` when
exceeded.

| Algorithm | Idea | Trade-offs |
|---|---|---|
| Fixed window counter | count per `floor(t / window)` | cheap; allows up to 2N at a window boundary |
| Sliding window log | store timestamps; count those in `(t - window, t]` | exact; memory O(N) per client |
| Sliding window counter | weight previous window's count by overlap | approximate, O(1) memory; Cloudflare uses it |
| Token bucket | tokens refill at rate r up to capacity b; each request spends one | allows bursts up to b, smooth average r; used by AWS API Gateway and Stripe |
| Leaky bucket | queue drained at a fixed rate | smooth output; adds latency |

```typescript run
interface Clock { now(): number }   // milliseconds
interface RateLimiter { tryAcquire(clientId: string): boolean }

class TokenBucket implements RateLimiter {
  private buckets = new Map<string, { tokens: number; last: number }>();
  constructor(private capacity: number, private refillPerSec: number, private clock: Clock) {}
  tryAcquire(id: string) {
    const now = this.clock.now();
    const b = this.buckets.get(id) ?? { tokens: this.capacity, last: now };
    b.tokens = Math.min(this.capacity, b.tokens + ((now - b.last) / 1000) * this.refillPerSec);   // lazy refill
    b.last = now;
    const ok = b.tokens >= 1;
    if (ok) b.tokens -= 1;
    this.buckets.set(id, b);
    return ok;
  }
}

class SlidingWindowLog implements RateLimiter {
  private logs = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number, private clock: Clock) {}
  tryAcquire(id: string) {
    const now = this.clock.now();
    const log = (this.logs.get(id) ?? []).filter((t) => t > now - this.windowMs);
    const ok = log.length < this.limit;
    if (ok) log.push(now);
    this.logs.set(id, log);
    return ok;
  }
}

let t = 0;
const clock: Clock = { now: () => t };
const tb = new TokenBucket(3, 1, clock);
const burst = [1, 2, 3, 4].map(() => (tb.tryAcquire("u1") ? "ok" : "429"));
t = 1500;
const later = [1, 2].map(() => (tb.tryAcquire("u1") ? "ok" : "429"));
console.log("token bucket:", burst.join(" "), "| after 1.5s:", later.join(" "));

t = 0;
const sw = new SlidingWindowLog(2, 1000, clock);
const trace: string[] = [];
for (const at of [0, 100, 200, 999, 1001, 1101]) { t = at; trace.push(`${at}:${sw.tryAcquire("u1") ? "ok" : "429"}`); }
console.log("sliding log:", trace.join(" "));
```

**Distributed**: with many API instances, local counters let a client get N per instance. Options:
a central store (Redis `INCR` + `EXPIRE` for fixed windows, or a Lua script for an atomic token
bucket), sticky routing by client, or an approximate approach with local limits of N / instances.
Fail **open** or **closed** if Redis is down is a product decision. Return `RateLimit-*` headers
(IETF draft) and `Retry-After`.

## Exercise: LRU with Map

Implement `MapLRU` using only a JS `Map` (insertion order) with `get`, `put` and `keys()` (oldest
first). Same behaviour as the lesson's cache.

```typescript exercise id=map-lru
class MapLRU<K, V> {
  private m = new Map<K, V>();
  constructor(private cap: number) {}
  get(k: K): V | undefined { return this.m.get(k); }  // TODO: refresh recency
  put(k: K, v: V) { this.m.set(k, v); }                // TODO: refresh + evict
  keys() { return [...this.m.keys()]; }
}

const c = new MapLRU<string, number>(2);
c.put("a", 1); c.put("b", 2);
c.get("a");
c.put("c", 3);
console.log(c.keys().join(","), c.get("b"));
c.put("a", 10);
c.put("d", 4);
console.log(c.keys().join(","), c.get("a"));
```

```text expect id=map-lru
a,c undefined
a,d 10
```

```typescript solution id=map-lru
class MapLRU<K, V> {
  private m = new Map<K, V>();
  constructor(private cap: number) {}
  get(k: K): V | undefined {
    if (!this.m.has(k)) return undefined;
    const v = this.m.get(k)!;
    this.m.delete(k); this.m.set(k, v);
    return v;
  }
  put(k: K, v: V) {
    if (this.m.has(k)) this.m.delete(k);
    else if (this.m.size === this.cap) this.m.delete(this.m.keys().next().value as K);
    this.m.set(k, v);
  }
  keys() { return [...this.m.keys()]; }
}

const c = new MapLRU<string, number>(2);
c.put("a", 1); c.put("b", 2);
c.get("a");
c.put("c", 3);
console.log(c.keys().join(","), c.get("b"));
c.put("a", 10);
c.put("d", 4);
console.log(c.keys().join(","), c.get("a"));
```

## Exercise: fixed window limiter and its boundary burst

Implement `FixedWindow(limit, windowMs, clock)` and show the boundary problem: with limit 3 per
second, requests at 900, 950, 999, 1000, 1001, 1002 ms all pass (6 in about 100 ms).

```typescript exercise id=fixed-window
interface Clock { now(): number }
class FixedWindow {
  private counts = new Map<string, { window: number; count: number }>();
  constructor(private limit: number, private windowMs: number, private clock: Clock) {}
  tryAcquire(id: string): boolean {
    return true; // TODO
  }
}

let t = 0;
const fw = new FixedWindow(3, 1000, { now: () => t });
const out: string[] = [];
for (const at of [900, 950, 999, 1000, 1001, 1002, 1003]) { t = at; out.push(fw.tryAcquire("u") ? "ok" : "429"); }
console.log(out.join(" "));
```

```text expect id=fixed-window
ok ok ok ok ok ok 429
```

```typescript solution id=fixed-window
interface Clock { now(): number }
class FixedWindow {
  private counts = new Map<string, { window: number; count: number }>();
  constructor(private limit: number, private windowMs: number, private clock: Clock) {}
  tryAcquire(id: string): boolean {
    const window = Math.floor(this.clock.now() / this.windowMs);
    const c = this.counts.get(id);
    const entry = c && c.window === window ? c : { window, count: 0 };
    if (entry.count >= this.limit) { this.counts.set(id, entry); return false; }
    entry.count++;
    this.counts.set(id, entry);
    return true;
  }
}

let t = 0;
const fw = new FixedWindow(3, 1000, { now: () => t });
const out: string[] = [];
for (const at of [900, 950, 999, 1000, 1001, 1002, 1003]) { t = at; out.push(fw.tryAcquire("u") ? "ok" : "429"); }
console.log(out.join(" "));
```

## Interview check

**Q: How do you get O(1) for both get and put in an LRU cache?**
> A hash map for O(1) lookup of list nodes and a doubly linked list for O(1) move-to-front and
> eviction from the tail; sentinel nodes avoid null checks.

**Q: Why does a JS `Map` work as an LRU?**
> It preserves insertion order; deleting and re-inserting a key moves it to the end, and the first key
> from `keys()` is the least recently used.

**Q: Token bucket vs sliding window log?**
> Token bucket allows controlled bursts up to its capacity with O(1) state per client; the sliding log
> is exact over the window but stores a timestamp per request.

**Q: What is the fixed-window boundary problem?**
> A client can send the full limit at the end of one window and again at the start of the next,
> getting up to twice the limit in a short span. Sliding windows or token buckets fix it.

**Q: How do you rate limit across many server instances?**
> Share state in a fast store (Redis with atomic INCR/EXPIRE or a Lua token-bucket script), or route a
> client consistently to one instance; decide whether to fail open or closed when the store is down.
