---
title: Idempotent producer, retries and ordering
description: How producer IDs and sequence numbers let the broker drop duplicate retries and keep order with up to five in-flight requests.
minutes: 16
objectives:
  - Explain how retries cause duplicates and reordering without idempotence
  - Describe producer ID, epoch and per-partition sequence numbers
  - State the max.in.flight.requests.per.connection rules for ordering
---

## Explain it like I'm 10

If a send seems to fail, the producer retries. Without protection, a retry can create a duplicate, or two batches can arrive out of order. Idempotence fixes both: the broker recognises a resend and ignores the copy.

Think of numbering your homework pages 1, 2, 3 with your student number on top. If you hand in page 2 twice because you were unsure the teacher got it, the teacher sees "student 7, page 2, already have it" and drops the copy. If page 3 arrives before page 2, the teacher knows something is missing and waits.

Tiny example: producer id 501 sends batch sequence 4. The acknowledgment is lost, so it resends sequence 4. The broker already has 4 from producer 501, so it just says "ok" again: no duplicate.

Words to know:
- **Retry**: sending again after a failure or timeout.
- **Idempotent**: doing it twice has the same effect as once.
- **Producer ID (PID)**: an id the broker gives each producer session.
- **Sequence number**: a counter per partition on each batch.
- **In-flight requests**: batches sent but not yet acknowledged; up to 5 keep order with idempotence.
- **enable.idempotence**: the setting that turns this on (default true in newer clients).

## The two retry bugs

Without idempotence, a retry can:

1. **Duplicate**: the broker wrote the batch, but the ack was lost (timeout, connection drop). The producer resends; the broker writes it again.
2. **Reorder**: with several requests in flight, batch 1 fails and is retried while batch 2 succeeds. The log now has 2 before 1.

The old fix for (2) was `max.in.flight.requests.per.connection=1`, which killed throughput.

## How idempotence works

With `enable.idempotence=true` (default since 3.0, provided `acks=all`, `retries>0` and `max.in.flight<=5`):

* On init the producer gets a **producer ID (PID)** and **epoch** from the broker.
* Every batch carries `(PID, epoch, partition, baseSequence)`. Sequences start at 0 per partition and increase by the record count.
* The partition leader remembers the last **5 batches'** sequence ranges per PID (stored in the `.snapshot` producer-state files, so it survives restarts).
  * Sequence already seen: duplicate, return success without writing (`DUPLICATE_SEQUENCE` is treated as success by the client).
  * Sequence exactly the next one: append.
  * Sequence with a gap: reject with `OUT_OF_ORDER_SEQUENCE_NUMBER`; the client retries the earlier batch first.

Because the broker enforces sequence order, ordering holds with up to **5** in flight. That number is fixed by the 5-batch window the broker keeps.

Scope: idempotence is **per producer session and per partition**. A restarted producer without a `transactional.id` gets a new PID, so resending the same business event after a crash is not deduplicated. That needs transactions (module 06) or idempotent consumers.

## Simulating the broker side

```js run
// Broker-side dedupe for one partition. Each batch: {pid, seq, count, data}.
function makePartition() {
  const log = [], last = new Map();   // pid -> next expected sequence
  return {
    log,
    append(b) {
      const expected = last.get(b.pid) ?? 0;
      if (b.seq < expected) return `DUPLICATE (seq ${b.seq}) -> ack, not written`;
      if (b.seq > expected) return `OUT_OF_ORDER (got ${b.seq}, want ${expected}) -> reject`;
      log.push(...b.data); last.set(b.pid, b.seq + b.count);
      return `APPENDED seq ${b.seq}..${b.seq + b.count - 1}`;
    },
  };
}
const p = makePartition();
const b0 = { pid: 7, seq: 0, count: 2, data: ["a", "b"] };
const b1 = { pid: 7, seq: 2, count: 1, data: ["c"] };
const b2 = { pid: 7, seq: 3, count: 2, data: ["d", "e"] };
console.log(p.append(b0));
console.log(p.append(b2));      // b1 failed in flight, b2 arrives first
console.log(p.append(b1));      // client retries b1
console.log(p.append(b2));      // then retries b2
console.log(p.append(b1));      // a late duplicate of b1
console.log(`log: ${p.log.join("")}`);
```

## Ordering rules to quote

| Settings | Ordering on retry | Duplicates on retry |
|---|---|---|
| idempotence off, in-flight 1 | preserved | possible |
| idempotence off, in-flight > 1 | **can reorder** | possible |
| idempotence on, in-flight ≤ 5 | preserved | prevented (per session) |
| idempotence on, in-flight > 5 | config error (`ConfigException`) | n/a |

> Subtlety: if you leave `enable.idempotence` at its default and set a conflicting config (e.g. `acks=1`), the producer quietly runs **without** idempotence. If you set `enable.idempotence=true` explicitly with a conflicting config, construction fails with `ConfigException` (a bug, KAFKA-13598, meant 3.0.0 and 3.1.0 never applied the idempotence default; it is fixed in 3.0.1, 3.1.1 and 3.2.0). Kafka 4.0 tightened this: with idempotence on, `max.in.flight.requests.per.connection` > 5 is now a `ConfigException` instead of a silent fallback to non-idempotent. Set it explicitly in critical producers so misconfiguration fails fast.

## Exercise: dedupe a retry storm

Implement `apply(batches)` for a partition with **two producers**. Return `{ log, results }` where `results` is one of `"ok"`, `"dup"`, `"gap"` per batch, using the rules above (track next expected sequence per PID).

```js exercise id=seq-dedupe
function apply(batches) {
  const log = [], results = [];
  // TODO
  return { log: log.join(""), results: results.join(",") };
}
console.log(apply([
  { pid: 1, seq: 0, data: ["a"] },
  { pid: 2, seq: 0, data: ["X"] },
  { pid: 1, seq: 1, data: ["b"] },
  { pid: 1, seq: 1, data: ["b"] },
  { pid: 2, seq: 2, data: ["Z"] },
  { pid: 2, seq: 1, data: ["Y"] },
  { pid: 2, seq: 2, data: ["Z"] },
  { pid: 1, seq: 0, data: ["a"] },
]));
```

```text expect id=seq-dedupe
{
  "log": "aXbYZ",
  "results": "ok,ok,ok,dup,gap,ok,ok,dup"
}
```

```js solution id=seq-dedupe
function apply(batches) {
  const log = [], results = [], next = new Map();
  for (const b of batches) {
    const want = next.get(b.pid) ?? 0;
    if (b.seq < want) results.push("dup");
    else if (b.seq > want) results.push("gap");
    else { log.push(...b.data); next.set(b.pid, b.seq + b.data.length); results.push("ok"); }
  }
  return { log: log.join(""), results: results.join(",") };
}
console.log(apply([
  { pid: 1, seq: 0, data: ["a"] },
  { pid: 2, seq: 0, data: ["X"] },
  { pid: 1, seq: 1, data: ["b"] },
  { pid: 1, seq: 1, data: ["b"] },
  { pid: 2, seq: 2, data: ["Z"] },
  { pid: 2, seq: 1, data: ["Y"] },
  { pid: 2, seq: 2, data: ["Z"] },
  { pid: 1, seq: 0, data: ["a"] },
]));
```

Simplification: the real broker only remembers the last 5 batches per PID, so a duplicate older than that window gets `OUT_OF_ORDER`/`DUPLICATE` handling differently; the client never has more than 5 in flight, so it never produces such a duplicate.

## Interview check

**Q: How does the idempotent producer prevent duplicates?**
> Each batch carries a producer ID, epoch and per-partition sequence number. The leader tracks the last sequences per PID and acks-but-skips any batch it has already written.

**Q: Why is max.in.flight limited to 5 with idempotence?**
> The broker caches metadata for the last 5 batches per producer per partition to detect duplicates and gaps. More in flight could not be validated, so the client rejects >5.

**Q: Does idempotence give exactly-once end to end?**
> No. It removes duplicates caused by producer retries within one producer session on one partition. A producer restart, an app-level resend, or consumer reprocessing still duplicates. Transactions plus `read_committed`, or idempotent consumers, cover more.

**Q: Can retries reorder messages?**
> Yes if idempotence is off and more than one request is in flight. With idempotence on (in-flight ≤ 5) the broker rejects out-of-sequence batches, so order is preserved.

**Q: What are the defaults since Kafka 3.0?**
> `enable.idempotence=true`, `acks=all`, `retries=Integer.MAX_VALUE`, `max.in.flight.requests.per.connection=5`, bounded by `delivery.timeout.ms=120000`.
