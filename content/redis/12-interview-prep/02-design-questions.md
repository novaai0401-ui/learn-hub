---
title: Design questions — build it with Redis
description: Whiteboard-style answers for a rate limiter, a leaderboard, a distributed lock and a session store, each with a runnable core.
minutes: 15
objectives:
  - "Structure a design answer: data structure, commands, atomicity, expiry, failure modes, scale"
  - Build the core of a leaderboard and a rate limiter on the emulator
  - Name the failure modes interviewers probe for each design
---

## Explain it like I'm 10

Interviewers often ask, "How would you build X with Redis?" This lesson gives a simple template for answering and works through four classics: a rate limiter, a leaderboard, a distributed lock and a session store.

Think of explaining how to build a lemonade stand. First say what it must do (sell lemonade, handle a queue), then which tools you pick, then show the key steps, then say what could go wrong.

- **Rate limiter**: count requests per user in a time window.
- **Leaderboard**: a sorted set with scores.
- **Lock**: SET NX with expiry and a safe release.
- **Session store**: a hash per session with a sliding timeout.

Tiny example: leaderboard players Ana 50 and Bo 80; ZREVRANGE gives Bo first.

**Words to know**
- **Requirements**: what the system must do and how fast.
- **Data model**: which Redis types and keys you choose.
- **Trade-off**: gaining one thing by giving up another.
- **Failure mode**: a way the design can break.
- **Sorted set**: members ordered by score.
- **TTL**: time before a key expires.
- **Scaling**: handling more users, for example by sharding.

## A template for every design answer

1. **Data structure and key name** — why this type?
2. **Commands per operation** with complexity.
3. **Atomicity** — single command, MULTI, or Lua?
4. **Expiry and memory bounds.**
5. **Failure modes** — Redis down, failover, clock issues, retries.
6. **Scale** — hot keys, sharding, hash tags.

## Rate limiter

* Fixed window: `INCR rl:{client}:{window}` + `EXPIRE` (Lua), reject over limit.
* Smoother: sliding window counter or token bucket in Lua.
* Failure: decide fail-open (availability) vs fail-closed (protection). Local in-memory limiter as a
  fallback. Shard by client so no single key is hot.

## Leaderboard

* Sorted set `lb:{season}`: `ZINCRBY` on score events, `ZRANGE lb 0 9 REV WITHSCORES` for the top 10,
  `ZREVRANK` + 1 for a player's rank, `ZRANGE lb r-2 r+2 REV` for neighbours. All O(log N).
* Ties: lexicographic by member; encode a time component in the score for "first to reach it wins".
* Scale: 100 M players fit in one zset (~ several GB); for more, shard by region and merge top-K, or
  bucket score ranges for approximate global rank.

```redis run
ZINCRBY lb:s1 120 ann
ZINCRBY lb:s1 90 ben
ZINCRBY lb:s1 150 cy
ZINCRBY lb:s1 40 ben
ZRANGE lb:s1 0 2 REV WITHSCORES
ZREVRANK lb:s1 ben
```

## Distributed lock

* `SET lock:{res} <uuid> NX PX 30000`; release with compare-and-delete Lua; watchdog renewal.
* Failure: holder pause past TTL → fencing tokens; failover losing the key → Redlock or a CP store.
* Say explicitly whether the lock is for efficiency or correctness.

## Session store

* Hash `sess:{id}` with `EXPIRE` refreshed per request (sliding); `user:{uid}:sessions` set for
  "log out everywhere".
* Persistence: AOF everysec + replica, or accept mass logout on loss.
* Security: random 128-bit IDs, rotate on login, never store secrets in plaintext.

## Exercise: leaderboard core

Season `lb:s2`: `ann` scores 300, `ben` 250, `cy` 300 (add all three with one command). `ben` then earns
100 more. Show the top two with scores, and `cy`'s 0-based rank from the top.

```redis exercise id=design-leaderboard
# TODO: ZADD three players, ZINCRBY ben, ZRANGE 0 1 REV WITHSCORES, ZREVRANK cy
```

```text expect id=design-leaderboard
(integer) 3
"350"
1) "ben"
2) "350"
3) "cy"
4) "300"
(integer) 1
```

```redis solution id=design-leaderboard
ZADD lb:s2 300 ann 250 ben 300 cy
ZINCRBY lb:s2 100 ben
ZRANGE lb:s2 0 1 REV WITHSCORES
ZREVRANK lb:s2 cy
```

With equal scores the reverse order puts `cy` before `ann` (reverse lexicographic).

## Exercise: atomic rate-limit step

Implement one limiter step for client `k` as a transaction so INCR and EXPIRE cannot be separated: run
MULTI, INCR `rl:k`, EXPIRE `rl:k` 60, EXEC — twice. Then show the TTL.

```redis exercise id=design-ratelimit
# TODO: two MULTI/INCR/EXPIRE/EXEC blocks, then TTL
```

```text expect id=design-ratelimit
OK
QUEUED
QUEUED
1) (integer) 1
2) (integer) 1
OK
QUEUED
QUEUED
1) (integer) 2
2) (integer) 1
(integer) 60
```

```redis solution id=design-ratelimit
MULTI
INCR rl:k
EXPIRE rl:k 60
EXEC
MULTI
INCR rl:k
EXPIRE rl:k 60
EXEC
TTL rl:k
```

Note the trade-off: re-running EXPIRE on every request makes the window slide forward with traffic. To
keep a fixed window, set the TTL only on the first request (`EXPIRE rl:k 60 NX` in Redis 7, or a Lua
script that checks the INCR result).

## Interview check

- **Design a leaderboard for 10 million players.**
  > One sorted set: ZINCRBY for score updates, ZRANGE REV for top N, ZREVRANK for a player's rank, all O(log N). Encode time in the score for tie-breaks, snapshot to a database per season, shard by region if it outgrows one node.
- **Design a rate limiter.**
  > Per-client key updated atomically per request (Lua). Fixed window for simplicity, sliding window counter or token bucket for smoothness. Return 429 with Retry-After; choose fail-open or fail-closed explicitly.
- **How do you make a Redis lock safe?**
  > Unique token with NX PX, token-checked release in Lua, renewal for long work, and fencing tokens at the resource for correctness. Acknowledge Redlock's timing assumptions.
- **How would you store sessions for a fleet of stateless servers?**
  > Hash per session with sliding TTL, a per-user set for revocation, replication plus AOF everysec, and small payloads.
