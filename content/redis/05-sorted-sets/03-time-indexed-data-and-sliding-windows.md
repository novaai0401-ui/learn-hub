---
title: Time-indexed data and sliding windows
description: Use timestamps as scores to build activity logs, "recent" queries and the sliding-window rate limiter interviewers love.
minutes: 14
objectives:
  - Store events with a unix timestamp score and query "since" and "between"
  - Implement a sliding-window rate limiter with ZADD + ZCOUNT (+ ZREMRANGEBYSCORE)
  - Understand uniqueness constraints on members and how to make them unique
---

## Explain it like I'm 10

If you use the time as the score, a sorted set becomes a timeline. You can ask "what happened in the last minute?" and throw away old entries. This also powers a fair rate limiter.

Think of a bouncer with a notebook who writes the exact time each person enters. To check "has this person come in more than 3 times in the last minute?", the bouncer crosses out entries older than a minute and counts what is left.

Tiny example: a user makes requests at seconds 10, 30, 55 and 65. At second 65, remove anything older than second 5, count 4, and if the limit is 3, refuse. You can also schedule a job by giving it a future time as its score and picking it up once that time passes.

**Words to know**
- **Timestamp**: a number representing a moment in time.
- **Time-indexed data**: entries sorted by when they happened.
- **ZREMRANGEBYSCORE**: delete members within a score range, here old times.
- **Sliding window**: a time span, like "the last 60 seconds", that moves with now.
- **Rate limiter**: a rule capping how many actions are allowed per time span.
- **Delayed delivery**: holding a job until its scheduled time.

## Timestamp as score

With score = unix time, a sorted set is a time-ordered index. Members must be **unique**, so if two
events can share a payload, make the member unique (append the timestamp or a request ID).

```redis run
ZADD logins:u1 1700000000 s1 1700000600 s2 1700003600 s3 1700007200 s4
ZRANGEBYSCORE logins:u1 1700000600 1700003600
ZRANGEBYSCORE logins:u1 (1700003600 +inf
ZRANGE logins:u1 +inf -inf BYSCORE REV LIMIT 0 1 WITHSCORES
ZCOUNT logins:u1 1700000000 1700003600
```

"Latest login" is the reverse range with `LIMIT 0 1`. "How many logins in the last hour" is a
`ZCOUNT` with `now - 3600` as the lower bound.

## Trimming old entries

Real Redis removes expired-by-time entries with `ZREMRANGEBYSCORE key -inf (cutoff` — O(log N + M).
It is not emulated here, so lessons use `ZCOUNT` over the window instead; in production you would
trim first so the set does not grow without bound.

```text
127.0.0.1:6379> ZREMRANGEBYSCORE logins:u1 -inf (1700003600
(integer) 2
```

## The sliding-window rate limiter

Allow at most **N requests per window** (say 3 per 60 s), measured from *now*, not aligned to clock
minutes. The algorithm, run atomically (MULTI or Lua) per request at time `now`:

1. `ZREMRANGEBYSCORE rl:user -inf (now-60)` — drop requests older than the window.
2. `ZADD rl:user now <unique-id>` — record this request.
3. `ZCARD rl:user` (or `ZCOUNT` over the window) — if > N, reject (and optionally `ZREM` the entry just added).
4. `EXPIRE rl:user 60` — so idle users' keys vanish.

Below, timestamps are seconds and the window is 60 s. Requests arrive at t=0, 10, 20 (allowed), and
a fourth at t=30 which must be rejected because the count in `(t-60, t]` is already 3. At t=70 the
first request (t=0) has fallen out of the window, so a request is allowed again.

```redis run
ZADD rl:u7 0 r1
ZCOUNT rl:u7 (-60 0
ZADD rl:u7 10 r2
ZCOUNT rl:u7 (-50 10
ZADD rl:u7 20 r3
ZCOUNT rl:u7 (-40 20
ZCOUNT rl:u7 (-30 30
ZCOUNT rl:u7 (10 70
```

The `ZCOUNT` before adding the fourth request returns 3 → reject. At t=70 the window `(10, 70]`
is `ZCOUNT rl:u7 (10 70` = 1 (only `r3` at t=20; `r2` at exactly t=10 is outside the exclusive bound) → allow. The `(` matters: an inclusive `10 70` would count 2. Precision: use milliseconds and a unique member such as
`<ms>-<requestId>` so two requests in the same millisecond do not collapse into one member.

Trade-offs vs fixed windows: exact (no 2× burst at window edges), but memory is O(requests in window)
per client. For very high limits use the **sliding-log approximation** (two fixed counters weighted
by elapsed fraction) or a token bucket in Lua.

## Delayed delivery and scheduling

Score = "deliver at" time. A scheduler loop runs `ZRANGEBYSCORE jobs -inf <now> LIMIT 0 100`, moves
each due job to a work queue, and `ZREM`s it (atomically in Lua, or with `ZPOPMIN` if ordering by
time is all you need — next lesson).

```redis run
ZADD delayed 1700000300 email:42 1700000100 retry:7 1700009999 report:1
ZRANGEBYSCORE delayed -inf 1700000300
ZREM delayed retry:7 email:42
ZCARD delayed
```

## Exercise: recent purchases

Record purchases for user `p9` with timestamps (seconds): `o1`@100, `o2`@250, `o3`@400, `o4`@700.
Print: the orders strictly after time 250; the count of orders in the inclusive window `[400, 700]`;
and the most recent order with its timestamp.

```redis exercise id=recent-purchases
# TODO: ZADD, then three queries
```

```text expect id=recent-purchases
(integer) 4
1) "o3"
2) "o4"
(integer) 2
1) "o4"
2) "700"
```

```redis solution id=recent-purchases
ZADD buys:p9 100 o1 250 o2 400 o3 700 o4
ZRANGEBYSCORE buys:p9 (250 +inf
ZCOUNT buys:p9 400 700
ZRANGE buys:p9 +inf -inf BYSCORE REV WITHSCORES LIMIT 0 1
```

## Exercise: sliding-window decision

A limit of 2 requests per 30 seconds. The seeded set already has requests at t=5 and t=20. A new
request arrives at t=30: print the count of requests in the window `(0, 30]` (this is the check that
decides rejection). Then another request arrives at t=40: print the count in `(10, 40]` — it should
show that only one earlier request remains, so this one is allowed — then record it with member `r3`
and print the new cardinality.

```redis setup
ZADD rl:api 5 r1 20 r2
```

```redis exercise id=sliding-decision
# TODO: ZCOUNT for (0,30], ZCOUNT for (10,40], ZADD r3 at 40, ZCARD
```

```text expect id=sliding-decision
(integer) 2
(integer) 1
(integer) 1
(integer) 3
```

```redis solution id=sliding-decision
ZCOUNT rl:api (0 30
ZCOUNT rl:api (10 40
ZADD rl:api 40 r3
ZCARD rl:api
```

## Interview check

- **Design a sliding-window rate limiter in Redis.**
  > Sorted set per client keyed by timestamp score. Per request, atomically: `ZREMRANGEBYSCORE key -inf (now-window)`, `ZADD key now uniqueId`, `ZCARD key`, `EXPIRE key window`. Reject if the cardinality exceeds the limit. Wrap in MULTI/EXEC or a Lua script so concurrent requests cannot both squeeze under the limit.
- **Why must the member be unique and what do you use?**
  > A sorted set stores each member once; two requests with the same member would overwrite rather than add. Use `<timestampMs>-<requestId>` or a UUID.
- **Sliding window vs fixed window — trade-offs?**
  > Fixed window (`INCR` + `EXPIRE`) is O(1) memory but allows up to 2× the limit across a boundary. Sliding log is exact but stores every request in the window. Sliding-window counters or token buckets approximate exactness with constant memory.
- **How do you implement delayed jobs with Redis?**
  > A sorted set with score = due time. A scheduler polls `ZRANGEBYSCORE jobs -inf now LIMIT 0 N`, and atomically moves each due job to a worker queue and removes it (Lua script, or ZPOPMIN when the smallest score is due).
- **Why not store time-series data as thousands of tiny keys with TTLs?**
  > Per-key overhead and no range queries. A sorted set keyed by time gives range and count queries in O(log N) and lets you trim by score; for heavy time series, RedisTimeSeries or a dedicated TSDB is better still.
