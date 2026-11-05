---
title: Sets — uniqueness and membership
description: "Unordered collections of unique strings with O(1) add, remove and membership checks: tags, visitors, allow-lists."
minutes: 10
objectives:
  - Use SADD, SREM, SISMEMBER, SCARD, SMEMBERS, SPOP, SRANDMEMBER and SMOVE
  - Explain why sets are unordered and what that means for SMEMBERS output
  - Pick sets for dedup, tagging and membership problems
---

## Explain it like I'm 10

A set is a bag of unique items with no order. Adding the same thing twice does nothing. Checking "is this in the bag?" is instant.

Think of a guest list at a party. Writing Ana's name twice does not invite her twice. The door person can quickly check, "Is Bo on the list?"

Tiny example: SADD visitors Ana Bo Ana stores 2 names. SISMEMBER visitors Bo says 1 (yes). SCARD visitors says 2. SREM removes Bo. SPOP takes out a random name, like pulling a raffle ticket. SMOVE moves a name from "waiting" to "admitted" in one step.

**Words to know**
- **Set**: an unordered collection of unique strings.
- **SADD / SREM**: add or remove members.
- **SISMEMBER**: check whether one item is in the set.
- **SCARD**: count the members.
- **SMEMBERS**: list all members; can be slow on huge sets.
- **SPOP / SRANDMEMBER**: remove a random member, or just peek at one.
- **SMOVE**: move a member from one set to another atomically.
- **Allow-list**: a set of things permitted, like approved user ids.

## Add, check, count

A set holds unique strings. `SADD` ignores duplicates and returns how many were **actually added**.
`SISMEMBER` is an O(1) hash lookup — the operation lists cannot do cheaply.

```redis run
SADD tags:post1 redis cache nosql
SADD tags:post1 redis database
SCARD tags:post1
SISMEMBER tags:post1 cache
SISMEMBER tags:post1 sql
SMEMBERS tags:post1
```

> **Ordering:** real Redis returns `SMEMBERS` in an arbitrary order that can change as the set grows
> (hash-table iteration order). This emulator sorts members so lessons are deterministic. Never let
> code depend on set order; sort client-side or use a sorted set.

## Remove, pop, random

`SREM` removes and returns the count removed. `SPOP` removes and returns a **random** member (useful
for lotteries, draining work items). `SRANDMEMBER` returns a random member without removing it. For
determinism, the emulator always picks the smallest member — on a real server it is random.

```redis run
SADD raffle ann bob cy
SREM raffle bob zed
SPOP raffle
SMEMBERS raffle
SRANDMEMBER raffle
SCARD raffle
```

## Move between sets

`SMOVE src dst member` atomically removes from one set and adds to another; returns 1 if the member
was moved, 0 if it was not in `src`. Classic for state machines: `pending → approved`.

```redis run
SADD users:pending u1 u2
SMOVE users:pending users:approved u1
SMOVE users:pending users:approved u9
SMEMBERS users:pending
SMEMBERS users:approved
```

## Typical uses

* **Unique visitors today**: `SADD visitors:2026-10-25 <userId>`; `SCARD` = count. Exact but memory
  grows with cardinality — for millions, use HyperLogLog (`PFADD`/`PFCOUNT`, ~12 KB, 0.81% error).
* **Tags / labels**: set per item, set per tag (inverted index). Intersections answer "posts tagged both".
* **Deduplication**: `SADD seen <id>` returns 1 the first time — a cheap "have I processed this?" guard.
* **Allow/deny lists**: `SISMEMBER blocked:ips 1.2.3.4`.
* **Online users**: `SADD online uid` on connect, `SREM` on disconnect.

Encoding note: sets of integers are stored as a sorted **intset** (very compact) up to 512 entries;
small sets of strings as listpacks (Redis 7.2); larger ones as hash tables.

## Exercise: first-time processing guard

Messages `m1`, `m2`, `m1`, `m3` arrive. For each, `SADD` it to `seen` and observe the reply (1 = new,
0 = duplicate). Then print how many unique messages were seen.

```redis exercise id=dedupe-guard
# TODO: four SADDs, then SCARD
```

```text expect id=dedupe-guard
(integer) 1
(integer) 1
(integer) 0
(integer) 1
(integer) 3
```

```redis solution id=dedupe-guard
SADD seen m1
SADD seen m2
SADD seen m1
SADD seen m3
SCARD seen
```

## Exercise: approve a user

`review:queue` contains `alice`, `bob`. Move `alice` to `review:approved`, try to move `carol` (who is
not in the queue), then show both sets.

```redis setup
SADD review:queue alice bob
```

```redis exercise id=smove-approve
# TODO: two SMOVEs, then SMEMBERS of each set
```

```text expect id=smove-approve
(integer) 1
(integer) 0
1) "bob"
1) "alice"
```

```redis solution id=smove-approve
SMOVE review:queue review:approved alice
SMOVE review:queue review:approved carol
SMEMBERS review:queue
SMEMBERS review:approved
```

## Interview check

- **What does SADD return?**
  > The number of members that were newly added, excluding those already present. That makes `SADD seen id` a one-command deduplication check: 1 means first time.
- **Is the output of SMEMBERS ordered?**
  > No. Members come back in hash-table iteration order, which is arbitrary and can change after rehashing. If you need order, sort on the client or use a sorted set.
- **How would you count unique visitors per day, and what changes at very high cardinality?**
  > A set per day with `SADD`/`SCARD` is exact but costs memory proportional to the number of visitors. At millions of visitors switch to HyperLogLog (`PFADD`/`PFCOUNT`): a fixed 12 KB per key with ~0.81% standard error, and `PFMERGE` to combine days.
- **Why is SMEMBERS on a huge set dangerous and what replaces it?**
  > It is O(N) and serializes the whole set into one reply, blocking the server. Use `SSCAN` to iterate incrementally, or `SRANDMEMBER` for samples.
- **What is SMOVE good for?**
  > Atomically transitioning an item between states represented as sets (pending → approved), with no window where the item is in both or neither.
