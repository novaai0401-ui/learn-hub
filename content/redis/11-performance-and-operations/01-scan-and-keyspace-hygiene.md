---
title: SCAN vs KEYS and keyspace hygiene
description: Iterate the keyspace without blocking the server, name keys consistently, and delete large sets of keys safely.
minutes: 11
objectives:
  - Explain why KEYS is dangerous in production and how SCAN's cursor works
  - Use MATCH, COUNT and TYPE options and the HSCAN/SSCAN/ZSCAN variants
  - Delete keys by pattern safely with SCAN plus UNLINK
---

## Explain it like I'm 10

KEYS lists every matching key in one go and freezes Redis while doing it. SCAN walks through keys a little at a time, so others can keep working. This lesson also covers tidy naming and safe bulk deletes.

Think of a librarian asked to list every book. Doing it all at once means nobody else can borrow anything for an hour. Doing one shelf, then serving a visitor, then the next shelf, keeps the library open.

Tiny example: SCAN 0 MATCH user:* COUNT 100 returns a cursor like 1728 and a few keys. You call SCAN 1728 next, and keep going until the cursor comes back as 0. To delete old keys, you SCAN and UNLINK in small batches.

**Words to know**
- **KEYS**: returns all keys matching a pattern; blocks the server.
- **SCAN**: incremental iteration through keys.
- **Cursor**: the bookmark SCAN gives you to continue.
- **COUNT**: a hint for how much work each SCAN call does.
- **MATCH**: a pattern filter applied to SCAN results.
- **UNLINK**: delete with memory freed in the background.
- **Key naming convention**: a consistent pattern like app:type:id.
- Where the picture stops working: SCAN can return a key twice, so your code must handle repeats.

## KEYS blocks everything

`KEYS pattern` walks the **entire** keyspace in one go. With 50 million keys that is seconds during
which no other client is served — on a single-threaded server, that is an outage. Many teams disable it
with `rename-command KEYS ""` or ACLs.

## SCAN: incremental iteration

```redis
SCAN 0 MATCH user:* COUNT 1000
1) "17408"            # next cursor
2) 1) "user:12"
   2) "user:907"
SCAN 17408 MATCH user:* COUNT 1000
...
1) "0"                # cursor 0 = iteration finished
```

* Each call does a bounded amount of work; call until the cursor returns to `0`.
* `COUNT` is a hint for work per call, not a page size; a call can return zero matches and a non-zero
  cursor (keep going).
* `MATCH` filters **after** fetching, so a sparse pattern still scans everything — just in small steps.
* Guarantees: every key present for the whole iteration is returned at least once; **duplicates are
  possible** (dedupe client-side); keys added or removed during the scan may or may not appear.
* `SCAN 0 TYPE zset` filters by type. `HSCAN`, `SSCAN`, `ZSCAN` iterate inside a big collection.

The emulator returns everything with cursor `0` in one call, which shows the reply shape:

```redis run
MSET user:1 a user:2 b order:1 c
SCAN 0 MATCH user:*
DBSIZE
```

## Delete by pattern safely

```text
cursor = 0
do:
  cursor, keys = SCAN cursor MATCH tmp:* COUNT 500
  if keys: UNLINK keys...       # frees memory in a background thread
while cursor != 0
```

`UNLINK` removes the key from the keyspace immediately and reclaims memory asynchronously, so deleting a
big hash does not stall the server. `lazyfree-lazy-eviction`, `lazyfree-lazy-expire` and
`lazyfree-lazy-user-del` make eviction, expiry and DEL lazy too.

## Naming conventions

* `object-type:id:field` with colons: `user:42:sessions`, `rl:api:u42:28333`.
* Prefix by service or tenant in shared instances: `billing:invoice:9`.
* Keep keys short but readable — key bytes count toward memory on every key.
* Every cache key gets a TTL; every unbounded collection gets a cap.

## Exercise: find and remove temp keys

Create `tmp:a`, `tmp:b` and `keep:c`. Find the temp keys with SCAN, unlink them, and show how many keys
remain.

```redis exercise id=scan-unlink
# TODO: MSET, SCAN 0 MATCH tmp:*, UNLINK, DBSIZE
```

```text expect id=scan-unlink
OK
1) "0"
2) 1) "tmp:a"
   2) "tmp:b"
(integer) 2
(integer) 1
```

```redis solution id=scan-unlink
MSET tmp:a 1 tmp:b 2 keep:c 3
SCAN 0 MATCH tmp:*
UNLINK tmp:a tmp:b
DBSIZE
```

## Interview check

- **Why never run KEYS in production?**
  > It is O(N) over the whole keyspace in a single call and blocks the single command thread, stalling every client. Use SCAN.
- **What does SCAN guarantee?**
  > Keys present for the whole iteration are returned at least once; duplicates are possible; keys changed mid-scan may or may not appear. Iteration ends when the cursor returns 0.
- **Is COUNT a page size?**
  > No, a hint of how much of the hash table to visit per call. Calls can return more or fewer keys, including none.
- **DEL vs UNLINK?**
  > DEL frees memory synchronously, which can take a long time for a big collection. UNLINK removes the key immediately and frees memory in a background thread.
