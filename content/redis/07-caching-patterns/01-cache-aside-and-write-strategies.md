---
title: Cache-aside, write-through and write-behind
description: The three classic ways to put Redis in front of a database, how each handles reads, writes and consistency, and how to invalidate.
minutes: 13
objectives:
  - Implement cache-aside reads with a TTL and invalidate on write
  - Compare cache-aside, read-through, write-through and write-behind
  - Explain the race that makes "update cache on write" dangerous and why delete is preferred
---

## Explain it like I'm 10

A cache keeps a fast copy of data from a slow database. There are a few classic ways to keep the copy and the original in step when reading and writing.

Think of a class whiteboard with today's lunch menu copied from the kitchen's book.
- **Cache-aside**: when someone asks, look at the board; if it is blank, check the book and write it up.
- **Write-through**: whenever the kitchen changes the book, it updates the board at the same time.
- **Write-behind**: the kitchen writes on the board first and updates the book later; fast, but if the board is wiped, changes could be lost.

Tiny example: GET product:7 misses, so the app reads the database, stores it in Redis with a 5-minute TTL, and returns it. When the price changes, the app updates the database and deletes the cached copy.

**Words to know**
- **Cache hit / miss**: found in the cache, or not.
- **Cache-aside (lazy loading)**: the app fills the cache on a miss.
- **Write-through**: write to cache and database together.
- **Write-behind (write-back)**: write to cache, save to database later.
- **Invalidation**: removing or updating stale cached data.
- **Consistency**: how closely the cache matches the database.

## Cache-aside (lazy loading)

The application owns the logic; Redis knows nothing about the database.

```text
read(id):
  v = GET user:{id}
  if v != nil: return v                 # hit
  v = db.select(id)                     # miss
  SET user:{id} v EX 300                # populate with a TTL
  return v

write(id, data):
  db.update(id, data)
  DEL user:{id}                         # invalidate, next read repopulates
```

```redis run
GET user:42
SET user:42 "Ann|ann@example.com" EX 300
GET user:42
TTL user:42
DEL user:42
GET user:42
```

Pros: only requested data is cached; a Redis outage degrades to slower reads. Cons: the first read is
always a miss, and the cache can be stale until TTL or invalidation.

### Why delete rather than update on write?

Two writers race: A writes DB = 1, B writes DB = 2, B sets cache = 2, A sets cache = 1. The cache now
says 1 forever (until TTL). Deleting is idempotent — whichever order the deletes land in, the next read
loads the truth. A residual race still exists (a slow reader repopulating an old value just after the
delete), which is why every cached key should also carry a TTL as a safety net, and some teams use a
**delayed double delete** or invalidate from the database change stream (CDC).

## The other strategies

| Strategy | Read path | Write path | Consistency | Risk |
|---|---|---|---|---|
| Cache-aside | app checks cache, loads DB on miss | app writes DB, deletes key | eventual (TTL bound) | stale reads, cold start |
| Read-through | cache library loads DB on miss | as cache-aside | same | ties you to a cache provider |
| Write-through | always hits cache | write cache **and** DB synchronously | strong-ish | slower writes, caches unread data |
| Write-behind (write-back) | always hits cache | write cache, flush DB asynchronously | weak | **data loss** if cache dies before flush |
| Refresh-ahead | always hits cache | background refresh before expiry | good for hot keys | wasted refreshes |

Write-behind is often built with a Redis list or stream as the flush queue: `HSET` the object, `RPUSH
dirty <id>`, and a worker batches dirty IDs into the database.

## What to cache, and how

* Cache **derived, read-heavy** data: rendered pages, profile objects, aggregates, permission sets.
* Store objects as a **hash** when callers read single fields; as a serialized string when they always
  need the whole object.
* Put a **version** in the key (`v3:user:42`) so a deploy with a new format does not read old blobs.
* Cache **negative results** briefly (`SET user:999 "__none__" EX 30`) to stop repeated misses for IDs
  that do not exist (cache penetration).

## Exercise: cache-aside round trip

Simulate: a miss on `product:7`, populating it with `"Lamp|1999"` for 600 seconds, a hit, then a write
that invalidates it, and a final miss.

```redis exercise id=cache-aside
# TODO: GET, SET ... EX 600, GET, DEL, GET
```

```text expect id=cache-aside
(nil)
OK
"Lamp|1999"
(integer) 1
(nil)
```

```redis solution id=cache-aside
GET product:7
SET product:7 "Lamp|1999" EX 600
GET product:7
DEL product:7
GET product:7
```

## Exercise: negative caching

User `u404` does not exist in the database. Cache that fact for 30 seconds with the sentinel
`__none__`, show its TTL, then advance 31 seconds and show the sentinel has gone.

```redis exercise id=negative-cache
# TODO: SET with EX 30, TTL, DEBUG SLEEP 31, GET
```

```text expect id=negative-cache
OK
(integer) 30
OK
(nil)
```

```redis solution id=negative-cache
SET user:u404 __none__ EX 30
TTL user:u404
DEBUG SLEEP 31
GET user:u404
```

## Interview check

- **Walk me through cache-aside.**
  > Read: GET; on miss load from DB and SET with a TTL. Write: update DB, then DEL the key. The app owns all logic; Redis failure only costs latency.
- **Why delete the key on update instead of setting the new value?**
  > Concurrent writers can apply cache updates out of order and leave a stale value with no expiry pressure. Delete is idempotent and order-independent; the next reader loads the current row. Keep a TTL as a backstop.
- **When is write-behind acceptable?**
  > When losing the last few seconds of writes is tolerable (view counters, analytics) and write throughput matters more than durability. Never for payments or orders.
- **What is cache penetration and how do you stop it?**
  > Requests for keys that exist in neither cache nor DB always hit the DB. Cache the negative result with a short TTL, or put a Bloom filter in front.
