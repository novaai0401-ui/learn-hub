---
title: Leaderboards and ranking
description: Sorted sets keep unique members ordered by a floating-point score — build a leaderboard with ZADD, ZINCRBY, ZRANK and ZRANGE REV in O(log N).
minutes: 14
objectives:
  - Add and update scores with ZADD and ZINCRBY and read them with ZSCORE/ZCARD
  - Get rank (ZRANK/ZREVRANK) and top-N (ZRANGE ... REV WITHSCORES)
  - Explain the skip-list + hash-table implementation and tie-breaking rules
---

## Explain it like I'm 10

A sorted set is like a set where every member also carries a score, and Redis keeps them in order by score. It is the classic way to build a game leaderboard.

Think of a class sticker chart that rearranges itself. Whenever someone earns stars, their name slides to the right place automatically, so the top of the chart is always the leader.

Tiny example: ZADD board 50 Ana 80 Bo 65 Cy. ZRANGE board 0 -1 REV gives Bo, Cy, Ana. ZINCRBY board 20 Ana makes Ana 70, so she moves above Cy. ZREVRANK board Bo says 0, meaning first place. ZREM removes a player.

**Words to know**
- **Sorted set (zset)**: unique members, each with a number score, kept in order.
- **Score**: the number used to sort, a floating-point value.
- **ZADD**: add members with scores.
- **ZINCRBY**: add to a member's score.
- **ZRANK / ZREVRANK**: position from lowest or from highest, starting at 0.
- **ZRANGE ... REV**: list members, highest first.
- **O(log N)**: the time grows very slowly as the set grows, so even big boards are fast.

## The structure

A sorted set (zset) maps each unique **member** to a **score** (a double). Members are kept ordered
by score, then lexicographically for equal scores. Internally it is two structures: a hash table
(member → score, O(1) lookup) and a **skip list** (ordered, O(log N) insert/rank/range). That dual
structure is why interviewers ask about it.

```redis run
ZADD board 1500 ada 1200 linus 1800 grace 1200 ken
ZCARD board
ZSCORE board grace
ZSCORE board nobody
ZRANGE board 0 -1 WITHSCORES
```

Ties (`linus` and `ken` both 1200) are ordered by member string, so the order is stable and
deterministic — a property you can rely on, unlike plain sets.

## Rank: ascending and descending

`ZRANK` is 0-based from the lowest score; `ZREVRANK` from the highest. "You are #3" on a leaderboard
is `ZREVRANK + 1`. Both are O(log N).

```redis run
# fresh copy of the board so this cell runs on its own (never FLUSHDB in production)
FLUSHDB
ZADD board 1500 ada 1200 linus 1800 grace 1200 ken
ZRANK board grace
ZREVRANK board grace
ZREVRANK board ken
ZRANK board missing
```

## Top-N

`ZRANGE key start stop [REV] [WITHSCORES]` by rank. Redis 6.2 unified the old `ZREVRANGE` into
`ZRANGE ... REV`. Pagination is `ZRANGE board 10 19 REV` for page 2 of 10.

```redis run
# fresh copy of the board so this cell runs on its own (never FLUSHDB in production)
FLUSHDB
ZADD board 1500 ada 1200 linus 1800 grace 1200 ken
ZRANGE board 0 2 REV WITHSCORES
ZREVRANGE board 0 0
ZRANGE board 0 1
```

## Updating scores

`ZADD` on an existing member **updates** the score (and returns 0 because nothing was added — use
`CH` to count changes). `ZINCRBY` adds to the score atomically and returns the new score as a string.
Flags: `NX` only add, `XX` only update, `GT`/`LT` only if the new score is greater/less (Redis 6.2) —
`GT` is how you keep a "personal best" without a read.

```redis run
# fresh copy of the board so this cell runs on its own (never FLUSHDB in production)
FLUSHDB
ZADD board 1500 ada 1200 linus 1800 grace 1200 ken
ZADD board 1600 ada
ZADD board CH 1700 ada 999 newbie
ZINCRBY board 50 linus
ZADD board NX 1 ada
ZADD board XX 2 ghost
ZRANGE board 0 -1 WITHSCORES
```

## Remove

`ZREM key member...` returns the count removed; the key disappears when empty. Range removals
(`ZREMRANGEBYRANK`, `ZREMRANGEBYSCORE`) trim leaderboards to a top-1000 or purge old entries — they
are not emulated here, but `ZREMRANGEBYRANK board 0 -1001` is the canonical "keep the top 1000".

```redis run
# fresh copy of the board so this cell runs on its own (never FLUSHDB in production)
FLUSHDB
ZADD board 1500 ada 1200 linus 1800 grace 1200 ken 999 newbie
ZREM board newbie ghost
ZCARD board
```

## Exercise: game leaderboard

Players score: `mia` 300, `noah` 450, `oli` 300, `pia` 120. Then `mia` earns 200 more points.
Print `mia`'s new score (as returned by the increment), the top 2 with scores (highest first), and
`oli`'s 1-based position — which you compute by printing `ZREVRANK` (0-based) and adding one in your head.

```redis exercise id=game-leaderboard
# TODO: ZADD four players
# TODO: ZINCRBY mia 200
# TODO: ZRANGE top 2 REV WITHSCORES
# TODO: ZREVRANK oli
```

```text expect id=game-leaderboard
(integer) 4
"500"
1) "mia"
2) "500"
3) "noah"
4) "450"
(integer) 2
```

```redis solution id=game-leaderboard
ZADD lb 300 mia 450 noah 300 oli 120 pia
ZINCRBY lb 200 mia
ZRANGE lb 0 1 REV WITHSCORES
ZREVRANK lb oli
```

## Exercise: personal best

`best:lap` records each driver's fastest lap in seconds (lower is better). Seeded: `vet` 91.2,
`ham` 90.8. New laps arrive: `vet` 90.5 (better), `ham` 92.0 (worse). Update so a worse lap never
overwrites a better one. The emulator does not implement the `LT` flag, so use plain `ZADD` for the
improving lap and skip the worse one, then print the ranking with scores (fastest first).

```redis setup
ZADD best:lap 91.2 vet 90.8 ham
```

```redis exercise id=personal-best
# TODO: apply only the lap that improves, then ZRANGE 0 -1 WITHSCORES
```

```text expect id=personal-best
(integer) 0
1) "vet"
2) "90.5"
3) "ham"
4) "90.8"
```

```redis solution id=personal-best
ZADD best:lap 90.5 vet
ZRANGE best:lap 0 -1 WITHSCORES
```

## Interview check

- **How is a sorted set implemented and why two structures?**
  > A hash table for O(1) member→score lookups (ZSCORE, membership) plus a skip list ordered by score for O(log N) insertion, rank and range queries. Small zsets use a compact listpack instead until they exceed configured thresholds.
- **How do you get a user's rank on a leaderboard with millions of players?**
  > `ZREVRANK board user` is O(log N) thanks to the skip list's span counters; add 1 for a 1-based position. Fetching the surrounding players is `ZRANGE board rank-2 rank+2 REV`.
- **How are equal scores ordered?**
  > Lexicographically by member, so ordering is deterministic. If you need "earlier achiever ranks higher", encode a timestamp into the fractional part of the score.
- **What does ZADD return when you update an existing member's score?**
  > 0 — it counts only new members. Add the `CH` flag to count changed elements, or use `ZINCRBY`, which returns the new score.
- **How do you cap a leaderboard at the top 1000?**
  > After each ZADD, `ZREMRANGEBYRANK board 0 -1001` removes everything below the top 1000. Both operations are O(log N + M) and can run inside a MULTI or pipeline.
