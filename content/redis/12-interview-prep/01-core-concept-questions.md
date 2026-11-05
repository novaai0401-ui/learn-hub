---
title: Core concept questions
description: Model answers for Redis vs Memcached, why single-threaded Redis is fast, how expiry works, what happens at maxmemory, and when not to use Redis.
minutes: 15
objectives:
  - Answer the classic Redis theory questions crisply and with trade-offs
  - Demonstrate expiry behaviour on the virtual clock
  - Recognise workloads Redis is the wrong choice for
---

## Explain it like I'm 10

This lesson gives clear model answers to the Redis questions interviewers ask most: how it compares with Memcached, why one thread is fast, how expiry works, what happens when memory is full, and when not to use it.

Think of a quiz where each answer should be short, correct and give a reason. "Why is one barista fast?" Because every order is tiny, ingredients are on the counter (memory), and nobody waits for the others to agree on who goes next.

Tiny example: Memcached stores simple strings and can use many threads; Redis has many data types, persistence and replication. Expiry deletes keys lazily on access and actively by sampling. At maxmemory, the eviction policy decides.

**Words to know**
- **Memcached**: a simpler in-memory cache with only string values.
- **Single-threaded**: commands run one at a time on one main thread.
- **Expiry**: automatic deletion of keys after their time is up.
- **maxmemory**: the memory cap that triggers eviction or errors.
- **Module**: an add-on that adds new types or commands to Redis.
- **Redis Stack**: Redis bundled with popular modules like search and JSON.
- **Valkey**: an open-source fork of Redis started after Redis changed its licence.

## Redis vs Memcached

| | Redis | Memcached |
|---|---|---|
| Data types | strings, hashes, lists, sets, zsets, streams, bitmaps, HLL, geo, JSON (module) | strings only |
| Persistence | RDB/AOF | none |
| Replication / HA | replicas, Sentinel, Cluster | none built in (client-side sharding) |
| Threads | single command thread (+ I/O threads) | multi-threaded |
| Scripting, transactions, pub/sub | yes | no |
| Eviction | 8 policies, LRU/LFU | LRU per slab class |

**Answer shape**: "Memcached is a simple multi-threaded string cache that scales vertically well. Redis
is a data-structure server: richer types mean you compute on the server (rank, intersect, pop)
instead of round-tripping blobs, plus persistence and replication. For a plain large object cache both
work; for anything structured I pick Redis."

## Why is single-threaded Redis fast?

1. Everything is in **memory** — no disk seeks on the request path.
2. **Efficient data structures** (listpack, skip list, intset, quicklist) with known complexities.
3. **I/O multiplexing** (epoll/kqueue): one thread serves thousands of sockets without blocking.
4. **No locks or context switches** in the command path; single-threaded means every command is
   atomic for free.
5. A simple protocol (RESP) cheap to parse, and pipelining to amortise RTT.

The bottleneck is usually network or memory bandwidth, not CPU. Redis 6 threads socket I/O; you scale
CPU by sharding.

## How does expiry work?

Expiry times live in a separate dictionary. Keys are removed two ways:

* **Lazy (passive)**: every access checks the TTL; an expired key is deleted and reported as missing.
* **Active**: a background cycle (10x/second, `hz`) samples 20 keys with TTLs, deletes expired ones,
  and repeats while more than 10% of the sample was expired (25% before Redis 6.0) — bounded in time so it never blocks long.

So an expired, never-touched key may occupy memory for a while, but it is never returned. Replicas
do not expire keys themselves; the primary sends a `DEL` (replicas hide logically expired keys on read).
`SET` without `KEEPTTL` clears an existing TTL.

```redis run
SET otp:u1 482913 EX 60
TTL otp:u1
DEBUG SLEEP 30
TTL otp:u1
SET otp:u1 111111
TTL otp:u1
```

## What happens at maxmemory?

Before executing a command that may need memory, Redis evicts per `maxmemory-policy` until under the
limit. `noeviction` (default) returns OOM errors to writes. Replication and AOF buffers are not counted,
so leave headroom (RAM for forks too).

## When not to use Redis

* As the **only** store for data you cannot lose — replication is async, persistence has windows.
* Datasets far larger than RAM, or cold data accessed rarely (cost).
* Complex ad-hoc queries, joins, secondary indexes on many fields — use a database (or a search engine).
* Strong consistency / correctness-critical coordination — use etcd/ZooKeeper or a DB transaction.
* Long-retention, high-volume event logs — Kafka.
* Large blobs (multi-MB values) — object storage plus a cached pointer.

## Modules, Redis Stack, licensing and Valkey

* **Modules** extend Redis with new types and commands: **RedisJSON** (`JSON.SET`/`JSON.GET` with JSONPath),
  **RediSearch** (secondary indexes, full-text and vector search with `FT.CREATE`/`FT.SEARCH`), **RedisBloom**
  (Bloom/cuckoo filters, count-min sketch, top-k), **RedisTimeSeries** (`TS.ADD`, downsampling rules).
  Redis Stack bundled them; **Redis 8** ships them in the core distribution.
* **Licensing**: Redis was BSD until **March 2024**, when Redis 7.4+ moved to dual **RSALv2 / SSPLv1**, which stops
  cloud providers offering it as a service without a deal. In response the Linux Foundation forked 7.2.4 as
  **Valkey** (BSD, backed by AWS, Google, Oracle and others; ElastiCache and Memorystore offer it). In **May 2025
  Redis 8** added **AGPLv3** as a third licence option, so it is open source (OSI) again.
* Practical answer: for plain caching both are wire-compatible with clients and the 7.2 command set; check
  module needs (Valkey has its own valkey-json/valkey-search/bloom modules) and your managed provider.

## Exercise: SET wipes a TTL

`token:a` is set with a 100 second TTL. After 40 seconds it is overwritten with a plain SET. Show the TTL
before and after the overwrite (this is the bug `SET ... KEEPTTL` avoids in real Redis), then restore an
expiry by setting it again with `EX 100` and check the TTL.

```redis exercise id=ttl-reset
SET token:a v1 EX 100
# TODO: DEBUG SLEEP 40, TTL, SET token:a v2, TTL, SET token:a v3 EX 100, TTL
```

```text expect id=ttl-reset
OK
OK
(integer) 60
OK
(integer) -1
OK
(integer) 100
```

```redis solution id=ttl-reset
SET token:a v1 EX 100
DEBUG SLEEP 40
TTL token:a
SET token:a v2
TTL token:a
SET token:a v3 EX 100
TTL token:a
```

## Exercise: expired means gone

Store `promo` with value `SPRING` for 5 seconds. Read it, advance 6 seconds, read it again, and check
whether the key exists.

```redis exercise id=expired-gone
# TODO: SET EX 5, GET, DEBUG SLEEP 6, GET, EXISTS
```

```text expect id=expired-gone
OK
"SPRING"
OK
(nil)
(integer) 0
```

```redis solution id=expired-gone
SET promo SPRING EX 5
GET promo
DEBUG SLEEP 6
GET promo
EXISTS promo
```

## Interview check

- **Redis or Memcached for a new service?**
  > Redis unless the only need is a simple multi-threaded string cache: richer types, persistence, replication and atomic server-side operations usually pay off.
- **Why is single-threaded Redis so fast?**
  > In-memory data, efficient encodings, epoll-based multiplexing and no locking or context switching; the network is typically the bottleneck. Every command is atomic as a side effect.
- **Explain Redis expiry.**
  > Lazy deletion on access plus an adaptive active cycle that samples keys with TTLs and deletes expired ones, looping while the expired ratio is high but capped in time.
- **What happens when memory is full?**
  > Eviction per maxmemory-policy before writes; with noeviction, writes get OOM errors and reads keep working.
- **When would you not use Redis?**
  > As the sole store for critical data, for datasets much larger than RAM, for relational/ad-hoc querying, for correctness-critical coordination, or for long-retention event logs.
