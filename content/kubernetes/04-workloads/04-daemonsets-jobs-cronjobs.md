---
title: DaemonSets, Jobs and CronJobs
description: One Pod per node with DaemonSets, run-to-completion Jobs (completions, parallelism, backoffLimit, indexed jobs, TTL) and CronJobs with concurrencyPolicy and time zones.
minutes: 13
objectives:
  - Know when to use a DaemonSet and how it targets nodes
  - Configure Jobs with completions, parallelism, backoffLimit and activeDeadlineSeconds
  - Configure CronJobs safely (concurrencyPolicy, startingDeadlineSeconds, timeZone)
  - Simulate Job retry and back-off accounting
---

## Explain it like I'm 10

Not every app runs forever with a set number of copies. A DaemonSet runs one copy on every node. A Job runs a task until it finishes. A CronJob starts Jobs on a schedule, like an alarm clock.

DaemonSet: like having one fire extinguisher in every classroom; a new classroom automatically gets one.

Job: like marking 100 test papers. You need 100 done (completions), with 5 teachers working at once (parallelism), and if a teacher drops a paper you retry a few times (backoffLimit).

CronJob: like the school bell set to ring at 9:00 every weekday.

Tiny example: a log agent DaemonSet runs on all 6 nodes. A Job with completions 10 and parallelism 3 runs 3 Pods at a time until 10 succeed. A CronJob "0 2 * * *" in time zone Europe/London runs a backup at 2 a.m.; concurrencyPolicy Forbid skips a run if yesterday's is still going.

Words to know:
- **DaemonSet**: one Pod per (matching) node.
- **Job**: runs Pods until a number of them succeed.
- **completions / parallelism**: how many successes needed / how many at once.
- **backoffLimit**: how many retries before the Job fails.
- **Indexed Job**: each Pod gets its own number to work on.
- **TTL after finished**: automatically delete finished Jobs.
- **CronJob / concurrencyPolicy**: scheduled Jobs / what to do if runs overlap.

## DaemonSet

One Pod per eligible node: log agents (Fluent Bit), node exporters, CNI and CSI node plugins, kube-proxy itself.

```yaml
apiVersion: apps/v1
kind: DaemonSet
metadata: { name: node-exporter, namespace: monitoring }
spec:
  selector: { matchLabels: { app: node-exporter } }
  updateStrategy: { type: RollingUpdate, rollingUpdate: { maxUnavailable: 1 } }
  template:
    metadata: { labels: { app: node-exporter } }
    spec:
      nodeSelector: { kubernetes.io/os: linux }
      tolerations:
        - operator: Exists             # also run on tainted (e.g. control-plane) nodes
      containers:
        - name: node-exporter
          image: quay.io/prometheus/node-exporter:v1.8.2
```

DaemonSet Pods are scheduled by the default scheduler (since 1.12, via node affinity on each Pod). They automatically
tolerate `not-ready`, `unreachable` and node-pressure taints, so they are not evicted for those.

## Job

```yaml
apiVersion: batch/v1
kind: Job
metadata: { name: reindex }
spec:
  completions: 5            # need 5 successful Pods
  parallelism: 2            # at most 2 at a time
  completionMode: Indexed   # each Pod gets JOB_COMPLETION_INDEX 0..4 (GA 1.24)
  backoffLimit: 4           # failed Pod retries before the Job is Failed (default 6)
  activeDeadlineSeconds: 900
  ttlSecondsAfterFinished: 3600   # garbage-collect the finished Job (GA 1.23)
  template:
    spec:
      restartPolicy: Never   # or OnFailure; never Always
      containers:
        - name: reindex
          image: registry.example.com/tools:1.2
          args: ["reindex", "--shard=$(JOB_COMPLETION_INDEX)"]
```

* Retries use exponential back-off (10s, 20s, 40s... capped at 6 minutes).
* `podFailurePolicy` (GA 1.31) can fail fast on a specific exit code, or ignore disruptions, so evictions do not burn
  `backoffLimit`.
* `backoffLimitPerIndex` (GA 1.33) gives per-index retry budgets for Indexed Jobs.
* `suspend: true` pauses a Job (used by queueing systems such as Kueue).

## CronJob

```yaml
apiVersion: batch/v1
kind: CronJob
metadata: { name: nightly-report }
spec:
  schedule: "0 2 * * *"
  timeZone: "Europe/London"          # GA in 1.27; otherwise kube-controller-manager's zone
  concurrencyPolicy: Forbid          # Allow (default) | Forbid | Replace
  startingDeadlineSeconds: 300       # skip a run if it cannot start within 5 min of schedule
  successfulJobsHistoryLimit: 3
  failedJobsHistoryLimit: 1
  jobTemplate:
    spec:
      backoffLimit: 2
      template:
        spec:
          restartPolicy: OnFailure
          containers: [{ name: report, image: registry.example.com/report:3.0 }]
```

CronJobs are **at least once, usually exactly once**: runs can be missed (controller down, past
`startingDeadlineSeconds`) or, rarely, duplicated. Make the work idempotent. If more than 100 schedules are missed,
the controller stops trying and logs an error.

## Simulation: Job progress

**Simplification:** each "round" starts up to `parallelism` Pods, with scripted outcomes. There is no back-off timing.

```js run
function runJob({ completions, parallelism, backoffLimit }, outcomes) {
  let ok = 0, failed = 0, i = 0, round = 0;
  while (ok < completions && failed <= backoffLimit) {
    const n = Math.min(parallelism, completions - ok);
    const batch = outcomes.slice(i, i + n); i += n;
    batch.forEach(r => (r ? ok++ : failed++));
    console.log(`round ${++round}: started ${n}, succeeded=${ok} failed=${failed}`);
  }
  return ok >= completions ? "Complete" : "Failed (BackoffLimitExceeded)";
}
console.log(runJob({ completions: 4, parallelism: 2, backoffLimit: 1 }, [true, false, true, true, true]));
```

## Exercise: concurrencyPolicy

A CronJob fires at the given ticks, and each run takes `duration` ticks. Given `policy`, return what happens at each
fire: `start`, `skip` (Forbid while one is running), or `replace` (Replace kills the running one and starts new).
Allow always `start`s.

```js exercise id=cron-concurrency
function simulate(policy, fires, duration) {
  const out = [];
  // TODO: track the end tick of the currently running job (if any)
  return out;
}
const fires = [0, 2, 4, 6];
for (const p of ["Allow", "Forbid", "Replace"]) console.log(p, simulate(p, fires, 3).join(","));
```

```text expect id=cron-concurrency
Allow start,start,start,start
Forbid start,skip,start,skip
Replace start,replace,replace,replace
```

```js solution id=cron-concurrency
function simulate(policy, fires, duration) {
  const out = [];
  let runningUntil = -1;
  for (const t of fires) {
    const busy = t < runningUntil;
    if (!busy || policy === "Allow") { out.push("start"); runningUntil = Math.max(runningUntil, t + duration); }
    else if (policy === "Forbid") out.push("skip");
    else { out.push("replace"); runningUntil = t + duration; }
  }
  return out;
}
const fires = [0, 2, 4, 6];
for (const p of ["Allow", "Forbid", "Replace"]) console.log(p, simulate(p, fires, 3).join(","));
```

## Interview check

**Q: DaemonSet vs Deployment with anti-affinity for one-per-node?**
> A DaemonSet follows the node set automatically: new nodes get a Pod and removed nodes take theirs away. It tolerates node-condition taints, and it is what node agents are designed for. A Deployment with anti-affinity needs a manual replica count and leaves Pods Pending when nodes are short.

**Q: What does `backoffLimit` count?**
> Failed Pod retries, or container restarts with `OnFailure`. Past the limit the Job fails with `BackoffLimitExceeded`. `podFailurePolicy` lets you exclude disruptions such as evictions, or fail fast on known fatal exit codes.

**Q: Why must CronJob work be idempotent?**
> Scheduling is not guaranteed exactly once. A run can be missed or, rarely, created twice. With `Allow`, runs can also overlap if a run takes longer than the interval.

**Q: How do you avoid thousands of finished Job Pods piling up?**
> Use `ttlSecondsAfterFinished` on Jobs, and `successfulJobsHistoryLimit`/`failedJobsHistoryLimit` on CronJobs.

**Q: How would you run a database migration on deploy?**
> As a Job (a Helm pre-upgrade hook, an Argo CD PreSync hook, or a pipeline step) that must succeed before the new Deployment rolls. Or as an init container if every Pod can safely run it idempotently, using Flyway or Liquibase with locking. Migrations must be backward compatible with the old version during a rolling update.
