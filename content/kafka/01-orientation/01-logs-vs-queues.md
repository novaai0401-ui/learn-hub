---
title: Why a log, not a queue
description: What Kafka is, the append-only log abstraction, and why it differs from a traditional message queue.
minutes: 12
objectives:
  - Describe Kafka as a distributed, partitioned, replicated commit log
  - Contrast destructive-read queues with offset-based log consumption
  - Explain replay, fan-out and retention as consequences of the log model
---

## Explain it like I'm 10

Kafka is a system that lets many programs share a stream of events, like "order placed" or "button clicked". It stores them in a log: a list where new entries are only ever added to the end, and old entries stay put for a while so anyone can read them.

Think of a class diary on the wall. Every event is written on the next line, never erased early. Each reader keeps their own bookmark, so the teacher, the nurse and the coach can all read the same diary at their own speed. A traditional queue is more like a box of letters: when one person takes a letter out, it is gone for everyone else.

Tiny example: lines 0, 1 and 2 say "Ana joined", "Ben joined", "Ana left". The attendance app has read up to line 2; the email app is still at line 1.

Words to know:
- **Event / record**: one message, such as "order 42 placed".
- **Log**: an append-only, ordered list of records.
- **Append-only**: new data is only added at the end.
- **Offset**: a record's line number in the log.
- **Message queue**: a system where a delivered message is removed for others.
- **Consumer**: a program that reads records.

## What Kafka is

Apache Kafka is a **distributed, partitioned, replicated commit log**. Producers append records to the end of a log; consumers read from a position (an **offset**) they control. Records are not deleted when read. They are deleted later by a **retention policy** (time, size, or compaction).

That single design choice explains most of Kafka's behaviour:

| Property | Classic queue (e.g. RabbitMQ classic queue, SQS) | Kafka log |
|---|---|---|
| Read | Destructive: a message is acked and removed | Non-destructive: a consumer advances an offset |
| Multiple consumer apps | Need one queue per app (exchange fan-out) | Any number of groups read the same log independently |
| Replay | Gone once acked | Rewind the offset and re-read while retained |
| Ordering | Per queue, weakened by competing consumers and redelivery | Strict per partition |
| Broker state per consumer | Per-message ack state | One committed offset per partition per group |
| Scale-out unit | Competing consumers on a queue | Partitions (one consumer per partition per group) |

```text
  Queue: broker tracks every message          Log: consumers track a position
  ┌───┬───┬───┬───┐                           offset: 0   1   2   3   4   5
  │ m4│ m3│ m2│ m1│ ──► consumer acks m1,      ┌───┬───┬───┬───┬───┬───┐
  └───┴───┴───┴───┘     broker deletes it      │ a │ b │ c │ d │ e │ f │ ◄── producer appends
                                               └───┴───┴───┴───┴───┴───┘
                                                       ▲           ▲
                                            group "billing"   group "search"
                                            committed=2       committed=5
```

## Why that is fast

* **Sequential I/O**: appends and reads are sequential, which disks and SSDs do well.
* **Page cache**: Kafka relies on the OS page cache rather than its own heap cache; recent data is usually served from memory.
* **Zero-copy**: on plaintext connections the broker can use `sendfile` to move bytes from page cache to the socket without copying through user space (TLS disables this, because data must be encrypted in user space).
* **Batching**: producers send batches, brokers store them as batches, consumers fetch them as batches.
* **Cheap consumer state**: one integer per partition per group instead of per-message ack bookkeeping.

## The log in JavaScript

A minimal in-memory log, so the semantics are concrete. This is a simulation: real Kafka persists segments to disk and replicates them.

```js run
class Log {
  constructor() { this.records = []; }
  append(value) { this.records.push(value); return this.records.length - 1; } // returns offset
  read(offset, max = 10) { return this.records.slice(offset, offset + max); }
  get endOffset() { return this.records.length; } // next offset to be written
}
const log = new Log();
["signup:ada", "signup:bob", "order:1", "order:2"].forEach(v => log.append(v));

const groups = { billing: 0, search: 0 };
groups.billing += log.read(groups.billing, 2).length;   // billing reads 2
groups.search += log.read(groups.search, 10).length;    // search reads all
console.log(groups);
console.log("billing replays from 0:", log.read(0, 2).join(", "));
console.log("end offset:", log.endOffset);
```

Notice that reading did not remove anything. Two groups are at different positions and the billing group can rewind.

## Exercise: competing consumers vs independent groups

Implement `deliver(log, consumers, model)`. For `model === "queue"`, each record goes to exactly one consumer, round-robin. For `model === "log"`, each consumer is its own group and receives every record. Return an object mapping consumer name to an array of records.

```js exercise id=queue-vs-log
function deliver(log, consumers, model) {
  const out = Object.fromEntries(consumers.map(c => [c, []]));
  // TODO
  return out;
}
const log = ["a", "b", "c", "d", "e"];
console.log(deliver(log, ["c1", "c2"], "queue"));
console.log(deliver(log, ["billing", "search"], "log"));
```

```text expect id=queue-vs-log
{
  "c1": [
    "a",
    "c",
    "e"
  ],
  "c2": [
    "b",
    "d"
  ]
}
{
  "billing": [
    "a",
    "b",
    "c",
    "d",
    "e"
  ],
  "search": [
    "a",
    "b",
    "c",
    "d",
    "e"
  ]
}
```

```js solution id=queue-vs-log
function deliver(log, consumers, model) {
  const out = Object.fromEntries(consumers.map(c => [c, []]));
  if (model === "queue") log.forEach((r, i) => out[consumers[i % consumers.length]].push(r));
  else for (const c of consumers) out[c].push(...log);
  return out;
}
const log = ["a", "b", "c", "d", "e"];
console.log(deliver(log, ["c1", "c2"], "queue"));
console.log(deliver(log, ["billing", "search"], "log"));
```

Kafka can give you both: consumers in the **same group** split partitions (queue-like), and **different groups** each see everything (pub/sub).

## When Kafka is the wrong tool

* Per-message routing rules, priorities, delayed delivery or per-message TTL: a broker like RabbitMQ fits better.
* Very low volume task queues where a database table or SQS is simpler to run.
* Request/response RPC: Kafka can do it, but latency and correlation are awkward.
* **Share groups** ("Queues for Kafka", KIP-932) add queue-style per-record acks on a topic. They were early access in 4.0 and are production-ready from 4.2, but they give no ordering guarantee and lack broker features such as priorities and delayed delivery.

## Interview check

**Q: In one sentence, what is Kafka?**
> A distributed, partitioned, replicated append-only commit log where consumers track their own offsets, so data can be read by many independent consumers and replayed while retained.

**Q: Why can many teams consume the same topic without slowing each other?**
> Reads are non-destructive and each consumer group stores only its own offsets. The broker does not keep per-message state per consumer, and fetches of recent data are usually served from page cache.

**Q: Why is Kafka fast despite writing everything to disk?**
> Sequential appends, OS page cache, batching end to end, compression of batches, and zero-copy `sendfile` for plaintext reads. It avoids random I/O and per-message bookkeeping.

**Q: When would you pick a traditional queue over Kafka?**
> When you need per-message routing, priorities, delays, per-message acknowledgement and redelivery semantics, or low-volume work queues without ordering needs. Kafka is a log first.

**Q: Does zero-copy work with TLS?**
> No. With TLS the broker must encrypt in user space, so `sendfile` cannot be used. This is one reason TLS adds CPU cost on brokers.
