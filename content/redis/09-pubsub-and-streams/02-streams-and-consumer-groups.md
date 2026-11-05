---
title: Streams and consumer groups
description: An append-only log with IDs, consumer groups, acknowledgements and pending-entry recovery, compared with Kafka.
minutes: 15
objectives:
  - Append and read entries with XADD, XRANGE and XREAD BLOCK
  - Process with consumer groups using XREADGROUP, XACK, XPENDING and XAUTOCLAIM
  - Compare Redis Streams with lists and with Kafka
---

## Explain it like I'm 10

A stream is a log that only grows at the end, like a diary of events. Each entry gets an ID. Many readers can read it, and consumer groups let a team of workers share the entries, each confirming when it has finished one.

Think of a class job board where every new task is written at the bottom with a number. A team of helpers each takes the next task. When done, they tick it. If a helper goes home without ticking, the teacher sees an untouched task under their name and gives it to someone else.

Tiny example: XADD orders * item pen creates entry 1700000000000-0. Worker A reads it through group "ship" and it goes into the pending list. XACK marks it done. An unacknowledged entry stays pending and can be claimed by worker B.

**Words to know**
- **Stream**: an append-only log of entries with IDs.
- **Entry ID**: a time-based ID like milliseconds-sequence.
- **Consumer group**: a set of workers sharing a stream, each entry going to one worker.
- **Consumer**: one worker in a group.
- **XACK**: acknowledge that an entry is processed.
- **Pending entries list (PEL)**: entries delivered but not yet acknowledged.
- **Kafka**: a separate, bigger log system built for very high volume and long retention.

## A log, not a queue

Streams are not supported by the emulator; this section is static.

```redis
XADD orders * customer c1 total 40
"1718000000000-0"                       # ID = ms timestamp - sequence
XADD orders MAXLEN ~ 100000 * customer c2 total 15
XLEN orders
XRANGE orders - + COUNT 10
XREAD BLOCK 5000 STREAMS orders $        # wait for entries newer than now
```

Entries are field/value maps with monotonically increasing IDs. Reading does **not** remove them;
many independent readers can consume the same stream from their own position. `MAXLEN ~ N` (or `MINID`)
caps it, with `~` allowing efficient approximate trimming.

## Consumer groups

A group tracks a `last-delivered-id` and a **Pending Entries List (PEL)** per consumer.

```redis
XGROUP CREATE orders billing $ MKSTREAM
XREADGROUP GROUP billing worker-1 COUNT 10 BLOCK 2000 STREAMS orders >
# ">" = entries never delivered to this group; each goes to exactly one consumer in the group
XACK orders billing 1718000000000-0      # done: remove from the PEL
XPENDING orders billing                  # what is delivered but unacknowledged, and to whom
XAUTOCLAIM orders billing worker-2 60000 0-0 COUNT 10   # take over entries idle > 60 s
```

* **Within a group**: load-balanced, each entry to one consumer (competing consumers).
* **Across groups**: every group sees every entry (fan-out). `billing` and `shipping` each get all orders.
* **At-least-once**: a crashed consumer's entries stay in the PEL until claimed and acked, so handlers
  must be idempotent. Track the delivery count and move poison messages to a dead-letter stream.
* Re-reading your own PEL after a restart: `XREADGROUP ... STREAMS orders 0`.

## The same idea with a list (runnable)

The reliable-list pattern is a one-consumer, one-group version of a PEL: move into a processing list,
remove on success.

```redis run
RPUSH jobs e1 e2 e3
LMOVE jobs pending:w1 LEFT RIGHT
LMOVE jobs pending:w1 LEFT RIGHT
LREM pending:w1 1 e1
LRANGE pending:w1 0 -1
LRANGE jobs 0 -1
```

`e2` sits in `pending:w1` like an unacked stream entry; a reaper would re-queue it if `w1` died.

## Streams vs Kafka

| | Redis Streams | Kafka |
|---|---|---|
| Storage | memory (+ RDB/AOF) | disk, segment files |
| Retention | MAXLEN/MINID, bounded by RAM | time/size, days to forever |
| Scale-out | one stream = one key = one shard; shard manually | partitions across brokers |
| Ordering | total within a stream | per partition |
| Consumer state | server-side PEL per consumer | committed offsets per partition |
| Per-message ack | yes (XACK) | offset commit (batch) |
| Replay | yes, by ID range | yes, by offset/time |
| Latency | sub-ms | low ms |
| Ecosystem | small | Connect, Streams, Schema Registry |

Pick Redis Streams for lightweight job/event pipelines when Redis is already there and the volume fits
in memory. Pick Kafka for high-volume, long-retention event backbones and many downstream systems.

## Exercise: ack the processed job

Queue `j1`, `j2`. Worker `w2` moves both into `pending:w2`, finishes `j1` and acknowledges it (remove from
pending). Show what is still pending and the length of the main queue.

```redis exercise id=pending-ack
# TODO: RPUSH, LMOVE x2, LREM, LRANGE pending, LLEN jobs
```

```text expect id=pending-ack
(integer) 2
"j1"
"j2"
(integer) 1
1) "j2"
(integer) 0
```

```redis solution id=pending-ack
RPUSH q j1 j2
LMOVE q pending:w2 LEFT RIGHT
LMOVE q pending:w2 LEFT RIGHT
LREM pending:w2 1 j1
LRANGE pending:w2 0 -1
LLEN q
```

## Interview check

- **What is a consumer group?**
  > A named cursor on a stream that load-balances entries across its consumers and tracks each delivered-but-unacked entry in a pending list; different groups each receive every entry.
- **How do you recover messages from a crashed consumer?**
  > Inspect XPENDING for entries idle longer than a threshold and XCLAIM/XAUTOCLAIM them to a healthy consumer; use the delivery count to dead-letter poison messages.
- **What delivery guarantee do streams give?**
  > At-least-once with consumer groups: entries are redelivered until XACK. Handlers must be idempotent.
- **Redis Streams or Kafka?**
  > Streams for in-memory, low-latency, moderate-volume pipelines next to an existing Redis. Kafka for durable, partitioned, high-throughput logs with long retention and a big ecosystem.
- **How do you stop a stream growing forever?**
  > `XADD ... MAXLEN ~ N` or `MINID`, or periodic `XTRIM`; trimming removes entries even if a group has not read them, so size it with consumer lag in mind.
