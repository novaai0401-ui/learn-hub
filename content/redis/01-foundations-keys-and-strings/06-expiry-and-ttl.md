---
title: Expiry and TTL semantics
description: EXPIRE, PEXPIRE, TTL, PTTL and PERSIST, the meaning of -1 and -2, and how Redis deletes expired keys lazily and actively.
minutes: 14
objectives:
  - Set and inspect TTLs in seconds and milliseconds
  - Decode TTL replies -1 and -2 and know which commands clear a TTL
  - Explain lazy vs active expiration and its implications for memory and replicas
---

## Explain it like I'm 10

Keys can have a timer. When it runs out, Redis deletes the key. This is perfect for things that should not last forever, like login codes or today's counter.

Think of a library loan slip with a due date. TTL tells you how many seconds are left. When the time is up, the slip is gone. Redis checks some slips when someone touches them, and also walks around randomly picking slips to check, so old ones do not pile up.

Tiny example: SET code 4821 EX 60. TTL code says 60, then 59... After a minute, GET code returns nothing. TTL on a key with no timer says -1; on a key that does not exist it says -2. Overwriting a key with plain SET removes its timer.

**Words to know**
- **TTL**: time to live, the seconds left before a key expires.
- **EXPIRE / PEXPIRE**: set a timer in seconds or milliseconds.
- **PTTL**: the time left in milliseconds.
- **PERSIST**: remove the timer so the key stays.
- **-1 / -2**: no timer, or no such key.
- **Lazy expiry**: delete an expired key when someone tries to read it.
- **Active expiry**: a background job that samples keys and deletes expired ones.

## Setting and reading TTLs

Any key can carry an expiry. `EXPIRE key seconds` / `PEXPIRE key ms` set it; `TTL`/`PTTL` read it.
Two sentinel values matter in interviews: `-1` = key exists but has **no** expiry; `-2` = key does
**not exist**. This emulator has a virtual clock: `DEBUG SLEEP n` advances it by `n` seconds so you can
watch keys die instantly. On a real server, `DEBUG SLEEP n` freezes the **whole server** for `n` real
seconds. Since Redis 7.0, `DEBUG` is also refused by default (`enable-debug-command no`). So use it here
only, never in production. To see TTLs count down on a real server, just wait.

```redis run
SET cache:a "value"
TTL cache:a
EXPIRE cache:a 10
TTL cache:a
PTTL cache:a
DEBUG SLEEP 4
TTL cache:a
DEBUG SLEEP 7
TTL cache:a
GET cache:a
```

At the end `TTL` returns `-2` and `GET` returns `(nil)`: the key is gone.

## What clears or keeps a TTL

| Operation | TTL afterwards |
|---|---|
| `SET key v` (no EX/KEEPTTL) / `GETSET` | **cleared** (persistent) |
| `SET key v KEEPTTL` | kept |
| `INCR`, `APPEND`, `HSET`, `LPUSH`, `ZADD`… (value mutations) | kept |
| `PERSIST key` | cleared explicitly |
| `RENAME old new` | moves with the key |
| `EXPIRE key 0` or negative | key deleted immediately |

```redis run
SET counter 0 EX 60
INCR counter
TTL counter
PERSIST counter
TTL counter
EXPIRE counter 5
EXPIRE missing 5
```

`EXPIRE` returns `(integer) 1` if the timeout was set and `0` if the key does not exist. Redis 7 adds
`NX`/`XX`/`GT`/`LT` flags so you can say "only extend, never shorten".

## The daily-counter idiom

`INCR` keeps the TTL, so you set it only when the counter is new:

```redis run
INCR views:2026-10-25
EXPIRE views:2026-10-25 86400
INCR views:2026-10-25
INCR views:2026-10-25
TTL views:2026-10-25
```

The robust version checks the `INCR` reply: if it is `1`, the key was just created, so set the
`EXPIRE`. Doing it on every call is harmless too, just an extra round trip (or pipeline both).

## How expiration works internally

Interviewers probe this. Redis stores expiries in a separate dict (`key → unix ms`) and deletes in two ways:

1. **Lazy (passive)**: when a client accesses a key, Redis checks the expiry first and deletes it if
   past due, returning nil. Cost is paid by the accessing client.
2. **Active**: 10 times per second the server samples 20 random keys from the expires dict, deletes
   the expired ones, and repeats while more than 10% of the sample was expired (bounded by time). Many articles and older docs say 25%; that was the pre-6.0 rule. Since Redis 6.0 the threshold is 10% at the default `active-expire-effort 1`, and higher effort lowers it further.

Consequences:

* Expired keys that nobody touches can **linger** briefly and still count toward memory; `DBSIZE` may
  include them until the active cycle finds them (the emulator filters them out for determinism).
* A huge burst of keys expiring at the same second can make the active cycle spend its full time
  budget — one reason for **TTL jitter** (caching module).
* **Replicas never expire keys on their own.** The primary deletes and sends an explicit `DEL` in the
  replication stream; replicas report logically expired keys as missing on reads but keep them until
  the DEL arrives. Avoids inconsistent deletes from clock skew.
* Expiry times are **absolute unix timestamps**, so they survive restarts (RDB/AOF) and are not
  affected by downtime length — a key due at 09:00 is expired at 09:00 regardless.

## Exercise: session with sliding expiry

Create `sess:42` = `"u42"` with a 30 second TTL in one command, advance 20 seconds, "touch" the
session by resetting its TTL to 30 again, advance another 20 seconds and show the key is still alive
by printing its TTL and value.

```redis exercise id=sliding-session
# TODO: SET with EX 30
# TODO: DEBUG SLEEP 20
# TODO: EXPIRE again
# TODO: DEBUG SLEEP 20
# TODO: TTL and GET
```

```text expect id=sliding-session
OK
OK
(integer) 1
OK
(integer) 10
"u42"
```

```redis solution id=sliding-session
SET sess:42 u42 EX 30
DEBUG SLEEP 20
EXPIRE sess:42 30
DEBUG SLEEP 20
TTL sess:42
GET sess:42
```

## Exercise: TTL sentinels

Without creating any keys first, print the TTL of a key that does not exist; then create `k` with no
expiry and print its TTL; then give it a 5 second expiry, advance 5 seconds, and print `EXISTS k`.

```redis exercise id=ttl-sentinels
# TODO: TTL ghost
# TODO: SET k 1, TTL k
# TODO: EXPIRE k 5, DEBUG SLEEP 5, EXISTS k
```

```text expect id=ttl-sentinels
(integer) -2
OK
(integer) -1
(integer) 1
OK
(integer) 0
```

```redis solution id=ttl-sentinels
TTL ghost
SET k 1
TTL k
EXPIRE k 5
DEBUG SLEEP 5
EXISTS k
```

## Exercise: refresh without losing the TTL

`feature:flag` holds `"off"` with 100 seconds left. Overwrite it with `"on"` in a way that **keeps a
TTL**: this emulator does not implement `KEEPTTL`, so use `SET ... EX 100` to re-apply the same
expiry. Then print the TTL to prove it is still 100, not -1.

```redis setup
SET feature:flag off EX 100
```

```redis exercise id=refresh-keep-ttl
# TODO: overwrite the value while keeping a 100s expiry, then TTL
```

```text expect id=refresh-keep-ttl
OK
(integer) 100
```

```redis solution id=refresh-keep-ttl
SET feature:flag on EX 100
TTL feature:flag
```

## Interview check

- **What do TTL replies of -1 and -2 mean?**
  > `-1`: the key exists with no expiry. `-2`: the key does not exist (or has already expired). Everything ≥ 0 is the remaining seconds.
- **How does Redis actually delete expired keys?**
  > Two mechanisms: lazily on access (the command checks expiry and deletes before answering) and actively via a periodic sampler that pulls 20 random keys with TTLs ten times a second and keeps going while over 10% of the sample is expired (25% before Redis 6.0; tunable with `active-expire-effort`). Expired keys may therefore occupy memory briefly.
- **Do replicas expire keys themselves?**
  > No. The primary performs the delete and replicates an explicit DEL. Replicas treat logically expired keys as nonexistent for reads but keep the data until the DEL arrives, avoiding divergence due to clock drift.
- **Does overwriting a key with SET keep its TTL?**
  > No, a plain SET makes the key persistent. INCR/HSET/LPUSH and other in-place mutations keep the TTL. Use `SET ... KEEPTTL` or re-specify EX to preserve it.
- **If Redis is down for an hour, do keys with a 10-minute TTL expire late?**
  > No. Expiries are stored as absolute unix millisecond timestamps, so on restart anything past due is already expired (RDB load skips them).
