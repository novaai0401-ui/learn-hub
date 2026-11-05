---
title: Scenario and debugging drills
description: Production scenarios an interviewer walks you through, with the questions to ask, the evidence to collect, and the fix, plus a runnable incident replay.
minutes: 20
objectives:
  - Structure a debugging answer around evidence, hypothesis and fix
  - Work through lag, duplicate, loss, ordering and rebalance scenarios
  - Replay an incident timeline and identify the root cause
---

## Explain it like I'm 10

This lesson walks through real production problems the way an interviewer would: duplicates, lost messages, growing lag, out-of-order events, endless rebalances and stuck readers. For each you learn what to ask, what evidence to gather, and the fix.

Think of being a doctor. A patient says "my stomach hurts". You do not guess straight away; you ask questions, look at test results, and then decide. In Kafka, the "tests" are configs, metrics and logs.

Tiny example: "We see duplicate orders." Questions: is the producer idempotent? Does the consumer commit after processing? Did a rebalance happen? Evidence: logs show a rebalance at 10:02, and the consumer commits after processing. Diagnosis: at-least-once replay after the rebalance. Fix: make the order insert idempotent using the order id.

Words to know:
- **Scenario**: a described production problem.
- **Evidence**: configs, metrics, logs that confirm a cause.
- **Duplicate / loss**: a record processed twice / never processed.
- **Out of order**: records for one key processed in the wrong sequence.
- **Stuck read_committed consumer**: blocked by an open transaction that never finished.
- **Incident replay**: re-running a failure timeline to understand it.

## How to answer

1. Clarify the symptom and scope (one partition? one group? since when? after a deploy?).
2. Name the evidence you would collect (metrics, `kafka-consumer-groups --describe`, logs, configs).
3. Give ranked hypotheses and how each piece of evidence confirms or eliminates them.
4. Fix now, then prevent (config, alert, design change).

## Scenario 1: "We see duplicate orders downstream"

* Evidence: are duplicates the same event ID (redelivery) or different IDs with the same content (producer resend)?
* Same ID: consumer at-least-once replay after rebalance or crash. Look for `CommitFailedException`, `max.poll.interval.ms` evictions, deploys. Fix: idempotent consumer (dedupe table / upsert), commit on revoke, cooperative + static membership.
* Different IDs: app-level retry in the producer service (e.g. HTTP request retried, each publishing). Fix: idempotency key from the request, outbox.
* Not the cause with defaults since 3.0: producer network retries (idempotence dedupes them).

## Scenario 2: "We lost messages during a broker outage"

* Producer config: `acks`? If `1`, a leader crash loses acked writes. `min.insync.replicas`? If 1, `acks=all` degraded to one copy.
* Was unclean leader election enabled or triggered?
* Did the producer callback log `TimeoutException` and the app ignore it? (Most common "loss".)
* Consumer side: auto-commit with async processing (at-most-once), or `auto.offset.reset=latest` on a new group skipping data.
* Fix: RF 3, min ISR 2, acks=all, handle send failures, unclean election off, review commit placement.

## Scenario 3: "One partition's lag keeps growing"

* Committed offset moving slowly: hot key, skew. Check per-partition incoming rate.
* Committed offset not moving: poison pill or stuck handler. Check logs for repeated failure at one offset. Fix: DLQ for permanent errors, timeouts on downstream calls.

## Scenario 4: "Events for the same customer are processed out of order"

* Producer: is the key the customer ID? Were partitions added recently? Is idempotence off with in-flight > 1?
* Consumer: parallel processing within a partition (thread pool per record)? Retry topics letting later events overtake?
* Fix: key by customer, key-aware parallelism (parallel by key, sequential per key), key-order guard for retries.

## Scenario 5: "Consumers keep rebalancing every few minutes"

* Logs: `consumer poll timeout has expired` → processing exceeded `max.poll.interval.ms`. Pods restarting → OOM / liveness probe killing a busy consumer. HPA flapping.
* Fix: smaller `max.poll.records`, timeouts on downstream calls, static membership, cooperative or `group.protocol=consumer`, liveness probes not tied to processing speed.

## Scenario 6: "read_committed consumers are stuck, read_uncommitted ones are fine"

* A transaction is open or hanging, holding the LSO. `kafka-transactions.sh --bootstrap-server ... find-hanging --broker-id N`, then `abort` if needed. Producer crashed without `transaction.timeout.ms` expiring yet, or a pre-KIP-890 hanging-transaction bug.

## Incident replay

```js run
// Timeline of a consumer group incident; find the first cause and the consequences.
const timeline = [
  { t: "10:00", ev: "deploy billing v2.3 (adds synchronous fraud API call per record)" },
  { t: "10:04", ev: "fraud API p99 = 900ms; max.poll.records=500" },
  { t: "10:12", ev: "member billing-2 left group: poll timeout expired (max.poll.interval.ms=300000)" },
  { t: "10:12", ev: "rebalance; billing-2 rejoins" },
  { t: "10:13", ev: "CommitFailedException on billing-2" },
  { t: "10:20", ev: "member billing-1 left group: poll timeout expired" },
  { t: "10:25", ev: "duplicate charges reported" },
];
const pollBudgetMs = 500 * 900;   // worst case for one poll's batch
console.log(`worst-case batch time ${pollBudgetMs} ms vs max.poll.interval.ms 300000 -> ${pollBudgetMs > 300000 ? "EXCEEDED" : "ok"}`);
const firstCause = timeline.find(e => /deploy/.test(e.ev));
const symptoms = timeline.filter(e => /left group|CommitFailed|duplicate/.test(e.ev)).map(e => e.t);
console.log(`root cause at ${firstCause.t}: ${firstCause.ev}`);
console.log(`symptoms at ${symptoms.join(", ")}`);
console.log("fix: max.poll.records=50, timeout on fraud call, idempotent charge by event id");
```

## Exercise: max.poll.records budget

Write `maxSafePollRecords(p99Ms, maxPollIntervalMs, safety)` returning the largest integer `n` such that `n * p99Ms <= maxPollIntervalMs * safety`. Print it for the incident numbers with safety 0.5, and for 40 ms p99.

```js exercise id=poll-budget
function maxSafePollRecords(p99Ms, maxPollIntervalMs, safety) {
  // TODO
  return 500;
}
console.log(maxSafePollRecords(900, 300000, 0.5));
console.log(maxSafePollRecords(40, 300000, 0.5));
```

```text expect id=poll-budget
166
3750
```

```js solution id=poll-budget
function maxSafePollRecords(p99Ms, maxPollIntervalMs, safety) {
  return Math.floor((maxPollIntervalMs * safety) / p99Ms);
}
console.log(maxSafePollRecords(900, 300000, 0.5));
console.log(maxSafePollRecords(40, 300000, 0.5));
```

## Interview check

**Q: A team says "Kafka lost our messages." Where do you start?**
> Producer config and error handling first (acks, min ISR, ignored callbacks or timeouts), then broker events (unclean election, offline partitions), then consumer commit semantics and `auto.offset.reset`. True broker-side loss with RF 3, min ISR 2, acks=all is rare.

**Q: Duplicates after every deploy. Why?**
> Consumers are stopped or rebalanced after processing but before committing; at-least-once replays the uncommitted tail. Commit on revoke and shutdown, use static membership/cooperative rebalancing, and make processing idempotent.

**Q: One partition lags, others are fine. Hypotheses?**
> Hot key skew, a poison pill being retried, or a slow dependency for that key range. Check per-partition input rate and whether the committed offset moves.

**Q: Consumers are healthy but see nothing new on a transactional topic. Why?**
> `read_committed` and a hanging or long-open transaction holding back the LSO. Find and abort it with `kafka-transactions.sh`, and check producer `transaction.timeout.ms`.

**Q: After adding partitions, a Streams join returns nothing for some keys. Why?**
> Inputs are no longer co-partitioned (different partition counts or key mapping), so matching keys are in different tasks. Repartition both sides consistently or recreate topics with equal counts.
