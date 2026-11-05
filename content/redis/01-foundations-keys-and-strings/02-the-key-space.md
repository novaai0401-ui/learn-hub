---
title: The key space and naming conventions
description: Keys are flat binary-safe strings; learn EXISTS, DEL vs UNLINK, TYPE, RENAME, and why KEYS is banned in production.
minutes: 12
objectives:
  - Navigate the key space with EXISTS, TYPE, RENAME, DEL and UNLINK
  - Explain why KEYS blocks the server and what SCAN does instead
  - Apply the `object:id:field` naming convention and know why it matters for Cluster
---

## Explain it like I'm 10

Everything in Redis is stored under a name called a key. All keys live in one big flat list, with no folders. This lesson covers checking, deleting, renaming and finding keys safely.

Think of a wall of lockers, each with a name tag. There are no rooms or hallways, just one long wall. People make it tidy by writing names like "user:7:profile", using colons as if they were folders.

Tiny example: you store "user:1:name" and "user:2:name". EXISTS user:1:name says 1 (yes). DEL removes it right away; UNLINK removes the tag at once and clears the locker in the background, which helps for huge values. Asking KEYS for every name on a wall of a million lockers makes everyone wait; SCAN looks a few lockers at a time.

**Words to know**
- **Key**: the name under which a value is stored.
- **Key space**: all the keys in a Redis database.
- **Binary-safe**: keys and values can contain any bytes, not just letters.
- **EXISTS / TYPE**: check if a key is there, and what kind of value it holds.
- **DEL vs UNLINK**: delete now, or delete with the memory freed in the background.
- **RENAME**: give a key a new name.
- **KEYS vs SCAN**: list all matches at once (blocking), or step through them in small batches.

## Keys are flat strings

Redis has **no namespaces, schemas or tables**. There are up to 16 numbered logical databases
(`SELECT 0..15`), but Cluster only supports database 0 and most teams never use the others. The
convention that gives structure is the key name itself: colon-separated segments such as
`user:1001:profile`, `order:2024:count`, `session:abc123`.

Keys are binary-safe (any bytes, up to 512 MB), but keep them short and readable: every key costs
memory, and long keys slow comparisons slightly.

```redis run
SET user:1:name "Ada"
SET user:2:name "Linus"
HSET user:1:profile email ada@example.com plan pro
RPUSH user:1:orders 101 102
EXISTS user:1:name
EXISTS user:1:name user:2:name user:3:name
TYPE user:1:profile
TYPE user:1:orders
TYPE nothing:here
```

`EXISTS` with several keys returns **how many** exist. `TYPE` on an absent key says `none`.

## DEL vs UNLINK

`DEL` frees the value synchronously on the main thread. For a hash with 10 million fields that is a
multi-second stall. `UNLINK` unlinks the key from the key space immediately and hands the actual
memory reclaim to a background thread. The reply is identical: the number of keys removed.

```redis run
RPUSH big:list a b c d e
UNLINK big:list
EXISTS big:list
SET user:2:name "Linus"
DEL user:2:name user:9:name
```

> Rule of thumb: always use `UNLINK` in application code. There is no downside; for small values
> Redis frees them inline anyway.

## RENAME

`RENAME old new` overwrites `new` if it exists and errors with `ERR no such key` if `old` does not.
`RENAMENX` (not emulated here) only renames when the destination is free. Renaming is the classic
way to **atomically swap** a freshly built dataset into place: build `leaderboard:tmp`, then
`RENAME leaderboard:tmp leaderboard`.

```redis run
SET config:v2 "new settings"
RENAME config:v2 config
GET config
RENAME ghost config
```

## KEYS vs SCAN

`KEYS pattern` walks the **entire** key space in one go and blocks the single thread while it does so.
With 50 million keys that is seconds of total outage. It is fine in a dev shell, forbidden in
production code (many teams disable it with `rename-command KEYS ""`).

`SCAN cursor [MATCH pattern] [COUNT hint]` returns a *cursor* and a small batch; you call it again
with the cursor until it returns `0`. Each call is bounded work, so other clients interleave. The
trade-offs: it may return duplicates, and keys added during the scan may or may not appear.

```redis run
MSET inv:apple 3 inv:pear 7 cart:1 x
KEYS inv:*
SCAN 0 MATCH inv:* COUNT 100
```

The emulator returns everything in one page (cursor `"0"`); real Redis would hand back a non-zero
cursor for large key spaces. The nested reply shape — `1)` the cursor, `2)` the array of keys — is
exactly what you get from redis-cli.

## Naming conventions interviewers expect

| Convention | Example | Why |
|---|---|---|
| `type:id` or `type:id:field` | `user:42`, `user:42:followers` | Readable, groupable with `SCAN MATCH user:*` |
| Fixed-position prefix per service | `billing:invoice:9` | Multiple apps sharing an instance never collide |
| Hash tags for co-location | `{user:42}:cart`, `{user:42}:wishlist` | In Cluster, only the `{...}` part is hashed, so both keys land on one node and multi-key commands work |
| No unbounded segments | avoid `log:<uuid>` without a TTL | Keys without expiry become a memory leak |
| Version in the key for schema changes | `profile:v3:42` | Safer than migrating values in place; old keys expire away |

## Exercise: inventory of a user

Create a hash `acct:7` with fields `name` → `Grace`, `tier` → `gold`; a list `acct:7:events` holding
`login` then `purchase` (in that order from the left); then report, in this order: how many of the
keys `acct:7`, `acct:7:events`, `acct:8` exist; the type of `acct:7:events`; and finally `UNLINK`
both real keys and show the count removed.

```redis exercise id=key-space-inventory
# TODO: create the hash and the list
# TODO: EXISTS over the three keys
# TODO: TYPE of the list
# TODO: UNLINK both keys
```

```text expect id=key-space-inventory
(integer) 2
(integer) 2
(integer) 2
list
(integer) 2
```

```redis solution id=key-space-inventory
HSET acct:7 name Grace tier gold
RPUSH acct:7:events login purchase
EXISTS acct:7 acct:7:events acct:8
TYPE acct:7:events
UNLINK acct:7 acct:7:events
```

## Exercise: atomic swap with RENAME

A nightly job rebuilds a ranking under a temporary key. Write the sequence that creates `rank:new`
holding `"v2"`, swaps it into `rank` (which currently holds `"v1"`), and proves the old temp key is gone
and `rank` has the new value.

```redis setup
SET rank v1
```

```redis exercise id=rename-swap
# rank currently holds "v1" (seeded)
# TODO: build rank:new = "v2", RENAME it over rank, then GET rank and EXISTS rank:new
```

```text expect id=rename-swap
OK
OK
"v2"
(integer) 0
```

```redis solution id=rename-swap
SET rank:new v2
RENAME rank:new rank
GET rank
EXISTS rank:new
```

## Interview check

- **Why is `KEYS *` dangerous in production?**
  > It is O(N) over the whole key space and runs on the single command thread, so every other client is blocked until it finishes. Use `SCAN` with a cursor, which returns bounded batches and lets other commands interleave, accepting possible duplicates.
- **What is the difference between DEL and UNLINK?**
  > Both remove the key from the key space synchronously and return the number of keys removed. `DEL` frees the memory inline; `UNLINK` schedules the free on a background thread, so deleting a huge hash or set does not stall the server.
- **Why do people write keys like `{user:42}:cart` in Redis Cluster?**
  > The braces define a hash tag: only the text inside is hashed to choose the slot. All keys with the same tag land on the same node, which is required for multi-key commands and transactions across those keys.
- **How would you atomically replace a large dataset without readers seeing a half-built version?**
  > Build it under a temporary key, then `RENAME tmp real`. RENAME is atomic and replaces the destination in one step; readers see either the old or the new complete value.
- **Do Redis logical databases (SELECT 1, 2…) give you isolation like schemas?**
  > Barely. They are separate key spaces on the same instance sharing memory, CPU and persistence; Cluster supports only db 0; and most tooling ignores them. Prefer key prefixes or separate instances.
