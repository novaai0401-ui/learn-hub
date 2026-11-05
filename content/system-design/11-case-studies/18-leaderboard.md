---
title: "Case study: real-time leaderboard"
description: A gaming leaderboard end to end - sorted sets for rank and top-N, tie-breaking, around-me queries, daily and weekly boards, sharding beyond one node, percentile ranks for hundreds of millions of players, and durability.
minutes: 18
objectives:
  - Serve top-N, my rank and around-me queries in O(log n) with sorted sets
  - Break ties deterministically and keep time-windowed boards
  - Scale past one node with sharded boards, top-k merging and approximate percentile ranks
---

## Explain it like I'm 10

A leaderboard shows the top players in a game, your own rank, and the players just above and below you, updating within a second as scores come in for millions of players.

Think of a sports day results board where cards are kept in order by points at all times. Adding a new card slides it straight into the right place, so "who is in the top 10" or "what place is Zara" is a quick look, not a full recount. If two kids tie on points, the one who got there first ranks higher, so you need a clear tie rule.

Tiny example: scores are Ali 50, Bo 40, Cy 40, Di 30. With "1, 2, 2, 4" ranking, Bo and Cy share second and Di is fourth. With "first to reach it wins", whoever reached 40 first is second.

Words to know:
- **Leaderboard**: a ranked list of players by score.
- **Sorted set**: a Redis structure that keeps members ordered by score.
- **Rank**: a player's position on the board.
- **Top-N**: the N highest players.
- **Around-me query**: the players just above and below one player.
- **Tie-breaking**: the rule for ordering equal scores.
- **Source of truth**: the database that the board can be rebuilt from.
- **Percentile rank**: the share of players you are ahead of.

## 1. Requirements

**Functional.** Submit a score for a player; show the global top 100; show my rank and score; show the 5 players above and below me; daily, weekly and all-time boards; friends leaderboard.

**Non-functional.**

- 100M players, 25M DAU, 10k score updates/s peak (end of matches), 50k rank reads/s.
- Rank reads p99 < 50 ms; updates visible on the board within a second.
- Scores must not be lost (they are rewards), and must be validated server-side (cheating).

## 2. Estimates

```text
sorted set memory: ~100 B per member (skiplist + hash entry) x 100M = ~10 GB  -> fits one large Redis node
writes: 10k ZADD/ZINCRBY per second; reads: 50k ZREVRANK/ZREVRANGE per second -> a primary + read replicas
windowed boards: daily board holds only today's active players (25M) -> ~2.5 GB, expires after a week
```

A single in-memory sorted set is enough for all-time ranks at this scale; sharding becomes necessary for much larger populations or write rates, or for many boards (per game mode and region).

## 3. API

```text
POST /v1/scores {matchId, playerId, delta, proof}   Idempotency-Key: matchId:playerId  -> 202
GET  /v1/boards/{board}/top?n=100                    -> [{rank, playerId, score}]
GET  /v1/boards/{board}/players/{id}                 -> {rank, score, percentile}
GET  /v1/boards/{board}/players/{id}/around?k=5      -> [{rank, playerId, score}]
GET  /v1/boards/{board}/friends/{id}                 -> friends ranked
```

Scores come from the game server after validating the match, never from the client directly; the idempotency key stops a retried match result counting twice.

## 4. Data model

```text
Redis sorted sets (source for ranking):
  lb:alltime                  ZSET member=playerId score=composite
  lb:daily:2026-10-26         ZSET (EXPIRE 8 days)
  lb:weekly:2026-W44          ZSET (EXPIRE 5 weeks)
durable store (source of truth): score_events(match_id, player_id, delta, at) and player_totals(player_id, total)
```

The database is the source of truth; the sorted sets are derived and can be rebuilt from it after a Redis loss. Writes go to the database (or an event log) first, then update Redis.

## 5. High-level design

```text
game servers -> score service (validate, dedupe by match id) -> DB / event log (durable)
                                   \-> Redis primary: ZINCRBY lb:alltime / lb:daily:<date> / lb:weekly:<week>
reads: leaderboard API -> Redis replicas (ZREVRANGE top N, ZREVRANK me, ZREVRANGE around me) -> profile cache for names/avatars
friends board: ZMSCORE lb:alltime f1 f2 ... (friends list from the social graph), sort in the API
rebuild job: recompute boards from the durable store into a new key, then RENAME (atomic swap)
```

```redis
ZINCRBY lb:alltime 150 player:42
ZREVRANGE lb:alltime 0 9 WITHSCORES
ZREVRANK lb:alltime player:42
ZSCORE lb:alltime player:42
```

`ZREVRANK` and `ZADD` are O(log n) on the skiplist; `ZREVRANGE start stop` is O(log n + m) for m results, which is what makes "around me" cheap: get my rank r, then `ZREVRANGE r-5 r+5`.

## 6. Deep dive: ties and ranking semantics

Redis orders equal scores **lexicographically by member**, and `ZREVRANGE` reverses that, so ties are broken by player id: not what players expect. Encode the tie-break into the score instead: `composite = score × 10^k + (MAX_TS - achievedAt)` so that, for equal points, whoever got there first ranks higher. (Scores are IEEE 754 doubles, so keep the composite below 2^53 to stay exact.)

Also decide the displayed rank: **standard competition ranking** ("1, 2, 2, 4": equal scores share a rank and the next rank skips) is common in games; positions in the sorted set still give a deterministic order for paging.

## 7. Deep dive: scaling past one node

- **Many boards, not one huge board**: per region, mode and season boards spread naturally across a Redis Cluster by key.
- **One huge board**: partition players by **score range** (shard 0 holds scores 0-999, shard 1 1,000-4,999, ...); a player's global rank is their rank in their shard plus the sizes of all higher shards (`ZCARD`). Ranges must be rebalanced as scores grow.
- Alternatively partition by player hash and compute the **top N** by asking each shard for its local top N and merging (exact, as in the search case study), but "my exact rank" then needs counting across all shards (`ZCOUNT score +inf` per shard and summing), which is O(shards) per request.
- For hundreds of millions of players, **approximate** the rank for anyone outside the top tiers: keep a histogram of score buckets and interpolate a percentile ("top 3%"). Players care about exact rank near the top, not at position 48,213,977.

```js run
// Score-range sharding: global rank = rank within my shard + players in all higher shards.
const shards = [
  { range: [0, 999], members: { p1: 120, p2: 990, p3: 500 } },
  { range: [1000, 4999], members: { p4: 1200, p5: 4100 } },
  { range: [5000, Infinity], members: { p6: 9000 } },
];
function globalRank(player) {
  const i = shards.findIndex(s => player in s.members);
  const mine = shards[i].members[player];
  const higherInShard = Object.values(shards[i].members).filter(s => s > mine).length;
  const higherShards = shards.slice(i + 1).reduce((n, s) => n + Object.keys(s.members).length, 0);
  return 1 + higherInShard + higherShards;
}
for (const p of ["p6", "p5", "p4", "p2", "p3", "p1"]) console.log(p, "rank", globalRank(p));
```

## 8. Deep dive: windows, friends and durability

- **Daily and weekly boards** are separate keys named by period with `EXPIRE`, written alongside all-time on every score; no deletion job needed.
- **Friends board**: fetch scores for the friend list with `ZMSCORE` and sort in the API (friend lists are small); for very large follow graphs precompute.
- **Durability**: Redis with AOF and replicas, but the authority is the event log or database; a rebuild job can regenerate any board. Score updates are idempotent by match id.
- **Anti-cheat**: server-authoritative scores, rate limits per player, anomaly detection on score velocity, delayed publication of top ranks for review in competitive events.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Redis sorted set | O(log n) rank, simple | memory-bound; single-threaded per shard |
| Composite score for ties | deterministic, fair order | must fit in 53 bits of double precision |
| Score-range shards | exact global rank with few calls | rebalancing as score distribution shifts |
| Approximate percentiles for the long tail | cheap at any scale | not exact outside the top tiers |
| DB as source of truth | rebuildable boards | dual write path; Redis lags DB slightly |

## Exercise: tie-breaking and around-me

Players with equal points rank by who reached the score first. Build `composite = points * 1e6 + (1e6 - achievedAt)`, sort descending, assign **standard competition ranks** from `points` (equal points share a rank, next rank skips), and print the board. Then print the players from one position above to one below `di`.

```js exercise id=sd-leaderboard-ties
const players = [
  { id: "ana", points: 900, achievedAt: 300 },
  { id: "bo", points: 850, achievedAt: 100 },
  { id: "cy", points: 850, achievedAt: 50 },
  { id: "di", points: 700, achievedAt: 10 },
  { id: "ed", points: 650, achievedAt: 20 },
];
// TODO sort by composite, compute competition ranks
const board = players.map(p => ({ ...p, rank: 0 }));
for (const p of board) console.log(p.rank, p.id, p.points);
console.log("around di:", "?");
```

```text expect id=sd-leaderboard-ties
1 ana 900
2 cy 850
2 bo 850
4 di 700
5 ed 650
around di: bo,di,ed
```

```js solution id=sd-leaderboard-ties
const players = [
  { id: "ana", points: 900, achievedAt: 300 },
  { id: "bo", points: 850, achievedAt: 100 },
  { id: "cy", points: 850, achievedAt: 50 },
  { id: "di", points: 700, achievedAt: 10 },
  { id: "ed", points: 650, achievedAt: 20 },
];
const composite = p => p.points * 1e6 + (1e6 - p.achievedAt);
const sorted = [...players].sort((a, b) => composite(b) - composite(a));
const board = sorted.map((p, i) => ({ ...p, rank: 1 + sorted.filter(q => q.points > p.points).length }));
for (const p of board) console.log(p.rank, p.id, p.points);
const i = board.findIndex(p => p.id === "di");
console.log("around di:", board.slice(Math.max(0, i - 1), i + 2).map(p => p.id).join(","));
```

## Exercise: approximate percentile rank

With 100M players you keep only a histogram of score buckets. Assuming scores are uniform within a bucket, estimate how many players score **higher** than a given score and print "top X%" (1 decimal) for scores 350, 150 and 450.

```js exercise id=sd-leaderboard-percentile
const buckets = [
  { lo: 0, hi: 100, count: 50e6 },
  { lo: 100, hi: 200, count: 30e6 },
  { lo: 200, hi: 300, count: 15e6 },
  { lo: 300, hi: 400, count: 4e6 },
  { lo: 400, hi: 500, count: 1e6 },
];
const total = buckets.reduce((s, b) => s + b.count, 0);
function higherThan(score) {
  // TODO full buckets above + fraction of the bucket containing the score
  return 0;
}
for (const s of [350, 150, 450]) console.log(s, "top", (higherThan(s) / total * 100).toFixed(1) + "%");
```

```text expect id=sd-leaderboard-percentile
350 top 3.0%
150 top 35.0%
450 top 0.5%
```

```js solution id=sd-leaderboard-percentile
const buckets = [
  { lo: 0, hi: 100, count: 50e6 },
  { lo: 100, hi: 200, count: 30e6 },
  { lo: 200, hi: 300, count: 15e6 },
  { lo: 300, hi: 400, count: 4e6 },
  { lo: 400, hi: 500, count: 1e6 },
];
const total = buckets.reduce((s, b) => s + b.count, 0);
function higherThan(score) {
  let n = 0;
  for (const b of buckets) {
    if (b.lo >= score) n += b.count;
    else if (b.hi > score) n += b.count * (b.hi - score) / (b.hi - b.lo);
  }
  return n;
}
for (const s of [350, 150, 450]) console.log(s, "top", (higherThan(s) / total * 100).toFixed(1) + "%");
```

## Interview check

**Q: Why a sorted set instead of `ORDER BY score DESC` in SQL?**
> "My rank" in SQL is `COUNT(*) WHERE score > mine`, which scans or needs an expensive index range count on every request at 50k reads/s. A skiplist-backed sorted set gives rank, top-N and around-me in O(log n) from memory. SQL stays the durable source of truth.

**Q: How do you break ties fairly?**
> Encode the tie-breaker in the score (points scaled up plus an inverted achievement time), because Redis breaks equal scores by member name. Keep the composite under 2^53 so doubles stay exact, and compute the displayed competition rank from the raw points.

**Q: How do you support daily and weekly boards?**
> Separate keys per period (`lb:daily:<date>`) written on each score update with an expiry, so old boards disappear on their own; all-time is another key. Rebuild any of them from the durable event log if needed.

**Q: The board no longer fits one node. What now?**
> Split by score range so global rank = rank within the shard + sizes of higher shards; or hash-partition, merge local top-N for the top list, and sum per-shard counts for exact rank. For the long tail, show approximate percentiles from a histogram.

**Q: Redis lost its data. How bad is it?**
> Not bad if Redis is derived: rebuild each board from the durable score store into a new key and atomically `RENAME` it in place, serving a "temporarily unavailable" rank meanwhile. Replicas and AOF make it rare.
