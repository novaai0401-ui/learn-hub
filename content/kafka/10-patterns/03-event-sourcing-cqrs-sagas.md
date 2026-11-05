---
title: Event sourcing, CQRS and sagas over Kafka
description: Storing state as events, separating read models from the write model, and coordinating multi-service transactions with choreographed and orchestrated sagas.
minutes: 18
objectives:
  - Explain event sourcing and where Kafka fits as an event store or event bus
  - Build a CQRS read model from events and reason about its eventual consistency
  - Design a saga with compensating actions, choreographed or orchestrated
---

## Explain it like I'm 10

These three patterns are ways to organise systems around events. Event sourcing stores every change as an event instead of only the latest state. CQRS keeps separate models for writing and for reading. Sagas coordinate a task that spans several services without one big shared transaction.

Event sourcing: like a bank passbook that lists every deposit and withdrawal; your balance is worked out by adding them up.

CQRS: like a library where one desk handles returns (writes) and a different, well-organised catalogue answers questions (reads).

Sagas: like booking a holiday: flight, then hotel, then car. If the car fails, you cancel the hotel and the flight, step by step.

Tiny example: events Deposited 50, Withdrew 20, Deposited 10 give balance 40. A read model keeps "balance = 40" ready to show instantly.

Words to know:
- **Event sourcing**: state rebuilt from a stored sequence of events.
- **CQRS**: Command Query Responsibility Segregation, separate write and read models.
- **Read model / projection**: a view built from events for fast queries.
- **Saga**: a series of local steps with compensating undo steps.
- **Choreography / orchestration**: services react to each other's events / a coordinator directs steps.
- **Compensating action**: a step that undoes an earlier step.

## Event sourcing

State is not stored; it is **derived** by folding an ordered list of events per aggregate: `state = events.reduce(apply, initial)`. Benefits: full audit, temporal queries, rebuildable read models. Costs: schema evolution of old events forever, snapshots for long streams, and the need for per-aggregate optimistic concurrency ("append event version 8 only if current version is 7").

Is Kafka an event store? Partly. It is excellent for distributing events and rebuilding projections, but it has **no per-key conditional append** (you cannot say "append only if this aggregate is at version 7") and no efficient "load all events for aggregate X" without scanning a partition. Common designs: a database (or EventStoreDB) as the source of truth for the write side, with events published to Kafka via an outbox; or Kafka Streams with a state store per aggregate keyed on the aggregate ID, where single-writer-per-partition gives you the concurrency control.

## CQRS

Command side validates and emits events; query side **projects** them into read models optimised for each query (a search index, a dashboard table, a cache). Read models are **eventually consistent**: after a command succeeds, a query may briefly return old data. Handle it with UI patterns (optimistic display, "processing" states), reading your own writes from the command side, or waiting for the projection's offset to pass the event's offset.

```js run
// Event-sourced account plus a CQRS read model built by a separate projector.
const events = [
  { acct: "A", v: 1, type: "Opened", amount: 0 },
  { acct: "A", v: 2, type: "Deposited", amount: 100 },
  { acct: "B", v: 1, type: "Opened", amount: 0 },
  { acct: "A", v: 3, type: "Withdrawn", amount: 30 },
  { acct: "B", v: 2, type: "Deposited", amount: 50 },
];
const apply = (s, e) => e.type === "Opened" ? { balance: 0, v: e.v } :
  { balance: s.balance + (e.type === "Deposited" ? e.amount : -e.amount), v: e.v };
const load = acct => events.filter(e => e.acct === acct).reduce(apply, null);
console.log("A (write model):", JSON.stringify(load("A")));

// Projection: "accounts with balance > 40", applied lazily up to an offset to show staleness.
function project(upTo) {
  const bal = {};
  events.slice(0, upTo).forEach(e => { bal[e.acct] = apply(e.acct in bal ? { balance: bal[e.acct], v: 0 } : null, e).balance; });
  return Object.keys(bal).filter(a => bal[a] > 40).sort();
}
console.log("read model at offset 3:", project(3).join(","));
console.log("read model at offset 5:", project(5).join(","));
```

## Sagas

A business transaction across services (order, payment, inventory, shipping) cannot use a distributed ACID transaction. A **saga** is a sequence of local transactions, each publishing an event; on failure, **compensating actions** undo earlier steps semantically (refund, release stock).

| | Choreography | Orchestration |
|---|---|---|
| Control | Each service reacts to others' events | A saga orchestrator sends commands and tracks state |
| Coupling | Implicit; flow is spread across services | Explicit; flow in one place |
| Good for | 2-4 steps, stable flows | Many steps, complex compensation, visibility needs |
| Kafka shape | `order.events`, `payment.events` topics | `saga.commands.*` and `saga.replies` topics, orchestrator state in a DB or Streams store |

Requirements regardless of style: idempotent steps and compensations (messages are at-least-once), a correlation ID (the saga ID as the key so steps stay ordered), timeouts for steps that never reply, and outbox for each local transaction plus publish.

## Exercise: orchestrate a saga

Implement `runSaga(steps, failAt)`: execute steps in order, logging `do <name>`. If the step named `failAt` fails, log `fail <name>`, then run compensations of the **completed** steps in reverse order, logging `undo <name>`, and finish with `saga ABORTED`; otherwise `saga COMPLETED`.

```js exercise id=saga
function runSaga(steps, failAt) {
  const log = [];
  // TODO
  return log;
}
const steps = ["reserveStock", "chargeCard", "createShipment"];
console.log(runSaga(steps, null).join(" | "));
console.log(runSaga(steps, "createShipment").join(" | "));
console.log(runSaga(steps, "reserveStock").join(" | "));
```

```text expect id=saga
do reserveStock | do chargeCard | do createShipment | saga COMPLETED
do reserveStock | do chargeCard | fail createShipment | undo chargeCard | undo reserveStock | saga ABORTED
fail reserveStock | saga ABORTED
```

```js solution id=saga
function runSaga(steps, failAt) {
  const log = [], done = [];
  for (const s of steps) {
    if (s === failAt) {
      log.push(`fail ${s}`);
      for (const d of done.reverse()) log.push(`undo ${d}`);
      log.push("saga ABORTED");
      return log;
    }
    log.push(`do ${s}`); done.push(s);
  }
  log.push("saga COMPLETED");
  return log;
}
const steps = ["reserveStock", "chargeCard", "createShipment"];
console.log(runSaga(steps, null).join(" | "));
console.log(runSaga(steps, "createShipment").join(" | "));
console.log(runSaga(steps, "reserveStock").join(" | "));
```

## Interview check

**Q: Is Kafka a good event store for event sourcing?**
> For distributing and replaying events, yes. As the system of record it lacks per-aggregate optimistic concurrency and efficient per-aggregate reads, so teams usually keep the write side in a database (with outbox) or use Kafka Streams state stores with single-writer partitions.

**Q: What is CQRS and its main cost?**
> Separate write (command) and read (query) models, with read models built from events. The cost is eventual consistency and more moving parts: projections that lag, need rebuilding and must be idempotent.

**Q: Choreography vs orchestration?**
> Choreography: services react to each other's events, no central controller, simple for short flows but hard to see and change. Orchestration: a coordinator issues commands and handles compensations, more explicit and observable at the cost of a central component.

**Q: What makes a saga step safe to retry?**
> Idempotency keyed by saga ID and step, so redelivery does not double-charge, and compensations that are idempotent too.

**Q: How do you rebuild a read model?**
> Deploy a new projector with a new consumer group from the earliest offset (or a compacted snapshot topic) into a new store, switch reads when caught up, then retire the old one. Requires retention or compaction long enough to replay.
