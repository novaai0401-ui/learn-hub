---
title: LRU cache
description: O(1) LRU with a hash map plus doubly linked list, the JavaScript Map insertion-order shortcut, TTL variants and LFU, and where caches live in front-end apps.
minutes: 16
objectives:
  - Implement an O(1) LRU cache with a Map and a doubly linked list
  - Explain the JS Map insertion-order shortcut and its trade-offs
  - Extend the design with TTL expiry, and contrast it with LFU
---

## Explain it like I'm 10

An LRU cache keeps a limited number of recent results and throws out the one not used for the longest time when full. It needs to look up and update in constant time.

**Picture it:** a short shelf of three toys next to your bed. When you play with a toy, you move it to the front. When a new toy arrives and the shelf is full, the toy at the back, the one you have not touched for longest, goes back in the toy box.

**Tiny example:** capacity 2. Put A, put B, get A (A moves to front), put C. B was least recently used, so B goes. Shelf: C, A.

In JavaScript, a Map remembers insertion order, so deleting and re-adding a key moves it to the "newest" end, a handy shortcut. The classic version uses a map plus a doubly linked list. A TTL variant also throws out entries that are too old.

**Words to know:**
- **Cache**: fast storage of recent results.
- **LRU**: least recently used.
- **Capacity**: the maximum number of entries.
- **Doubly linked list**: nodes with next and previous pointers, for O(1) moves.
- **TTL**: time to live, an expiry age.
- **LFU**: least frequently used, a different eviction rule.

## Requirements

`get(key)` returns the value or −1 and marks the key most recently used. `put(key, value)` inserts or updates, evicting the **least recently used** entry when over capacity. Both must be **O(1)**.

- A hash map alone gives O(1) lookup but no recency order.
- A list alone gives order but O(n) lookup.
- **Combine them**: map each key to its list node. A doubly linked list lets you unlink a node in O(1), because you have `prev`. Sentinel head and tail nodes remove the edge cases.

```text
  map: { a -> node_a, b -> node_b, c -> node_c }

  head <-> [c] <-> [b] <-> [a] <-> tail
          (MRU)            (LRU, evict this)
```

## The Map shortcut

JavaScript's `Map` iterates in **insertion order**, and deleting then re-setting a key moves it to the end. So `map.keys().next().value` is the LRU key. Each operation is O(1) average. It's valid and idiomatic in JavaScript, but many interviewers then ask for the linked-list version to prove you understand the mechanism.

```js run
class LRUMap {
  constructor(cap) { this.cap = cap; this.m = new Map(); }
  get(k) { if (!this.m.has(k)) return -1; const v = this.m.get(k); this.m.delete(k); this.m.set(k, v); return v; }
  put(k, v) {
    this.m.delete(k); this.m.set(k, v);
    if (this.m.size > this.cap) this.m.delete(this.m.keys().next().value);
  }
}
const c = new LRUMap(2);
c.put(1, 1); c.put(2, 2); const a = c.get(1); c.put(3, 3);
console.log(a, c.get(2), c.get(3), [...c.m.keys()].join(","));
```

## Exercise: LRU with a doubly linked list

Implement `LRUCache` with `get`, `put` and `keys()`, which lists the keys from MRU to LRU, using your own nodes and sentinels. Do not use Map ordering for recency. A Map is allowed only for key-to-node lookup.

```js exercise id=dsa-lru
class LRUCache {
  constructor(capacity) { this.cap = capacity; this.map = new Map(); }
  get(key) { return -1; }
  put(key, value) {}
  keys() { return []; }
}
const c = new LRUCache(2);
const out = [];
c.put(1, 1); c.put(2, 2);
out.push(c.get(1));
c.put(3, 3);
out.push(c.get(2));
c.put(4, 4);
out.push(c.get(1), c.get(3), c.get(4));
console.log(out.join(","), JSON.stringify(c.keys()));
const d = new LRUCache(2);
d.put("a", 1); d.put("b", 2); d.put("a", 10); d.put("c", 3);
console.log(d.get("a"), d.get("b"), JSON.stringify(d.keys()));
const one = new LRUCache(1);
one.put("x", 1); one.put("y", 2);
console.log(one.get("x"), one.get("y"), JSON.stringify(one.keys()));
```

```text expect id=dsa-lru
1,-1,-1,3,4 [4,3]
10 -1 ["a","c"]
-1 2 ["y"]
```

```js solution id=dsa-lru
class LRUCache {
  constructor(capacity) {
    this.cap = capacity; this.map = new Map();
    this.head = { prev: null, next: null }; this.tail = { prev: null, next: null };
    this.head.next = this.tail; this.tail.prev = this.head;
  }
  unlink(n) { n.prev.next = n.next; n.next.prev = n.prev; }
  pushFront(n) { n.next = this.head.next; n.prev = this.head; this.head.next.prev = n; this.head.next = n; }
  get(key) {
    const n = this.map.get(key);
    if (!n) return -1;
    this.unlink(n); this.pushFront(n);
    return n.value;
  }
  put(key, value) {
    let n = this.map.get(key);
    if (n) { n.value = value; this.unlink(n); this.pushFront(n); return; }
    n = { key, value, prev: null, next: null };
    this.map.set(key, n); this.pushFront(n);
    if (this.map.size > this.cap) { const lru = this.tail.prev; this.unlink(lru); this.map.delete(lru.key); }
  }
  keys() { const out = []; for (let n = this.head.next; n !== this.tail; n = n.next) out.push(n.key); return out; }
}
const c = new LRUCache(2);
const out = [];
c.put(1, 1); c.put(2, 2);
out.push(c.get(1));
c.put(3, 3);
out.push(c.get(2));
c.put(4, 4);
out.push(c.get(1), c.get(3), c.get(4));
console.log(out.join(","), JSON.stringify(c.keys()));
const d = new LRUCache(2);
d.put("a", 1); d.put("b", 2); d.put("a", 10); d.put("c", 3);
console.log(d.get("a"), d.get("b"), JSON.stringify(d.keys()));
const one = new LRUCache(1);
one.put("x", 1); one.put("y", 2);
console.log(one.get("x"), one.get("y"), JSON.stringify(one.keys()));
```

The node must store its **key**, so that on eviction you can delete it from the map.

## Exercise: LRU with TTL

Extend the Map-based LRU: `put(key, value, ttlMs)` with an injected `now()` clock. `get` treats expired entries as missing and deletes them lazily. `size()` purges the expired entries first, which is O(n) on that call, a documented trade-off.

```js exercise id=dsa-lru-ttl
class TTLCache {
  constructor(cap, now) { this.cap = cap; this.now = now; this.m = new Map(); }
  put(k, v, ttl) {}
  get(k) { return undefined; }
  size() { return 0; }
}
let t = 0;
const c = new TTLCache(3, () => t);
c.put("user", "ann", 100); c.put("flags", "on", 1000); c.put("cart", 2, 50);
t = 60;
console.log(c.get("cart"), c.get("user"), c.size());
c.put("theme", "dark", 1000); c.put("lang", "en", 1000);
console.log(c.get("flags"), c.get("user"), c.get("theme"), c.size());
t = 2000;
console.log(c.get("theme"), c.size());
```

```text expect id=dsa-lru-ttl
undefined ann 2
undefined ann dark 3
undefined 0
```

```js solution id=dsa-lru-ttl
class TTLCache {
  constructor(cap, now) { this.cap = cap; this.now = now; this.m = new Map(); }
  put(k, v, ttl) {
    this.m.delete(k);
    this.m.set(k, { v, exp: this.now() + ttl });
    if (this.m.size > this.cap) this.m.delete(this.m.keys().next().value);
  }
  get(k) {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (e.exp <= this.now()) { this.m.delete(k); return undefined; }
    this.m.delete(k); this.m.set(k, e);
    return e.v;
  }
  size() {
    for (const [k, e] of this.m) if (e.exp <= this.now()) this.m.delete(k);
    return this.m.size;
  }
}
let t = 0;
const c = new TTLCache(3, () => t);
c.put("user", "ann", 100); c.put("flags", "on", 1000); c.put("cart", 2, 50);
t = 60;
console.log(c.get("cart"), c.get("user"), c.size());
c.put("theme", "dark", 1000); c.put("lang", "en", 1000);
console.log(c.get("flags"), c.get("user"), c.get("theme"), c.size());
t = 2000;
console.log(c.get("theme"), c.size());
```

## Interview check

**Q: Why a doubly linked list rather than a singly linked one?**
> To unlink an arbitrary node in O(1) you need its predecessor. A singly linked list makes you search for it in O(n). A doubly linked node knows its `prev`.

**Q: Is the JavaScript Map trick really O(1)?**
> Yes on average. `delete` and `set` are O(1), and `keys().next()` returns the oldest live entry. V8's OrderedHashMap leaves deleted slots as holes until a rehash compacts them, and that cost is amortized. It's fine in production, but explain the mechanism.

**Q: LRU vs LFU?**
> LRU evicts the least recently used entry. It is simple, but a one-off scan pollutes it. LFU evicts the least frequently used entry, which suits stable hot sets but is slow to adapt. O(1) LFU uses frequency buckets of doubly linked lists plus a `minFreq` pointer. Real systems mix them: ARC, W-TinyLFU (Caffeine), Redis's approximated LRU and LFU.

**Q: Where are LRU caches in front-end stacks?**
> TanStack Query and SWR caches (with GC time), Apollo's normalised cache, memoisation (`reselect` v5's `lruMemoize`, the renamed `defaultMemoize`; v5's default memoizer is `weakMapMemoize`), Next.js's data and route caches, the browser HTTP cache, and service-worker runtime caching with `maxEntries` (Workbox's expiration plugin).

**Q: How do you make an LRU safe for concurrent use?**
> In browser JavaScript it's single-threaded, so it isn't an issue. In Node with workers, or in Java, guard it with a lock, or shard it into N segments each with its own lock (as ConcurrentHashMap does). Or use approximate LRU (sampled eviction, as Redis does) to avoid moving a node on every read.
