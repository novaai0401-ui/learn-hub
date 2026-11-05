---
title: Range queries by score
description: ZRANGEBYSCORE, exclusive bounds, infinities, LIMIT pagination and ZCOUNT turn a sorted set into a numeric index.
minutes: 12
objectives:
  - Query by score with inclusive, exclusive and infinite bounds
  - Paginate score ranges with LIMIT offset count
  - Count members in a range with ZCOUNT without transferring them
---

## Explain it like I'm 10

Besides "top 10", a sorted set can answer "who scored between 50 and 80?". That makes it a quick way to look things up by a number, like price or age.

Think of a shelf of jars sorted by height. You can say "give me every jar between 10 cm and 20 cm", or "everything taller than 30 cm", without measuring every jar again.

Tiny example: prices pen 2, cup 5, lamp 30, desk 120. ZRANGEBYSCORE prices 3 50 gives cup and lamp. Using "(5" means "more than 5, not equal", so only lamp. +inf means "no upper limit". ZCOUNT prices 0 10 gives 2. LIMIT 0 1 returns just the first match, for paging.

**Words to know**
- **Range query**: finding items between two values.
- **ZRANGEBYSCORE / ZRANGE BYSCORE**: list members whose score is in a range.
- **Exclusive bound**: written with "(", excludes the edge value.
- **-inf / +inf**: no lower or upper limit.
- **LIMIT offset count**: skip some results and return a set number, for pagination.
- **ZCOUNT**: count members in a score range.
- **Secondary index**: an extra lookup structure to find records by something other than their key.

## By score, not by rank

`ZRANGEBYSCORE key min max [WITHSCORES] [LIMIT offset count]` — or the modern
`ZRANGE key min max BYSCORE` — returns members whose score lies in `[min, max]`. Bounds can be
`-inf`/`+inf`, and a `(` prefix makes a bound **exclusive**.

```redis run
ZADD prices 5 pen 12 notebook 25 bag 25 mug 99 lamp
ZRANGEBYSCORE prices 10 30
ZRANGEBYSCORE prices (12 30 WITHSCORES
ZRANGEBYSCORE prices -inf 12
ZRANGE prices 25 +inf BYSCORE
```

Complexity is O(log N + M): locate the start with the skip list, then walk M results.

## Descending and paging

`ZREVRANGEBYSCORE key max min` reverses the argument order (max first!). `LIMIT offset count` pages
through a range — but offset is O(offset), so for deep pages anchor on the last seen score with an
exclusive bound instead.

```redis run
# fresh copy of prices so this cell runs on its own (never FLUSHDB in production)
FLUSHDB
ZADD prices 5 pen 12 notebook 25 bag 25 mug 99 lamp
ZREVRANGEBYSCORE prices 30 10 WITHSCORES
ZRANGE prices -inf +inf BYSCORE LIMIT 0 2
ZRANGE prices (12 +inf BYSCORE LIMIT 0 2
ZRANGE prices +inf (25 BYSCORE REV
```

The keyset-pagination idiom: page 1 is `ZRANGEBYSCORE k -inf +inf LIMIT 0 2`; page 2 starts after the
last score you saw: `ZRANGEBYSCORE k (12 +inf LIMIT 0 2`. No growing offsets.

## Counting

`ZCOUNT key min max` counts without returning members — O(log N) because the skip list tracks spans.
Use it for "how many requests in the last minute", "how many users above level 10".

```redis run
# fresh copy of prices so this cell runs on its own (never FLUSHDB in production)
FLUSHDB
ZADD prices 5 pen 12 notebook 25 bag 25 mug 99 lamp
ZCOUNT prices 0 25
ZCOUNT prices (25 +inf
ZCOUNT prices 1000 2000
```

## Secondary indexes with scores

Sorted sets are how you build indexes Redis does not provide:

| Index | Score | Query |
|---|---|---|
| Users by age | age | `ZRANGEBYSCORE users:by_age 18 25` |
| Orders by amount | amount in cents | `ZREVRANGEBYSCORE orders:by_amount +inf 10000 LIMIT 0 10` |
| Events by timestamp | unix ms | `ZRANGEBYSCORE events (lastSeen +inf LIMIT 0 100` |
| Products by rating | rating × 1000 + reviews | top-rated with tie-break |

Members are usually IDs; fetch the full objects from hashes afterwards (`HGETALL user:<id>`), ideally
pipelined.

## Exercise: price filter

Using the seeded catalog, print the item names priced from 20 to 50 inclusive, cheapest first; then
the names strictly above 50, most expensive first with scores; then the count of items priced
at most 20.

```redis setup
ZADD catalog 15 cable 20 adapter 35 speaker 50 headset 120 monitor 80 keyboard
```

```redis exercise id=price-filter
# TODO: three commands
```

```text expect id=price-filter
1) "adapter"
2) "speaker"
3) "headset"
1) "monitor"
2) "120"
3) "keyboard"
4) "80"
(integer) 2
```

```redis solution id=price-filter
ZRANGEBYSCORE catalog 20 50
ZREVRANGEBYSCORE catalog +inf (50 WITHSCORES
ZCOUNT catalog -inf 20
```

## Exercise: keyset pagination

Walk the seeded catalog in pages of two, cheapest first, **without** using an offset: the first page
starts at `-inf`; the second page starts strictly after the last score of the first page (20); the
third page starts strictly after the last score of the second page (50).

```redis exercise id=keyset-pagination
# TODO: three ZRANGE ... BYSCORE LIMIT 0 2 calls (the emulator applies LIMIT on ZRANGE BYSCORE)
```

```text expect id=keyset-pagination
1) "cable"
2) "adapter"
1) "speaker"
2) "headset"
1) "keyboard"
2) "monitor"
```

```redis solution id=keyset-pagination
ZRANGE catalog -inf +inf BYSCORE LIMIT 0 2
ZRANGE catalog (20 +inf BYSCORE LIMIT 0 2
ZRANGE catalog (50 +inf BYSCORE LIMIT 0 2
```

## Interview check

- **How do you express an exclusive bound in a score range?**
  > Prefix the bound with `(`: `ZRANGEBYSCORE k (10 20` means 10 < score ≤ 20. `-inf` and `+inf` are valid bounds.
- **Why is deep pagination with LIMIT offset slow and what is the alternative?**
  > Redis must skip `offset` elements one by one, so cost grows with the page number. Use keyset pagination: pass the last seen score as an exclusive lower bound and keep `LIMIT 0 pageSize`.
- **What is the complexity of ZRANGEBYSCORE and ZCOUNT?**
  > ZRANGEBYSCORE is O(log N + M) where M is the result size. ZCOUNT is O(log N) because the skip list stores span counts, so it never walks the members.
- **How would you build "users aged 18–25" in Redis?**
  > A sorted set `users:by_age` with score = age and member = user ID; `ZRANGEBYSCORE users:by_age 18 25` returns the IDs, then fetch profiles from hashes. Keep the index updated whenever age changes.
