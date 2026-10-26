---
title: Reliable queues with LMOVE and blocking pops
description: Why plain LPOP loses jobs when a worker crashes, the processing-list pattern with RPOPLPUSH/LMOVE, and how BLPOP/BLMOVE avoid polling.
minutes: 14
objectives:
  - Explain the at-most-once problem with POP-based consumers
  - Implement the reliable-queue pattern with a per-worker processing list and acknowledgement
  - Describe BLPOP/BRPOP/BLMOVE semantics and timeouts
---

## The problem with POP

`LPOP` removes the job and returns it. If the worker crashes after the pop but before finishing, the
job is **gone** (at-most-once). For emails or payments that is unacceptable.

## Pattern: move to a processing list

`RPOPLPUSH src dst` (or the general `LMOVE src dst RIGHT LEFT`) atomically pops from `src` and
pushes onto `dst`, returning the element. The job is never "in flight" in only the worker's memory:
it is always in exactly one list.

1. Worker: `LMOVE jobs processing:w1 RIGHT LEFT` → gets a job, which is now in `processing:w1`.
2. Worker does the work.
3. Worker acknowledges: `LREM processing:w1 1 <job>`.
4. A reaper periodically inspects `processing:*` lists; jobs older than a threshold (store a timestamp
   alongside, or keep `job → start-time` in a hash) are moved back to `jobs`.

```redis run
RPUSH jobs j1 j2 j3
LMOVE jobs processing:w1 RIGHT LEFT
LRANGE jobs 0 -1
LRANGE processing:w1 0 -1
LREM processing:w1 1 j1
LLEN processing:w1
```

Now simulate a crash: the worker takes `j2` and never acknowledges. The reaper requeues it with another
`LMOVE`, this time **back to the end workers pop from** (the right end) so it is retried first. The
cell starts from a fresh queue `jobs:b` holding `j1 j2`:

```redis run
RPUSH jobs:b j1 j2
LMOVE jobs:b processing:w2 RIGHT LEFT
LRANGE processing:w2 0 -1
LMOVE processing:w2 jobs:b LEFT RIGHT
LRANGE jobs:b 0 -1
EXISTS processing:w2
```

`j2` went to `processing:w2`, then the reaper put it back on the right of `jobs:b`, so the next
`LMOVE ... RIGHT LEFT` hands out `j2` again before `j1`.

This gives **at-least-once** delivery: the job may run twice (once before the crash, once after), so
handlers must be idempotent (see the distributed-patterns module).

## Blocking pops

Polling `LPOP` in a loop burns CPU and adds latency. `BLPOP key [key ...] timeout` blocks the
connection until an element appears in any of the keys or the timeout (seconds, 0 = forever)
elapses, then returns `[key, element]`. `BRPOPLPUSH` / `BLMOVE` are the blocking versions of the
reliable pattern. Blocking is per connection: the server simply does not reply until there is data,
and it costs no CPU.

```text
# terminal 1 (worker)
127.0.0.1:6379> BLMOVE jobs processing:w1 RIGHT LEFT 0
... blocks ...

# terminal 2 (producer)
127.0.0.1:6379> RPUSH jobs j9
(integer) 1

# terminal 1 wakes immediately
"j9"
```

Caveats interviewers probe:

* The blocking connection cannot be used for anything else — pools need dedicated connections.
* Inside `MULTI`, blocking commands act as non-blocking (they return nil immediately).
* On failover, blocked clients get an error/disconnect; they must reconnect and re-block.
* Fairness: when multiple clients block on the same key, they are served in the order they blocked.

## Lists vs Streams for queues

Lists are simple and fast but have one consumer per message, no built-in acknowledgement tracking,
no replay, and no consumer groups. When you need those, use Redis Streams (`XADD`/`XREADGROUP`/`XACK`),
covered later. Many teams still use lists for simple background jobs (Sidekiq, Resque, Bull all do).

## Exercise: reliable take and ack

Queue holds `t1 t2`. Take the oldest job into `proc:a`, prove it sits in the processing list, acknowledge
it, and show the queue has one job left.

```redis setup
RPUSH tasks t1 t2
```

```redis exercise id=reliable-take-ack
# TODO: LMOVE oldest job into proc:a
# TODO: LRANGE proc:a
# TODO: ack with LREM
# TODO: LLEN tasks
```

```text expect id=reliable-take-ack
"t1"
1) "t1"
(integer) 1
(integer) 1
```

```redis solution id=reliable-take-ack
LMOVE tasks proc:a LEFT RIGHT
LRANGE proc:a 0 -1
LREM proc:a 1 t1
LLEN tasks
```

## Exercise: requeue a dead worker's job

Worker `b` died holding `t5` in `proc:b`. Move it back to the **front** of `tasks2` (so it runs before
`t6`), then print the queue and prove `proc:b` is gone.

```redis setup
RPUSH tasks2 t6
RPUSH proc:b t5
```

```redis exercise id=requeue-dead
# TODO: one LMOVE, LRANGE tasks2, EXISTS proc:b
```

```text expect id=requeue-dead
"t5"
1) "t5"
2) "t6"
(integer) 0
```

```redis solution id=requeue-dead
LMOVE proc:b tasks2 LEFT LEFT
LRANGE tasks2 0 -1
EXISTS proc:b
```

## Interview check

- **Why is LPOP alone not a reliable queue?**
  > The element leaves Redis the moment it is popped; if the worker crashes before completing, the job is lost. That is at-most-once delivery.
- **Describe the reliable-queue pattern with lists.**
  > Use `LMOVE queue processing:<worker> RIGHT LEFT` so the job atomically moves to a per-worker processing list; after finishing, `LREM` it. A reaper requeues stale entries from processing lists of dead workers. Delivery becomes at-least-once, so handlers must be idempotent.
- **What do BLPOP/BRPOP give you over polling?**
  > The connection blocks server-side until data arrives (or a timeout), so there is zero polling cost and sub-millisecond wake-up. Multiple keys can be watched; the reply includes which key fired.
- **What are the operational gotchas with blocking commands?**
  > They tie up a connection, behave as non-blocking inside MULTI, and are interrupted by failover or timeouts, so clients must handle nil replies and reconnect-and-retry.
- **When would you move from lists to Streams?**
  > When you need multiple consumer groups each receiving every message, explicit acknowledgements with pending-entry tracking, replay from an ID, or fan-out — lists give exactly one consumer per element and no history.
