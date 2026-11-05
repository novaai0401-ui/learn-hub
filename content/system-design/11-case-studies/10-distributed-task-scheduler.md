---
title: "Case study: distributed task scheduler (cron at scale)"
description: A scheduler for millions of recurring and one-off jobs - separating scheduling from execution, claiming work with leases and fencing tokens, top-of-the-minute bursts, misfire policies and run history.
minutes: 20
objectives:
  - Separate the scheduling plane (when) from the execution plane (who runs it)
  - Claim due jobs with leases, heartbeats and fencing tokens so a paused worker cannot corrupt state
  - Handle bursty schedules, missed runs and retries with at-least-once semantics and idempotent jobs
---

## Explain it like I'm 10

A distributed task scheduler is "cron at scale": it starts millions of jobs at the right times, like "every hour" or "at 9 am Tuesday", using many machines, without skipping runs or running the same job twice at once.

Think of a school bell system with a hall monitor. The monitor (dispatcher) watches the clock and, when a bell is due, puts a task card in a tray. Helpers (workers) take a card and sign it out for 30 seconds, waving every few seconds to say "still working". If a helper disappears, the sign-out runs out and someone else takes the card. Each new sign-out gets a higher number, so a helper who wakes up late with an old number is ignored.

Tiny example: thousands of jobs want to run at exactly 10:00:00. Jobs that do not care about the exact second get spread over 10:00:00 to 10:00:30 so the machines are not swamped.

Words to know:
- **Cron expression**: a short text rule for repeating times, like "every hour".
- **Dispatcher**: the part that decides a run is due and queues it.
- **Worker**: the part that actually executes jobs.
- **Lease**: a time-limited claim on a job that must be renewed.
- **Fencing token**: a rising number that blocks a worker with an outdated claim.
- **Misfire policy**: what to do about runs missed while the scheduler was down.
- **Idempotent job**: a job that is safe to run more than once.
- **Jitter**: a small random delay to spread work out.

## 1. Requirements

**Functional.** Register jobs with a cron expression or a one-off time, a payload (which handler, arguments), a timeout, a retry policy. Pause, resume, delete, trigger now. See run history and logs per job.

**Non-functional.**

- 100M registered schedules; peaks of 10k+ job starts per second at the top of each minute and hour (humans love `0 * * * *`).
- A job should start within 2 s of its scheduled time (p99).
- **At-least-once** execution; never silently skip a run; a run should not execute concurrently with itself unless allowed.
- Survive loss of any scheduler or worker node.
- One year of run history.

## 2. Estimates

```text
if all 100M schedules were hourly      -> 100M / 3,600 s ~ 27.8k runs/s (upper bound)
realistic mix: 10% hourly, 90% daily   -> 10M/3,600 + 90M/86,400 ~ 2.8k + 1.0k ~ 3.8k runs/s
burst: 30% of hourly jobs at minute 0    -> 3M starts within the first few seconds of each hour
history: 3.8k runs/s x 86,400 x 365 x 500 B ~ 60 TB/year -> time-partitioned store, cold tier after 30 days
```

The burst, not the average, sizes the system. Shaping the burst (jitter, spreading) is part of the design, not an afterthought.

## 3. API

```text
POST   /v1/jobs {name, schedule: "0 * * * *" | runAt, tz, handler, args, timeoutSec, retry:{max, backoff}, concurrency: "forbid"|"allow"}
         Idempotency-Key -> 201 {jobId, nextRunAt}
POST   /v1/jobs/{id}:trigger           POST /v1/jobs/{id}:pause      DELETE /v1/jobs/{id}
GET    /v1/jobs/{id}/runs?cursor=...   -> [{runId, scheduledAt, startedAt, status, attempt, worker}]
worker protocol (internal): claim(batch) -> leases[]; heartbeat(runId, fence); complete(runId, fence, result)
```

## 4. Data model

```sql
CREATE TABLE jobs (
  job_id      text PRIMARY KEY,
  schedule    text, tz text, handler text, args jsonb,
  next_run_at timestamptz NOT NULL,     -- the only column the dispatcher scans
  shard       int  NOT NULL,            -- hash(job_id) % 1024
  paused      bool NOT NULL DEFAULT false
);
CREATE INDEX jobs_due ON jobs (shard, next_run_at) WHERE NOT paused;

CREATE TABLE runs (
  run_id       text PRIMARY KEY,        -- deterministic: job_id + scheduled_at  -> natural dedupe
  job_id       text, scheduled_at timestamptz,
  status       text,                    -- QUEUED | RUNNING | SUCCEEDED | FAILED | DEAD
  attempt      int, lease_owner text, lease_until timestamptz,
  fence        bigint NOT NULL DEFAULT 0
);
```

`run_id = job_id + scheduled_at` makes "create the run for 10:00" idempotent: two dispatchers racing to enqueue the same run collide on the primary key instead of producing two runs.

## 5. High-level design

```text
API -> jobs DB (source of truth, sharded by job_id)
                 |
     dispatchers (one owner per shard range via leases in etcd / ZooKeeper / DB)
        every second: SELECT due jobs WHERE shard IN mine AND next_run_at <= now + 5s
        -> INSERT run (job_id, scheduled_at)  ON CONFLICT DO NOTHING
        -> push run to a work queue (partitioned by handler / tenant)
        -> UPDATE jobs SET next_run_at = next cron fire
                 |
     work queue (Kafka / SQS / Redis streams / the runs table itself)
                 |
     workers: claim with a lease + fence -> execute with timeout -> heartbeat -> complete(fence)
     reaper: runs RUNNING with lease_until < now -> back to QUEUED (attempt+1) or DEAD after max
```

Scheduling (deciding that a run is due) and execution (running it) are separate planes. Dispatchers are cheap and few; workers scale with the workload; a slow job never delays the clock.

## 6. Deep dive: leases and fencing tokens

A worker **leases** a run for, say, 30 s and renews with heartbeats while it executes. If it dies, the lease expires and the reaper (or the next claimer) hands the run to someone else. The danger: the first worker was only **paused** (GC, VM migration), wakes up and reports completion or writes results after the run was re-leased. Each lease grant therefore increments a **fence** number; every heartbeat, completion and downstream write carries it; the store rejects any fence lower than the current one.

```sql
-- claim (atomic): only if not leased or lease expired
UPDATE runs SET lease_owner = :w, lease_until = now() + interval '30 s', fence = fence + 1, status = 'RUNNING'
 WHERE run_id = :r AND (status = 'QUEUED' OR (status = 'RUNNING' AND lease_until < now()))
RETURNING fence;
-- complete: only the current lease holder
UPDATE runs SET status = 'SUCCEEDED' WHERE run_id = :r AND fence = :fence;
```

Batch claiming from a SQL queue uses `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 100` so many workers take disjoint rows without blocking each other.

```js run
// Many workers claiming from one due-list with SKIP LOCKED semantics: each row goes to exactly one worker.
const due = Array.from({ length: 10 }, (_, i) => ({ id: "run" + i, lockedBy: null }));
function claimBatch(worker, n) {
  const mine = [];
  for (const row of due) {                       // rows already locked by others are skipped, not waited on
    if (mine.length === n) break;
    if (row.lockedBy === null) { row.lockedBy = worker; mine.push(row.id); }
  }
  return mine;
}
const claims = { w1: claimBatch("w1", 4), w2: claimBatch("w2", 4), w3: claimBatch("w3", 4) };
console.log(claims);
const all = Object.values(claims).flat();
console.log("claimed", all.length, "unique", new Set(all).size);
```

## 7. Deep dive: the top-of-the-minute burst

- **Pre-fetch**: dispatchers look ahead (`next_run_at <= now + 5 s`) and stage runs in a timing wheel in memory, so the burst is spread over the 5 s before the minute and released on time.
- **Jitter where allowed**: many jobs do not care about the exact second; a `jitterSec` option spreads them (the same idea as jittered TTLs).
- **Shard the scan**: 1024 logical shards over N dispatcher nodes; ownership by lease, so a dispatcher crash hands its shards to another within the lease time.
- **Back-pressure**: if workers fall behind, queue depth and "start delay" (startedAt - scheduledAt) are the SLIs; scale workers on queue depth, not CPU.

## 8. Deep dive: missed runs, retries, concurrency

- **Misfire policy** (Quartz terminology): if the scheduler was down across several fire times, either **fire once now** and continue, or **catch up** every missed run. Billing jobs catch up; cache warmers fire once.
- **Retries**: exponential backoff with jitter, a max attempt count, then DEAD (a dead-letter state) with an alert. Retries reuse the same `run_id` and a new fence.
- **Concurrency policy**: `forbid` skips (or queues) a run if the previous run of the same job is still RUNNING (Kubernetes CronJob has the same `concurrencyPolicy: Forbid | Allow | Replace`).
- **Idempotency**: at-least-once means a run can execute twice (lease expiry while the first attempt was still working). Jobs must be idempotent or use the fence when writing their side effects.
- **Time zones and DST**: store the zone, compute fire times in it; a `0 2 * * *` job in a DST zone fires zero or two times a year unless you define the rule.

## 9. Bottlenecks and trade-offs

| Decision | Gain | Cost |
|---|---|---|
| Separate dispatch and execution | clock never blocked by slow jobs | two systems, a queue between them |
| Leases + fencing | safe failover of workers and dispatchers | lease length trades failover speed against false expiry |
| `run_id = job + scheduled time` | dedupe for free | backfills must use the same scheme |
| DB as the queue (`SKIP LOCKED`) | one system, transactional | write load on the DB at very high rates; move to a log/queue beyond ~10k/s |
| Look-ahead timing wheel | absorbs bursts | runs staged in memory are lost on crash, so they are re-derived from `next_run_at` |

## Exercise: a scheduler with leases

Implement `claim(worker, now)`, `renew(worker, fence, now)` and `complete(worker, fence, now)` for one hourly job (`interval = 3600`) whose next run is due at t=0. A claim succeeds if the run is due (`now >= dueAt`) and not leased (or the lease expired, `leaseUntil <= now`); it increments `fence`, sets `leaseUntil = now + 30` and returns `claimed fence=<n>`; otherwise `not due` or `leased`. `renew` with the current fence extends to `now + 30` (`renewed`), else `rejected`. `complete` with the current fence returns `completed next=<dueAt>` and moves `dueAt` forward by the interval and clears the lease; a stale fence returns `rejected stale fence`.

```js exercise id=sd-sched-lease
const run = { dueAt: 0, owner: null, leaseUntil: 0, fence: 0 };
const interval = 3600, LEASE = 30;
function claim(worker, now) {
  // TODO
  return "leased";
}
function renew(worker, fence, now) {
  // TODO
  return "rejected";
}
function complete(worker, fence, now) {
  // TODO
  return "rejected stale fence";
}
console.log("t=0   w1 claim   ", claim("w1", 0));
console.log("t=5   w2 claim   ", claim("w2", 5));
console.log("t=40  w2 claim   ", claim("w2", 40));       // w1 paused past its lease
console.log("t=45  w1 complete", complete("w1", 1, 45));
console.log("t=50  w2 renew   ", renew("w2", 2, 50));
console.log("t=60  w2 complete", complete("w2", 2, 60));
console.log("t=100 w1 claim   ", claim("w1", 100));
```

```text expect id=sd-sched-lease
t=0   w1 claim    claimed fence=1
t=5   w2 claim    leased
t=40  w2 claim    claimed fence=2
t=45  w1 complete rejected stale fence
t=50  w2 renew    renewed
t=60  w2 complete completed next=3600
t=100 w1 claim    not due
```

```js solution id=sd-sched-lease
const run = { dueAt: 0, owner: null, leaseUntil: 0, fence: 0 };
const interval = 3600, LEASE = 30;
function claim(worker, now) {
  if (now < run.dueAt) return "not due";
  if (run.owner !== null && run.leaseUntil > now) return "leased";
  run.owner = worker; run.leaseUntil = now + LEASE; run.fence++;
  return "claimed fence=" + run.fence;
}
function renew(worker, fence, now) {
  if (fence !== run.fence || run.owner !== worker) return "rejected";
  run.leaseUntil = now + LEASE;
  return "renewed";
}
function complete(worker, fence, now) {
  if (fence !== run.fence || run.owner !== worker) return "rejected stale fence";
  run.dueAt += interval; run.owner = null; run.leaseUntil = 0;
  return "completed next=" + run.dueAt;
}
console.log("t=0   w1 claim   ", claim("w1", 0));
console.log("t=5   w2 claim   ", claim("w2", 5));
console.log("t=40  w2 claim   ", claim("w2", 40));
console.log("t=45  w1 complete", complete("w1", 1, 45));
console.log("t=50  w2 renew   ", renew("w2", 2, 50));
console.log("t=60  w2 complete", complete("w2", 2, 60));
console.log("t=100 w1 claim   ", claim("w1", 100));
```

## Exercise: misfire policies

A job runs every 60 s; its last run was at t=0, so the next fire time was 60. The scheduler was down and wakes at t=250. Implement `onWake(policy, now)` returning the fire times to run now and the next fire time after them. `fire-once` runs a single catch-up run (stamped with the latest missed time) then resumes on the regular grid; `catch-up` runs every missed fire time.

```js exercise id=sd-sched-misfire
const period = 60, lastFire = 0;
function onWake(policy, now) {
  // TODO return { run: [...fire times], next }
  return { run: [], next: 0 };
}
console.log("fire-once", JSON.stringify(onWake("fire-once", 250)));
console.log("catch-up ", JSON.stringify(onWake("catch-up", 250)));
```

```text expect id=sd-sched-misfire
fire-once {"run":[240],"next":300}
catch-up  {"run":[60,120,180,240],"next":300}
```

```js solution id=sd-sched-misfire
const period = 60, lastFire = 0;
function onWake(policy, now) {
  const missed = [];
  for (let t = lastFire + period; t <= now; t += period) missed.push(t);
  const next = (missed.length ? missed[missed.length - 1] : lastFire) + period;
  return { run: policy === "catch-up" ? missed : missed.slice(-1), next };
}
console.log("fire-once", JSON.stringify(onWake("fire-once", 250)));
console.log("catch-up ", JSON.stringify(onWake("catch-up", 250)));
```

## Interview check

**Q: Why separate the dispatcher from the workers?**
> Deciding *when* a run is due must be cheap, reliable and on time; executing it can be slow and unpredictable. Separating them through a queue means a slow job never delays the clock, workers scale independently, and failures in either plane are handled differently (dispatch ownership by leased shards, execution by leased runs).

**Q: How do you stop a job from running twice?**
> You cannot fully guarantee it, so design for at-least-once: deterministic `run_id` so a run is created once, atomic claims with leases, fencing tokens on completion and side effects, and idempotent job logic. Duplicates become harmless rather than impossible.

**Q: What is a fencing token and why is a lease not enough?**
> A lease says "you own this until T", but a paused process does not know T passed. The fence is a number incremented on each grant; the store rejects writes with an older number, so a worker that wakes after losing the lease cannot complete or overwrite the new owner's work.

**Q: How do you handle 3 million jobs due at the top of the hour?**
> Look ahead and stage runs in a timing wheel before the minute, shard the due-scan across dispatchers, add opt-in jitter, and scale workers on queue depth; measure start delay (`started - scheduled`) as the SLI.

**Q: The scheduler was down for 10 minutes. What happens to missed runs?**
> Apply each job's misfire policy: fire once and continue (most jobs), or catch up every missed run (billing, data pipelines), within a maximum catch-up window to avoid a stampede on recovery.
