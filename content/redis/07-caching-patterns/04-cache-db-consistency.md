---
title: Cache and database consistency races
description: Why update-then-delete still races, how delayed double delete, versioned keys and CDC-driven invalidation close the gaps, and what level of consistency to promise.
minutes: 13
objectives:
  - Replay the classic stale-cache race step by step
  - Apply delayed double delete and versioned keys
  - Describe CDC-driven invalidation and its guarantees
---

## Explain it like I'm 10

Keeping a cache and a database in agreement is harder than it looks. Even "update the database, then delete the cache" can leave old data in the cache if two requests overlap in an unlucky order.

Think of two messengers. One is fetching the old lunch menu to pin on the board. Meanwhile, the kitchen changes the menu and wipes the board. Then the slow first messenger arrives and pins up the old menu. Now the board is wrong until it expires.

Tiny example: a reader misses and reads price 5 from the database. A writer sets the price to 6 and deletes the cache. The reader then writes 5 into the cache. Fixes include deleting again a moment later, putting a version number in the key, or letting a change feed from the database clear the cache.

**Words to know**
- **Consistency**: whether the cache shows the same data as the database.
- **Race**: a bug from two actions happening in an unlucky order.
- **Delayed double delete**: delete the cache, then delete again shortly after.
- **Versioned key**: a key that includes a version number, so old values are never read.
- **CDC (change data capture)**: a stream of database changes used to invalidate the cache.
- **Eventual consistency**: data becomes correct after a short delay.

## The race with cache-aside

Even with "update DB, then delete cache", a reader can put an old value back:

```text
time  Reader R                         Writer W
t1    GET user:1 -> miss
t2    SELECT -> v1
t3                                     UPDATE db -> v2
t4                                     DEL user:1
t5    SET user:1 v1   (stale, until TTL)
```

R read the DB before W committed but wrote the cache after W deleted. It is rare (R's DB read must be slower
than W's whole write) but real under load. Updating the cache instead of deleting is worse: two writers can
interleave and leave the older value forever.

## Fixes

1. **TTL always**: bounds every inconsistency. This is the baseline.
2. **Delayed double delete**: `DEL`, write DB, then `DEL` again after a delay longer than a typical read
   (for example 500 ms, via a delayed queue). Catches the t5 write above. Cheap, probabilistic.
3. **Versioned values (compare before set)**: store the row version with the value and only overwrite if newer.
   Done atomically in Lua (or WATCH/MULTI) so an old reader cannot clobber a new value.
4. **Versioned keys**: put the version in the key (`user:1:v7`) and keep a pointer `user:1:ver`. Old readers write
   `user:1:v6`, which nobody reads; old versions expire by TTL.
5. **CDC invalidation**: tail the DB's binlog/WAL (Debezium to Kafka), and a consumer deletes or refreshes the key
   **in commit order**. Applications never write the cache on update, so there is no dual-write ordering problem; it
   adds a lag of milliseconds to seconds and an infrastructure dependency.
6. **Leases** (Facebook memcache paper): a miss gets a token; a SET with a token invalidated by a DEL is rejected.

Be explicit in interviews: cache-aside gives **eventual** consistency bounded by TTL; strong consistency needs
reading from the DB (or the cache as the system of record).

## Replay the race

```redis run
SET user:1 v1
DEL user:1
SET user:1 v1
GET user:1
```

The last GET shows the stale `v1` that the slow reader wrote back after the writer's delete.

## Exercise: versioned keys defeat the slow reader

The writer bumps the version pointer and writes the new versioned key. The slow reader then writes its
stale value under the old version. Readers always follow the pointer. Replay it and read the current value.

```redis exercise id=versioned-keys
SET user:1:ver 6
SET user:1:v6 old
# Writer: TODO INCR user:1:ver, then SET user:1:v7 new
# Slow reader writes back under the version it read: TODO SET user:1:v6 old
# Reader: TODO GET user:1:ver, then GET user:1:v7
```

```text expect id=versioned-keys
OK
OK
(integer) 7
OK
OK
"7"
"new"
```

```redis solution id=versioned-keys
SET user:1:ver 6
SET user:1:v6 old
INCR user:1:ver
SET user:1:v7 new
SET user:1:v6 old
GET user:1:ver
GET user:1:v7
```

## Exercise: delayed double delete

Replay the race, then add the second delete that runs after the delay. Use `DEBUG SLEEP 1` as the delay and show
that the key is gone, so the next reader will reload `v2` from the DB.

```redis exercise id=double-delete
SET user:2 v1
DEL user:2
SET user:2 v1
# TODO: DEBUG SLEEP 1, DEL user:2, GET user:2
```

```text expect id=double-delete
OK
(integer) 1
OK
OK
(integer) 1
(nil)
```

```redis solution id=double-delete
SET user:2 v1
DEL user:2
SET user:2 v1
DEBUG SLEEP 1
DEL user:2
GET user:2
```

## Interview check

- **Why delete the cache instead of updating it on write?**
  > Two concurrent updates can apply to the cache in the opposite order from the DB and leave a stale value with no expiry trigger. Delete is idempotent and lets the next reader load the committed value.
- **Delete-after-update still races. Show how.**
  > A reader misses and reads v1 from the DB, the writer commits v2 and deletes, then the reader sets v1. The cache stays stale until TTL.
- **How do you close that gap?**
  > TTL as the bound, plus delayed double delete, version-checked writes in Lua, versioned keys, leases, or CDC-driven invalidation that applies deletes in commit order.
- **What does CDC invalidation give you and cost?**
  > Ordered, reliable invalidation from the source of truth without dual writes in the app; it costs a pipeline (Debezium/Kafka), lag of ms to seconds and monitoring of consumer lag.
- **Can cache-aside ever be strongly consistent?**
  > Not by itself; it is eventually consistent bounded by TTL and invalidation lag. For strong reads, read the DB or make Redis the system of record with appropriate durability.
