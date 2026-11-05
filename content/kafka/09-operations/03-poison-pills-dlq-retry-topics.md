---
title: Poison pills, DLQs and retry topics
description: Why one bad record can stop a partition, how to separate transient from permanent failures, and how to design retry topics and dead letter queues without losing ordering by accident.
minutes: 16
objectives:
  - Explain how a poison pill blocks a partition
  - Classify failures as transient or permanent and route them
  - Design a retry-topic and DLQ flow and state its ordering trade-off
---

## Explain it like I'm 10

A poison pill is one bad record that makes the consumer fail every time it tries to read it. Because a partition is read in order, that one record can block everything behind it. Retry topics and dead letter queues let you move bad records aside.

Think of a lunch line where one student's card will not scan. If the cashier keeps trying forever, the whole line waits. Better: if it is a hiccup, try again shortly; if the card is truly broken, send the student to the office and serve the next person.

Tiny example: record 88 has corrupted JSON. Retrying will never help, so it goes straight to "orders.dlq". Record 89 fails because a database is briefly down; it goes to "orders.retry-30s" and is tried again later.

Where the picture stops working: moving records aside means later records for the same key may now be processed before the delayed one, breaking order unless you handle it.

Words to know:
- **Poison pill**: a record that always causes processing to fail.
- **Transient failure**: temporary, may succeed on retry.
- **Permanent failure**: will never succeed, such as bad data.
- **Retry topic**: a topic holding records to try again after a delay.
- **DLQ (dead letter queue)**: a topic for records given up on.

## The poison pill

Kafka delivers a partition in order and your group commits offsets in order. If record 1,042 always throws (bad JSON, schema mismatch, a value that violates an invariant), the consumer retries it forever or crashes and restarts at 1,042. The partition is stuck and lag grows, while other partitions are fine. That "one partition lagging, offset not moving" pattern is the signature.

## Classify, then route

| Failure | Example | Action |
|---|---|---|
| Deserialization | Malformed bytes, unknown schema ID | Straight to DLQ; retrying never helps |
| Validation / business permanent | Missing required field, unknown product | DLQ |
| Transient | DB timeout, HTTP 503, lock conflict | Retry with back-off: in place briefly, then retry topics |
| Bug in consumer | NPE for a valid record | DLQ plus alert, fix and replay from DLQ |

## Retry topics

```text
 orders ──fail(transient)──► orders-retry-1 (delay 10 s) ──fail──► orders-retry-2 (delay 1 min) ──fail──► orders-dlq
   │                                │                                     │
   └── ok                           └── ok                                └── ok
```

* Each retry topic's consumer waits until `record timestamp + delay` before processing (pause the partition, do not sleep past `max.poll.interval.ms`).
* Headers carry `attempt`, original topic/partition/offset, first failure time, exception class.
* **Ordering**: once record A for key K is in a retry topic, later record B for K may be processed first. If per-key order matters, either retry in place (blocking), or park all later records of that key too (track "keys in retry" and route their new records to the retry path).
* The DLQ needs an owner, a dashboard, and a **replay tool** that republishes fixed records to the main topic.

## Router simulation

```js run
// Route a stream of processing results. Ordering guard: once a key is in retry, its later records
// follow it into the retry path so they are not processed out of order.
const permanent = new Set(["DeserializationError", "ValidationError"]);
function route(results, keepKeyOrder) {
  const parked = new Set(), out = [];
  for (const r of results) {
    if (keepKeyOrder && parked.has(r.key)) { out.push(`${r.id} -> orders-retry-1 (parked behind key ${r.key})`); continue; }
    if (!r.error) { out.push(`${r.id} -> processed`); continue; }
    if (permanent.has(r.error)) { out.push(`${r.id} -> orders-dlq (${r.error})`); continue; }
    parked.add(r.key);
    out.push(`${r.id} -> orders-retry-1 (${r.error})`);
  }
  return out;
}
const results = [
  { id: "m1", key: "k1" },
  { id: "m2", key: "k2", error: "TimeoutException" },
  { id: "m3", key: "k3", error: "DeserializationError" },
  { id: "m4", key: "k2" },
  { id: "m5", key: "k1" },
];
console.log(route(results, false).join("\n"));
console.log("--- with key-order guard");
console.log(route(results, true).join("\n"));
```

## Exercise: next hop

Write `nextHop(headers, error, maxAttempts)` for a record that just failed. `headers.attempt` is the number of attempts so far (1 on the main topic). Permanent errors (`DeserializationError`, `ValidationError`) go to `"orders-dlq"`. Otherwise, if `attempt < maxAttempts`, go to `"orders-retry-" + attempt` with `delayMs = 10000 * 6 ** (attempt - 1)` and attempt incremented; else `"orders-dlq"`. Return `{ topic, attempt, delayMs }` (delayMs 0 for the DLQ, attempt unchanged).

```js exercise id=next-hop
function nextHop(headers, error, maxAttempts) {
  // TODO
  return { topic: "orders", attempt: headers.attempt, delayMs: 0 };
}
console.log(JSON.stringify(nextHop({ attempt: 1 }, "TimeoutException", 3)));
console.log(JSON.stringify(nextHop({ attempt: 2 }, "TimeoutException", 3)));
console.log(JSON.stringify(nextHop({ attempt: 3 }, "TimeoutException", 3)));
console.log(JSON.stringify(nextHop({ attempt: 1 }, "ValidationError", 3)));
```

```text expect id=next-hop
{"topic":"orders-retry-1","attempt":2,"delayMs":10000}
{"topic":"orders-retry-2","attempt":3,"delayMs":60000}
{"topic":"orders-dlq","attempt":3,"delayMs":0}
{"topic":"orders-dlq","attempt":1,"delayMs":0}
```

```js solution id=next-hop
function nextHop(headers, error, maxAttempts) {
  const permanent = ["DeserializationError", "ValidationError"];
  if (permanent.includes(error) || headers.attempt >= maxAttempts) return { topic: "orders-dlq", attempt: headers.attempt, delayMs: 0 };
  return { topic: `orders-retry-${headers.attempt}`, attempt: headers.attempt + 1, delayMs: 10000 * 6 ** (headers.attempt - 1) };
}
console.log(JSON.stringify(nextHop({ attempt: 1 }, "TimeoutException", 3)));
console.log(JSON.stringify(nextHop({ attempt: 2 }, "TimeoutException", 3)));
console.log(JSON.stringify(nextHop({ attempt: 3 }, "TimeoutException", 3)));
console.log(JSON.stringify(nextHop({ attempt: 1 }, "ValidationError", 3)));
```

## Interview check

**Q: What is a poison pill and how do you spot one?**
> A record that always fails processing, blocking its partition because offsets commit in order. Spot it as one partition with growing lag and a committed offset that never moves, plus repeated errors for the same offset in logs.

**Q: Why send deserialization errors straight to a DLQ?**
> They are permanent: the bytes will never deserialize differently. Retrying only burns time and blocks the partition.

**Q: What do retry topics cost you?**
> Per-key ordering (later records can overtake a retried one), more topics and consumers to operate, and delayed processing. Use a key-order guard or in-place retries when order matters.

**Q: What should a DLQ record contain?**
> The original key, value and headers, plus original topic, partition, offset, timestamp, exception class and message, attempt count, and the consumer/app version, so it can be diagnosed and replayed.

**Q: How do you avoid a DLQ becoming a black hole?**
> Alert on DLQ rate, give it an owning team, build a replay tool, and set retention long enough to fix and replay.
