---
title: Invalidation, eviction and stampedes
description: TTLs, event-driven invalidation, LRU/LFU eviction, and protecting the origin from cache stampedes and hot keys.
minutes: 15
objectives:
  - Choose between TTL, explicit and event-driven (CDC) invalidation
  - Implement LRU and compare it with LFU and Redis approximations
  - Prevent stampedes with request coalescing, early refresh and jittered TTLs
---

## Explain it like I'm 10

A cache is only useful if its copies are correct and if the right things stay in it. Invalidation is removing copies that went out of date. Eviction is choosing what to throw out when the cache is full. Stampedes are what happens when a popular copy disappears and everyone rushes to the database at once.

Think of a fridge. Milk has a use-by date (a TTL). When the fridge is full, you throw out what you have not touched for longest (LRU) or what you rarely use (LFU). And if the whole family finds the milk gone at the same moment, you do not want five people running to the shop; one goes and the others wait.

Tiny example: a cache holds 2 items. You use A, then B, then A again, then add C. B was used least recently, so B is thrown out.

Words to know:
- **Invalidation**: removing or replacing cached data that is no longer correct.
- **TTL**: time to live, how long an entry stays before it expires.
- **Eviction**: removing entries to make room.
- **LRU**: least recently used, throw out what was touched longest ago.
- **LFU**: least frequently used, throw out what is used least often.
- **Cache stampede**: many requests missing at once and overwhelming the database.
- **Request coalescing**: letting one request fetch while the others wait for its answer.
- **Hot key**: one cache entry that gets a huge share of traffic.

## Invalidation options

| Approach | How | Trade-off |
|---|---|---|
| TTL only | expire after N seconds | simple; bounded staleness |
| Explicit delete | writer deletes key | must know every key derived from the data |
| Event-driven | consume DB change events (CDC via Debezium/outbox) and delete keys | decoupled, reliable; adds pipeline lag |
| Versioned keys | key includes version (`user:42:v7`) | no delete needed; old keys age out |

"There are only two hard things in computer science: cache invalidation and naming things" (Phil Karlton) is a joke because derived keys (lists, aggregates) make explicit invalidation hard.

## Eviction

- **LRU:** evict least recently used. Hash map + doubly linked list = O(1). Weakness: one scan of cold data flushes the hot set.
- **LFU:** evict least frequently used, usually with decay. Better for stable popularity.
- **Redis:** `maxmemory-policy` options include `allkeys-lru`, `allkeys-lfu`, `volatile-ttl`, `noeviction`; Redis LRU/LFU are **approximated** by sampling `maxmemory-samples` keys (default 5).
- Caffeine (Java) uses W-TinyLFU, combining a small LRU window with frequency admission.

```js run
// LRU using Map insertion order: re-insert on access, evict the first key.
class LRU {
  constructor(cap) { this.cap = cap; this.m = new Map(); }
  get(k) {
    if (!this.m.has(k)) return undefined;
    const v = this.m.get(k); this.m.delete(k); this.m.set(k, v); return v;
  }
  set(k, v) {
    if (this.m.has(k)) this.m.delete(k);
    else if (this.m.size >= this.cap) this.m.delete(this.m.keys().next().value);
    this.m.set(k, v);
  }
  keys() { return [...this.m.keys()].join(","); }
}
const c = new LRU(3);
c.set("a", 1); c.set("b", 2); c.set("c", 3);
c.get("a");            // a becomes most recent
c.set("d", 4);         // evicts b
console.log(c.keys());
```

## Stampedes (dogpile) and hot keys

When a hot key expires, thousands of requests miss at once and all hit the DB.

- **Request coalescing / single-flight:** only one loader per key; others await its promise.
- **Probabilistic early refresh (XFetch):** refresh before expiry with increasing probability.
- **Jittered TTLs:** `ttl = base ± random` so keys written together do not expire together.
- **Stale-while-revalidate:** serve stale and refresh in the background.
- **Hot keys:** replicate the key to N suffixes (`key#0..7`) and read a random one, or use a near cache in-process.

```js run
// Single-flight: concurrent misses share one DB load.
let dbCalls = 0;
const inflight = new Map();
async function loadFromDb(k) { dbCalls++; await new Promise(r => setTimeout(r, 10)); return k.toUpperCase(); }
function singleFlight(k) {
  if (!inflight.has(k)) inflight.set(k, loadFromDb(k).finally(() => inflight.delete(k)));
  return inflight.get(k);
}
const results = await Promise.all(Array.from({ length: 100 }, () => singleFlight("hot")));
console.log(results[0], "db calls:", dbCalls);
```

## Exercise: LFU eviction

Implement `LFU(cap)` with `get` and `set`. Evict the key with the lowest access count (a `set` of a new key counts as 1 access; `get` and updating `set` increment). Break ties by evicting the **least recently used** among them. Print the keys left (sorted) after the sequence.

```js exercise id=sd-lfu
class LFU {
  constructor(cap) { this.cap = cap; this.m = new Map(); this.tick = 0; } // k -> {v, n, t}
  get(k) { /* TODO */ return undefined; }
  set(k, v) { /* TODO */ this.m.set(k, { v, n: 1, t: this.tick++ }); }
}
const c = new LFU(2);
c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3); // evicts b (n=1)
c.get("c"); c.get("c"); c.set("d", 4);                    // a n=2, c n=3 -> evict a
console.log([...c.m.keys()].sort().join(","));
```

```text expect id=sd-lfu
c,d
```

```js solution id=sd-lfu
class LFU {
  constructor(cap) { this.cap = cap; this.m = new Map(); this.tick = 0; }
  get(k) {
    const e = this.m.get(k); if (!e) return undefined;
    e.n++; e.t = this.tick++; return e.v;
  }
  set(k, v) {
    const e = this.m.get(k);
    if (e) { e.v = v; e.n++; e.t = this.tick++; return; }
    if (this.m.size >= this.cap) {
      let victim = null;
      for (const [key, x] of this.m) {
        if (!victim || x.n < victim[1].n || (x.n === victim[1].n && x.t < victim[1].t)) victim = [key, x];
      }
      this.m.delete(victim[0]);
    }
    this.m.set(k, { v, n: 1, t: this.tick++ });
  }
}
const c = new LFU(2);
c.set("a", 1); c.set("b", 2); c.get("a"); c.set("c", 3);
c.get("c"); c.get("c"); c.set("d", 4);
console.log([...c.m.keys()].sort().join(","));
```

## Interview check

**Q: How do you keep a cache consistent with the database?**
> Pick a staleness budget. Use cache-aside with delete-on-write plus TTL, and for reliability drive invalidation from the DB change stream (CDC/outbox) so no write path forgets. Strong consistency from a cache is rarely worth it; read from the primary for read-your-writes where needed.

**Q: What is a cache stampede and how do you prevent it?**
> Many concurrent misses for an expired hot key overload the backend. Use single-flight/locking, early probabilistic refresh, stale-while-revalidate and jittered TTLs.

**Q: LRU vs LFU?**
> LRU adapts quickly to change but a scan pollutes it. LFU protects consistently popular items but needs aging to forget old popularity. Hybrid (W-TinyLFU) gets both.

**Q: How does Redis implement LRU?**
> Approximately: on eviction it samples `maxmemory-samples` keys and evicts the best candidate from a pool, avoiding a global linked list. LFU uses a logarithmic counter with decay.

**Q: How do you handle a single extremely hot key?**
> Near cache in-process with a short TTL, key replication across shards with random suffixes, and coalescing; at the CDN, cache it at the edge.
