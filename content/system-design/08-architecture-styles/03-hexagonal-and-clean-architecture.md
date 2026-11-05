---
title: Hexagonal and clean architecture
description: Ports and adapters, the dependency rule, testing the domain without infrastructure, and how this applies to front-end code too.
minutes: 12
objectives:
  - Explain ports, adapters and the dependency rule
  - Swap infrastructure adapters without changing domain code
  - Judge when the extra layers pay off
---

## Explain it like I'm 10

Hexagonal and clean architecture are ways to arrange code so the important business rules sit in the middle and know nothing about databases, web frameworks or outside services. Those outside things plug in around the edges.

Think of a game console and its controllers. The console (business rules) defines a socket shape (a port). Any controller that fits the socket (an adapter) works: a joystick, a steering wheel or a pretend test controller. You can swap controllers without opening up the console.

Tiny example: placeOrder needs to charge a card. In real life it uses a real payment adapter; in a test you plug in a fake one that always says "card declined" and check that no order is saved.

Words to know:
- **Domain logic**: the business rules, like "an order needs a successful payment".
- **Port**: an interface the domain defines for what it needs from outside.
- **Adapter**: code that fulfils a port using a real technology (a database, an API).
- **Dependency rule**: code dependencies point inward, toward the domain, never outward.
- **Infrastructure**: databases, queues, HTTP frameworks and other technical parts.
- **Test double (fake)**: a stand-in adapter used in tests.

## Ports and adapters

Alistair Cockburn's **hexagonal architecture** puts domain logic in the centre. It talks to the outside world only through **ports** (interfaces it defines). **Adapters** implement ports for a specific technology.

```text
   driving adapters                         driven adapters
 (REST controller, CLI, queue consumer)   (Postgres repo, Stripe client, SMTP)
            |                                        ^
            v                                        |
     [ inbound port ] -> DOMAIN / USE CASES -> [ outbound port ]
```

**Clean architecture** (Robert C. Martin) and **onion architecture** express the same **dependency rule**: source code dependencies point inward. Entities know nothing of frameworks, HTTP or SQL.

## Why it matters in design interviews

- Business rules are testable in milliseconds with fake adapters.
- You can replace infrastructure (move from REST to gRPC, from MySQL to DynamoDB) behind the port.
- It keeps vendor SDKs from leaking everywhere.

Costs: more files and indirection; for a CRUD service it is often overkill. Apply it where domain logic is rich.

```js run
// Domain use case depends only on ports (plain objects with methods).
function makePlaceOrder({ orders, payments, clock }) {
  return async function placeOrder({ customerId, amount }) {
    if (amount <= 0) throw new Error("invalid amount");
    const charge = await payments.charge(customerId, amount);
    const order = { id: "o" + (await orders.count() + 1), customerId, amount, chargeId: charge.id, at: clock.now() };
    await orders.save(order);
    return order;
  };
}
// In-memory adapters for tests (production would use Postgres + Stripe adapters).
const memOrders = () => { const rows = []; return { save: async o => rows.push(o), count: async () => rows.length, rows }; };
const fakePayments = { charge: async (c, a) => ({ id: `ch_${c}_${a}` }) };
const fixedClock = { now: () => "2026-01-01T00:00:00Z" };
const orders = memOrders();
const placeOrder = makePlaceOrder({ orders, payments: fakePayments, clock: fixedClock });
console.log(await placeOrder({ customerId: "c1", amount: 40 }));
console.log("stored:", orders.rows.length);
```

## Front-end angle

The same idea structures large React apps: domain logic and API clients as plain TS modules (ports), React components and hooks as adapters, so business rules are testable without rendering, and the data layer (REST, GraphQL, mocks) can be swapped.

## Exercise: swap an adapter

Write a `failingPayments` adapter whose `charge` rejects with `Error("card declined")`, and confirm `placeOrder` does **not** save an order. Print the error message and the stored count.

```js exercise id=sd-hex-adapter
function makePlaceOrder({ orders, payments }) {
  return async ({ customerId, amount }) => {
    const charge = await payments.charge(customerId, amount);
    await orders.save({ customerId, amount, chargeId: charge.id });
  };
}
const rows = [];
const orders = { save: async o => rows.push(o) };
const failingPayments = { charge: async () => ({ id: "TODO" }) }; // TODO reject instead
const placeOrder = makePlaceOrder({ orders, payments: failingPayments });
try { await placeOrder({ customerId: "c1", amount: 10 }); console.log("no error"); }
catch (e) { console.log(e.message); }
console.log("stored", rows.length);
```

```text expect id=sd-hex-adapter
card declined
stored 0
```

```js solution id=sd-hex-adapter
function makePlaceOrder({ orders, payments }) {
  return async ({ customerId, amount }) => {
    const charge = await payments.charge(customerId, amount);
    await orders.save({ customerId, amount, chargeId: charge.id });
  };
}
const rows = [];
const orders = { save: async o => rows.push(o) };
const failingPayments = { charge: async () => { throw new Error("card declined"); } };
const placeOrder = makePlaceOrder({ orders, payments: failingPayments });
try { await placeOrder({ customerId: "c1", amount: 10 }); console.log("no error"); }
catch (e) { console.log(e.message); }
console.log("stored", rows.length);
```

## Interview check

**Q: What is the dependency rule?**
> Source dependencies point inward: frameworks and infrastructure depend on the domain, never the reverse. The domain defines interfaces (ports) that outer layers implement.

**Q: Driving vs driven adapters?**
> Driving (primary) adapters call into the application: HTTP controllers, message consumers, CLIs. Driven (secondary) adapters are called by it: repositories, external API clients, message publishers.

**Q: When is hexagonal architecture overkill?**
> Thin CRUD services or short-lived prototypes with little domain logic; the indirection costs more than it saves. Use it where rules are complex, long-lived or need extensive testing.

**Q: How does it help a migration from REST to events?**
> Add an event-consumer driving adapter that calls the same use case port; the domain and outbound adapters do not change.

**Q: How does this map to Spring or Next.js?**
> Spring: controllers and JPA repositories are adapters; services with domain logic depend on interfaces. Next.js: route handlers/server actions are driving adapters calling plain use-case modules; data access sits behind repository modules.
