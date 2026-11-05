---
title: "Design questions for senior Node.js roles"
description: Worked system-design answers where Node is the main tool, a BFF for a micro-frontend shop, a file-processing pipeline and a real-time notification service, with capacity maths.
minutes: 22
objectives:
  - Structure a design answer (requirements, numbers, architecture, Node specifics, failure modes)
  - Apply event-loop, stream, scaling and security knowledge to whole systems
  - Do back-of-envelope capacity maths for a Node fleet
---

## Explain it like I'm 10

Senior Node interviews often ask you to design a system. This lesson gives a structure for answering and three worked designs: a BFF for a shop made of many front-end pieces, a pipeline that processes huge uploaded CSV files, and a real-time notification service for many users at once, with the maths to size each one.

Think of planning a school sports day. How many children, which events, how many helpers, what happens if it rains, and how results get to parents quickly.

Example: a 2 GB CSV goes from the browser straight to object storage, then a worker streams it in chunks rather than loading it into memory, parses it row by row, and writes to the database in batches of 1,000. For 200,000 live users, if each connection uses 40 KB and a pod can spend 1 GB on them, one pod holds about 26,000 connections; with 30 percent spare room you need 10 pods.

**Words to know**
- **System design**: planning how components fit together.
- **Capacity maths**: estimating resources from expected load.
- **Streaming processing**: handling data piece by piece.
- **Batching**: grouping writes to reduce overhead.
- **WebSocket / SSE**: long-lived connections for pushing updates.
- **Pub/sub**: a messaging system to fan out events to many servers.

## A structure that works

1. **Clarify** functional requirements and the numbers (users, RPS peak, payload sizes, latency SLO, data growth).
2. **Back-of-envelope**: RPS per pod, pods needed, connections, bandwidth.
3. **Architecture** sketch, then go deep on the **Node-specific** parts: what blocks the loop, streaming, pools, caching, timeouts.
4. **Failure modes**: slow dependencies, deploys, overload, data leaks; observability.
5. **Trade-offs** you chose and what you would revisit.

## Design 1: a BFF for a micro-frontend e-commerce site

Requirements: 6 product teams ship micro-frontends (module federation) into a Next.js shell; 3,000 RPS peak; p95 < 300 ms for page data; OAuth via the company IdP; OpenShift.

```text
CDN (static assets, cached HTML for anonymous pages)
  │
Ingress / API gateway (TLS, WAF, coarse rate limits)
  │
Next.js shell (SSR) ─── calls ──► BFF (Fastify, stateless, N pods, HPA on ELU)
                                   ├─ session store (Redis) ── token handler for OAuth
                                   ├─ per-team route modules (/api/cart, /api/catalog ...) owned via CODEOWNERS
                                   ├─ undici pools per downstream, timeouts, circuit breakers
                                   ├─ Redis cache (catalog, CMS) + per-request DataLoaders
                                   └─ OTel → collector, pino → cluster logging
```

Node specifics to mention: response schemas (Fastify) as an output allow-list; `Promise.allSettled` fan-out with per-dependency budgets; keep-alive pools sized per downstream; no CPU work in the BFF (image resizing belongs elsewhere); AsyncLocalStorage for request IDs; graceful shutdown + readiness; `keepAliveTimeout` above the router's idle timeout.

Ownership trade-off: one shared BFF with team modules (one deployable, shared platform concerns, risk of coupling) vs one BFF per team (autonomy, duplicated plumbing). A common answer: a shared BFF *platform* (a library and template) with per-domain deployables.

## Design 2: upload and process 2 GB CSV files

Requirements: partners upload CSVs up to 2 GB, rows are validated and loaded into Postgres, users see progress, reprocessing on failure.

* **Never stream 2 GB through the API pod**: issue a pre-signed URL; the browser uploads directly to object storage (multipart). The API records an `upload` row.
* Object-storage event or the client's "complete" call enqueues a job (BullMQ on Redis, or Kafka).
* **Worker service** (separate deployment): `pipeline(s3.getObject().Body, csvParser, validate generator, batch(1000), async sink with COPY/bulk insert)`. Memory stays bounded by `highWaterMark` and batch size. CPU-heavy parsing can use a worker_threads pool.
* Progress: bytes read / content-length, published to Redis; the UI polls or subscribes via SSE.
* Idempotency and resumability: rows keyed by `(upload_id, line_no)` with `ON CONFLICT DO NOTHING`; checkpoint the byte offset or line number per batch.
* Failure modes: poison rows go to an error file (do not fail the whole file), worker SIGTERM finishes the current batch and re-queues, DB pressure controlled by worker concurrency.

## Design 3: real-time notifications for 200k concurrent users

* WebSocket (or SSE for one-way) gateway pods in Node: each holds ~20-50k mostly idle connections; memory per connection (~10-50 KB with buffers) dominates; set `--max-old-space-size` accordingly.
* Producers publish to Kafka; a fan-out service maps user → gateway via Redis presence (or each gateway subscribes to the users it holds via Redis pub/sub channels / NATS subjects).
* Heartbeats (ping/pong) to detect dead connections; slow-consumer protection (`bufferedAmount` cap, drop or disconnect); reconnect with jittered backoff and resume from a last-seen event ID.
* Deploys: drain by sending a "reconnect" control message and closing gradually, not all 50k at once (thundering herd on the others).
* Auth: short-lived ticket exchanged for the WS connection (cookies on upgrade or a token in the first message, never in the URL where it is logged).

## Capacity maths

```js run
// Back-of-envelope for an I/O-bound Node API.
// Per-pod throughput is limited by CPU time per request on its single main thread.
function capacity({ peakRps, cpuMsPerReq, targetUtil, headroom, poolPerPod, dbMaxConn, reserved }) {
  const rpsPerPod = Math.floor((1000 / cpuMsPerReq) * targetUtil);        // one core per pod
  const pods = Math.ceil((peakRps * headroom) / rpsPerPod);
  const conns = pods * poolPerPod;
  return { rpsPerPod, pods, dbConnections: conns, dbOk: conns <= dbMaxConn - reserved };
}
console.log(capacity({ peakRps: 3000, cpuMsPerReq: 4, targetUtil: 0.6, headroom: 1.5, poolPerPod: 8, dbMaxConn: 300, reserved: 30 }));
console.log(capacity({ peakRps: 3000, cpuMsPerReq: 12, targetUtil: 0.6, headroom: 1.5, poolPerPod: 8, dbMaxConn: 300, reserved: 30 }));
```

The second case (12 ms CPU per request, e.g. heavy JSON serialisation) needs 3x the pods and breaks the DB connection budget: the fix is less CPU per request, a smaller pool, or PgBouncer, not just "more pods".

```js exercise id=ws-capacity
// WebSocket gateway sizing. Each connection uses kbPerConn of memory; a pod has memMb of
// memory of which only usable fraction is available for connections. Compute connections
// per pod (floor) and pods needed (ceil) for `users` concurrent users with 1.3 headroom.
// Print: "conns/pod=<n> pods=<m>". Expected:
// conns/pod=26214 pods=10
function wsCapacity({ users, kbPerConn, memMb, usable, headroom }) {
  // TODO
  return { perPod: 0, pods: 0 };
}
const r = wsCapacity({ users: 200000, kbPerConn: 40, memMb: 2048, usable: 0.5, headroom: 1.3 });
console.log(`conns/pod=${r.perPod} pods=${r.pods}`);
```

```text expect id=ws-capacity
conns/pod=26214 pods=10
```

```js solution id=ws-capacity
function wsCapacity({ users, kbPerConn, memMb, usable, headroom }) {
  const perPod = Math.floor((memMb * 1024 * usable) / kbPerConn);
  const pods = Math.ceil((users * headroom) / perPod);
  return { perPod, pods };
}
const r = wsCapacity({ users: 200000, kbPerConn: 40, memMb: 2048, usable: 0.5, headroom: 1.3 });
console.log(`conns/pod=${r.perPod} pods=${r.pods}`);
```

## Interview check

**Q: Design an API that returns a 1 GB export. What matters in Node?**
> Do not build it in memory: stream from the DB with a cursor through a Transform (CSV/NDJSON) and gzip into the response with `pipeline`, honouring backpressure and aborting on client disconnect. Better for very large exports: generate asynchronously to object storage and return a pre-signed URL.

**Q: How do you protect a Node service from overload?**
> Timeouts on everything, bounded concurrency and queues (reject with 503/429 when full), load shedding based on event-loop delay (e.g. `@fastify/under-pressure`), rate limits, circuit breakers on dependencies, and autoscaling with headroom.

**Q: How would you split responsibilities between the Next.js server and a separate BFF?**
> Next.js server components/route handlers do page-level data loading and rendering close to the UI; a separate BFF makes sense when several clients (web, mobile) share aggregation, when token handling or protocol translation is heavy, or when scaling and release cadence differ from the web app.

**Q: Where would you not use Node in these designs?**
> Heavy CPU stages (video transcoding, ML inference, large image processing) belong to specialised services or worker pools; Node orchestrates them via queues.

**Q: How do you roll out a breaking API change to many front ends?**
> Additive changes first (new fields/endpoints), version or feature-flag the breaking part, contract tests (Pact) against consumers, deprecation headers and telemetry on old usage, then remove once usage hits zero.
