---
title: Event-driven architecture, CQRS and event sourcing
description: Event notification vs event-carried state, CQRS read models, event-sourced aggregates, snapshots and schema evolution.
minutes: 16
objectives:
  - Distinguish event notification, event-carried state transfer and event sourcing
  - Build a CQRS read model from events and explain its eventual consistency
  - Rebuild aggregate state from an event stream with snapshots
---

## Explain it like I'm 10

In an event-driven system, services announce facts like "an order was placed" and others react. CQRS keeps the part that changes data separate from the parts that answer questions. Event sourcing stores the list of everything that happened, and works out the current state from that list.

Think of a bank passbook. Instead of only writing "balance: 30", it lists every deposit and withdrawal; replay them and you get the balance (event sourcing). The teller window that takes deposits is separate from the big screen showing balances (CQRS), and the screen may update a moment late.

Tiny example: events are "order 1 placed by Zoe", "order 2 placed by Zoe", "order 1 cancelled". Replaying them, Zoe has 1 open order.

Words to know:
- **Event**: a fact that already happened, named in the past tense.
- **Command**: a request to do something, which may be refused.
- **CQRS**: separate models for writing (commands) and reading (queries).
- **Read model (projection)**: a view built from events, shaped for queries.
- **Event sourcing**: storing the event list as the source of truth.
- **Snapshot**: a saved state partway through so you need not replay from the start.
- **Eventually consistent**: the read side catches up after a short delay.

## Kinds of event-driven

(Martin Fowler's taxonomy)

- **Event notification:** "OrderPlaced {id}" — consumers call back for details. Loose coupling, but callbacks add load.
- **Event-carried state transfer:** the event carries the data consumers need, so they keep local copies. No callbacks; data duplication and staleness.
- **Event sourcing:** the event log **is** the source of truth; state is derived by replaying events.
- **CQRS:** separate write model (commands, invariants) from read models (queries), often fed by events.

Commands vs events: a command (`PlaceOrder`) asks and can be rejected; an event (`OrderPlaced`) states a fact in the past tense and cannot be rejected.

## CQRS

```text
command -> write model (validates, persists) -> events -> projector -> read model (denormalised)
query  ------------------------------------------------------------> read model
```

Read models are eventually consistent: after a command the UI may not see its own change yet. Fixes: return the new state from the command, optimistic UI, or wait for the projection to reach the command's version.

## Event sourcing

```js run
// An event-sourced bank account with a snapshot.
const events = [
  { v: 1, type: "Opened", owner: "ada" },
  { v: 2, type: "Deposited", amount: 100 },
  { v: 3, type: "Withdrawn", amount: 30 },
  { v: 4, type: "Deposited", amount: 50 },
];
function apply(state, e) {
  switch (e.type) {
    case "Opened": return { owner: e.owner, balance: 0, v: e.v };
    case "Deposited": return { ...state, balance: state.balance + e.amount, v: e.v };
    case "Withdrawn": return { ...state, balance: state.balance - e.amount, v: e.v };
    default: return state; // unknown event types are ignored (forward compatibility)
  }
}
const full = events.reduce(apply, null);
const snapshot = events.slice(0, 2).reduce(apply, null);           // stored at v2
const fromSnap = events.filter(e => e.v > snapshot.v).reduce(apply, snapshot);
console.log(full, JSON.stringify(full) === JSON.stringify(fromSnap));
// Command handler: validate against current state, then append.
function withdraw(state, amount) {
  if (amount > state.balance) throw new Error("insufficient funds");
  return { v: state.v + 1, type: "Withdrawn", amount };
}
try { withdraw(full, 500); } catch (e) { console.log("rejected:", e.message); }
```

Practicalities:

- **Optimistic concurrency:** append with `expectedVersion`; a conflict means someone else wrote first.
- **Snapshots** every N events to bound replay time.
- **Schema evolution:** events are immutable, so use upcasters (transform old versions on read), versioned types, additive changes.
- **GDPR:** you cannot delete from an immutable log easily; use crypto-shredding (encrypt personal data per subject, delete the key).
- Event sourcing is a big commitment; use it where audit/history is a core requirement (ledgers, workflows), not as a default.

## Exercise: a projection

Build a read model `ordersByCustomer` from events: `OrderPlaced {order, customer, total}` adds, `OrderCancelled {order}` removes. Print each customer's open order count and total, sorted by customer.

```js exercise id=sd-projection
const events = [
  { type: "OrderPlaced", order: "o1", customer: "c1", total: 30 },
  { type: "OrderPlaced", order: "o2", customer: "c2", total: 10 },
  { type: "OrderPlaced", order: "o3", customer: "c1", total: 25 },
  { type: "OrderCancelled", order: "o1" },
  { type: "OrderPlaced", order: "o4", customer: "c2", total: 5 },
];
const orders = {};          // order -> {customer, total}
// TODO project
const view = {};            // customer -> {count, total}
for (const c of Object.keys(view).sort()) console.log(c, view[c].count, view[c].total);
```

```text expect id=sd-projection
c1 1 25
c2 2 15
```

```js solution id=sd-projection
const events = [
  { type: "OrderPlaced", order: "o1", customer: "c1", total: 30 },
  { type: "OrderPlaced", order: "o2", customer: "c2", total: 10 },
  { type: "OrderPlaced", order: "o3", customer: "c1", total: 25 },
  { type: "OrderCancelled", order: "o1" },
  { type: "OrderPlaced", order: "o4", customer: "c2", total: 5 },
];
const orders = {};
for (const e of events) {
  if (e.type === "OrderPlaced") orders[e.order] = { customer: e.customer, total: e.total };
  if (e.type === "OrderCancelled") delete orders[e.order];
}
const view = {};
for (const o of Object.values(orders)) {
  const v = (view[o.customer] ||= { count: 0, total: 0 });
  v.count++; v.total += o.total;
}
for (const c of Object.keys(view).sort()) console.log(c, view[c].count, view[c].total);
```

## Interview check

**Q: CQRS without event sourcing: is that valid?**
> Yes. CQRS just separates write and read models; the read model can be fed by CDC, outbox events or synchronous updates. Event sourcing is an independent choice that pairs well with CQRS.

**Q: What are the downsides of event sourcing?**
> Querying current state needs projections, schema evolution of immutable events is hard, replay can be slow (snapshots), eventual consistency of read models, deletion for privacy, and a steep learning curve.

**Q: How do you handle a projection bug?**
> Fix the projector and rebuild the read model by replaying the event log into a new table, then switch reads. That is a major benefit of keeping events.

**Q: Event notification vs event-carried state transfer?**
> Notification keeps events small but forces consumers to call back (coupling, load). Carrying state lets consumers act without callbacks, at the cost of larger events, duplicated data and versioning.

**Q: How do you prevent two concurrent commands from breaking an invariant in an event-sourced aggregate?**
> Optimistic concurrency: load at version n, append with expectedVersion n; the store rejects the second append, which reloads and re-validates.
