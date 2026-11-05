---
title: Latency, memory, slowlog and connection pooling
description: The operational toolkit — SLOWLOG, LATENCY, INFO and MEMORY — plus encodings, pipelining, pooling and client-side caching.
minutes: 14
objectives:
  - Find slow commands with SLOWLOG and latency sources with LATENCY DOCTOR
  - Reduce memory with compact encodings and small hashes
  - Size connection pools and use pipelining and client-side caching
---

## Explain it like I'm 10

When Redis feels slow, you need to know why. This lesson covers the tools that show slow commands and memory use, how data is stored compactly, how to reuse connections, and how clients can cache values themselves.

Think of a pizza shop. Slowness might come from the oven (a slow command), the delivery bike (the network), or too many phone lines (connections). SLOWLOG is the list of orders that took too long. A pool is a few phone lines shared by staff, instead of a new phone for every order.

Tiny example: SLOWLOG GET shows an HGETALL on a 1-million-field hash took 300 ms. MEMORY USAGE user:1 says 72 bytes. Pipelining 100 commands turns 100 round trips into 1.

**Words to know**
- **Latency**: the delay before a reply arrives.
- **SLOWLOG**: a list of commands that exceeded a time limit.
- **LATENCY / INFO / MEMORY**: commands reporting delays, server stats and memory.
- **Encoding**: the internal format a value uses, compact when small.
- **Connection pool**: a set of reusable open connections.
- **Pipelining**: sending many commands without waiting for each reply.
- **Client-side caching**: clients keep copies, and Redis tells them when a key changes.

## Where does latency come from?

Usually not Redis's CPU. In rough order of likelihood:

1. **Network round trips** — 0.2-1 ms each; 100 sequential GETs cost 100 RTTs. Pipeline or use MGET.
2. **Slow commands** — O(N) calls on big keys: `HGETALL` of a 1 M field hash, `LRANGE 0 -1`, `SMEMBERS`,
   `ZRANGE 0 -1`, `DEL` of big keys, long Lua scripts.
3. **Fork** for BGSAVE/AOF rewrite on large instances; transparent huge pages.
4. **Swapping** — Redis memory paged out to disk is catastrophic; set `maxmemory` well below RAM.
5. **Expiry storms** — many keys expiring in the same second (add jitter).

## The tools

```redis
SLOWLOG GET 10            # commands slower than slowlog-log-slower-than (default 10000 µs)
SLOWLOG RESET
CONFIG SET latency-monitor-threshold 100
LATENCY DOCTOR            # human-readable analysis of latency spikes
INFO memory               # used_memory, used_memory_rss, mem_fragmentation_ratio
INFO stats                # instantaneous_ops_per_sec, evicted_keys, keyspace_hits/misses
INFO clients              # connected_clients, blocked_clients
MEMORY USAGE user:42      # bytes for one key
MEMORY DOCTOR
CLIENT LIST               # who is connected, idle time, output buffer sizes
```

Note: slowlog time is execution time only — it does not include network or queueing time, so a client
can see 50 ms while the slowlog is empty (look at the network, the client pool, or fork).

Cache hit ratio = `keyspace_hits / (keyspace_hits + keyspace_misses)`.

## Memory: encodings

Small collections use compact **listpack** encoding (contiguous memory, no per-element pointers), up to
`hash-max-listpack-entries 128` / `-value 64` (similar knobs for zsets and sets; small integer-only sets
use `intset`). Past the threshold they convert to hash tables or skip lists, often 5-10x bigger.
`OBJECT ENCODING key` shows which.

So millions of tiny keys can be cheaper as **bucketed hashes**: `HSET u:{id/100} {id%100} value`
keeps each hash under the threshold and drops per-key overhead (~50+ bytes per key).

```redis run
SET user:1001:name ann
SET user:1002:name ben
HSET u:10 01 ann 02 ben
HGET u:10 02
TYPE u:10
```

`mem_fragmentation_ratio` well above 1.5 means fragmentation (`activedefrag yes`); below 1 means
swapping.

## Connections and pooling

* Redis handles thousands of connections, but each costs memory and a TCP handshake (plus TLS). Use a
  **pool** per app instance sized to concurrency (often 10-50), not one connection per request.
* Blocking commands (BLPOP, XREAD BLOCK) and SUBSCRIBE hold a connection: give them dedicated ones.
* Set `timeout` for idle clients and `tcp-keepalive`.
* Multiplexing clients (e.g. ioredis, Lettuce) share one connection and pipeline automatically — fast,
  but one slow command delays all callers on that connection.

## Threading

Command execution is single-threaded; Redis 6+ can use **I/O threads** (`io-threads 4`) for socket
reads/writes, and background threads for UNLINK, fsync and closing files. To use many cores, run
several shards (Cluster) rather than one giant instance.

## Client-side caching

RESP3 `CLIENT TRACKING on`: the server remembers which keys a client read and sends invalidation
messages when they change, so the client can keep an in-process copy safely. Ideal for hot,
rarely-changing keys.

## Exercise: batch instead of N round trips

Seed three prices with one command and read them back with one command (two round trips instead of six).

```redis exercise id=batch-mget
# TODO: MSET price:a 10 price:b 20 price:c 30, then MGET
```

```text expect id=batch-mget
OK
1) "10"
2) "20"
3) "30"
```

```redis solution id=batch-mget
MSET price:a 10 price:b 20 price:c 30
MGET price:a price:b price:c
```

## Exercise: bucketed small hashes

Store three user names in bucket `u:42` (ids 4201, 4202, 4210 → fields `01`, `02`, `10`) with one
command, then read user 4210 and the bucket size.

```redis exercise id=bucket-small
# TODO: HSET u:42 ..., HGET, HLEN
```

```text expect id=bucket-small
(integer) 3
"zed"
(integer) 3
```

```redis solution id=bucket-small
HSET u:42 01 ann 02 ben 10 zed
HGET u:42 10
HLEN u:42
```

## Interview check

- **Redis is slow — where do you look?**
  > Client-side latency vs server: SLOWLOG for O(N) commands and big keys, LATENCY DOCTOR for fork/expiry/AOF spikes, INFO for memory, swap and evictions, CLIENT LIST for buffers, then network RTT and pool exhaustion.
- **Why can many small keys use more memory than one hash?**
  > Each top-level key has dictionary entry, object header and expiry overhead. Small hashes in listpack encoding store fields contiguously with little overhead.
- **Is Redis multi-threaded?**
  > Command execution is single-threaded; since 6.0 network I/O can be threaded and lazy freeing, fsync and similar work run on background threads. Scale CPU by sharding.
- **How big should a connection pool be?**
  > Roughly the number of concurrent in-flight requests per app instance, with dedicated connections for blocking and pub/sub use. Too few causes queueing; too many wastes server memory.
