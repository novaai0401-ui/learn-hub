---
title: What system design is and how this track works
description: The problem system design solves, the vocabulary of qualities, prerequisites and the map of the track.
minutes: 10
objectives:
  - Define system design and the non-functional qualities it trades off
  - Explain why the senior interview grades trade-offs, not diagrams
  - Navigate the track and know how the JavaScript simulations relate to real systems
---

## Explain it like I'm 10

System design is planning how lots of computers work together so an app does its job well, even when millions of people use it and some machines break. Every choice helps one thing and costs another, so the real skill is explaining why you picked what you picked.

Picture planning a school lunch hall. Adding a second serving line means shorter queues (good), but now two lines must agree on how many pizzas are left (harder). There is no perfect plan, only a plan that fits what the school cares about most.

Tiny example: a request passes through 3 helpers, and each works 9 days out of 10. All three must work, so the chain works only about 7 days out of 10 (0.9 x 0.9 x 0.9). Every extra link in a chain makes the whole thing a little less reliable.

Words to know:
- **Functional requirement**: what the app does, like "users can post a photo".
- **Non-functional requirement**: how well it does it, like "fast" or "almost never down".
- **Availability**: the share of time the system is up and answering.
- **Latency**: how long one request takes.
- **Trade-off**: gaining one quality by giving up some of another.
- **Distributed system**: many computers cooperating over a network.

## What it is

**System design** is choosing components, data flows and failure behaviour so that a system meets its **functional requirements** (what it does) under its **non-functional requirements** (how well: latency, throughput, availability, durability, consistency, cost, security, operability).

Nearly every decision trades one quality for another:

| You gain | You usually pay |
|---|---|
| Availability (more replicas, multi-region) | Consistency, cost, operational complexity |
| Low latency (caches, async writes) | Freshness, durability window |
| Strong consistency | Latency (coordination round trips), availability under partition |
| Independent deploys (microservices) | Network failures, distributed transactions, observability cost |
| Throughput (batching) | Tail latency |

> A senior interview is graded on **justified trade-offs**: "I chose X because requirement Y, and I accept cost Z, which I mitigate with W." Naming boxes earns little; explaining when the design breaks earns a lot.

## Why it exists as a discipline

One machine has hard ceilings: a single NIC, a single disk, a single failure domain. Once you need more than one machine, you inherit the **eight fallacies of distributed computing** (Deutsch and colleagues at Sun): the network is reliable, latency is zero, bandwidth is infinite, the network is secure, topology does not change, there is one administrator, transport cost is zero, the network is homogeneous. Every pattern in this track exists because one of those is false.

## Prerequisites

- HTTP and JSON APIs, one SQL database, basic JavaScript (all cells are JS).
- Helpful: the Postgres/MySQL/Redis/MongoDB tracks for storage internals, and the [Kafka track](/learn/kafka/01-orientation/01-logs-vs-queues) for log-based messaging (cross-linked in modules 07 and 11).

## How the track is organised

```text
01 Orientation ........ method + estimation
02 Networking ......... DNS, TCP/UDP, HTTP/1.1-3, TLS, WS/SSE, REST/gRPC/GraphQL
03 Traffic & scaling .. LBs, proxies, gateways, CDNs, rate limiting
04 Caching ............ strategies, invalidation, eviction, hit-ratio maths
05 Data storage ....... SQL vs NoSQL, replication, sharding, indexing
06 Consistency ........ CAP/PACELC, models, quorums, Raft
07 Transactions/msg ... 2PC, sagas, outbox, idempotency, queues vs logs
08 Architecture ....... styles, CQRS/ES, hexagonal, resilience, C4/ADR
09 Operating at scale . SLOs, security, DR
10 Front-end design ... RADIO, rendering, state, micro-FE, PWA, design systems
11 Case studies ....... 20 worked designs (incl. ticketing, crawler, scheduler, job queue, metrics,
                        search, Dynamo KV, Instagram, Dropbox, checkout, leaderboard, Yelp, Docs back end)
12 Interview prep ..... rapid fire, scenarios, full prompts
13 GenAI systems ...... RAG, LLM gateway, streaming chat UIs, evals, guardrails, agents
```

## About the simulations

You cannot run a load balancer or a Raft cluster in a browser tab, so every runnable cell is a **small, deterministic JavaScript model of the mechanism**. Each one states what it simplifies. Real config and CLI output appear in static fences labelled "Sample output".

```js run
// A tiny availability calculator: serial dependencies multiply, redundancy compounds.
const serial = (...a) => a.reduce((x, y) => x * y, 1);
const parallel = (a, n) => 1 - Math.pow(1 - a, n); // n independent replicas, any one suffices
const nines = a => (a * 100).toFixed(4) + "%";

console.log("LB -> app -> DB, each 99.9%:", nines(serial(0.999, 0.999, 0.999)));
console.log("same, DB doubled:", nines(serial(0.999, 0.999, parallel(0.999, 2))));
const minutesDownPerYear = a => ((1 - a) * 365 * 24 * 60).toFixed(0);
console.log("99.9% allows", minutesDownPerYear(0.999), "min/year");
console.log("99.99% allows", minutesDownPerYear(0.9999), "min/year");
```

> Simplification: `parallel` assumes independent failures. Real replicas share racks, deploys and config, so correlated failure is the usual reason the maths is optimistic.

## Exercise: the availability of a chain

A request passes through CDN (99.99%), gateway (99.95%), service (99.9%) and a database pair where either replica can serve (each 99.9%). Print the overall availability as a percentage with 3 decimals, then the allowed downtime in whole minutes per 30-day month (rounded).

```js exercise id=sd-avail-chain
const serial = (...a) => a.reduce((x, y) => x * y, 1);
const parallel = (a, n) => 1 - Math.pow(1 - a, n);
// TODO compute total
const total = 0;
console.log((total * 100).toFixed(3) + "%");
console.log(Math.round((1 - total) * 30 * 24 * 60) + " min/month");
```

```text expect id=sd-avail-chain
99.840%
69 min/month
```

```js solution id=sd-avail-chain
const serial = (...a) => a.reduce((x, y) => x * y, 1);
const parallel = (a, n) => 1 - Math.pow(1 - a, n);
const total = serial(0.9999, 0.9995, 0.999, parallel(0.999, 2));
console.log((total * 100).toFixed(3) + "%");
console.log(Math.round((1 - total) * 30 * 24 * 60) + " min/month");
```

## Interview check

**Q: What is the difference between functional and non-functional requirements?**
> Functional: behaviour (users can post, follow, see a feed). Non-functional: qualities under which that behaviour is delivered (p99 < 200 ms, 99.95% availability, 10 years retention, GDPR deletion). NFRs drive the architecture; functional requirements mostly drive the API and data model.

**Q: Why does chaining services reduce availability?**
> Serial dependencies multiply: three 99.9% hops give about 99.7%. Every synchronous dependency you add costs availability unless you add redundancy, timeouts with fallbacks, or make the call asynchronous.

**Q: Why is redundancy maths often too optimistic?**
> It assumes independent failures. Replicas share power, network, deploy pipeline, config and bugs, so failures correlate. That is why you spread across failure domains (AZs, regions) and stagger deploys.

**Q: Name three fallacies of distributed computing and a pattern that answers each.**
> Network is reliable: retries with idempotency. Latency is zero: caching, batching, colocating. Topology does not change: service discovery and health-checked load balancing.

**Q: What makes an answer "senior" in a design interview?**
> Driving the conversation from requirements, quantifying with estimates, choosing with explicit trade-offs, discussing failure modes, evolution and operations (rollout, monitoring, migration), not just listing components.
