---
title: "Horizontal scaling behind a load balancer"
description: Stateless services, sessions and WebSockets across replicas, load-balancing algorithms, autoscaling signals for Node, and connection-pool maths against the database.
minutes: 14
objectives:
  - Make a Node service safe to run as N identical replicas
  - Scale WebSockets/SSE across instances with a pub/sub backplane
  - Compare round-robin and least-connections for uneven request costs
  - Size DB pools across replicas and choose autoscaling metrics
---

## Explain it like I'm 10

Horizontal scaling means running many copies of your server behind a load balancer that spreads requests across them. For this to work, each copy must not keep important state only in its own memory. Long-lived connections like WebSockets need extra thought, and you must count how many database connections all copies open together.

Think of a supermarket opening more checkouts. It only works if any till can serve any customer. If your loyalty points were only stored in till 3, you would always have to queue there.

Example: 10 pods, each with a database pool of 20, open 200 connections. If the database allows 150, some pods fail. Smaller pools or a connection proxy fix it.

**Words to know**
- **Horizontal scaling**: adding more instances.
- **Load balancer**: spreads requests across instances.
- **Stateless service**: keeps no client-specific state in memory between requests.
- **Sticky sessions**: sending a client to the same instance every time.
- **Autoscaling**: adding or removing instances based on signals like CPU or event-loop lag.
- **Connection pool**: reusable database connections per instance.

## Statelessness checklist

A replica can be killed at any time and traffic can land on any replica, so nothing request- or user-specific may live only in process memory:

| In-process state | Move it to |
|---|---|
| sessions | Redis/DB session store (or stateless tokens) |
| rate-limit counters | Redis |
| uploaded files on local disk | object storage (S3, MinIO, ODF) |
| scheduled jobs (`setInterval` cron) | one scheduler: K8s CronJob, a leader-elected worker, BullMQ repeatable jobs; otherwise every replica runs the job |
| in-memory caches | fine as a per-pod L1 cache if staleness is acceptable; shared Redis L2 with explicit invalidation |
| WebSocket subscriptions | per pod, plus a pub/sub backplane |

**Sticky sessions** (LB affinity) hide state problems instead of solving them: uneven load, lost sessions on pod death, and broken rolling deploys. Use them only as an optimisation (e.g. for Socket.IO's HTTP long-polling handshake, which needs affinity when not using pure WebSocket transport).

## WebSockets and SSE across replicas

A message for user 42 may be produced on pod A while user 42's socket is on pod C. Publish through a backplane: Redis pub/sub or streams (`@socket.io/redis-adapter`), NATS, or Kafka; each pod forwards to its local sockets. Long-lived connections also unbalance load after scale-out (old pods keep their connections), so cap connection lifetime and let clients reconnect with jitter.

## Load-balancing algorithms

Round-robin assumes equal request cost. Node makes the mismatch worse: a replica busy with one heavy request has a blocked or slow event loop, yet round-robin keeps sending it its share. **Least-connections / least-outstanding-requests** (ALB, Envoy, NGINX `least_conn`) adapts.

```js run
// Model: 3 replicas, one request per time unit; every 6th request is heavy (12 units), the
// rest take 1. Total load (17 per 6 units) fits the fleet (18), but round robin happens to
// send every heavy request to the same replica. Compare worst latency.
function simulate(pick, n = 60) {
  const busy = [[], [], []];                       // per replica: end times of requests in flight
  let worst = 0;
  for (let i = 0; i < n; i++) {
    const now = i, cost = i % 6 === 5 ? 12 : 1;
    busy.forEach((b, r) => busy[r] = b.filter(end => end > now));
    const r = pick(i, busy);
    // single-threaded replica: work queues behind what is already there
    const start = Math.max(now, ...busy[r], now);
    const end = start + cost; busy[r].push(end);
    worst = Math.max(worst, end - now);
  }
  return worst;
}
const roundRobin = (i) => i % 3;
const leastOutstanding = (i, busy) => busy.map((b, r) => [b.length, r]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][1];
console.log(`round robin       worst latency: ${simulate(roundRobin)}`);
console.log(`least outstanding worst latency: ${simulate(leastOutstanding)}`);
```

(Simplification: each replica processes strictly one request at a time, i.e. fully CPU-bound requests. I/O-bound requests overlap, which softens but does not remove the effect.)

## Autoscaling signals

* CPU utilisation works if requests are CPU-heavy, but Node rarely uses more than ~1 core per process, so set the CPU **request** around 1 core and scale on ~60-70% of it.
* Better Node-specific signals via KEDA or custom metrics: **event-loop utilisation**, p99 event-loop delay, in-flight requests per pod, queue lag for consumers.
* Memory is a poor scale signal (GC makes it lag) but a good alert.
* Scale-out takes time (image pull, startup, readiness); keep startup fast and pre-scale for known peaks.

## Connection-pool maths

Every replica has its own DB pool. Postgres `max_connections` is shared by **all** of them, plus migrations, admin sessions and other services.

```text
replicas × pool.max  ≤  max_connections − reserved
HPA max replicas 20 × pool 20 = 400 connections  → Postgres at max_connections 200 refuses under peak scale-out
```

Use a smaller per-pod pool (Node needs few: queries are async), put PgBouncer (transaction mode) in front, and size from the **HPA maximum**, not the current replica count.

```js exercise id=pool-math
// Write maxPoolPerPod({ maxConnections, reserved, maxReplicas, surge }) giving the largest
// integer per-pod pool size so that (maxReplicas + surge) * pool <= maxConnections - reserved.
// "surge" covers the extra pods alive during a rolling update (maxSurge).
// Expected:
// pool per pod: 7
// pool per pod: 3
function maxPoolPerPod({ maxConnections, reserved, maxReplicas, surge }) {
  // TODO
  return 0;
}
console.log(`pool per pod: ${maxPoolPerPod({ maxConnections: 200, reserved: 20, maxReplicas: 20, surge: 5 })}`);
console.log(`pool per pod: ${maxPoolPerPod({ maxConnections: 100, reserved: 10, maxReplicas: 24, surge: 6 })}`);
```

```text expect id=pool-math
pool per pod: 7
pool per pod: 3
```

```js solution id=pool-math
function maxPoolPerPod({ maxConnections, reserved, maxReplicas, surge }) {
  return Math.floor((maxConnections - reserved) / (maxReplicas + surge));
}
console.log(`pool per pod: ${maxPoolPerPod({ maxConnections: 200, reserved: 20, maxReplicas: 20, surge: 5 })}`);
console.log(`pool per pod: ${maxPoolPerPod({ maxConnections: 100, reserved: 10, maxReplicas: 24, surge: 6 })}`);
```

## Interview check

**Q: What must change to run a Node service as 10 replicas?**
> Externalise state: sessions, rate limits, files, scheduled jobs, WebSocket fan-out and shared caches move to Redis/DB/object storage/a scheduler; make startup fast and shutdown graceful; size DB pools for the max replica count.

**Q: Are sticky sessions a good idea?**
> As a crutch, no: they cause imbalance and lose state when a pod dies. Acceptable as an optimisation (e.g. Socket.IO polling handshakes) when the system is still correct without them.

**Q: How do you scale WebSockets horizontally?**
> Each pod holds its own sockets; publish events through a backplane (Redis adapter, NATS, Kafka) so every pod delivers to its local subscribers. Limit connection lifetime so load rebalances after scaling.

**Q: Why might round-robin be bad for Node services?**
> Request costs vary and a Node replica handling a heavy CPU request is slow for everything else, but round-robin keeps sending it traffic. Least-outstanding-requests routes around busy replicas.

**Q: Which metric would you autoscale a Node API on?**
> CPU against a ~1-core request is a reasonable default; better is event-loop utilisation or in-flight requests per pod via custom metrics/KEDA, and queue lag for workers.
