---
title: Rate limiters and distributed counters
description: Fixed-window, sliding-log, sliding-window-counter and token-bucket limiters, plus sharded counters for very hot increments.
minutes: 14
objectives:
  - Build a fixed-window limiter with INCR and EXPIRE and explain its boundary burst
  - Compare sliding log, sliding window counter and token bucket
  - Spread a hot counter across shards and sum it
---

## Explain it like I'm 10

A rate limiter stops anyone from doing something too often, like making 100 requests per minute. There are several designs, each with trade-offs between fairness, memory and simplicity. Very busy counters can be split up to share the load.

Think of a sweet jar with rules.
- **Fixed window**: 5 sweets per clock minute; but someone could take 5 at 12:00:59 and 5 more at 12:01:00.
- **Sliding log**: write down each sweet's exact time and count the last 60 seconds; fair but uses more paper.
- **Sliding window counter**: blend this minute's and last minute's counts; cheap and close.
- **Token bucket**: the jar refills slowly; you can grab a few quickly, then wait.

Tiny example: limit 3 per minute. Requests at seconds 1, 2, 3 pass; the fourth at second 4 is refused.

**Words to know**
- **Rate limit**: a maximum number of actions in a time period.
- **Window**: the time period used for counting.
- **Burst**: a quick group of requests.
- **Sharded counter**: splitting one counter into several keys, then adding them up, so no single key gets overloaded.
- **Hot key**: a key under very heavy traffic.

## Fixed window

Key per client per window: `rl:{user}:{floor(now/60)}`.

```text
n = INCR rl:u1:28333
if n == 1: EXPIRE rl:u1:28333 60
if n > LIMIT: reject
```

```redis run
INCR rl:u1:28333
EXPIRE rl:u1:28333 60
INCR rl:u1:28333
INCR rl:u1:28333
TTL rl:u1:28333
```

Cheap (one key, O(1)) but **bursty at boundaries**: with a limit of 100/min a client can send 100 at
12:00:59 and 100 at 12:01:00. Also, if the process dies between INCR and EXPIRE the key never expires —
use a Lua script, `SET key 0 EX 60 NX` before `INCR`, or `MULTI`.

## Sliding log

Sorted set of request timestamps per client (covered in the sorted-sets module): remove entries older
than the window, add now, count. Exact, but memory grows with the limit (one member per request).

## Sliding window counter

Keep the current and previous fixed-window counts and weight the previous by how much of it overlaps
the sliding window: `estimate = prev * (1 - elapsed/window) + curr`. Two integers per client, smooth
enough for most APIs (Cloudflare uses this).

## Token bucket

A hash `{tokens, ts}` per client. On each request a Lua script refills `rate * (now - ts)` tokens up to
`capacity`, then takes one if available. Allows controlled bursts up to `capacity` with a steady average
rate. Leaky bucket is the queue-shaped variant that smooths output.

| Algorithm | Memory per client | Accuracy | Bursts |
|---|---|---|---|
| Fixed window | 1 int | boundary 2x | yes at edges |
| Sliding log | 1 entry per request | exact | no |
| Sliding window counter | 2 ints | approximate | small |
| Token bucket | hash of 2 | exact rate | up to capacity, by design |

All of these must be atomic per request — Lua script or single commands whose replies decide.

## Counters at scale

`INCR` is atomic and fast, but one key lives on one shard. For a very hot counter (global page views),
shard it: `INCR views:{n}` where n = random 0..7, and read with `MGET` and sum, or a periodic job that
folds shards into a total. Use `HINCRBY` for families of counters (`stats:2024-06-01` fields `views`,
`signups`).

```redis run
INCR views:0
INCR views:3
INCRBY views:3 4
INCR views:7
MGET views:0 views:1 views:2 views:3 views:4 views:5 views:6 views:7
```

## Exercise: fixed-window limiter

Limit 3 requests per 60 seconds. Client `c9` sends 4 requests in window `rl:c9:100` (set the expiry
after the first INCR). Show the TTL, then advance 61 seconds and show the next request starts a fresh
count in that key.

```redis exercise id=fixed-window
# TODO: INCR, EXPIRE, INCR x3, TTL, DEBUG SLEEP 61, INCR
```

```text expect id=fixed-window
(integer) 1
(integer) 1
(integer) 2
(integer) 3
(integer) 4
(integer) 60
OK
(integer) 1
```

```redis solution id=fixed-window
INCR rl:c9:100
EXPIRE rl:c9:100 60
INCR rl:c9:100
INCR rl:c9:100
INCR rl:c9:100
TTL rl:c9:100
DEBUG SLEEP 61
INCR rl:c9:100
```

The fourth reply (4) is over the limit, so that request is rejected.

## Exercise: daily stats hash

Record for `stats:d1`: 3 views (increment by 3), 1 signup, then 2 more views. Read both counters.

```redis exercise id=stats-hash
# TODO: HINCRBY three times, HMGET views signups
```

```text expect id=stats-hash
(integer) 3
(integer) 1
(integer) 5
1) "5"
2) "1"
```

```redis solution id=stats-hash
HINCRBY stats:d1 views 3
HINCRBY stats:d1 signups 1
HINCRBY stats:d1 views 2
HMGET stats:d1 views signups
```

## Interview check

- **Design a rate limiter for an API gateway.**
  > Per client key in Redis, updated atomically per request. Fixed window (INCR + EXPIRE) is simplest; sliding window counter or token bucket in a Lua script avoids boundary bursts. Return 429 with Retry-After, and fail open or closed deliberately if Redis is down.
- **What is wrong with fixed windows?**
  > A client can send up to 2x the limit across a window boundary. Use a sliding window or token bucket if that matters.
- **Why must INCR and EXPIRE be atomic?**
  > If the client crashes between them, the counter never expires and the user is blocked forever. Use Lua, MULTI, or set the TTL with `SET NX EX` first.
- **How do you scale a single hot counter?**
  > Shard it into N keys incremented at random (on different slots) and sum on read, or buffer increments in the app and flush periodically.
