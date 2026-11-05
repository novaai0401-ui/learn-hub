---
title: Cache strategies
description: Where caches live and the read/write patterns - cache-aside, read-through, write-through, write-behind and write-around.
minutes: 13
objectives:
  - Place caches at each layer (browser, CDN, app, distributed, DB)
  - Compare cache-aside, read-through, write-through, write-behind and write-around
  - Explain the race conditions of cache-aside and the delete-not-update rule
---

## Explain it like I'm 10

A cache is a small, fast store that keeps copies of data you will probably need again, so you do not have to fetch it from the slow database every time. The tricky part is deciding when to fill it and what to do when the data changes.

Think of your school desk and the library. Books you use every day sit on your desk (the cache); everything else is in the library (the database). Cache-aside means: check your desk first, and if the book is not there, walk to the library and bring a copy back. When a book gets a new edition, you throw away your desk copy rather than trying to scribble the changes in, so you fetch a fresh one next time.

Tiny example: you ask for "user 7" three times. The first is a miss (one database read); the next two are hits. That is 2 hits, 1 miss, 1 database read.

Words to know:
- **Cache**: a fast store of copies of data.
- **Hit / miss**: the data was in the cache / it was not.
- **Cache-aside**: the app checks the cache, and on a miss reads the database and fills the cache.
- **Write-through**: writing to the cache and database together.
- **Write-behind**: writing to the cache now and to the database later.
- **Write-around**: writing only to the database and letting reads fill the cache.
- **Race condition**: a bug where the result depends on which of two things happens first.

## Cache layers

```text
browser (HTTP cache, service worker) -> CDN -> API gateway -> app in-process (LRU)
   -> distributed cache (Redis/Memcached) -> DB buffer pool -> disk page cache
```

Every layer trades freshness for latency. In-process is fastest (~100 ns) but per replica and invalidation is hard; Redis is shared (~0.5 ms network) and is a dependency you must size and protect.

## Patterns

| Pattern | Read | Write | Notes |
|---|---|---|---|
| Cache-aside (lazy) | app checks cache, on miss reads DB and fills | app writes DB, then **deletes** the key | most common; cache can be down |
| Read-through | cache library loads from DB on miss | n/a | same as aside but encapsulated |
| Write-through | | write cache and DB synchronously | cache always warm; write latency up |
| Write-behind (write-back) | | write cache; flush to DB async | fast writes; risk of loss; ordering issues |
| Write-around | | write DB only; cache filled on read | avoids caching write-once data |

## The cache-aside race

Why **delete** instead of **update** on write: two concurrent writers can update the cache in the opposite order from the DB, leaving the cache permanently wrong. Even delete has a race (a slow reader fills an old value after the delete), which is why you also set a TTL, and some systems use delayed double-delete or versioned values.

```js run
// Demonstrate the update-on-write race: two writers, interleaved.
const db = { price: 10 }; const cache = { price: 10 };
// Writer A sets 20, writer B sets 30. DB order: A then B. Cache order: B then A.
db.price = 20;   // A
db.price = 30;   // B
cache.price = 30; // B updates cache
cache.price = 20; // A updates cache late (GC pause, slow network)
console.log("update-on-write -> db", db.price, "cache", cache.price, "STALE FOREVER");

// Same interleaving with delete-on-write: both delete, next read refills from DB.
const cache2 = { price: 10 };
delete cache2.price; delete cache2.price;
const read = k => (k in cache2 ? cache2[k] : (cache2[k] = db[k]));
console.log("delete-on-write -> db", db.price, "cache", read("price"));
```

## Exercise: cache-aside with stats

Implement `get(key)` using cache-aside over `db`, with `put(key, v)` writing DB then deleting the cache entry. Track `hits`, `misses` and `dbReads`, then print them.

```js exercise id=sd-cache-aside
const db = { a: 1, b: 2 };
const cache = new Map();
const stats = { hits: 0, misses: 0, dbReads: 0 };
function get(key) {
  // TODO
  stats.dbReads++; return db[key];
}
function put(key, v) {
  // TODO
  db[key] = v;
}
get("a"); get("a"); get("b"); put("a", 5); console.log(get("a")); get("a");
console.log(stats);
```

```text expect id=sd-cache-aside
5
{
  "hits": 2,
  "misses": 3,
  "dbReads": 3
}
```

```js solution id=sd-cache-aside
const db = { a: 1, b: 2 };
const cache = new Map();
const stats = { hits: 0, misses: 0, dbReads: 0 };
function get(key) {
  if (cache.has(key)) { stats.hits++; return cache.get(key); }
  stats.misses++; stats.dbReads++;
  const v = db[key]; cache.set(key, v); return v;
}
function put(key, v) {
  db[key] = v;
  cache.delete(key);
}
get("a"); get("a"); get("b"); put("a", 5); console.log(get("a")); get("a");
console.log(stats);
```

## Interview check

**Q: Why delete the cache key on write instead of updating it?**
> Concurrent writers can apply cache updates in a different order from DB commits, leaving a permanently stale value. Deleting makes the next reader load the committed value; a TTL bounds any remaining race.

**Q: When is write-behind appropriate?**
> When write latency matters and short-term loss is acceptable or the cache is durable (e.g. counters, analytics, likes). You need batching, ordering per key and crash recovery.

**Q: What is the downside of write-through?**
> Every write pays both latencies, and you cache data that may never be read; combine with TTLs.

**Q: In-process vs distributed cache?**
> In-process is fastest and has no network dependency but duplicates memory per replica and is hard to invalidate. Distributed is shared and consistent across replicas but adds a network hop and a failure mode. A two-tier (near cache + Redis) setup is common.

**Q: What if Redis goes down in a cache-aside design?**
> Requests fall through to the DB, which may not survive the full load. Protect with circuit breakers, request coalescing, rate limiting to the DB, and a replicated cache cluster.
