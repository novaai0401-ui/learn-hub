---
title: Hash counters and aggregates
description: HINCRBY and HINCRBYFLOAT turn a hash into a bag of atomic counters — per-user stats, per-day metrics, shopping carts.
minutes: 10
objectives:
  - Use HINCRBY/HINCRBYFLOAT to maintain many counters under one key
  - Design per-entity and per-period aggregate hashes
  - Compare "one hash per entity" with "one key per counter" on round trips and memory
---

## Explain it like I'm 10

Each field in a hash can act as its own counter. HINCRBY adds to one field safely. That makes a hash a neat bag of related counters, like stats for one user or items in a shopping cart.

Think of a scoreboard for a single football team: goals, corners, fouls. One board, many numbers, each updated with its own click.

Tiny example: cart:7 holds apple 2 and pear 1. HINCRBY cart:7 apple 3 makes apple 5. HINCRBY cart:7 pear -1 makes pear 0, and you then HDEL it. For daily metrics, a key per day like stats:2026-11-05 holds fields for views and signups, and the whole key can expire later.

**Words to know**
- **HINCRBY**: atomically add a whole number to a hash field.
- **HINCRBYFLOAT**: the same for decimals.
- **Atomic**: done all at once with no interference.
- **Aggregate**: a summary number, like a total for the day.
- **Time bucket**: a key or field for one period, like an hour or a day.
- **Grouping counters**: putting related counters in one hash saves memory and lets you read them together.
- Where the picture stops working: a TTL applies to the whole hash, not to single fields, in most Redis versions.

## Atomic field increments

`HINCRBY key field delta` creates the hash and the field as needed. Like `INCR`, it returns the new
value and is atomic across clients.

```redis run
HINCRBY stats:u1 logins 1
HINCRBY stats:u1 logins 1
HINCRBY stats:u1 posts 3
HINCRBY stats:u1 posts -1
HINCRBYFLOAT stats:u1 spend 19.5
HINCRBYFLOAT stats:u1 spend 5.25
HGETALL stats:u1
```

## Why group counters in a hash

Instead of `user:1:logins`, `user:1:posts`, `user:1:spend` as three top-level keys:

| | Separate string keys | One hash |
|---|---|---|
| Read all stats | `MGET` of N keys (must know names) | `HGETALL` |
| Memory | N key objects + dict entries | 1 key + listpack |
| Expire all at once | N `EXPIRE`s | 1 `EXPIRE` |
| Delete a user's stats | N `DEL`s or a `SCAN` | 1 `UNLINK` |
| Per-field TTL | yes | no (pre 7.4) |
| Hot-key risk | spread across nodes | all traffic to one key/node |

The last row is the main counter-argument: in Cluster, a single enormously hot hash lives on one
shard. For global metrics, separate keys spread the load.

## Shopping cart

A cart is `cart:<user>` with field = SKU, value = quantity. Adding, removing, and emptying all map
to single commands. Removing the last item deletes the key automatically.

```redis run
HINCRBY cart:u9 sku-1 2
HINCRBY cart:u9 sku-2 1
HINCRBY cart:u9 sku-1 -1
HGETALL cart:u9
HDEL cart:u9 sku-1
HLEN cart:u9
EXPIRE cart:u9 604800
TTL cart:u9
```

## Time-bucketed metrics

`metrics:2026-10-25` with one field per metric (or per hour) gives a day's dashboard in one
`HGETALL`, and one `EXPIRE` on the key retires the whole day. Field names can encode dimensions:
`api:/users:200`, `api:/users:500`.

```redis run
HINCRBY metrics:2026-10-25 api:/users:200 1
HINCRBY metrics:2026-10-25 api:/users:200 1
HINCRBY metrics:2026-10-25 api:/users:500 1
HMGET metrics:2026-10-25 api:/users:200 api:/users:500 api:/orders:200
```

## Exercise: vote tally

Tally votes in `poll:1`: two votes for `red`, three for `blue`, one for `green`, then one vote is
retracted from `blue`. Print the counts for `red`, `blue`, `green` with one command.

```redis exercise id=vote-tally
# TODO: increments (use HINCRBY with the right deltas; one command per option is fine)
# TODO: HMGET red blue green
```

```text expect id=vote-tally
(integer) 2
(integer) 3
(integer) 1
(integer) 2
1) "2"
2) "2"
3) "1"
```

```redis solution id=vote-tally
HINCRBY poll:1 red 2
HINCRBY poll:1 blue 3
HINCRBY poll:1 green 1
HINCRBY poll:1 blue -1
HMGET poll:1 red blue green
```

## Exercise: cart that empties itself

Starting from the seeded cart, remove one unit of `sku-a` (leaving zero units but the field still
present), then delete the `sku-a` field and the `sku-b` field, and show that the key no longer exists.

```redis setup
HSET cart:u2 sku-a 1 sku-b 4
```

```redis exercise id=cart-empty
# TODO: HINCRBY sku-a -1, HDEL both fields (one command), EXISTS
```

```text expect id=cart-empty
(integer) 0
(integer) 2
(integer) 0
```

```redis solution id=cart-empty
HINCRBY cart:u2 sku-a -1
HDEL cart:u2 sku-a sku-b
EXISTS cart:u2
```

## Interview check

- **How would you model a shopping cart in Redis?**
  > A hash per user: field = SKU, value = quantity. `HINCRBY` adds or removes units atomically, `HDEL` removes a line, `HGETALL` renders the cart, and one `EXPIRE` abandons it after N days. The key disappears automatically when the last line is deleted.
- **What is the downside of putting all of an application's counters into one hash?**
  > It becomes a hot key: all writes serialize on one key and, in Cluster, on one shard. Per-entity hashes are fine; global hot counters should be separate keys or sharded.
- **HINCRBY on a field holding "abc" — what happens?**
  > An error: `ERR hash value is not an integer`. Redis does not coerce; the hash is unchanged.
- **Why is HGETALL on a very large hash a problem and what do you use instead?**
  > It is O(N) and returns everything in one reply, blocking the thread and flooding the client. Use `HSCAN` to iterate in batches, or redesign so hashes stay small.
