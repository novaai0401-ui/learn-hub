---
title: Strings — SET options, GETSET, GETDEL, MSET
description: Master the SET command's NX/XX/EX/PX flags, the legacy SETNX/SETEX, and the read-and-modify helpers.
minutes: 12
objectives:
  - Use SET with NX, XX, EX and PX and predict the reply in each case
  - Choose between SETNX/SETEX and the unified SET command
  - Use GETSET, GETDEL, MSET and MGET for multi-step work in one round trip
---

## Explain it like I'm 10

SET stores a value under a key, and GET reads it back. SET also has handy options: only set if the key is new, only set if it already exists, and give it an expiry time, all in one step.

Think of putting a note in a locker. NX means "only if the locker is empty". XX means "only if there is already a note". EX means "throw this note away after 10 seconds". Doing it all at once matters, because if you put the note in and set the timer separately, you might forget the timer.

Tiny example: SET seat:5 Ana NX succeeds. Then SET seat:5 Bo NX fails, because Ana already has it. GETDEL reads "Ana" and removes it in one go. MSET sets three keys in a single trip.

**Words to know**
- **SET / GET**: write and read a string value.
- **NX / XX**: only if the key does not exist, or only if it does.
- **EX / PX**: expiry in seconds or milliseconds.
- **SETNX / SETEX**: older commands that do part of what SET options now do.
- **GETSET / GETDEL**: read the old value while replacing or deleting it.
- **MSET / MGET**: set or get many keys in one command.
- **Round trip**: one request to Redis and its reply.

## SET is a Swiss-army knife

Since Redis 2.6.12, `SET` takes options that replaced several older commands:

| Option | Meaning |
|---|---|
| `EX seconds` / `PX milliseconds` | Set a TTL at the same time (atomically) |
| `NX` | Only set if the key does **not** exist |
| `XX` | Only set if the key **does** exist |
| `KEEPTTL` | Keep the existing TTL instead of clearing it (Redis 6) |
| `GET` | Return the old value (Redis 6.2) — replaces `GETSET` |

When an `NX`/`XX` condition fails, the reply is `(nil)` instead of `OK`. That nil-vs-OK distinction is
how distributed locks and idempotency keys work.

```redis run
SET lock:job1 worker-a NX
SET lock:job1 worker-b NX
GET lock:job1
SET lock:job1 worker-c XX
GET lock:job1
SET brand-new value XX
```

The second `SET ... NX` returned `(nil)`: the key already existed, so nothing changed. `XX` is the
mirror image: update only if present (useful for "refresh the cache only if it is still cached").

## Atomic set-with-expiry

A classic bug is `SET key value` followed by `EXPIRE key 30` as two commands. If the process dies in
between, the key lives forever. `SET key value EX 30` does both in one atomic command. The
legacy forms `SETEX key 30 value` and `PSETEX` still exist; `SETNX` is the legacy `SET ... NX` and
returns an integer rather than OK/nil.

```redis run
SET session:1 "{...}" EX 30
TTL session:1
SETEX session:2 60 "{...}"
TTL session:2
SETNX counter 10
SETNX counter 99
GET counter
```

Plain `SET` on an existing key **clears** its TTL (`TTL` becomes `-1`). That surprises people who
refresh a cached value and accidentally make it immortal. Use `KEEPTTL` or set `EX` again.

```redis run
SET temp hello EX 100
TTL temp
SET temp world
TTL temp
```

## GETSET and GETDEL

`GETSET key new` atomically returns the old value and stores the new one — the textbook way to reset a
counter while reading its final value. `GETDEL` (Redis 6.2) returns the value and removes the key,
perfect for one-time tokens.

```redis run
SET hits 42
GETSET hits 0
GET hits
SET otp:9 "123456"
GETDEL otp:9
GET otp:9
```

## MSET / MGET: batch to save round trips

Each command is a network round trip (~0.1–1 ms). `MSET`/`MGET` do many keys in one. `MSET` is atomic
(all keys become visible together). `MGET` returns `(nil)` in position for missing keys, so you can
zip the reply back to your request list.

```redis run
MSET price:a 10 price:b 20 price:c 30
MGET price:a price:zzz price:c
```

## Exercise: register once

A service must claim a unique username. Attempt to register `ada` twice using the unified `SET`
with the correct flag; then read who owns it. The expected replies show the first claim succeeding and
the second failing.

```redis exercise id=set-nx-claim
# TODO: claim username:ada for user 1 (only if free)
# TODO: claim username:ada for user 2 (only if free)
# TODO: GET username:ada
```

```text expect id=set-nx-claim
OK
(nil)
"1"
```

```redis solution id=set-nx-claim
SET username:ada 1 NX
SET username:ada 2 NX
GET username:ada
```

## Exercise: hourly counter rollover

A counter `pageviews` is at 5. Atomically read-and-reset it to 0, then read it again to confirm.
Two commands, two replies.

```redis setup
SET pageviews 5
```

```redis exercise id=getset-rollover
# TODO: return the old value while resetting to 0
# TODO: confirm the new value
```

```text expect id=getset-rollover
"5"
"0"
```

```redis solution id=getset-rollover
GETSET pageviews 0
GET pageviews
```

## Exercise: one-time token

Store a password-reset token `reset:u7` = `tok-1` with a 15-minute TTL in one command, consume it
once with a command that returns and deletes it, then prove a second consume returns nil.

```redis exercise id=getdel-token
# TODO: SET with 900 second expiry
# TODO: consume
# TODO: consume again
```

```text expect id=getdel-token
OK
"tok-1"
(nil)
```

```redis solution id=getdel-token
SET reset:u7 tok-1 EX 900
GETDEL reset:u7
GETDEL reset:u7
```

## Interview check

- **What does `SET key value NX` return when the key already exists, and why is that useful?**
  > `(nil)` instead of `OK`. The caller learns atomically whether it "won" — the basis for distributed locks, idempotency keys and unique-claim flows without a separate EXISTS check (which would race).
- **Why is `SET k v` followed by `EXPIRE k 30` a bug?**
  > It is two round trips and not atomic: a crash or network failure between them leaves a key with no TTL, i.e. a memory leak. `SET k v EX 30` does both in one command.
- **What happens to a key's TTL when you `SET` it again?**
  > It is removed; the key becomes persistent. Use `KEEPTTL` (Redis 6) or pass `EX` again if you want to preserve expiry when refreshing a cached value.
- **How does GETSET differ from GET followed by SET?**
  > GETSET is one atomic command: no other client can modify the key between the read and the write. GET then SET lets another increment slip in and be lost — the classic lost-update race.
- **When would you reach for MGET instead of several GETs?**
  > Whenever you need multiple keys at once: it collapses N round trips into one, which usually dominates latency. The reply has nils in position for missing keys so results stay aligned with the request.
