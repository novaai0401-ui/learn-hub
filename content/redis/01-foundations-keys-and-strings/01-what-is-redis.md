---
title: What Redis is (and is not)
description: An in-memory data-structure server with a single-threaded command loop — why that design is fast, and what it is good for.
minutes: 10
objectives:
  - Describe Redis as a data-structure server, not a plain key/value cache
  - Explain why a single-threaded event loop is fast enough for 100k+ ops/sec
  - Name the main use cases and the situations where Redis is the wrong tool
---

## Explain it like I'm 10

Redis is a very fast storage box that keeps everything in the computer's memory instead of on a slow disk. Apps use it to remember things they need again and again, like who is logged in or the top scores in a game.

Think of a teacher's desk drawer versus the school storeroom. The storeroom (a normal database) holds everything, but walking there takes time. The drawer holds the few things the teacher grabs all day, so it is instant. And the teacher handles one request at a time, very quickly, so nobody's request gets mixed up with another's.

Tiny example: a website shows "5 people online". Instead of asking the big database every time, it keeps the number 5 in Redis and reads it in well under a millisecond.

**Words to know**
- **In-memory**: data kept in RAM, which is fast but limited and can be lost on restart unless saved.
- **Data-structure server**: Redis stores lists, sets, maps and more, not just plain values.
- **Single-threaded**: one worker runs commands one after another, so they never overlap.
- **Command**: one instruction sent to Redis, like SET or GET.
- **Cache**: a fast copy of data kept to avoid slow lookups.
- Where the picture stops working: modern Redis does use extra threads for networking and saving, but commands still run one at a time.

## A data-structure server

Redis (REmote DIctionary Server) keeps a dictionary of **keys** in memory. Each key points at a
value with a real **type**: string, hash, list, set, sorted set, stream, HyperLogLog, bitmap, geo index.
Commands operate on those types *server-side*: push to a list, increment a hash field, get the top-10
of a sorted set. That is the difference between Redis and a plain cache like Memcached: you do not
fetch a blob, mutate it in your app and write it back; you send one atomic command.

Every interaction is a command sent over TCP using the RESP protocol. `redis-cli` is the shell for it.
Try the classics below. The reply types you will see everywhere: a **simple string** (`OK`, `PONG`),
a **bulk string** (`"value"`), an **integer** (`(integer) 1`), **nil** (`(nil)`), and **arrays** (`1) ...`).

```redis run
PING
ECHO "hello interviewer"
SET greeting "hello"
GET greeting
TYPE greeting
DBSIZE
GET missing
```

> `GET missing` returns `(nil)`, not an error. Redis almost never errors on an absent key; it treats
> it as the empty value of the type you asked about. Errors are reserved for the *wrong* type
> (`WRONGTYPE`), bad arguments, or syntax.

## Single-threaded, yet fast — why?

Redis executes commands on **one thread** inside an event loop (epoll/kqueue). Since Redis 6, I/O
reading and writing can be spread over I/O threads, but *command execution* is still serialized.
Interviewers love asking how that can be fast:

| Reason | Why it matters |
|---|---|
| Everything is in RAM | No disk seek on the hot path; a lookup is a hash-table probe, ~100 ns |
| No locks | One thread means no mutexes, no contention, no context switching between commands |
| Efficient data structures | Hash tables, skip lists, listpacks; most commands are O(1) or O(log N) |
| I/O multiplexing | One thread services tens of thousands of sockets; the bottleneck is usually the network, not CPU |

A single Redis instance typically handles 100k–1M simple ops/sec. The flip side: **one slow command
blocks everyone**. `KEYS *` on 50M keys, a huge `SMEMBERS`, or `DEL` of a giant hash stalls every
other client until it finishes. That constraint shapes nearly every best practice in this track.

## What Redis is used for

* **Cache** in front of a slower database (cache-aside with TTLs).
* **Session store** for web apps (hash per session, expiring).
* **Counters and rate limiters** (atomic `INCR`, sorted-set sliding windows).
* **Leaderboards and rankings** (sorted sets).
* **Queues and job scheduling** (lists, sorted sets, streams).
* **Pub/sub and event streaming** (channels, streams with consumer groups).
* **Distributed coordination** (locks, idempotency keys, feature flags).

## When *not* to use Redis

* As the **only** copy of data you cannot afford to lose. Persistence exists, but durability is
  weaker than a database with synchronous commits (see the persistence module).
* For datasets larger than RAM (Redis does not spill to disk; eviction or OOM instead).
* For relational queries, joins, ad-hoc filtering, or secondary indexes you did not build yourself.
* For large blobs. The 512 MB string limit is not the issue; the single thread is.

## Exercise: first commands

Store the string `redis` under the key `course`, read it back, check its type, then delete it and
confirm it no longer exists. Expected output is exactly five replies.

```redis exercise id=first-commands
# TODO: SET course to "redis"
# TODO: GET it
# TODO: TYPE it
# TODO: DEL it
# TODO: EXISTS it
```

```text expect id=first-commands
OK
"redis"
string
(integer) 1
(integer) 0
```

```redis solution id=first-commands
SET course redis
GET course
TYPE course
DEL course
EXISTS course
```

## Interview check

- **Is Redis just a key/value cache?**
  > No. It is a data-structure server: values are typed (strings, hashes, lists, sets, sorted sets, streams…) and commands mutate them atomically on the server. A cache is one use; queues, leaderboards, locks, rate limiting and pub/sub are others.
- **Redis is single-threaded. How can it serve hundreds of thousands of requests per second?**
  > All data is in memory, so each command is a few hash-table operations; no locks are needed; and the event loop multiplexes thousands of connections. The network round trip, not the CPU, is usually the bottleneck. Redis 6+ adds I/O threads for socket reads/writes, but command execution stays single-threaded.
- **What is the main downside of the single-threaded model?**
  > Head-of-line blocking: one O(N) command (`KEYS *`, big `SMEMBERS`, `DEL` of a huge key, a long Lua script) stalls every other client. Hence SCAN instead of KEYS, UNLINK instead of DEL for big keys, and keeping values small.
- **Why does `GET` on a missing key return nil rather than an error?**
  > Redis treats absent keys as the empty value of the requested type. Errors are reserved for wrong-type operations and malformed commands. This makes patterns like `INCR` on a brand-new counter work without initialization.
- **Name two situations where Redis is the wrong choice.**
  > As the sole durable store for critical data (its persistence is weaker than a database with synchronous commits), and for datasets bigger than RAM or requiring relational queries and ad-hoc filtering.
