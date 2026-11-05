---
title: Batching, linger.ms and compression
description: How the producer's record accumulator groups records into batches per partition, when a batch is sent, and how compression and timeouts fit in.
minutes: 15
objectives:
  - Explain batch.size, linger.ms and buffer.memory and how they interact
  - Choose a compression codec and explain where compression happens
  - Reason about the delivery.timeout.ms budget
---

## Explain it like I'm 10

A producer does not send each record on its own. It collects records for the same partition into a batch and sends the batch, which is much faster. Linger is how long it waits for more records, and compression shrinks the batch.

Think of a school bus. Sending one child per trip wastes fuel. The bus waits a few minutes (linger) for more children going to the same stop, or leaves as soon as it is full (batch size). Folding coats into a small bag (compression) fits more on board.

Tiny example: batch.size is 16 KB and linger.ms is 10. Records for partition 2 pile up; after 10 milliseconds the batch of 40 records is sent, compressed with lz4 to a third of its size.

Words to know:
- **Record accumulator**: the producer's memory area that builds batches.
- **Batch**: a group of records for one partition sent together.
- **batch.size**: the maximum bytes per batch.
- **linger.ms**: how long to wait for a batch to fill.
- **Compression (gzip, snappy, lz4, zstd)**: making batches smaller.
- **delivery.timeout.ms**: the total time allowed to send a record, retries included.

## The producer pipeline

```text
 send(record)
   │ serialize key/value  ->  partitioner  ->  RecordAccumulator
   │                                         ┌ orders-0: [batch ▓▓▓░░] ┐
   │                                         │ orders-1: [batch ▓░░░░] │  buffer.memory (32 MiB)
   │                                         └ orders-2: [batch ▓▓▓▓▓] ┘
   ▼
 Sender thread: drains ready batches, groups them per broker into ProduceRequests,
 at most max.in.flight.requests.per.connection unacknowledged requests per broker
```

`send()` is asynchronous: it returns a future and the record sits in a batch. A batch is **ready** when:

* it reaches `batch.size` bytes (default **16384**), or
* it has waited `linger.ms` (default **5 ms since Kafka 4.0**, KIP-1030; it was 0 before), or
* the producer is flushing/closing, or another batch to the same broker is being sent and this one can piggyback.

If the accumulator is full (`buffer.memory`, default 32 MiB), `send()` blocks up to `max.block.ms` (60 s) and then throws.

> Even with `linger.ms=0`, batching happens under load: while a request is in flight, new records accumulate. `linger.ms` adds deliberate waiting to fill batches when traffic is light.

## Simulating batching

```js run
// Records arrive at given ms timestamps, all for one partition, each 1000 bytes.
// A batch is sent when it holds batchSize bytes or its first record has waited lingerMs.
// Simplification: one partition, no in-flight limit, no piggybacking.
function simulate(arrivals, batchSize, lingerMs, recordBytes = 1000) {
  const sends = []; let batch = null;
  const flush = (t, why) => { sends.push({ at: t, records: batch.n, why }); batch = null; };
  for (const t of arrivals) {
    if (batch && t - batch.start >= lingerMs) flush(batch.start + lingerMs, "linger");
    if (!batch) batch = { start: t, n: 0 };
    batch.n++;
    if (batch.n * recordBytes >= batchSize) flush(t, "full");
  }
  if (batch) flush(batch.start + lingerMs, "linger");
  return sends;
}
const arrivals = [0, 1, 2, 3, 4, 10, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42];
for (const linger of [0, 5, 20]) {
  const s = simulate(arrivals, 16000, linger);
  const avg = (arrivals.length / s.length).toFixed(1);
  console.log(`linger.ms=${linger}: ${s.length} requests, avg ${avg} records/batch, worst added wait ${linger}ms`);
}
```

Higher linger means fewer, fuller requests (better throughput and compression ratio) at the cost of up to `linger.ms` extra latency.

## Compression

`compression.type` on the producer: `none` (default), `gzip`, `snappy`, `lz4`, `zstd` (since 2.1). The **whole batch** is compressed, so bigger batches compress better.

| Codec | CPU | Ratio | Typical pick |
|---|---|---|---|
| lz4 | low | good | default choice for throughput |
| zstd | medium | best | bandwidth/storage-bound, cross-region |
| snappy | low | fair | legacy |
| gzip | high | good | avoid for hot paths |

The broker stores batches as they arrive if the topic's `compression.type=producer` (default). If the topic specifies a different codec the broker must **recompress**, costing CPU. Consumers decompress. Kafka 3.8 added codec level settings such as `compression.zstd.level` (KIP-390).

## Timeouts

```text
 delivery.timeout.ms (120 s) >= linger.ms + request.timeout.ms (30 s)
 ├── time waiting in the accumulator
 ├── each attempt: up to request.timeout.ms
 └── retry.backoff.ms between attempts (100 ms; exponential up to retry.backoff.max.ms=1 s since 3.7)
```

`retries` defaults to `Integer.MAX_VALUE`; the real limit is `delivery.timeout.ms`. When it expires the future fails with `TimeoutException` and **you** must decide what to do (log, DLQ, crash). Ignoring the callback is the most common source of silent data loss.

```java
producer.send(record, (metadata, ex) -> {
  if (ex != null) {
    log.error("send failed for key {}", record.key(), ex);   // never swallow this
  }
});
```

## Exercise: throughput maths

A producer sends 20,000 records/s of 500 bytes to one partition. Write `requestsPerSecond(rate, recordBytes, batchSize, lingerMs)` assuming each batch fills either by size or by linger, whichever comes first: records per batch = `min(floor(batchSize / recordBytes), max(1, rate * lingerMs / 1000))`. Print requests per second for the three settings.

```js exercise id=batch-maths
function requestsPerSecond(rate, recordBytes, batchSize, lingerMs) {
  // TODO
  return rate;
}
console.log(requestsPerSecond(20000, 500, 16384, 0));
console.log(requestsPerSecond(20000, 500, 16384, 1));
console.log(requestsPerSecond(20000, 500, 65536, 10));
```

```text expect id=batch-maths
20000
1000
153
```

```js solution id=batch-maths
function requestsPerSecond(rate, recordBytes, batchSize, lingerMs) {
  const perBatch = Math.min(Math.floor(batchSize / recordBytes), Math.max(1, rate * lingerMs / 1000));
  return Math.ceil(rate / perBatch);
}
console.log(requestsPerSecond(20000, 500, 16384, 0));
console.log(requestsPerSecond(20000, 500, 16384, 1));
console.log(requestsPerSecond(20000, 500, 65536, 10));
```

The model is pessimistic for `linger.ms=0` (real producers still batch while requests are in flight) but shows the order-of-magnitude effect.

## Interview check

**Q: What do batch.size and linger.ms control?**
> `batch.size` is the max bytes per partition batch; `linger.ms` is how long a non-full batch waits for more records. A batch is sent when either limit is hit. Kafka 4.0 changed the `linger.ms` default from 0 to 5 ms.

**Q: Where does compression happen and why does batch size matter?**
> On the producer, per batch. The broker stores compressed batches unchanged if the topic codec is `producer`. Larger batches give the codec more redundancy to exploit.

**Q: When does `send()` block?**
> When `buffer.memory` is exhausted (or metadata is unavailable), up to `max.block.ms`, then it throws. That is back-pressure from a slow or unavailable cluster.

**Q: The producer has retries=MAX_INT. Can it still fail?**
> Yes, after `delivery.timeout.ms` (120 s default) the record fails with a timeout, or immediately on non-retriable errors like `RecordTooLargeException`. You must handle the callback.

**Q: Which codec would you pick?**
> lz4 for low CPU and good throughput; zstd when network or storage cost dominates. Make the topic codec `producer` to avoid broker recompression.
