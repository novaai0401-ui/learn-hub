---
title: Set algebra for recommendations
description: SINTER, SUNION and SDIFF compute "people who liked both", "mutual friends" and "not yet seen" server-side in one command.
minutes: 12
objectives:
  - Use SINTER, SUNION and SDIFF across multiple keys and predict their results
  - Model mutual friends, common interests and "items you have not seen" with set algebra
  - Explain the complexity and the *STORE variants used for caching results
---

## Explain it like I'm 10

Sets can be combined: what two sets share, everything in either, or what one has that the other does not. Redis does this on the server in a single command, which powers "mutual friends" and "you might also like".

Think of two friends' sticker collections. Stickers both have is the intersection. Every sticker either has is the union. Stickers Ana has that Bo does not is the difference, which is what Bo might want to trade for.

Tiny example: ana = {cat, dog, fox}, bo = {dog, owl}. SINTER gives {dog}. SUNION gives {cat, dog, fox, owl}. SDIFF ana bo gives {cat, fox}. SINTERSTORE saves the answer under a new key so you can cache it with a TTL.

**Words to know**
- **Intersection (SINTER)**: items in all the sets.
- **Union (SUNION)**: items in any of the sets.
- **Difference (SDIFF)**: items in the first set but not the others.
- **STORE variants**: versions that save the result to a key.
- **Recommendation**: suggesting things based on overlaps, like "liked by friends but not seen by you".
- **Server-side**: the work happens inside Redis, saving network trips.

## Three operators

```redis run
SADD likes:ann redis kafka postgres
SADD likes:bob redis postgres go
SADD likes:cy go rust
SINTER likes:ann likes:bob
SUNION likes:ann likes:cy
SDIFF likes:ann likes:bob
SINTER likes:ann likes:bob likes:cy
```

* `SINTER` — members in **all** given sets. Complexity O(N·M) where N is the smallest set and M the
  number of sets; Redis iterates the smallest set and probes the others.
* `SUNION` — members in **any** set. O(total members).
* `SDIFF` — members of the **first** set not in any of the others. Order of arguments matters.

An empty result prints `(empty array)`. Missing keys behave as empty sets.

```redis run
SDIFF likes:bob likes:ann
SINTER likes:ann nobody
```

## Recommendation patterns

**Mutual friends**: `SINTER friends:alice friends:bob`.

**Friend suggestions**: friends-of-friends minus existing friends minus self —
`SDIFF (SUNION friends:f1 friends:f2 ...) friends:me {me}`. In Redis you do it in two steps with
`SUNIONSTORE tmp ...` then `SDIFF tmp friends:me`.

**Items you have not seen**: `SDIFF catalog:new seen:user`.

**Co-purchase**: `SINTER bought:sku1 bought:sku2` → users who bought both; `SCARD` of the result
estimates affinity.

**Faceted filtering**: `SINTER color:red size:m instock` → products matching all facets. This is the
"inverted index" use of sets: one set per facet value, intersect to query.

```redis run
SADD friends:alice bob carol dan
SADD friends:bob alice carol erin
SINTER friends:alice friends:bob
SDIFF friends:bob friends:alice
```

## STORE variants and caching results

`SINTERSTORE dst k1 k2`, `SUNIONSTORE`, `SDIFFSTORE` write the result into `dst` (overwriting it) and
return the cardinality. Combine with `EXPIRE dst 60` to cache an expensive intersection for a minute.
`SINTERCARD` (Redis 7) returns just the count, optionally with a `LIMIT` so it can stop early. None
of the STORE variants are emulated here, but the shape is:

```text
127.0.0.1:6379> SINTERSTORE common:alice:bob friends:alice friends:bob
(integer) 1
127.0.0.1:6379> EXPIRE common:alice:bob 60
(integer) 1
```

In **Cluster**, all keys in a multi-key command must hash to the same slot — hence hash tags like
`{friends}:alice`, `{friends}:bob` when you plan to intersect them.

## Exercise: common interests

Three users' interests are seeded. Print, in order: interests shared by `u1` and `u2`; everything
`u3` likes that `u1` does not; the union of all three; and whether `jazz` is a member of the union
(remember missing keys act as empty sets — `SUNION` does not store anything, so check against the
source sets instead by reporting `SISMEMBER likes:u3 jazz`).

```redis setup
SADD likes:u1 jazz rock film
SADD likes:u2 jazz film hiking
SADD likes:u3 rock hiking chess
```

```redis exercise id=common-interests
# TODO: SINTER u1 u2
# TODO: SDIFF u3 u1
# TODO: SUNION u1 u2 u3
# TODO: SISMEMBER likes:u3 jazz
```

```text expect id=common-interests
1) "film"
2) "jazz"
1) "chess"
2) "hiking"
1) "chess"
2) "film"
3) "hiking"
4) "jazz"
5) "rock"
(integer) 0
```

```redis solution id=common-interests
SINTER likes:u1 likes:u2
SDIFF likes:u3 likes:u1
SUNION likes:u1 likes:u2 likes:u3
SISMEMBER likes:u3 jazz
```

## Exercise: faceted search

Build an inverted index: products `p1 p2 p3` are red; `p2 p3 p4` are size M; `p1 p2 p4` are in stock.
Print the products that are red **and** M **and** in stock, then the products that are red but not in stock.

```redis exercise id=faceted-search
# TODO: three SADDs, then SINTER of all three, then SDIFF red minus instock
```

```text expect id=faceted-search
(integer) 3
(integer) 3
(integer) 3
1) "p2"
1) "p3"
```

```redis solution id=faceted-search
SADD facet:color:red p1 p2 p3
SADD facet:size:m p2 p3 p4
SADD facet:instock p1 p2 p4
SINTER facet:color:red facet:size:m facet:instock
SDIFF facet:color:red facet:instock
```

## Interview check

- **How would you find mutual friends of two users in Redis?**
  > Keep a set of friend IDs per user and run `SINTER friends:a friends:b`. It is O(smallest set × number of sets); for repeated queries use `SINTERSTORE` into a cached key with an `EXPIRE`.
- **Does argument order matter for SINTER, SUNION, SDIFF?**
  > Only for SDIFF, which subtracts every later set from the first. SINTER and SUNION are commutative.
- **How do you do faceted product filtering with sets?**
  > One set per facet value (color:red, size:m, instock) holding product IDs — an inverted index. A query is a `SINTER` of the chosen facets. For large catalogs, cap result size with SINTERCARD LIMIT or paginate via a stored result.
- **What is the Cluster constraint on these commands?**
  > All keys must live in the same hash slot, otherwise you get a CROSSSLOT error. Use hash tags such as `{friends}:alice` so related sets co-locate.
- **Why would you use SINTERCARD instead of SINTER?**
  > When you only need the count — it avoids building and transferring the full result, and its LIMIT option lets Redis stop early once the count is reached.
