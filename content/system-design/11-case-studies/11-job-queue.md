---
title: "Case study: distributed job queue (SQS/Sidekiq-style)"
description: A background job queue end to end - enqueue API, visibility timeouts and acks, retries with backoff, dead-letter queues, delayed and priority jobs, FIFO groups, idempotency and worker sizing.
minutes: 19
objectives:
  - Design a job queue with at-least-once delivery using visibility timeouts and explicit acks
  - Add retries with backoff, dead-letter queues, delayed jobs, priorities and per-key ordering
  - Size the worker fleet with Little's law and choose a storage engine for the queue
---

## Explain it like I'm 10

A job queue lets one part of an app say "please do this later" (send an email, resize a picture) and lets a team of workers do those jobs in the background, reliably, even when workers crash.

Think of a bakery order spike. Orders go on a rail. A baker takes an order slip, and the slip is hidden for 10 minutes while they work. If they finish, they throw the slip away (ack). If they faint, the slip reappears on the rail after 10 minutes for someone else. If an order keeps failing (no flour for that cake), after a few tries it goes into a "problem orders" box for the manager.

Tiny example: emails arrive at 100 per second and each takes 0.2 seconds. On average 100 x 0.2 = 20 are being worked on at once, so you need at least 20 worker slots, plus spare.

Words to know:
- **Job**: a unit of background work with a payload.
- **Enqueue**: adding a job to the queue.
- **Visibility timeout**: how long a received job stays hidden before it can be redelivered.
- **Ack / nack**: telling the queue a job succeeded / failed.
- **Dead-letter queue (DLQ)**: where jobs go after too many failed attempts.
- **At-least-once**: a job is never lost but may run more than once.
- **Little's law**: jobs in progress = arrival rate times average duration.
- **Delayed job**: a job that only becomes runnable at a later time.

## 1. Requirements

**Functional.** Producers enqueue jobs (`sendEmail`, `resizeImage`, `generateInvoice`) with a payload, optional delay, priority and dedupe key. Workers pull jobs, run them and ack. Failed jobs retry with backoff, then go to a dead-letter queue (DLQ) that operators can inspect and redrive.

**Non-functional.**

- 50k enqueues/s peak, jobs from 10 ms to 15 min long.
- **At-least-once**: an accepted job is never lost, even if a worker or broker node dies.
- Enqueue p99 < 20 ms; a job starts within 1 s of becoming due when workers are available.
- Isolation: a flood of low-priority jobs or one tenant must not starve others.

This differs from the scheduler case study: there, the hard part is *when* (cron); here it is reliable hand-off and failure handling for work that is due now.

## 2. Estimates

```text
50k jobs/s x 1 KB payload            -> 50 MB/s in, replicated x3 -> 150 MB/s of disk writes
backlog: a 10-minute worker outage   -> 30M jobs x 1 KB = 30 GB queued (must fit on the brokers)
workers (Little's law): L = lambda x W
   200 jobs/s of resizeImage at 0.5 s each -> 100 jobs in flight on average
```

## 3. API

```text
POST /v1/queues/{q}/jobs {type, payload, delaySec?, priority?, dedupeKey?, groupKey?}  -> 202 {jobId}
worker:  receive(q, max=10, visibilityTimeout=30s) -> [{jobId, receiptHandle, payload, receiveCount}]
         ack(receiptHandle)                 (delete; done)
         extend(receiptHandle, seconds)     (heartbeat for long jobs)
         nack(receiptHandle, delaySec)      (retry later)
admin:   GET /queues/{q}/stats   POST /queues/{q}-dlq:redrive
```

The `receiptHandle` identifies *this delivery*, not the job: an ack from a delivery whose timeout already expired must not delete the job that a second worker is now running (the same fencing idea as leases).

## 4. Data model

```text
job:   {jobId, queue, type, payload, priority, groupKey, dedupeKey,
        visibleAt, receiveCount, maxReceives, createdAt, lastError}
index: per queue and priority, ordered by visibleAt   (ready jobs have visibleAt <= now)
dedupe: dedupeKey -> jobId with TTL (e.g. 5 minutes, like SQS FIFO deduplication)
```

## 5. High-level design

```text
producers -> enqueue API (validate, dedupe, size limit) -> broker partitions (replicated log or table)
                                                              |  ready index by visibleAt
workers (pull, long-poll) <---- receive: pick visible jobs, set visibleAt = now + timeout, receiveCount++
   run job (idempotent) -> ack | nack | crash (timeout expires -> job becomes visible again)
   receiveCount > maxReceives -> move to DLQ + alert
metrics: depth, age of oldest job, in-flight, DLQ rate  -> autoscale workers on depth/age
```

## 6. Deep dive: visibility timeout and acks

A received job is not removed, it becomes **invisible** for the visibility timeout. If the worker acks in time, the job is deleted. If the worker crashes, the timeout lapses and the job is delivered again. That is the whole at-least-once mechanism (SQS, Google Pub/Sub ack deadlines, Redis `LMOVE` into a processing list plus a reaper, RabbitMQ unacked messages returned when the channel closes).

- Set the timeout above the job's p99 duration; long jobs **extend** (heartbeat) rather than using a huge timeout, so crashes are still detected quickly.
- Because a job can run twice (slow worker past its timeout, ack lost on the network), **handlers must be idempotent**: dedupe by `jobId` in the side-effect store, or make the effect naturally idempotent.

## 7. Deep dive: retries, DLQ, delays, priorities, ordering

- **Retries**: `nack` with exponential backoff plus jitter sets `visibleAt` in the future. Distinguish retriable errors (timeouts, 503) from permanent ones (validation): permanent errors go straight to the DLQ.
- **DLQ**: after `maxReceives` deliveries the job moves to a dead-letter queue with its last error; alert on DLQ growth; provide redrive after a fix. Without a DLQ, a poison job loops forever.
- **Delayed jobs**: same mechanism, `visibleAt = now + delay`. In Redis, a sorted set scored by due time (`ZADD delayed <ts> job`, a mover pulls `ZRANGEBYSCORE ... -inf now`).
- **Priorities and fairness**: separate queues per priority with weighted polling (e.g. 6:3:1), so low priority still progresses; per-tenant queues or weighted fair queuing to stop one tenant starving others.
- **Ordering**: a plain queue with parallel workers gives no order. When order matters per entity, use FIFO groups (SQS FIFO `MessageGroupId`): only one in-flight job per group, so jobs for `order:42` run in sequence while different groups run in parallel. A partitioned log with the entity as key gives the same (see [Kafka partitions and ordering](/learn/kafka/04-producers/01-partitioners)).

```js run
// Delayed jobs with a sorted set (Redis ZSET pattern) and retry backoff with full jitter (seeded).
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const r = rng(5);
const delayed = [];                                  // [dueAt, job] kept sorted
const zadd = (due, job) => { delayed.push([due, job]); delayed.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])); };
const popDue = now => { const out = []; while (delayed.length && delayed[0][0] <= now) out.push(delayed.shift()[1]); return out; };
zadd(10, "reminder-email"); zadd(3, "webhook-retry"); zadd(60, "trial-expiry");
console.log("due at t=5:", popDue(5), "| due at t=20:", popDue(20), "| still waiting:", delayed.map(d => d[1]));
const base = 1, cap = 300;
const backoff = attempt => Math.floor(r() * Math.min(cap, base * 2 ** attempt));
console.log("retry delays (s):", [1, 2, 3, 4, 5, 6, 7, 8, 9].map(backoff).join(", "));
```

## 8. Choosing the queue's storage

| Engine | Strengths | Watch out for |
|---|---|---|
| Managed queue (SQS, Pub/Sub) | no ops, visibility timeout, DLQ, delays built in | per-message cost, size limits (SQS 256 KB), FIFO throughput limits |
| RabbitMQ | rich routing, priorities, per-message acks, delays via plugin | memory pressure with huge backlogs (use quorum queues / streams) |
| Redis (lists/streams, Sidekiq/BullMQ) | very fast, simple, delayed jobs via ZSET | durability depends on AOF/replication; memory-bound backlog |
| Postgres `SKIP LOCKED` (e.g. good_job, pg-boss) | transactional enqueue with your data, no new system | write and vacuum load beyond a few thousand jobs/s |
| Kafka | huge throughput, replay | no per-message ack or delay; retries need retry topics ([Kafka DLQ and retry topics](/learn/kafka/09-operations/03-poison-pills-dlq-retry-topics)) |

Transactional enqueue matters: if the job must exist exactly when the business row commits ("send the receipt for this order"), enqueue in the same database transaction (Postgres queue) or use the outbox pattern (module 07).

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Visibility timeout + ack | at-least-once with no coordinator | duplicates when jobs outlive the timeout; handlers must be idempotent |
| Short timeout + heartbeats | fast crash detection | heartbeat traffic, extend logic in workers |
| FIFO groups | per-key order | a slow job blocks its group; lower parallelism |
| Separate queues per priority/tenant | isolation | more queues to monitor and autoscale |
| Autoscale on age of oldest job | reacts to user impact | needs a ceiling to protect downstream dependencies |

## Exercise: visibility timeout and dead-letter queue

Implement `receive(now)` and `ack(id)`. `receive` returns the first job in queue order whose `visibleAt <= now`: it increments `receiveCount`, and if the count now exceeds `maxReceives` (3) the job is moved to the DLQ instead and the search continues; otherwise it sets `visibleAt = now + 30` and returns the job id with its count, like `m1#2`. Return `empty` if nothing is visible. `ack` deletes the job.

```js exercise id=sd-jobq-visibility
const maxReceives = 3, VT = 30;
const queue = [{ id: "m1", visibleAt: 0, receiveCount: 0 }, { id: "m2", visibleAt: 0, receiveCount: 0 }];
const dlq = [];
function receive(now) {
  // TODO
  return "empty";
}
function ack(id) {
  // TODO
}
console.log("t=0 ", receive(0));
console.log("t=1 ", receive(1));
ack("m2");
console.log("t=20", receive(20));
console.log("t=31", receive(31));
console.log("t=62", receive(62));
console.log("t=93", receive(93));
console.log("dlq", dlq.map(j => j.id), "queue", queue.length);
```

```text expect id=sd-jobq-visibility
t=0  m1#1
t=1  m2#1
t=20 empty
t=31 m1#2
t=62 m1#3
t=93 empty
dlq [
  "m1"
] queue 0
```

```js solution id=sd-jobq-visibility
const maxReceives = 3, VT = 30;
const queue = [{ id: "m1", visibleAt: 0, receiveCount: 0 }, { id: "m2", visibleAt: 0, receiveCount: 0 }];
const dlq = [];
function receive(now) {
  for (let i = 0; i < queue.length; i++) {
    const job = queue[i];
    if (job.visibleAt > now) continue;
    job.receiveCount++;
    if (job.receiveCount > maxReceives) { dlq.push(job); queue.splice(i, 1); i--; continue; }
    job.visibleAt = now + VT;
    return `${job.id}#${job.receiveCount}`;
  }
  return "empty";
}
function ack(id) {
  const i = queue.findIndex(j => j.id === id);
  if (i >= 0) queue.splice(i, 1);
}
console.log("t=0 ", receive(0));
console.log("t=1 ", receive(1));
ack("m2");
console.log("t=20", receive(20));
console.log("t=31", receive(31));
console.log("t=62", receive(62));
console.log("t=93", receive(93));
console.log("dlq", dlq.map(j => j.id), "queue", queue.length);
```

## Exercise: size the worker fleet

Use Little's law (`in-flight = arrival rate × average duration`). For each job type print the average in-flight jobs, the worker slots needed at a 80% target utilisation (rounded up), and pods needed when each pod runs 10 concurrent jobs (rounded up). Then print the total pods.

```js exercise id=sd-jobq-sizing
const types = [
  { type: "resizeImage", ratePerSec: 200, avgSec: 0.5 },
  { type: "sendEmail", ratePerSec: 1000, avgSec: 0.08 },
  { type: "invoicePdf", ratePerSec: 5, avgSec: 12 },
];
const utilisation = 0.8, perPod = 10;
let totalPods = 0;
for (const t of types) {
  // TODO
  console.log(t.type, "inflight ?", "slots ?", "pods ?");
}
console.log("total pods", totalPods);
```

```text expect id=sd-jobq-sizing
resizeImage inflight 100 slots 125 pods 13
sendEmail inflight 80 slots 100 pods 10
invoicePdf inflight 60 slots 75 pods 8
total pods 31
```

```js solution id=sd-jobq-sizing
const types = [
  { type: "resizeImage", ratePerSec: 200, avgSec: 0.5 },
  { type: "sendEmail", ratePerSec: 1000, avgSec: 0.08 },
  { type: "invoicePdf", ratePerSec: 5, avgSec: 12 },
];
const utilisation = 0.8, perPod = 10;
let totalPods = 0;
for (const t of types) {
  const inflight = Math.round(t.ratePerSec * t.avgSec);
  const slots = Math.ceil(inflight / utilisation);
  const pods = Math.ceil(slots / perPod);
  totalPods += pods;
  console.log(t.type, "inflight", inflight, "slots", slots, "pods", pods);
}
console.log("total pods", totalPods);
```

> `Math.round` on in-flight guards against floating-point dust (1000 × 0.08 is 80.00000000000001 in IEEE 754, which `Math.ceil` would turn into 101 slots).

## Interview check

**Q: How does a job queue achieve at-least-once without losing jobs?**
> Persist (and replicate) the job before acknowledging the enqueue, deliver it with a visibility timeout instead of deleting it, and delete only on an explicit ack. A crash or lost ack lets the timeout lapse and the job is redelivered.

**Q: A job takes 20 minutes but the visibility timeout is 5. What happens and what is the fix?**
> It becomes visible again after 5 minutes and a second worker starts it: duplicates and wasted work. Have long jobs heartbeat (`extend` / change visibility) while running, keep the base timeout short for crash detection, and keep the handler idempotent anyway.

**Q: What is a poison message and how do you contain it?**
> A job that always fails (bad payload, bug). Count receives; after `maxReceives` move it to a DLQ with the error, alert, and allow redrive after the fix. Classify permanent errors so they skip retries.

**Q: How do you keep per-customer ordering with many workers?**
> FIFO groups or partitioning by customer id so only one job per group is in flight; other groups still run in parallel. The trade-off is that one slow job blocks its group.

**Q: Postgres table, Redis, SQS or Kafka for background jobs?**
> Postgres `SKIP LOCKED` when you want transactional enqueue with business data at modest rates; Redis for speed with simple semantics; SQS/RabbitMQ for managed per-message acks, delays and DLQs; Kafka when the same events feed many consumers or need replay, with retry topics for failures.
