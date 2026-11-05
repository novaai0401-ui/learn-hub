---
title: maxmemory and eviction policies
description: What Redis does when memory is full, how the eight eviction policies differ, and how approximate LRU and LFU work.
minutes: 11
objectives:
  - Configure maxmemory and choose an eviction policy for cache vs primary-store use
  - Explain approximate LRU sampling and LFU counters
  - Identify which keys are eligible under volatile-* policies
---

## Explain it like I'm 10

Memory is limited. When Redis hits its memory limit, it must decide what to throw out to make room. The eviction policy is that rule.

Think of a small toy shelf that is full. To fit a new toy, you remove one. You might remove the one nobody has played with for longest, the one played with least often, a random one, or refuse to take the new toy at all.

Tiny example: maxmemory is 100 MB and it is full. With allkeys-lru, Redis removes a key not used for a long time. With volatile-ttl, it only picks among keys that have a timer, choosing those closest to expiring. With noeviction, new writes fail with an error.

**Words to know**
- **maxmemory**: the memory limit for Redis data.
- **Eviction**: removing keys to free memory.
- **Policy**: the rule for choosing what to evict.
- **LRU**: least recently used.
- **LFU**: least frequently used.
- **Volatile keys**: keys that have a TTL; allkeys means any key.
- **noeviction**: refuse writes instead of deleting.
- **Approximate**: Redis samples a few keys and picks the best of them, rather than tracking every key exactly.

## maxmemory

```text
maxmemory 2gb
maxmemory-policy allkeys-lru
maxmemory-samples 5
```

When a write would push used memory over `maxmemory`, Redis evicts keys according to the policy
**before** executing the command. With `noeviction` it instead rejects writes with
`(error) OOM command not allowed when used memory > 'maxmemory'` — reads still work.

## The policies

| Policy | Candidates | Picks |
|---|---|---|
| `noeviction` (default) | none | write errors |
| `allkeys-lru` | all keys | least recently used |
| `allkeys-lfu` | all keys | least frequently used |
| `allkeys-random` | all keys | random |
| `volatile-lru` | keys **with a TTL** | least recently used |
| `volatile-lfu` | keys with a TTL | least frequently used |
| `volatile-random` | keys with a TTL | random |
| `volatile-ttl` | keys with a TTL | shortest remaining TTL |

Rules of thumb:

* **Pure cache**: `allkeys-lru`, or `allkeys-lfu` when a small set of keys is popular over a long time.
* **Mixed cache + data you must keep**: `volatile-lru` and give only cache keys a TTL — but if no
  volatile keys remain, writes fail as with `noeviction`.
* **Primary store / queues / locks**: `noeviction` and alert on memory; silently dropping a lock or a
  job is worse than an error.

## Which keys are volatile?

`TTL` returns `-1` for a key with no expiry (never eligible under `volatile-*`) and `-2` for a missing
key.

```redis run
SET cache:a 1 EX 100
SET config:b 2
TTL cache:a
TTL config:b
TTL missing
PERSIST cache:a
TTL cache:a
```

## Approximate LRU and LFU

Redis does not keep a global LRU linked list (too much memory). Each object stores a 24-bit clock. On
eviction it **samples** `maxmemory-samples` keys (default 5) and evicts the best candidate from a small
pool. Raising samples to 10 gets closer to true LRU at more CPU.

LFU stores an 8-bit logarithmic counter plus a decay timestamp: frequent access increments it
probabilistically (`lfu-log-factor`), and it halves over time (`lfu-decay-time`) so yesterday's hit does
not stay popular forever.

`OBJECT IDLETIME key` and `OBJECT FREQ key` expose these values; `INFO stats` shows `evicted_keys`.

## Exercise: eligible under volatile-lru

`sess:1` has a 900 second TTL, `cfg:flags` has none, and `cache:x` has 60 seconds. Print the three TTLs
so you can tell which keys `volatile-lru` could evict, then make `cache:x` permanent and print its TTL.

```redis exercise id=volatile-keys
SET sess:1 a EX 900
SET cfg:flags b
SET cache:x c EX 60
# TODO: TTL of each, PERSIST cache:x, TTL cache:x
```

```text expect id=volatile-keys
OK
OK
OK
(integer) 900
(integer) -1
(integer) 60
(integer) 1
(integer) -1
```

```redis solution id=volatile-keys
SET sess:1 a EX 900
SET cfg:flags b
SET cache:x c EX 60
TTL sess:1
TTL cfg:flags
TTL cache:x
PERSIST cache:x
TTL cache:x
```

## Interview check

- **What happens when Redis hits maxmemory?**
  > Before running a command that needs memory, it evicts keys per `maxmemory-policy`. With `noeviction` (default) writes return an OOM error while reads continue.
- **Which policy for a cache? For a job queue?**
  > Cache: allkeys-lru or allkeys-lfu. Queue, locks or anything you must not lose: noeviction with memory alerts.
- **Is Redis LRU exact?**
  > No. It samples a few keys and evicts the oldest of the sample using a per-object clock, trading precision for zero extra memory; maxmemory-samples tunes accuracy.
- **When does volatile-lru behave like noeviction?**
  > When no keys have a TTL — there are no candidates, so writes fail with OOM.
