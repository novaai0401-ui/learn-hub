---
title: Queues vs logs, delivery semantics and backpressure
description: Message queues versus partitioned logs, at-most/at-least/exactly-once, ordering, DLQs and backpressure, with a pointer to the Kafka track.
minutes: 16
objectives:
  - Contrast a work queue (RabbitMQ/SQS) with a partitioned log (Kafka)
  - Explain at-most-once, at-least-once and effectively-once delivery
  - Apply backpressure, DLQs and consumer lag monitoring
---

## Explain it like I'm 10

Messaging lets one part of a system hand work or news to another without waiting. A queue hands out jobs and removes them when done; a log keeps a long record that many readers can read at their own pace. Backpressure is what you do when work arrives faster than it can be handled.

A queue is like a pile of homework handed out to helpers: once someone finishes a sheet, it is gone. A log is like a class diary: entries stay, and each reader keeps a bookmark, so a new student can read from page one. Backpressure is the teacher saying "slow down, I'm still marking" instead of letting the pile grow forever.

Tiny example: a reader handles message 2 but crashes before moving its bookmark. On restart it reads message 2 again, so it must notice "already done" and skip it.

Words to know:
- **Message queue**: hands each message to one consumer, then deletes it.
- **Log**: an append-only list of messages kept for a time, read by offset.
- **Offset**: a reader's bookmark position in a log.
- **Partition**: one ordered lane of a log; order is only kept within a lane.
- **At-most-once / at-least-once / exactly-once**: may lose / may duplicate / neither.
- **Dead-letter queue**: where messages that keep failing are parked for a human.
- **Backpressure**: pushing back on producers when consumers cannot keep up.
- **Consumer lag**: how far behind a reader is.

## Queue vs log

| | Message queue (RabbitMQ, SQS, ActiveMQ) | Log (Kafka, Pulsar, Kinesis) |
|---|---|---|
| Consumption | competing consumers; message removed on ack | consumers track offsets; data retained by time/size |
| Replay | no (once acked, gone) | yes: rewind offsets, new consumers read history |
| Ordering | per queue, weakened by parallel consumers/redelivery | per partition |
| Fan-out | exchanges/topics copy messages | many consumer groups read the same log |
| Routing | rich (exchanges, routing keys, priorities, delays) | by partition key |
| Good for | task distribution, RPC-ish jobs, per-message TTL | event streaming, event sourcing, CDC, analytics |

The Kafka track goes deep on each of these: [partitions and brokers](/learn/kafka/02-architecture/01-brokers-topics-partitions), [consumer groups](/learn/kafka/05-consumers/01-groups-and-assignors), [offset commits and delivery semantics](/learn/kafka/05-consumers/03-offset-commits-and-delivery), [idempotent producers](/learn/kafka/04-producers/03-idempotence-retries-ordering), [transactions and exactly-once](/learn/kafka/06-semantics-and-storage/01-transactions-and-exactly-once), [consumer lag](/learn/kafka/05-consumers/04-consumer-lag), [DLQs and retry topics](/learn/kafka/09-operations/03-poison-pills-dlq-retry-topics) and [Kafka vs RabbitMQ, Pulsar, SQS and Kinesis](/learn/kafka/10-patterns/01-kafka-vs-rabbitmq-pulsar-sqs-kinesis). Here we stay at design level.

## Delivery semantics

- **At-most-once:** ack/commit before processing. Crash = message lost. OK for metrics sampling.
- **At-least-once:** process, then ack. Crash = redelivery. The default; requires idempotent consumers.
- **Exactly-once:** impossible end-to-end over an unreliable network in general, but **effectively-once** is achievable: Kafka idempotent producers + transactions give exactly-once **within Kafka** (read-process-write); with external side effects you use idempotency/dedupe or store offsets atomically with results.

```js run
// Consumer crash at message index 2, then restart from the committed offset.
// at-most-once: commit, then process (crash happens between them -> m2 lost)
// at-least-once: process, then commit (crash happens between them -> m2 processed twice)
function consume(messages, mode) {
  let committed = 0, crashed = false; const processed = [];
  const run = () => {
    for (let i = committed; i < messages.length; i++) {
      if (mode === "at-most-once") committed = i + 1;
      if (mode === "at-least-once") processed.push(messages[i]);
      if (i === 2 && !crashed) { crashed = true; return; }   // crash
      if (mode === "at-most-once") processed.push(messages[i]);
      if (mode === "at-least-once") committed = i + 1;
    }
  };
  run(); run();
  return processed.join(",");
}
const msgs = ["m0", "m1", "m2", "m3"];
console.log("at-most-once :", consume(msgs, "at-most-once"));
console.log("at-least-once:", consume(msgs, "at-least-once"));
```

## Ordering

Order is only guaranteed within a partition/queue. To keep per-entity order, use the entity id as the partition key. Retries can reorder (a failed message retried after later ones): use per-key sequencing or version checks in consumers.

## Poison messages and DLQs

A message that always fails blocks a partition or loops forever. Retry with backoff a bounded number of times, then move it to a **dead-letter queue** with the error, alert, and provide a replay tool.

## Backpressure

When producers outpace consumers, something must give:

- **Block / slow the producer** (bounded buffers, TCP flow control, reactive streams `request(n)`).
- **Buffer** in a durable queue/log (absorbs bursts, but lag grows unbounded if sustained).
- **Drop / sample / shed load** (return 503/429, drop low-priority work).
- **Scale consumers** (up to partition count for Kafka).

Monitor **consumer lag** (log end offset minus committed offset) and the age of the oldest message; alert on lag growth, not on absolute lag.

```js run
// Bounded queue: producer 12 msg/tick, consumer 10 msg/tick, capacity 20. What happens?
function simulate(policy) {
  let q = 0, dropped = 0, producerPaused = 0;
  for (let t = 0; t < 20; t++) {
    let incoming = 12;
    if (policy === "block" && q + incoming > 20) { producerPaused++; incoming = Math.max(0, 20 - q); }
    q += incoming;
    if (q > 20) { dropped += q - 20; q = 20; }
    q = Math.max(0, q - 10);
  }
  return { queue: q, dropped, producerPausedTicks: producerPaused };
}
console.log("drop  :", simulate("drop"));
console.log("block :", simulate("block"));
```

## Exercise: at-least-once duplicates and dedupe

A consumer processes then commits. It crashes **after processing m2 but before committing it**, and restarts from the last committed offset. Implement the loop, print the processed list (with the duplicate), then process the same delivery stream with an inbox `Set` and print the deduped result.

```js exercise id=sd-alo
const msgs = ["m0", "m1", "m2", "m3"];
const delivered = []; let committed = 0; let crashed = false;
function run() {
  for (let i = committed; i < msgs.length; i++) {
    delivered.push(msgs[i]);              // processed
    // TODO: crash once after processing index 2 (return before committing)
    committed = i + 1;
  }
}
run(); run();
console.log("processed:", delivered.join(","));
const inbox = new Set(); const applied = [];
// TODO dedupe delivered into applied
console.log("applied:", applied.join(","));
```

```text expect id=sd-alo
processed: m0,m1,m2,m2,m3
applied: m0,m1,m2,m3
```

```js solution id=sd-alo
const msgs = ["m0", "m1", "m2", "m3"];
const delivered = []; let committed = 0; let crashed = false;
function run() {
  for (let i = committed; i < msgs.length; i++) {
    delivered.push(msgs[i]);
    if (i === 2 && !crashed) { crashed = true; return; }
    committed = i + 1;
  }
}
run(); run();
console.log("processed:", delivered.join(","));
const inbox = new Set(); const applied = [];
for (const m of delivered) { if (!inbox.has(m)) { inbox.add(m); applied.push(m); } }
console.log("applied:", applied.join(","));
```

## Interview check

**Q: Kafka or RabbitMQ for sending password-reset emails?**
> A work queue (RabbitMQ/SQS) fits: per-message ack, retries, delays and DLQs, no need for replay. Kafka fits when the same events feed several consumers, need replay, or are high-volume streams.

**Q: Is exactly-once delivery possible?**
> Not end-to-end in general. You get at-least-once delivery plus idempotent processing (effectively-once), or Kafka's transactional exactly-once within Kafka read-process-write pipelines.

**Q: How do you keep per-customer ordering with parallel consumers?**
> Partition by customer id so one partition (and so one consumer in the group) handles a customer at a time; avoid out-of-order retries, or use version numbers to discard stale updates.

**Q: What is backpressure and how do you implement it?**
> Signalling upstream to slow down when downstream is saturated: bounded buffers that block, pull-based consumption, 429/503 to callers, and load shedding by priority. Unbounded buffers only delay the failure.

**Q: What do you alert on for a consumer?**
> Lag growth rate and oldest-message age (time-based lag), error/DLQ rate, rebalance frequency and processing latency.
