---
title: Transactions and exactly-once
description: How transactional producers, the transaction coordinator, control markers and read_committed combine into exactly-once read-process-write, and where the guarantee ends.
minutes: 18
objectives:
  - Describe the transactional producer API and the coordinator's two-phase commit
  - Explain read_committed, the LSO and aborted-record filtering
  - State precisely what exactly-once covers and what it does not
---

## Explain it like I'm 10

Exactly-once means each input record affects the output exactly one time, even if things crash and retry. Kafka gets there with transactions: a group of writes, plus the consumer's progress, either all become visible together or none do.

Think of trading cards with a friend. You hand over your card and they hand over theirs at the same moment, with a referee watching. If either one drops out halfway, the referee cancels the whole trade so nobody ends up with both cards or neither.

Tiny example: an app reads "order 9" from topic A, writes "invoice 9" to topic B, and commits its offset, all in one transaction. If it crashes before committing, the invoice is marked aborted, and read_committed consumers never see it. On restart it does the work again cleanly.

Where the picture stops working: the guarantee covers Kafka-to-Kafka work only; sending an email or writing to another database inside the loop is not undone.

Words to know:
- **Transaction**: writes that commit or abort together.
- **transactional.id**: a stable name for a transactional producer.
- **Transaction coordinator**: the broker component that tracks a transaction.
- **Control marker**: a special record marking commit or abort.
- **read_committed**: consumers only see committed transactional records.
- **Read-process-write**: consume, transform, produce in a loop.

## The problem

A read-process-write app consumes from `in`, writes to `out`, and commits its input offsets. If it crashes between writing output and committing offsets, the restart re-processes and writes output again. Idempotence does not help: that is a new producer session and an app-level resend.

Transactions make **the output records and the input offset commit atomic**: either all become visible or none do.

## API (Java)

```java
props.put("transactional.id", "payments-processor-0");   // stable across restarts
producer.initTransactions();                              // fences older instances with same id
while (true) {
  ConsumerRecords<String, String> recs = consumer.poll(Duration.ofMillis(200));
  producer.beginTransaction();
  try {
    for (var r : recs) producer.send(new ProducerRecord<>("out", r.key(), transform(r.value())));
    producer.sendOffsetsToTransaction(nextOffsets(recs), consumer.groupMetadata());
    producer.commitTransaction();
  } catch (ProducerFencedException e) {
    producer.close(); break;                              // a newer instance took over
  } catch (KafkaException e) {
    producer.abortTransaction();                          // output discarded, offsets not committed
  }
}
```

Consumers of `out` must set `isolation.level=read_committed` (default is `read_uncommitted`).

## What happens underneath

```text
 producer ──initTransactions──► transaction coordinator (broker owning hash(transactional.id) in __transaction_state)
          ◄── PID + bumped epoch (zombie instances with the old epoch are now fenced)
 producer ──AddPartitionsToTxn──► coordinator records partitions in the txn
 producer ──Produce (txn batches)──► partition leaders (records written but uncommitted)
 producer ──TxnOffsetCommit──► group coordinator (pending offsets)
 producer ──EndTxn(COMMIT)──► coordinator: PREPARE_COMMIT logged, then writes COMMIT markers
                              to every partition (including __consumer_offsets), then COMPLETE_COMMIT
```

* **Control markers** (commit/abort) are special records in each partition. They take an offset, which is why offsets in transactional topics have gaps.
* **Last stable offset (LSO)**: the first offset of the oldest still-open transaction in a partition. `read_committed` consumers read only up to the LSO and drop records of aborted transactions using the abort index (`.txnindex`).
* `transaction.timeout.ms` (default 60 s): the coordinator aborts transactions that stay open longer, so a dead producer cannot block the LSO forever.
* Since **2.5 (KIP-447)** fencing uses the consumer group metadata, so one transactional producer per app instance is enough (no longer one per input partition). Kafka Streams calls this `processing.guarantee=exactly_once_v2` (the old `exactly_once` was removed in 4.0).
* **KIP-890** hardens transactions in two parts. Part 1 (3.6+) makes the partition leader verify with the coordinator that a transaction is ongoing before accepting its writes, which stops "hanging" transactions caused by late produce requests. Part 2 (transactions v2, complete in 4.0 and enabled when `transaction.version=2` is finalized) bumps the producer epoch at the end of **every** transaction, so a stale write cannot join the next transaction. Lesson 06/04 simulates both.

## Visibility simulation

```js run
// A partition with records tagged by txn id; markers end transactions.
const log = [
  { off: 0, txn: null, v: "plain-1" },
  { off: 1, txn: "A", v: "a1" },
  { off: 2, txn: "B", v: "b1" },
  { off: 3, txn: "A", v: "a2" },
  { off: 4, marker: "COMMIT", txn: "A" },
  { off: 5, txn: "B", v: "b2" },
  { off: 6, txn: "C", v: "c1" },
  { off: 7, marker: "ABORT", txn: "B" },
  { off: 8, txn: null, v: "plain-2" },
];
function visible(log, isolation, hw) {
  const ended = new Map(log.filter(r => r.marker).map(r => [r.txn, { status: r.marker, at: r.off }]));
  const open = log.filter(r => r.txn && !r.marker && !ended.has(r.txn)).map(r => r.off);
  const lso = isolation === "read_committed" && open.length ? Math.min(...open) : hw;
  return log.filter(r => r.off < lso && !r.marker &&
      (isolation === "read_uncommitted" || !r.txn || ended.get(r.txn)?.status === "COMMIT"))
    .map(r => r.v);
}
console.log("read_uncommitted:", visible(log, "read_uncommitted", 9).join(","));
console.log("read_committed:  ", visible(log, "read_committed", 9).join(","));
```

`read_committed` stops at offset 6 (open transaction C holds the LSO), so `plain-2` is not visible yet even though it is not transactional. It also drops `b1`, `b2` (aborted).

## Where exactly-once ends

* **Covered**: Kafka-to-Kafka read-process-write with transactions (and Kafka Streams with `exactly_once_v2`). Each input record's effect on output topics and state appears exactly once.
* **Not covered**: side effects outside Kafka (HTTP calls, emails, DB writes) inside the loop; those run again on retry. Use idempotent sinks, the outbox pattern, or store offsets with the sink.
* **Kafka Connect**: exactly-once **source** connectors since 3.3 (KIP-618, `exactly.once.source.support=enabled`); sink exactness depends on the connector writing idempotently or storing offsets in the target.

## Exercise: compute the LSO

Return the last stable offset for a partition: the smallest offset of any record in a transaction that has no marker yet, or the high watermark if no transaction is open.

```js exercise id=compute-lso
function lso(log, hw) {
  // TODO
  return hw;
}
const log = [
  { off: 0, txn: "T1" }, { off: 1, txn: "T2" }, { off: 2, marker: "COMMIT", txn: "T1" },
  { off: 3, txn: "T3" }, { off: 4, txn: "T2" }, { off: 5, marker: "ABORT", txn: "T2" },
];
console.log(lso(log, 6));
console.log(lso(log.concat([{ off: 6, marker: "COMMIT", txn: "T3" }]), 7));
console.log(lso(log.slice(0, 3), 3));
```

```text expect id=compute-lso
3
7
1
```

```js solution id=compute-lso
function lso(log, hw) {
  const ended = new Set(log.filter(r => r.marker).map(r => r.txn));
  const open = log.filter(r => !r.marker && r.txn && !ended.has(r.txn)).map(r => r.off);
  return open.length ? Math.min(...open) : hw;
}
const log = [
  { off: 0, txn: "T1" }, { off: 1, txn: "T2" }, { off: 2, marker: "COMMIT", txn: "T1" },
  { off: 3, txn: "T3" }, { off: 4, txn: "T2" }, { off: 5, marker: "ABORT", txn: "T2" },
];
console.log(lso(log, 6));
console.log(lso(log.concat([{ off: 6, marker: "COMMIT", txn: "T3" }]), 7));
console.log(lso(log.slice(0, 3), 3));
```

Note the third case: `[T1@0, T2@1, COMMIT T1@2]` leaves T2 open, so the LSO is 1, not the high watermark.

## Interview check

**Q: How does Kafka achieve exactly-once processing?**
> Idempotent producer (no duplicates from retries), transactions (output records and consumer offsets committed atomically via a coordinator and commit markers), and `read_committed` consumers (see only committed data, below the LSO). Together they make Kafka-to-Kafka pipelines exactly-once.

**Q: What does transactional.id do?**
> It identifies a producer across restarts. `initTransactions()` bumps its epoch, fencing any zombie instance with the same id, and completes or aborts its previous unfinished transaction.

**Q: Why do transactional topics have offset gaps?**
> Commit/abort control markers occupy offsets and are never delivered to the application.

**Q: Can a non-transactional record be delayed for read_committed consumers?**
> Yes. Consumers read only up to the LSO, so an open transaction earlier in the partition blocks visibility of everything after it, transactional or not, until it commits, aborts or times out.

**Q: Does exactly-once cover my REST call in the processing loop?**
> No. Retries re-run external side effects. Make them idempotent, or move them behind Kafka (write an event, let an idempotent sink act on it).
