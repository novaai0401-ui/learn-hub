---
title: TTL jitter, stampedes and hot-key protection
description: Why many keys expiring together melts your database, and the jitter, locking and early-refresh techniques that prevent it.
minutes: 12
objectives:
  - Explain cache avalanche, stampede (dog-pile) and penetration
  - Add jitter to TTLs so keys do not expire in lockstep
  - Use a SET NX EX rebuild lock so only one client recomputes a hot key
---

## Explain it like I'm 10

If lots of cached items expire at the same moment, every request rushes to the database at once and can knock it over. This lesson shows small tricks to spread out the rush.

Think of a school bell. If every class leaves at exactly 12:00, the corridor jams. If classes leave at slightly different times, everyone flows. Adding a little randomness to expiry times is jitter.

Tiny example: 1,000 products all cached for exactly 60 seconds expire together. With jitter, each gets 60 plus or minus up to 10 seconds, so they expire across 20 seconds. For one very popular key, a rebuild lock lets just one request fetch fresh data while others briefly use the old copy.

**Words to know**
- **Stampede (thundering herd)**: many requests rebuilding the same missing cache at once.
- **Avalanche**: many keys expiring together.
- **Penetration**: repeated lookups for data that does not exist, skipping the cache every time.
- **TTL jitter**: adding a random amount to each expiry.
- **Rebuild lock**: only one caller refreshes; others wait or use stale data.
- **Early refresh / stale-while-revalidate**: refresh before expiry, or serve old data while refreshing.
- **Hot key**: a single key read so often it overloads one server.

## Three failure modes

| Name | What happens | Fix |
|---|---|---|
| **Avalanche** | Many keys written at the same time with the same TTL expire together; the DB gets the whole load at once. | TTL jitter; staggered warm-up |
| **Stampede / dog-pile** | One hot key expires; thousands of concurrent requests miss and all recompute it. | Rebuild lock, request coalescing, early refresh |
| **Penetration** | Requests for non-existent keys always miss. | Negative caching, Bloom filter |

## TTL jitter

Instead of `EX 3600` for every key, use `EX 3600 + random(0, 300)`. Expiries spread over five minutes
instead of one second.

```redis run
SET page:home v EX 3600
SET page:about v EX 3647
SET page:faq v EX 3781
DEBUG SLEEP 3650
EXISTS page:home page:about page:faq
```

## Rebuild lock

On a miss, only the client that wins `SET lock NX EX` recomputes; others briefly serve stale data,
wait and retry, or return a fallback.

```text
v = GET report
if v == nil:
  if SET lock:report <token> NX EX 10 == OK:
     v = compute(); SET report v EX 300; DEL lock:report (if token matches)
  else:
     sleep 50ms; retry GET (or serve stale copy)
```

```redis run
SET lock:report w1 NX EX 10
SET lock:report w2 NX EX 10
TTL lock:report
```

The lock's own TTL guarantees that a crashed rebuilder does not block everyone forever.

## Early (probabilistic) refresh and stale-while-revalidate

* **Soft TTL**: store the value with a logical expiry inside it (or in a second field) and a longer
  hard TTL. When a reader sees the soft TTL has passed, one reader refreshes in the background while
  everyone keeps getting the slightly stale value.
* **XFetch**: each reader refreshes early with probability that rises as expiry approaches —
  statistically one client refreshes before the key actually expires.
* **Never-expire + background job** for a handful of extremely hot keys.

## Hot keys

A single key hammered by every request (homepage config, flash-sale stock) saturates one Redis shard.
Mitigations: a short in-process (L1) cache in each app instance, client-side caching (RESP3 `CLIENT
TRACKING`), or replicating the value under N keys (`cfg:home:{0..7}`) and reading a random copy.

## Exercise: jittered expiry

Three keys were cached with TTLs 100, 130 and 160 seconds. After 120 seconds, how many still exist?
Then show the TTL of the longest-lived one.

```redis exercise id=jitter
SET a v EX 100
SET b v EX 130
SET c v EX 160
# TODO: DEBUG SLEEP 120, EXISTS a b c, TTL c
```

```text expect id=jitter
OK
OK
OK
OK
(integer) 2
(integer) 40
```

```redis solution id=jitter
SET a v EX 100
SET b v EX 130
SET c v EX 160
DEBUG SLEEP 120
EXISTS a b c
TTL c
```

## Exercise: rebuild lock that self-heals

Worker `w1` takes `lock:feed` for 10 seconds and then crashes. `w2` tries immediately (fails), and again
after 11 seconds (succeeds). Show who holds the lock at the end.

```redis exercise id=rebuild-lock
# TODO: SET NX EX for w1, w2, DEBUG SLEEP 11, w2 again, GET
```

```text expect id=rebuild-lock
OK
(nil)
OK
OK
"w2"
```

```redis solution id=rebuild-lock
SET lock:feed w1 NX EX 10
SET lock:feed w2 NX EX 10
DEBUG SLEEP 11
SET lock:feed w2 NX EX 10
GET lock:feed
```

## Interview check

- **What is a cache stampede and how do you prevent it?**
  > A hot key expires and many concurrent misses all recompute it, overloading the DB. Use a rebuild lock (SET NX EX) so one client recomputes, serve stale while revalidating, or refresh early probabilistically.
- **Why add jitter to TTLs?**
  > Keys loaded together (deploy, warm-up, batch) would otherwise expire together and create an avalanche. Random jitter spreads expiries over a window.
- **How do you handle a single extremely hot key?**
  > Add an in-process L1 cache with a short TTL, use client-side caching with invalidation, or shard the key into several copies read at random so load spreads across nodes.
- **Why must the rebuild lock have a TTL?**
  > If the rebuilding process crashes, the lock would otherwise block every future rebuild; the TTL makes it self-healing.
