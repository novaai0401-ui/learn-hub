---
title: Capped lists and activity feeds
description: Keep "the last N items" with LPUSH + LTRIM, remove specific values with LREM, and know why a list is not a set.
minutes: 10
objectives:
  - Implement a bounded recent-items list with LPUSH + LTRIM
  - Remove occurrences with LREM and understand the count argument
  - Spot when a list is the wrong structure (uniqueness, random access, ranking)
---

## Explain it like I'm 10

Often you only want the most recent few things, like the last 5 notifications. You add new items to the front and trim the list so it never grows past a size.

Think of a small noticeboard that fits five notes. Each time a new note goes up at the top, the oldest at the bottom is taken down.

Tiny example: LPUSH feed "liked photo" then LTRIM feed 0 4 keeps only the newest 5. After 7 events, the list still holds 5. LREM feed 0 "spam" removes every "spam" entry. A list can hold "Ana" twice, so if you need no repeats, a set is the better tool.

**Words to know**
- **Capped list**: a list kept at a maximum length.
- **LTRIM**: keep only items between two positions, deleting the rest.
- **Activity feed**: a list of recent events for a user.
- **LREM**: remove items equal to a value; the count says how many and from which end.
- **Set**: a collection with no duplicates and no order.
- **Index**: a position in the list, starting from 0; -1 means the last item.

## LPUSH + LTRIM: the "last 5 events" idiom

Unbounded lists are memory leaks. The canonical fix is to push, then immediately trim to the window
you care about. `LTRIM key start stop` keeps only the inclusive range and discards the rest.

```redis run
LPUSH feed:u1 e1
LPUSH feed:u1 e2
LPUSH feed:u1 e3
LPUSH feed:u1 e4
LPUSH feed:u1 e5
LPUSH feed:u1 e6
LTRIM feed:u1 0 4
LRANGE feed:u1 0 -1
LLEN feed:u1
```

Both commands are O(1) when trimming from the end that just grew — Redis removes a handful of tail
elements each time. Send them pipelined or inside `MULTI` so a reader never sees the list one
element too long.

```redis run
RPUSH feed:u2 e5 e4 e3 e2 e1
MULTI
LPUSH feed:u2 e6
LTRIM feed:u2 0 4
EXEC
LRANGE feed:u2 0 -1
```

Inside the transaction the list briefly had 6 entries (the `LPUSH` reply), but no other client could
see that state. After `EXEC` it is back to 5, with `e1` gone.

Typical uses: a user's last 50 notifications, the last 1000 log lines, recent searches, a
"recently viewed products" strip.

## LREM: remove by value

`LREM key count value` removes `count` occurrences: positive = from the head, negative = from the
tail, `0` = all. It returns how many were removed. It is O(N) — fine for small feeds.

```redis run
RPUSH log a b a c a
LREM log 1 a
LRANGE log 0 -1
LREM log -1 a
LRANGE log 0 -1
LREM log 0 zzz
```

## When a list is the wrong tool

| Need | Why not a list | Use instead |
|---|---|---|
| "Is X in the collection?" | `LPOS`/scan is O(N) | set (`SISMEMBER` O(1)) |
| No duplicates | lists happily hold duplicates | set |
| Ordered by score/time with range queries | lists are ordered by insertion only | sorted set |
| Random access by index on 1M items | O(N) | sorted set by rank, or hash |
| Multiple consumers must each see every message | pop removes the item | streams or pub/sub |

## Exercise: recently viewed

A user views products `p1` through `p4`, one at a time, newest first. Keep at most **3** items.
After each view the list is trimmed. Finish by printing the list. Use the `LPUSH` then `LTRIM`
sequence for every view (eight commands), and finally `LRANGE`.

```redis exercise id=recently-viewed
# TODO: for each of p1 p2 p3 p4 -> LPUSH viewed:u3 pN ; LTRIM viewed:u3 0 2
# TODO: LRANGE viewed:u3 0 -1
```

```text expect id=recently-viewed
(integer) 1
OK
(integer) 2
OK
(integer) 3
OK
(integer) 4
OK
1) "p4"
2) "p3"
3) "p2"
```

```redis solution id=recently-viewed
LPUSH viewed:u3 p1
LTRIM viewed:u3 0 2
LPUSH viewed:u3 p2
LTRIM viewed:u3 0 2
LPUSH viewed:u3 p3
LTRIM viewed:u3 0 2
LPUSH viewed:u3 p4
LTRIM viewed:u3 0 2
LRANGE viewed:u3 0 -1
```

## Exercise: dedupe one entry

`tags` holds `x y x z x`. Remove **all** occurrences of `x` with one command, then print the list.

```redis setup
RPUSH tags x y x z x
```

```redis exercise id=lrem-all
# TODO: LREM with the count that means "all", then LRANGE
```

```text expect id=lrem-all
(integer) 3
1) "y"
2) "z"
```

```redis solution id=lrem-all
LREM tags 0 x
LRANGE tags 0 -1
```

## Interview check

- **How do you store only the last N events per user?**
  > `LPUSH key event` followed by `LTRIM key 0 N-1`, ideally in a MULTI block or pipeline. Both are effectively O(1) per call because only a few elements are trimmed from the tail each time.
- **Why trim after every push instead of occasionally?**
  > Trimming every time keeps the per-call cost constant and memory strictly bounded. Occasional trimming can let a hot key balloon and makes the eventual trim O(N).
- **What do the count arguments of LREM mean?**
  > Positive: remove up to `count` matches scanning from the head; negative: from the tail; 0: remove all matches. It returns the number removed and is O(N).
- **When is a list the wrong choice for a feed?**
  > When you need deduplication, membership checks, or ordering by time/score with range queries — then a set or sorted set fits. And when many consumers each need every item, use Streams.
