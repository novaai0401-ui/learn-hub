---
title: Priority queues with ZPOPMIN and ZPOPMAX
description: Pop the lowest or highest-scored member atomically to build priority queues, schedulers and top-K trackers.
minutes: 10
objectives:
  - Use ZPOPMIN/ZPOPMAX with counts and read their member/score reply shape
  - Build a priority queue where lower score is served first
  - Compare list queues, sorted-set queues and streams
---

## Explain it like I'm 10

A priority queue hands out the most important job first, not the oldest. With a sorted set, the score is the priority, and ZPOPMIN or ZPOPMAX takes the top item and removes it in one safe step.

Think of a hospital waiting room. Patients are seen by how serious their problem is, not by who arrived first. A nurse calls the most urgent and, at the same moment, crosses them off.

Tiny example: tasks have scores 1 (urgent), 5 and 9. ZPOPMIN tasks gives the score-1 task. If two workers pop at the same time, each gets a different task. To keep only the top 3 scores ever seen, add new ones and trim the rest.

**Words to know**
- **Priority queue**: a queue that serves by priority rather than arrival.
- **ZPOPMIN / ZPOPMAX**: remove and return the lowest or highest scored members.
- **BZPOPMIN**: the blocking version that waits for an item.
- **Scheduler**: a system that runs jobs at chosen times or orders.
- **Top-K**: keeping only the K best items.
- **Atomic pop**: read and remove at once, so no two workers grab the same item.

## Pop by score

`ZPOPMIN key [count]` removes and returns the member(s) with the **lowest** score; `ZPOPMAX` the
highest. Replies alternate member, score. Blocking variants `BZPOPMIN`/`BZPOPMAX` (and `BZMPOP` in
Redis 7) wait for an element like `BLPOP` does for lists.

```redis run
ZADD pq 3 send-email 1 charge-card 2 update-index 3 notify-slack
ZPOPMIN pq
ZPOPMIN pq 2
ZCARD pq
ZPOPMAX pq
ZPOPMIN pq
```

With equal scores, the lexicographically smaller member pops first (`notify-slack` before
`send-email`) — a deterministic tie-break, but not FIFO. To get FIFO within a priority, encode the
sequence into the score: `priority * 1e10 + sequenceNumber`.

## Priority queue pattern

* Producer: `ZADD pq <priority> <jobId>` (lower = more urgent).
* Consumer: `ZPOPMIN pq` — gets the most urgent job atomically; no two workers get the same job.
* Re-prioritize: `ZADD pq <newPriority> <jobId>` updates in place; `ZREM` cancels.
* Inspect without removing: `ZRANGE pq 0 4 WITHSCORES`.

Combining with the previous lesson: a **scheduled** queue uses the due timestamp as the score; the
scheduler checks `ZRANGE sched 0 0 WITHSCORES` and, if the score ≤ now, `ZPOPMIN` it. The check-then-pop
must be atomic (Lua) — otherwise a job could be popped before it is due by a racing worker.

```redis run
ZADD sched 1700000500 jobB 1700000100 jobA
ZRANGE sched 0 0 WITHSCORES
ZPOPMIN sched
ZRANGE sched 0 0 WITHSCORES
```

## Top-K and bottom-K trackers

Keep a bounded set of "the 3 slowest requests": add each sample, and when the cardinality exceeds 3,
`ZPOPMIN` to drop the fastest. The set always holds the current worst offenders.

```redis run
ZADD slow 120 req1 340 req2 90 req3
ZADD slow 500 req4
ZPOPMIN slow
ZRANGE slow 0 -1 REV WITHSCORES
```

## Choosing a queue structure

| | List | Sorted set | Stream |
|---|---|---|---|
| Order | insertion (FIFO/LIFO) | by score (priority/time) | insertion with IDs |
| Consumers per message | one | one | one per consumer group, groups fan out |
| Blocking pop | BLPOP/BLMOVE | BZPOPMIN | XREAD BLOCK |
| Acknowledgement | manual (processing list) | manual | built in (XACK/XPENDING) |
| Duplicates | allowed | member is unique | allowed |
| Delayed/scheduled | no | yes (score = due time) | no |

## Exercise: triage queue

Tickets arrive with severity (1 = critical): `t100` sev 3, `t101` sev 1, `t102` sev 2, `t103` sev 1.
An agent takes the two most urgent tickets with a single command. Then `t100` is escalated to
severity 1. Show what the next agent would take, without removing it.

```redis exercise id=triage-queue
# TODO: ZADD four tickets, ZPOPMIN 2, re-prioritize t100, ZRANGE 0 0 WITHSCORES
```

```text expect id=triage-queue
(integer) 4
1) "t101"
2) "1"
3) "t103"
4) "1"
(integer) 0
1) "t100"
2) "1"
```

```redis solution id=triage-queue
ZADD triage 3 t100 1 t101 2 t102 1 t103
ZPOPMIN triage 2
ZADD triage 1 t100
ZRANGE triage 0 0 WITHSCORES
```

## Exercise: keep the three best scores

`best` holds scores 70, 85, 90. A new score 95 arrives. Add it, then pop the lowest so only three
remain, and print the remaining members highest first.

```redis setup
ZADD best 70 a 85 b 90 c
```

```redis exercise id=top-three
# TODO: ZADD 95 d, ZPOPMIN, ZRANGE REV
```

```text expect id=top-three
(integer) 1
1) "a"
2) "70"
1) "d"
2) "c"
3) "b"
```

```redis solution id=top-three
ZADD best 95 d
ZPOPMIN best
ZRANGE best 0 -1 REV
```

## Interview check

- **How do you build a priority queue in Redis?**
  > A sorted set with score = priority and member = job ID; `ZADD` to enqueue or reprioritize, `ZPOPMIN` (or `BZPOPMIN`) to dequeue the most urgent atomically. Encode a sequence number into the score to get FIFO within a priority.
- **Why must "check due time then pop" be atomic for a scheduler?**
  > Between a worker reading the head and popping it, another worker could pop it first, or the head could change. A Lua script (or ZPOPMIN followed by re-adding if not yet due) makes the decision and removal one step.
- **How do equal-score members order, and how do you force FIFO?**
  > Lexicographically by member. Make the score `priority * BIG + monotonicCounter` (from `INCR`) so earlier jobs sort first within the same priority.
- **When is a sorted set the wrong queue?**
  > When messages may be duplicates (members are unique), when multiple consumer groups must all receive each message, or when you need acknowledgement tracking and replay — those point to Streams.
