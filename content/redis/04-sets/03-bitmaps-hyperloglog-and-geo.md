---
title: "Special types: bitmaps, HyperLogLog and geo"
description: Count daily active users with bitmaps, unique visitors with HyperLogLog and nearby places with geo indexes, and know when an exact set is still the right call.
minutes: 14
objectives:
  - Use SETBIT, BITCOUNT and BITOP for per-day activity flags and retention
  - Use PFADD, PFCOUNT and PFMERGE for approximate unique counts (0.81% error, 12 KB)
  - Use GEOADD and GEOSEARCH for radius queries, and know geo is a sorted set underneath
  - Choose between an exact set, a bitmap and a HyperLogLog by memory and accuracy
---

## Explain it like I'm 10

This lesson covers three special tools for big numbers of things.

- **Bitmaps**: a long row of light switches, one per user. Switch 7 on means user 7 visited today. A million users fit in about 125 kilobytes.
- **HyperLogLog**: a clever guesser that estimates "how many different visitors?" using only about 12 kilobytes, with a typical error under 1 percent (about 0.81 percent). It cannot tell you who they were.
- **Geo**: stores places by map position and finds those within a distance, like "cafes within 2 km".

Tiny example: users 1, 3 and 3 visit. A bitmap counts 2 switches on. HyperLogLog estimates 2. GEOSEARCH from school finds the park 1 km away but not the beach 30 km away.

**Words to know**
- **Bit**: a single 0 or 1.
- **SETBIT / BITCOUNT**: turn one bit on or off, and count bits that are on.
- **BITOP**: combine bitmaps, like AND for "active both days".
- **HyperLogLog (PFADD, PFCOUNT)**: approximate distinct counting in tiny fixed memory.
- **Geo index (GEOADD, GEOSEARCH)**: places stored as positions inside a sorted set.
- **Exact set**: still best when you need the real list of members.

These three are not separate storage engines. A **bitmap** is a string addressed bit by bit. A
**HyperLogLog** is a string holding a special sketch. A **geo index** is a sorted set whose score is a
52-bit geohash. Their value is memory: you can count 100 million users in a few KB or MB instead of GB.

> The in-browser emulator does not implement `SETBIT`, `PF*` or `GEO*`. Those commands are shown in static
> blocks with **sample output** from a real redis-cli. The runnable cells use exact sets, which give the same
> answers on small data and are what you would compare a sketch against.

## Bitmaps: one bit per user per day

Give each user a dense integer id (0..N). One key per day, bit `id` = 1 if the user was active.

```text
# sample output (real Redis 7)
127.0.0.1:6379> SETBIT dau:2026-10-24 1001 1
(integer) 0                      # previous bit value
127.0.0.1:6379> SETBIT dau:2026-10-24 1002 1
(integer) 0
127.0.0.1:6379> SETBIT dau:2026-10-25 1001 1
(integer) 0
127.0.0.1:6379> GETBIT dau:2026-10-25 1002
(integer) 0
127.0.0.1:6379> BITCOUNT dau:2026-10-24
(integer) 2                      # DAU on the 24th
127.0.0.1:6379> BITOP AND retained dau:2026-10-24 dau:2026-10-25
(integer) 126                    # length in bytes of the result string
127.0.0.1:6379> BITCOUNT retained
(integer) 1                      # active on both days
127.0.0.1:6379> BITOP OR wau dau:2026-10-19 dau:2026-10-20 dau:2026-10-21 dau:2026-10-22 dau:2026-10-23 dau:2026-10-24 dau:2026-10-25
```

Costs and traps:

* Memory is `max_id / 8` bytes **regardless of how many bits are set**: 100 M users = 12.5 MB per day.
  Great for dense populations, wasteful when ids are sparse (one user with id 4 billion allocates 512 MB).
* `SETBIT` on a high offset allocates the whole string at once and can block. Use dense ids.
* `BITOP` is O(N) in string length and runs on the main thread. Run it on a replica or off-peak for big keys.
* `BITFIELD` packs small counters (for example a u4 per user) into one string.

## HyperLogLog: approximate distinct counts

```text
# sample output (real Redis 7)
127.0.0.1:6379> PFADD uv:home:2026-10-25 alice bob carol
(integer) 1                      # 1 = the internal registers changed
127.0.0.1:6379> PFADD uv:home:2026-10-25 alice
(integer) 0
127.0.0.1:6379> PFCOUNT uv:home:2026-10-25
(integer) 3
127.0.0.1:6379> PFADD uv:home:2026-10-24 bob dave
(integer) 1
127.0.0.1:6379> PFMERGE uv:home:week uv:home:2026-10-24 uv:home:2026-10-25
OK
127.0.0.1:6379> PFCOUNT uv:home:week
(integer) 4
```

* **Standard error 0.81%** with at most **12 KB** per key (sparse encoding is much smaller for small counts).
* You can add and count, and merge (union). You **cannot** list members, remove a member or check membership,
  and there is no reliable intersection (inclusion-exclusion on estimates amplifies the error).
* `PFCOUNT k1 k2` counts the union on the fly without storing it.

## Geo: radius search on a sorted set

```text
# sample output (real Redis 7)
127.0.0.1:6379> GEOADD shops 77.5946 12.9716 blr-mg-road 77.6408 12.9784 blr-indiranagar 72.8777 19.0760 mumbai
(integer) 3
127.0.0.1:6379> GEOSEARCH shops FROMLONLAT 77.60 12.97 BYRADIUS 10 km ASC WITHDIST
1) 1) "blr-mg-road"
   2) "0.5791"
2) 1) "blr-indiranagar"
   2) "4.4389"
127.0.0.1:6379> GEODIST shops blr-mg-road mumbai km
"845.0716"
127.0.0.1:6379> TYPE shops
zset
```

Because it is a zset you remove a point with `ZREM`, and the whole index lives in one key on one shard.
For millions of points, shard by region (`shops:{in-ka}`). Note the argument order is **longitude, latitude**.

## Choosing: set vs bitmap vs HLL

| Need | Structure | Memory for 10 M uniques | Exact? | Membership? |
|---|---|---|---|---|
| Who exactly, small N | Set | ~500+ MB | Yes | Yes |
| Dense integer ids, per-day flags, retention | Bitmap | 1.25 MB per day | Yes | Yes (GETBIT) |
| "How many distinct", any id type | HyperLogLog | 12 KB | ~0.81% | No |

The exact version of a DAU and retention query, which you would use for a small cohort or to test a sketch:

```redis run
SADD active:mon u1 u2 u3 u4
SADD active:tue u2 u4 u5
SCARD active:mon
SINTER active:mon active:tue
SUNION active:mon active:tue
```

## Exercise: retention with exact sets

Users `a b c d e` were active on day 1 and `b d f` on day 2. Record both days, then print day-1 DAU,
the number of users retained on day 2 (use `SINTERSTORE`-style logic with `SINTER`), and the users who churned
(active day 1, not day 2) with `SDIFF`.

```redis exercise id=retention-sets
# TODO: SADD d1 ..., SADD d2 ..., SCARD d1, SINTER d1 d2, SDIFF d1 d2
```

```text expect id=retention-sets
(integer) 5
(integer) 3
(integer) 5
1) "b"
2) "d"
1) "a"
2) "c"
3) "e"
```

```redis solution id=retention-sets
SADD d1 a b c d e
SADD d2 b d f
SCARD d1
SINTER d1 d2
SDIFF d1 d2
```

## Interview check

- **How would you count daily active users for 100 M users?**
  > A bitmap per day keyed by dense user id: SETBIT on activity, BITCOUNT for DAU, BITOP AND/OR for retention and WAU. About 12.5 MB per day. If ids are not dense integers or you only need the count, use a HyperLogLog per day (12 KB) and PFMERGE for weekly uniques.
- **What is the error of a HyperLogLog and what can't it do?**
  > Standard error 0.81% at 12 KB max per key. It cannot list or remove members, test membership or give a reliable intersection.
- **What is the danger of SETBIT with a large offset?**
  > Redis allocates the string up to that offset immediately: offset 2^32-1 allocates 512 MB in one blocking call. Bitmaps need dense ids.
- **How is geo stored and what follows from that?**
  > As a sorted set with a geohash score. You get ZREM and ZRANGE for free, the index lives in one key (so one shard), and GEOSEARCH cost grows with the points in the searched area.
- **Unique visitors per page per day, exact or approximate?**
  > Approximate (PFADD per page per day) for dashboards; exact sets only when you need to know who, for small sets, or for billing.
