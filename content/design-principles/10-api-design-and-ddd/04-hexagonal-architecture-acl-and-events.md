---
title: Hexagonal and clean architecture, anti-corruption layers and in-process events
description: Ports and adapters at code level with an enforceable dependency rule, an anti-corruption layer that translates a foreign model, an in-process event bus, and how to judge extensibility against over-engineering.
minutes: 20
objectives:
  - Lay out a feature as domain, application, ports and adapters, and enforce the dependency rule mechanically
  - Build an anti-corruption layer that translates a legacy or vendor model into your domain language
  - Design in-process event-driven code (sync vs async dispatch, ordering, failure isolation, after-commit)
  - Decide when an extension point pays for itself
---

## Explain it like I'm 10

Hexagonal architecture (also called ports and adapters, or clean architecture) keeps business rules in the centre and pushes databases, web frameworks and other systems to the outside. The key rule: the inside never depends on the outside.

**Picture it:** a games console. The console (core) has ports. Controllers, TVs and headsets (adapters) plug into those ports. You can swap a controller without opening the console. An anti-corruption layer is a translator at the border who converts a foreign system's odd words into your own.

**Tiny example:** a "place order" use case needs "a place to save orders" (a port). In production a database adapter fills it; in tests an in-memory one does. An old CRM sends `TYP: "B2"` and a credit limit as the text "12,500.50"; the translator turns them into your `segment: "business"` and a number of cents, and refuses codes it does not know. An in-process event bus lets "order placed" trigger a confirmation email and loyalty points without the order code knowing they exist.

**Words to know:**
- **Port**: an interface the core defines.
- **Adapter**: code that connects a port to real technology.
- **Dependency rule**: dependencies point inward, toward the core.
- **Use case**: one action the application performs.
- **ACL**: anti-corruption layer, translating another model into yours.
- **Event bus**: in-process publish and subscribe.
- **Over-engineering**: layers that cost more than they help.

## Three names, one rule

| Style | Author | Picture |
|---|---|---|
| Hexagonal / ports and adapters | Alistair Cockburn, 2005 | the app in the middle; *ports* are its interfaces; *adapters* plug technology into them |
| Onion | Jeffrey Palermo, 2008 | concentric rings: domain model, domain services, application services, infrastructure |
| Clean architecture | Robert Martin, 2012 | entities, use cases, interface adapters, frameworks and drivers |

They share **the dependency rule**: source-code dependencies point **inwards only**. The domain
imports nothing from the outside. Frameworks, databases, HTTP, React and message brokers are details
at the edge.

```text
              driving (primary) adapters                 driven (secondary) adapters
   HTTP controller, CLI, React hook, test  ──▶  [ inbound port ]                [ outbound port ] ◀── Postgres repo, Stripe client,
                                               │  application (use cases)  │──▶ fake repo, Kafka publisher
                                               │        domain model       │
   Dependencies:  adapters ──▶ application ──▶ domain        application owns the outbound port interfaces
```

- **Inbound (driving) port**: the use-case API the outside calls, for example `PlaceOrder.execute(cmd)`.
- **Outbound (driven) port**: an interface the application needs and **owns**, for example
  `OrderRepository` or `PaymentGateway`. Infrastructure implements it. This is DIP.
- **Adapters** translate: HTTP JSON to a command, a domain object to SQL rows, a vendor error to a
  domain error.
- **Composition root**: the only place that knows every concrete class (`main.ts`, a Nest module,
  a Spring config).

A folder layout that makes the rule visible:

```text
src/orders/
  domain/        order.ts  money.ts  events.ts            (no imports outside domain/)
  application/   place-order.ts  ports.ts                 (imports domain/ only)
  adapters/
    in/http/     place-order.controller.ts                (imports application/)
    out/db/      pg-order.repository.ts                   (implements application/ports.ts)
    out/payments/stripe.gateway.ts                        (the only file importing 'stripe')
  main.ts        wiring                                    (imports everything)
```

### The use case, runnable

```typescript run
// domain/ : pure, framework-free
type Money = { cents: number; currency: string };
class Order {
  status: "pending" | "paid" | "failed" = "pending";
  constructor(readonly id: string, readonly customerId: string, readonly total: Money) {
    if (total.cents <= 0) throw new Error("total must be positive");
  }
  markPaid() { if (this.status !== "pending") throw new Error(`cannot pay a ${this.status} order`); this.status = "paid"; }
  markFailed() { this.status = "failed"; }
}

// application/ports.ts : interfaces OWNED by the application (outbound ports)
interface OrderRepository { save(o: Order): void; byId(id: string): Order | undefined }
interface PaymentGateway { charge(customerId: string, amount: Money, idempotencyKey: string): { ok: true; ref: string } | { ok: false; reason: "declined" | "unavailable" } }
interface IdGenerator { next(): string }

// application/place-order.ts : the inbound port + use case
type PlaceOrderCommand = { customerId: string; cents: number; currency: string };
type PlaceOrderResult = { orderId: string; status: Order["status"]; reason?: string };
class PlaceOrder {
  constructor(private orders: OrderRepository, private payments: PaymentGateway, private ids: IdGenerator) {}
  execute(cmd: PlaceOrderCommand): PlaceOrderResult {
    const order = new Order(this.ids.next(), cmd.customerId, { cents: cmd.cents, currency: cmd.currency });
    const r = this.payments.charge(order.customerId, order.total, order.id);
    if (r.ok) order.markPaid(); else order.markFailed();
    this.orders.save(order);
    return { orderId: order.id, status: order.status, reason: r.ok ? undefined : r.reason };
  }
}

// adapters/out : two interchangeable implementations of the same ports
class InMemoryOrders implements OrderRepository {
  private rows = new Map<string, Order>();
  save(o: Order) { this.rows.set(o.id, o); }
  byId(id: string) { return this.rows.get(id); }
}
const fakeGateway: PaymentGateway = { charge: (_c, amount) => (amount.cents > 10_000 ? { ok: false, reason: "declined" } : { ok: true, ref: "ch_1" }) };

// adapters/in/http : translates the wire format to a command and the result to a status code
function httpPlaceOrder(useCase: PlaceOrder, body: { customer_id: string; amount: string; currency?: string }) {
  const cents = Math.round(Number(body.amount) * 100);
  if (!Number.isFinite(cents)) return { status: 400, json: { error: "amount must be a number" } };
  const res = useCase.execute({ customerId: body.customer_id, cents, currency: body.currency ?? "USD" });
  return { status: res.status === "paid" ? 201 : 402, json: res };
}

// main.ts : composition root
let n = 0;
const orders = new InMemoryOrders();
const placeOrder = new PlaceOrder(orders, fakeGateway, { next: () => `o-${++n}` });
console.log(httpPlaceOrder(placeOrder, { customer_id: "c-1", amount: "25.00" }));
console.log(httpPlaceOrder(placeOrder, { customer_id: "c-1", amount: "250.00" }));
console.log(httpPlaceOrder(placeOrder, { customer_id: "c-1", amount: "abc" }).status, orders.byId("o-2")?.status);
```

The same `PlaceOrder` runs behind a REST controller, a GraphQL resolver, a queue consumer and a
unit test, because none of them is inside it.

### Enforcing the rule in code review and CI

A rule nobody checks erodes within months. Enforce it mechanically: `dependency-cruiser` rules,
ESLint `no-restricted-imports` or `import/no-restricted-paths`, Nx tags
(`scope:orders`, `type:domain` may depend only on `type:domain`), TypeScript project references
with one `tsconfig` per layer, and ArchUnit tests in Java.

```json
// .dependency-cruiser.js (excerpt) or the equivalent ESLint import/no-restricted-paths zones
{ "forbidden": [
  { "name": "domain-is-pure", "from": { "path": "/domain/" }, "to": { "pathNot": "/domain/" } },
  { "name": "app-not-adapters", "from": { "path": "/application/" }, "to": { "path": "/adapters/" } }
] }
```

Front-end version: the "domain" is often a set of pure modules (pricing, validation, permissions,
state machines), the application layer is hooks or thunks that orchestrate, and adapters are API
clients, `localStorage`, analytics SDKs and the React components themselves. **Feature-Sliced
Design** (layers `app > pages > widgets > features > entities > shared`, each importing only
downward) is a popular front-end codification of the same rule.

### What it costs

Ports and adapters add files and mapping code (domain object ↔ DTO ↔ row). For a CRUD screen that
mirrors a table, that mapping is pure overhead: use a transaction script and keep the framework.
Apply the full structure to the parts with real rules, multiple delivery mechanisms, or
infrastructure you expect to replace.

## Anti-corruption layer (ACL)

Evans (DDD, 2003): when your bounded context must talk to a system whose model you do not control
(a legacy ERP, a vendor API, another team's service with a different vocabulary), put a **translating
layer** between them so the foreign model never leaks into yours.

| | Adapter | Facade | Anti-corruption layer |
|---|---|---|---|
| Scope | one interface | a subsystem | a whole foreign bounded context |
| Translates | method shape | nothing; simplifies | **concepts**: names, units, codes, states, invariants, errors |
| Typical parts | one class | one class | facade(s) + adapters + translators, sometimes its own service |

What a real ACL translates:

- **Vocabulary**: legacy `CUST_TYP = "B2"` becomes `Customer.segment = "business"`.
- **Units and formats**: string amounts in dollars become `Money` in cents; `"20240501"` becomes a
  date.
- **State models**: the vendor's eleven statuses collapse to your four, with unknown codes failing
  loudly (or mapped to a safe default) instead of silently passing through.
- **Identity**: the foreign key becomes a reference your context understands.
- **Errors**: vendor error codes become domain outcomes (`declined`, `unavailable`).
- **Invariants**: inputs your domain would reject are rejected at the boundary.

```typescript run
// The legacy CRM's model (we do not control it)
type LegacyCustomer = { CUST_NO: string; NM: string; TYP: "R" | "B1" | "B2" | "X"; CRED_LMT: string; STAT: "A" | "S" | "C" | "P" };
// Our model
type Segment = "retail" | "business";
type CustomerStatus = "active" | "suspended" | "closed";
type Customer = { id: string; name: string; segment: Segment; creditLimitCents: number; status: CustomerStatus };

class CrmTranslationError extends Error {}
// The ACL: a translator plus a port-shaped facade. Nothing named CUST_* exists past this file.
const CustomerTranslator = {
  toDomain(l: LegacyCustomer): Customer {
    const segment: Record<string, Segment> = { R: "retail", B1: "business", B2: "business" };
    const status: Record<string, CustomerStatus> = { A: "active", P: "active", S: "suspended", C: "closed" };
    if (!segment[l.TYP]) throw new CrmTranslationError(`unknown customer type ${l.TYP} for ${l.CUST_NO}`);
    const limit = Number(l.CRED_LMT.replace(/,/g, ""));
    if (!Number.isFinite(limit) || limit < 0) throw new CrmTranslationError(`bad credit limit '${l.CRED_LMT}'`);
    return { id: `cust-${l.CUST_NO.replace(/^0+/, "")}`, name: l.NM.trim(), segment: segment[l.TYP], creditLimitCents: Math.round(limit * 100), status: status[l.STAT] };
  },
};
interface CustomerDirectory { find(id: string): Customer | undefined }        // our port
class LegacyCrmCustomerDirectory implements CustomerDirectory {               // the ACL facade
  constructor(private crm: { fetch(custNo: string): LegacyCustomer | null }) {}
  find(id: string) {
    const raw = this.crm.fetch(id.replace(/^cust-/, "").padStart(6, "0"));
    return raw ? CustomerTranslator.toDomain(raw) : undefined;
  }
}
const fakeCrm = { fetch: (no: string): LegacyCustomer | null => (({
  "000042": { CUST_NO: "000042", NM: " ACME Ltd ", TYP: "B2", CRED_LMT: "12,500.50", STAT: "P" },
  "000007": { CUST_NO: "000007", NM: "Bo", TYP: "X", CRED_LMT: "0", STAT: "A" },
} as Record<string, LegacyCustomer>)[no] ?? null) };
const directory = new LegacyCrmCustomerDirectory(fakeCrm);
console.log(directory.find("cust-42"));
console.log(directory.find("cust-99"));
try { directory.find("cust-7"); } catch (e) { console.log((e as Error).message); }
```

Where it lives: a module inside your service for small integrations; a separate service when several
consumers need the same translation or the foreign system is being replaced (the ACL then becomes the
seam of a **strangler fig** migration). In front ends, the API client layer that maps backend DTOs
into view models is a small ACL. A BFF that reshapes several legacy services is a large one.

Context-map vocabulary around it (DDD strategic design): **conformist** (you adopt the upstream model
as is: cheap, but their changes become yours), **customer/supplier** (you can negotiate the upstream
model), **open host service with a published language** (upstream offers a stable, documented
protocol, so a thin adapter suffices), **shared kernel** (a small shared model both teams change
together), and **anti-corruption layer** (you translate because the upstream model would damage yours).

## Event-driven design inside one codebase

Domain events are not only for Kafka. Inside a single process an **event bus** decouples a use case
from its side effects: placing an order should not know that loyalty points, analytics and a
confirmation email exist.

Decisions to make explicitly, because interviewers ask about each:

| Decision | Options and consequence |
|---|---|
| Dispatch timing | **synchronous** in the same call stack (simple, same transaction, a slow handler slows the use case) vs **queued/async** (microtask or job queue: isolation, but eventual consistency) |
| When to publish | only **after commit**; collect events on the aggregate, dispatch after `save` succeeds, or write them to an outbox |
| Failure | one handler failing must not stop the others or roll back the use case; log, retry, dead-letter |
| Ordering | per-aggregate order matters (`OrderPlaced` before `OrderCancelled`); across aggregates assume none |
| Re-entrancy | a handler that publishes inside dispatch: queue the new event, do not recurse |
| Typing | a discriminated union of event types gives exhaustive, typed handlers |
| Discoverability | the cost: "what happens when an order is placed?" is no longer readable in one function; keep a registry file and test the wiring |

```typescript run
type DomainEvent =
  | { type: "OrderPlaced"; orderId: string; customerId: string; cents: number }
  | { type: "PointsAwarded"; customerId: string; points: number };
type Handler<T extends DomainEvent["type"]> = (e: Extract<DomainEvent, { type: T }>) => void | Promise<void>;

class EventBus {
  private handlers = new Map<string, Handler<any>[]>();
  private queue: DomainEvent[] = [];
  private draining = false;
  failures: string[] = [];
  on<T extends DomainEvent["type"]>(type: T, h: Handler<T>) { this.handlers.set(type, [...(this.handlers.get(type) ?? []), h]); }
  // Queued dispatch: events published during dispatch run after the current one (no recursion),
  // in FIFO order, and each handler is isolated from the others' failures.
  async publish(...events: DomainEvent[]) {
    this.queue.push(...events);
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.queue.length) {
        const e = this.queue.shift()!;
        for (const h of this.handlers.get(e.type) ?? []) {
          try { await h(e); } catch (err) { this.failures.push(`${e.type}: ${(err as Error).message}`); }
        }
      }
    } finally { this.draining = false; }
  }
}

// Unit of work: events recorded during the use case are published only if the commit succeeds
async function placeOrder(bus: EventBus, log: string[], commitOk: boolean) {
  const pending: DomainEvent[] = [{ type: "OrderPlaced", orderId: "o-1", customerId: "c-1", cents: 4200 }];
  if (!commitOk) { log.push("rollback: nothing published"); return; }
  log.push("commit");
  await bus.publish(...pending);
}

const log: string[] = [];
const bus = new EventBus();
bus.on("OrderPlaced", (e) => { log.push(`email confirmation for ${e.orderId}`); });
bus.on("OrderPlaced", async (e) => { await bus.publish({ type: "PointsAwarded", customerId: e.customerId, points: Math.floor(e.cents / 100) }); log.push("loyalty handler done"); });
bus.on("OrderPlaced", () => { throw new Error("analytics endpoint down"); });
bus.on("PointsAwarded", (e) => { log.push(`notify ${e.customerId}: +${e.points} points`); });

await placeOrder(bus, log, false);
await placeOrder(bus, log, true);
console.log(log.join("\n"));
console.log("failures:", bus.failures);
```

Note the order in the output: the loyalty handler finishes **before** `PointsAwarded` is handled,
because the nested publish is queued rather than run recursively. That is the behaviour you want: a
handler never observes a half-finished cascade.

In-process events vs alternatives: a direct call is clearer when there is exactly one reaction that
must succeed for the use case to succeed (charging the card is not an event handler). Events fit
**optional, independent reactions** owned by other modules. Across services, the same events go
through an outbox and a broker, and handlers must become idempotent. In React, the same idea is a
store's listener middleware (RTK `createListenerMiddleware`) or a typed `mitt` emitter. Use it for
cross-feature reactions, not for parent-child communication, where props and callbacks are clearer.

## Extensibility vs over-engineering

Every extension point (interface, registry, plugin hook, config flag, event) has a price: more
indirection to read, more surface to keep compatible, and tests for combinations nobody uses. The
senior skill is choosing **which** axes to make extensible.

Add the extension point when at least one of these holds:

1. **A second real variant exists or is scheduled** (a second payment provider is in the roadmap,
   not "might one day").
2. **The boundary is to something you do not control** (vendor SDK, external API, browser storage):
   a port costs little and protects you (Protected Variations).
3. **You need a test seam** (clock, network, randomness). A function parameter is often enough.
4. **Change history says this axis moves**: the same file has been edited for the same kind of
   change three times (rule of three, applied to change).
5. **Other teams must extend without editing your code** (a design system, a plugin host, a
   micro-frontend shell). Then the extension API is the product, so version and document it.

Prefer the **cheapest form that works**, in this order: a parameter or callback, then an
interface with one implementation, then a registry or strategy map, then a plugin system with
discovery and lifecycle. Each step up should be justified by a real force.

Signs of over-engineering in review: one implementation behind an interface *and* a factory *and* a
registry; generic type parameters nobody varies; configuration options with no caller; "framework"
code inside an app; abstractions named after patterns (`AbstractHandlerFactoryProvider`) rather
than the domain. Signs of under-engineering: the same `switch` in five files, vendor types in domain
code, tests that need the network, and every feature touching a central god file.

Keep designs **easy to change rather than pre-generalised**: small modules, clear ownership, tests
and seams at the boundaries. Then the generalisation is cheap on the day it is needed.

## Exercise: an architecture rule checker

Implement `violations(imports)` for the layers `domain`, `application`, `adapters` and `main`. A file's
layer is the first path segment. Allowed dependencies: `domain` imports only `domain`; `application`
imports `domain` and `application`; `adapters` imports `application`, `domain` and `adapters`; `main`
imports anything. Additionally, only files under `adapters/` may import a third-party package (an
import that does not start with a layer name), and `react` is allowed only in `adapters/in/`. Print
each violation as `file -> import`, in input order.

```typescript exercise id=dependency-rule
const imports: [string, string][] = [
  ["domain/order.ts", "domain/money.ts"],
  ["domain/order.ts", "adapters/out/pg-order-repo.ts"],
  ["application/place-order.ts", "domain/order.ts"],
  ["application/place-order.ts", "stripe"],
  ["adapters/out/stripe-gateway.ts", "stripe"],
  ["adapters/out/stripe-gateway.ts", "application/ports.ts"],
  ["adapters/out/stripe-gateway.ts", "react"],
  ["adapters/in/checkout-page.tsx", "react"],
  ["application/ports.ts", "adapters/in/checkout-page.tsx"],
  ["main.ts", "adapters/out/stripe-gateway.ts"],
];
function violations(list: [string, string][]): string[] {
  return []; // TODO
}
console.log(violations(imports).join("\n"));
```

```text expect id=dependency-rule
domain/order.ts -> adapters/out/pg-order-repo.ts
application/place-order.ts -> stripe
adapters/out/stripe-gateway.ts -> react
application/ports.ts -> adapters/in/checkout-page.tsx
```

```typescript solution id=dependency-rule
const imports: [string, string][] = [
  ["domain/order.ts", "domain/money.ts"],
  ["domain/order.ts", "adapters/out/pg-order-repo.ts"],
  ["application/place-order.ts", "domain/order.ts"],
  ["application/place-order.ts", "stripe"],
  ["adapters/out/stripe-gateway.ts", "stripe"],
  ["adapters/out/stripe-gateway.ts", "application/ports.ts"],
  ["adapters/out/stripe-gateway.ts", "react"],
  ["adapters/in/checkout-page.tsx", "react"],
  ["application/ports.ts", "adapters/in/checkout-page.tsx"],
  ["main.ts", "adapters/out/stripe-gateway.ts"],
];
const LAYERS = ["domain", "application", "adapters", "main"] as const;
type Layer = (typeof LAYERS)[number];
const ALLOWED: Record<Layer, Layer[]> = {
  domain: ["domain"],
  application: ["domain", "application"],
  adapters: ["application", "domain", "adapters"],
  main: ["domain", "application", "adapters", "main"],
};
const layerOf = (path: string): Layer | null => {
  const head = path.split("/")[0].replace(/\.tsx?$/, "");
  return (LAYERS as readonly string[]).includes(head) ? (head as Layer) : null;
};
function violations(list: [string, string][]): string[] {
  return list.filter(([from, to]) => {
    const fromLayer = layerOf(from)!;
    const toLayer = layerOf(to);
    if (toLayer === null) {                                   // third-party package
      if (fromLayer === "main") return false;
      if (fromLayer !== "adapters") return true;
      return to === "react" && !from.startsWith("adapters/in/");
    }
    return !ALLOWED[fromLayer].includes(toLayer);
  }).map(([from, to]) => `${from} -> ${to}`);
}
console.log(violations(imports).join("\n"));
```

## Exercise: an anti-corruption translator

A shipping vendor returns tracking events with its own codes. Write `toShipmentStatus(events)` that
translates the **latest** event (by `ts`, an ISO string) into your domain status: vendor codes
`PU` and `IT` → `"in_transit"`, `OD` → `"out_for_delivery"`, `DL` → `"delivered"`, `EX` and `RT` →
`"exception"`. Events with code `INFO` carry no status and are ignored. No status-bearing events
gives `"pending"`. An unknown code throws `"unmapped vendor code <code>"` so it fails loudly at the
boundary instead of leaking into the domain.

```typescript exercise id=acl-translator
type VendorEvent = { code: string; ts: string; loc?: string };
type ShipmentStatus = "pending" | "in_transit" | "out_for_delivery" | "delivered" | "exception";
function toShipmentStatus(events: VendorEvent[]): ShipmentStatus {
  return "pending"; // TODO
}
console.log(toShipmentStatus([]));
console.log(toShipmentStatus([{ code: "PU", ts: "2024-05-01T08:00:00Z" }, { code: "IT", ts: "2024-05-01T20:00:00Z" }]));
console.log(toShipmentStatus([{ code: "DL", ts: "2024-05-03T09:00:00Z" }, { code: "OD", ts: "2024-05-03T07:00:00Z" }, { code: "INFO", ts: "2024-05-03T10:00:00Z" }]));
console.log(toShipmentStatus([{ code: "INFO", ts: "2024-05-01T00:00:00Z" }]));
console.log(toShipmentStatus([{ code: "IT", ts: "2024-05-02T00:00:00Z" }, { code: "RT", ts: "2024-05-04T00:00:00Z" }]));
try { toShipmentStatus([{ code: "ZZ", ts: "2024-05-01T00:00:00Z" }]); } catch (e) { console.log((e as Error).message); }
```

```text expect id=acl-translator
pending
in_transit
delivered
pending
exception
unmapped vendor code ZZ
```

```typescript solution id=acl-translator
type VendorEvent = { code: string; ts: string; loc?: string };
type ShipmentStatus = "pending" | "in_transit" | "out_for_delivery" | "delivered" | "exception";
const CODE_MAP: Record<string, ShipmentStatus | null> = {
  PU: "in_transit", IT: "in_transit", OD: "out_for_delivery", DL: "delivered", EX: "exception", RT: "exception", INFO: null,
};
function toShipmentStatus(events: VendorEvent[]): ShipmentStatus {
  for (const e of events) if (!(e.code in CODE_MAP)) throw new Error(`unmapped vendor code ${e.code}`);
  const bearing = events.filter((e) => CODE_MAP[e.code] !== null).sort((a, b) => a.ts.localeCompare(b.ts));
  return bearing.length ? (CODE_MAP[bearing[bearing.length - 1].code] as ShipmentStatus) : "pending";
}
console.log(toShipmentStatus([]));
console.log(toShipmentStatus([{ code: "PU", ts: "2024-05-01T08:00:00Z" }, { code: "IT", ts: "2024-05-01T20:00:00Z" }]));
console.log(toShipmentStatus([{ code: "DL", ts: "2024-05-03T09:00:00Z" }, { code: "OD", ts: "2024-05-03T07:00:00Z" }, { code: "INFO", ts: "2024-05-03T10:00:00Z" }]));
console.log(toShipmentStatus([{ code: "INFO", ts: "2024-05-01T00:00:00Z" }]));
console.log(toShipmentStatus([{ code: "IT", ts: "2024-05-02T00:00:00Z" }, { code: "RT", ts: "2024-05-04T00:00:00Z" }]));
try { toShipmentStatus([{ code: "ZZ", ts: "2024-05-01T00:00:00Z" }]); } catch (e) { console.log((e as Error).message); }
```

## Exercise: queued dispatch order

Implement `publish` on `MiniBus` so that events published *by a handler* are queued and handled after
the current event finishes (FIFO), and a throwing handler is recorded in `errors` without stopping the
others. Print the log.

```typescript exercise id=event-queue-order
class MiniBus {
  private hs = new Map<string, ((p: string) => void)[]>();
  errors: string[] = [];
  log: string[] = [];
  on(t: string, h: (p: string) => void) { this.hs.set(t, [...(this.hs.get(t) ?? []), h]); }
  publish(t: string, p: string) {
    for (const h of this.hs.get(t) ?? []) h(p); // TODO: queue nested publishes, isolate failures
  }
}
const bus = new MiniBus();
bus.on("A", (p) => { bus.log.push(`A1 ${p}`); bus.publish("B", p + "!"); bus.log.push("A1 end"); });
bus.on("A", () => { throw new Error("A2 failed"); });
bus.on("A", (p) => bus.log.push(`A3 ${p}`));
bus.on("B", (p) => bus.log.push(`B1 ${p}`));
bus.publish("A", "x");
console.log(bus.log.join(" | "));
console.log(bus.errors);
```

```text expect id=event-queue-order
A1 x | A1 end | A3 x | B1 x!
[
  "A2 failed"
]
```

```typescript solution id=event-queue-order
class MiniBus {
  private hs = new Map<string, ((p: string) => void)[]>();
  private queue: [string, string][] = [];
  private draining = false;
  errors: string[] = [];
  log: string[] = [];
  on(t: string, h: (p: string) => void) { this.hs.set(t, [...(this.hs.get(t) ?? []), h]); }
  publish(t: string, p: string) {
    this.queue.push([t, p]);
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.queue.length) {
        const [type, payload] = this.queue.shift()!;
        for (const h of this.hs.get(type) ?? []) {
          try { h(payload); } catch (e) { this.errors.push((e as Error).message); }
        }
      }
    } finally { this.draining = false; }
  }
}
const bus = new MiniBus();
bus.on("A", (p) => { bus.log.push(`A1 ${p}`); bus.publish("B", p + "!"); bus.log.push("A1 end"); });
bus.on("A", () => { throw new Error("A2 failed"); });
bus.on("A", (p) => bus.log.push(`A3 ${p}`));
bus.on("B", (p) => bus.log.push(`B1 ${p}`));
bus.publish("A", "x");
console.log(bus.log.join(" | "));
console.log(bus.errors);
```

## Interview check

**Q: What is the dependency rule in hexagonal and clean architecture, and how do you enforce it?**
> Source dependencies point inwards: adapters depend on the application, the application on the
> domain, and the domain on nothing external. Outbound ports are interfaces owned by the application
> and implemented by adapters (DIP). Enforce it with tooling, not goodwill: dependency-cruiser or
> ESLint restricted-path rules, Nx tags, TypeScript project references per layer, or ArchUnit in Java,
> running in CI.

**Q: Driving vs driven ports?**
> Driving (inbound) ports are the use-case API the outside world calls: controllers, CLI commands,
> queue consumers and tests are driving adapters. Driven (outbound) ports are what the application
> needs from the outside, such as repositories, payment gateways and clocks, implemented by driven
> adapters. Tests plug fakes into the driven side and call the driving side directly.

**Q: Anti-corruption layer vs adapter?**
> An adapter changes an interface's shape. An ACL protects a bounded context from a foreign model by
> translating concepts: vocabulary, units, codes, state models, identities, errors and invariants. It
> usually combines a facade, adapters and translators, and fails loudly on things it cannot map
> instead of letting them leak in.

**Q: In-process domain events: synchronous or asynchronous, and when do you publish?**
> Publish only after the state change commits, so handlers never react to a rolled-back change.
> Synchronous dispatch keeps it simple and transactional but couples latency and failure. Queued
> dispatch isolates handlers and avoids recursion but makes the reactions eventually consistent. In
> both cases isolate handler failures, preserve per-aggregate order, and use events only for
> optional reactions. A step the use case depends on should be a direct call.

**Q: How do you decide whether to add an extension point?**
> Add one when there is a real second variant, a boundary to something you do not control, a needed
> test seam, a change history showing the axis moves, or other teams who must extend without
> editing. Use the cheapest form that works (parameter, then interface, then registry, then plugin
> system). Otherwise keep the code small and well tested so the generalisation is cheap later.
