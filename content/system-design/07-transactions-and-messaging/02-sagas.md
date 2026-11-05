---
title: Sagas and compensation
description: Orchestrated and choreographed sagas, compensating transactions, pivot steps, isolation anomalies and countermeasures.
minutes: 15
objectives:
  - Build an orchestrated saga that compensates completed steps in reverse order
  - Compare orchestration and choreography
  - Handle the lack of isolation with semantic locks and pivot transactions
---

## Explain it like I'm 10

A saga is a way to do a long job that touches several services without one giant all-or-nothing lock. You do the steps one by one, and if a later step fails, you run "undo" steps for the ones already done.

Think of planning a trip. You book the train, then the hotel, then the museum tickets. If the museum is sold out, you do not pretend nothing happened; you cancel the hotel and then the train, in reverse order. Cancelling is a new action (a refund), not a magic rewind.

Tiny example: order steps are create order, reserve stock, check the card. If the card is declined, the saga puts the stock back, then cancels the order. If an undo message is sent twice by mistake, it must still only undo once (one refund, not two).

Words to know:
- **Saga**: a sequence of local steps, each with an undo, instead of one big transaction.
- **Compensation**: the step that undoes an earlier step's effect, like a refund.
- **Orchestration**: one central coordinator tells each service what to do next.
- **Choreography**: services react to each other's events with no central boss.
- **Pivot step**: the point of no return; after it the saga must finish.
- **Idempotent**: safe to run twice with the same result as once.
- **Isolation**: others not seeing half-finished work, which sagas do not give you for free.

## What a saga is

A **saga** is a sequence of local transactions T1..Tn; if Tk fails, run compensations Ck-1..C1 in reverse. Compensations are **semantic undo** (refund, release reservation), not rollback: the intermediate states were visible.

```text
Order saga (orchestrated)
 createOrder(PENDING) -> reserveInventory -> authorizePayment -> [pivot] -> confirmOrder
 failure at authorizePayment:  releaseInventory <- cancelOrder
```

| | Orchestration | Choreography |
|---|---|---|
| Control | central orchestrator (state machine) sends commands | services react to each other's events |
| Visibility | one place to see state | flow spread across services |
| Coupling | orchestrator knows all steps | services know event types |
| Tools | Temporal, AWS Step Functions, Camunda, custom state machine | Kafka/RabbitMQ events |
| Use when | many steps, complex compensation | 2-4 simple steps |

## Step kinds

- **Compensatable:** can be undone (reserve inventory).
- **Pivot:** the go/no-go point; after it the saga must complete (capture payment).
- **Retriable:** after the pivot, must eventually succeed; retried until done (send confirmation email).

## Simulation

```js run
async function runSaga(steps) {
  const done = []; const log = [];
  for (const s of steps) {
    try { await s.action(); log.push(`ok ${s.name}`); done.push(s); }
    catch (e) {
      log.push(`FAIL ${s.name}: ${e.message}`);
      for (const d of done.reverse()) { await d.compensate(); log.push(`compensated ${d.name}`); }
      return { status: "ROLLED_BACK", log };
    }
  }
  return { status: "COMPLETED", log };
}
const state = { stock: 5, orders: {} };
const steps = (amount, cardOk) => [
  { name: "createOrder", action: async () => { state.orders.o1 = "PENDING"; }, compensate: async () => { state.orders.o1 = "CANCELLED"; } },
  { name: "reserveStock", action: async () => { state.stock -= 1; }, compensate: async () => { state.stock += 1; } },
  { name: "authorizePayment", action: async () => { if (!cardOk) throw new Error("card declined"); }, compensate: async () => {} },
];
const r = await runSaga(steps(10, false));
console.log(r.status, r.log);
console.log(state);
```

## Isolation anomalies

Sagas lack isolation (the I of ACID): another request can see the reserved stock or the PENDING order. Countermeasures (Richardson, *Microservices Patterns*):

- **Semantic lock:** a status field (`PENDING`) that other operations respect.
- **Commutative updates:** design operations that can apply in any order (increment/decrement).
- **Pessimistic view / reread value:** reorder steps to reduce risk; re-check before updating.
- **Version file:** record operations so out-of-order arrivals can be reconciled.

Compensations and steps must be **idempotent**, because the orchestrator retries after crashes and messages can be redelivered.

## Exercise: compensate in reverse with idempotency

Complete `runSaga` so a failure compensates the completed steps in reverse order. Each compensation may be called twice (simulated retry); make `refund` idempotent so the balance is refunded only once. Print the log and final balance.

```js exercise id=sd-saga
const account = { balance: 100, refunded: new Set() };
const steps = [
  { name: "charge", action: () => { account.balance -= 30; }, compensate: () => {
      // TODO make idempotent using account.refunded
      account.balance += 30;
    } },
  { name: "reserveSeat", action: () => {}, compensate: () => {} },
  { name: "issueTicket", action: () => { throw new Error("printer down"); }, compensate: () => {} },
];
function runSaga(steps) {
  const done = []; const log = [];
  for (const s of steps) {
    try { s.action(); done.push(s); log.push("ok " + s.name); }
    catch (e) {
      log.push("fail " + s.name);
      // TODO compensate done steps in reverse, calling each compensate twice (retry), logging "undo <name>" once per step
      break;
    }
  }
  return log;
}
console.log(runSaga(steps).join(", "));
console.log("balance", account.balance);
```

```text expect id=sd-saga
ok charge, ok reserveSeat, fail issueTicket, undo reserveSeat, undo charge
balance 100
```

```js solution id=sd-saga
const account = { balance: 100, refunded: new Set() };
const steps = [
  { name: "charge", action: () => { account.balance -= 30; }, compensate: () => {
      if (account.refunded.has("charge")) return;
      account.refunded.add("charge");
      account.balance += 30;
    } },
  { name: "reserveSeat", action: () => {}, compensate: () => {} },
  { name: "issueTicket", action: () => { throw new Error("printer down"); }, compensate: () => {} },
];
function runSaga(steps) {
  const done = []; const log = [];
  for (const s of steps) {
    try { s.action(); done.push(s); log.push("ok " + s.name); }
    catch (e) {
      log.push("fail " + s.name);
      for (const d of [...done].reverse()) { d.compensate(); d.compensate(); log.push("undo " + d.name); }
      break;
    }
  }
  return log;
}
console.log(runSaga(steps).join(", "));
console.log("balance", account.balance);
```

## Interview check

**Q: How does a saga differ from a distributed transaction?**
> A saga commits each local step immediately and undoes with compensations on failure. It is not atomic or isolated: intermediate states are visible, and you design around that with semantic locks and ordering.

**Q: Orchestration or choreography?**
> Orchestration for complex, long or business-critical flows where you need one place to see and change state (often a workflow engine such as Temporal). Choreography for short flows with few participants; it gets hard to follow as it grows ("event spaghetti").

**Q: What if a compensation fails?**
> Retry it (compensations must be idempotent and eventually succeed); if it keeps failing, park the saga for manual intervention with alerting. Design compensations to be retriable, never "best effort once".

**Q: What is a pivot transaction?**
> The step after which the saga can no longer be rolled back and must go forward, such as capturing payment. Steps after it must be retriable until success.

**Q: How do you make saga messages reliable?**
> Persist state and outgoing commands in the same local transaction (outbox), deliver at least once, make handlers idempotent (dedupe by message id), and use timeouts to detect stuck sagas.
