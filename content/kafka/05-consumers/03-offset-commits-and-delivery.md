---
title: Offset commits - at-least-once and at-most-once
description: Auto versus manual commits, sync versus async, where you commit relative to processing, and a crash/replay timeline that shows duplicates versus loss.
minutes: 18
objectives:
  - Explain how enable.auto.commit actually works
  - Derive at-least-once and at-most-once from commit placement
  - Commit safely on rebalance with a ConsumerRebalanceListener
---

## Explain it like I'm 10

A consumer tells Kafka "I have finished up to here" by committing an offset. If it crashes, it restarts from the last commit. Whether you commit before or after doing the work decides whether a crash can cause repeats or losses.

Think of reading a long book with a bookmark. If you move the bookmark forward before reading the page and then fall asleep, you skip that page when you wake up: lost. If you read the page first and then move the bookmark, but fall asleep just before moving it, you will reread that page: a duplicate. Rereading is usually the safer mistake.

Tiny example: you process offsets 10 to 19, then commit 20. You crash after processing 15 but before committing. On restart you begin at 10 again, so 10 to 15 are processed twice. Making the processing idempotent, for example "insert if not already there", makes this harmless.

Words to know:
- **Offset commit**: saving the next offset to read for a group.
- **Auto commit**: the client commits on a timer.
- **Manual commit (sync / async)**: you commit in code, waiting / not waiting for confirmation.
- **At-most-once**: may lose, never repeats (commit before processing).
- **At-least-once**: never loses, may repeat (commit after processing).
- **Idempotent processing**: doing the same record twice causes no extra effect.

## What a commit is

A commit writes `(group, topic, partition) -> offset` to `__consumer_offsets`. The committed offset is the **next offset to read**, so after processing record 41 you commit **42**. On restart or reassignment, consumption resumes from the committed offset.

## Auto commit

`enable.auto.commit=true` (default) with `auto.commit.interval.ms=5000`. The commit happens **inside `poll()`** (and on close): every 5 s, `poll()` commits the offsets returned by the previous poll. So in a plain loop that processes everything before polling again, auto commit is at-least-once. It turns into **at-most-once** if you hand records to another thread and poll again before they are processed: the next poll commits offsets for work that has not finished.

## Placement decides semantics

```text
 at-most-once:   poll -> COMMIT -> process      crash after commit, before process = LOST
 at-least-once:  poll -> process -> COMMIT      crash after process, before commit = DUPLICATE
```

## Crash/replay timeline

```js run
// A consumer processes offsets 0..9, committing every `commitEvery` records, and crashes after
// processing `crashAfter` (mode at-least-once) or after committing up to it (at-most-once).
function timeline(mode, commitEvery, crashAt) {
  const processed = [];
  let committed = 0;
  // run 1
  for (let off = 0; off < 10; off++) {
    if (mode === "at-most-once" && off % commitEvery === 0) committed = Math.min(off + commitEvery, 10); // commit before processing the chunk
    if (off === crashAt) break;            // crash before processing `crashAt`
    processed.push(off);
    if (mode === "at-least-once" && (off + 1) % commitEvery === 0) committed = off + 1;
  }
  const restartFrom = committed;
  for (let off = restartFrom; off < 10; off++) processed.push(off);   // run 2 after restart
  const counts = Array.from({ length: 10 }, (_, o) => processed.filter(x => x === o).length);
  return {
    mode, restartFrom,
    duplicates: counts.flatMap((c, o) => c > 1 ? [o] : []),
    lost: counts.flatMap((c, o) => c === 0 ? [o] : []),
  };
}
console.log(JSON.stringify(timeline("at-least-once", 4, 6)));
console.log(JSON.stringify(timeline("at-most-once", 4, 6)));
```

At-least-once re-processed 4 and 5 (committed only up to 4). At-most-once had already committed up to 8 so 6 and 7 were never processed.

## Manual commits in Java

```java
props.put("enable.auto.commit", "false");
try (KafkaConsumer<String, String> consumer = new KafkaConsumer<>(props)) {
  consumer.subscribe(List.of("orders"), new ConsumerRebalanceListener() {
    public void onPartitionsRevoked(Collection<TopicPartition> parts) {
      consumer.commitSync(currentOffsets);          // commit what we processed before losing them
    }
    public void onPartitionsAssigned(Collection<TopicPartition> parts) { }
  });
  while (running) {
    ConsumerRecords<String, String> records = consumer.poll(Duration.ofMillis(500));
    for (ConsumerRecord<String, String> r : records) {
      process(r);                                    // must be idempotent for at-least-once
      currentOffsets.put(new TopicPartition(r.topic(), r.partition()),
                         new OffsetAndMetadata(r.offset() + 1));
    }
    consumer.commitAsync(currentOffsets, null);      // fast path; failures retried by next commit
  }
  consumer.commitSync(currentOffsets);               // final, blocking, retried
}
```

* `commitAsync` does not retry (a retried old commit could overwrite a newer one); `commitSync` retries until success or a non-retriable error.
* Common pattern: async in the loop, sync on revoke and shutdown.
* `CommitFailedException` means the group already rebalanced (often `max.poll.interval.ms` exceeded); the partitions may now belong to someone else.

## Making at-least-once safe

Duplicates are inevitable with at-least-once, so make processing **idempotent**: upsert by business key, keep a processed-ID table in the same DB transaction as the side effect, or store the offset itself in the sink transaction and `seek()` to it on assignment (that gives effectively-once into that sink).

## Exercise: committed offset after a batch

Given processed offsets per partition (possibly out of order because of parallel workers), return the offset to commit per partition: one past the highest offset such that **every** offset from the current committed offset up to it is processed (a gap blocks the commit).

```js exercise id=safe-commit
function safeCommit(committed, processed) {
  const out = {};
  // TODO: for each partition, advance from committed[p] while processed has the next offset
  return committed;
}
console.log(safeCommit({ p0: 10, p1: 50 }, { p0: [10, 11, 12, 14], p1: [52, 50, 51, 53] }));
console.log(safeCommit({ p0: 10 }, { p0: [11, 12] }));
```

```text expect id=safe-commit
{
  "p0": 13,
  "p1": 54
}
{
  "p0": 10
}
```

```js solution id=safe-commit
function safeCommit(committed, processed) {
  const out = {};
  for (const p of Object.keys(committed)) {
    const done = new Set(processed[p] || []);
    let next = committed[p];
    while (done.has(next)) next++;
    out[p] = next;
  }
  return out;
}
console.log(safeCommit({ p0: 10, p1: 50 }, { p0: [10, 11, 12, 14], p1: [52, 50, 51, 53] }));
console.log(safeCommit({ p0: 10 }, { p0: [11, 12] }));
```

This "contiguous watermark" is exactly what parallel-consumer libraries (such as Confluent Parallel Consumer) track per partition.

## Interview check

**Q: Is auto commit at-least-once or at-most-once?**
> At-least-once if you finish processing a batch before the next `poll()`, because commits happen inside `poll()` for the previous batch. At-most-once if processing is handed off asynchronously and `poll()` runs again first.

**Q: What offset do you commit after processing offset 99?**
> 100, the next offset to read.

**Q: Why does commitAsync not retry?**
> A delayed retry could commit an older offset after a newer commit succeeded, moving the group backwards. Use a sequence check in the callback if you need retries, and `commitSync` at shutdown and on revoke.

**Q: How do you get effectively-once into a database?**
> Store the offset in the same DB transaction as the result and on assignment `seek()` to the stored offset, or make writes idempotent (upserts keyed by event ID). Kafka transactions alone do not cover external systems.

**Q: What causes CommitFailedException?**
> The member was removed from the group (usually `max.poll.interval.ms` exceeded) and its partitions reassigned, so the commit is rejected. Reduce `max.poll.records` or processing time.
