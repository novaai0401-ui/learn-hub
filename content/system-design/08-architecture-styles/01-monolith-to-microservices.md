---
title: Monolith, modular monolith, SOA and microservices
description: The spectrum of deployment and ownership boundaries, when to split, the distributed monolith trap and the strangler fig migration.
minutes: 15
objectives:
  - Compare monolith, modular monolith, SOA and microservices on coupling, deployment and operations
  - Find service boundaries with bounded contexts and data ownership
  - Migrate incrementally with the strangler fig pattern
---

## Explain it like I'm 10

A monolith is one big app deployed as a single piece. Microservices split it into many small apps that each own their own data and can be deployed alone. In between sit the modular monolith and older SOA. This lesson is about when splitting helps and how to do it safely.

Think of a restaurant. A monolith is one kitchen where every cook shares one fridge: easy to coordinate, but crowded as the staff grows. Microservices are separate food stalls, each with its own fridge: they work independently, but now they have to phone each other for ingredients, and calls can fail. If every stall still shares one fridge, you got the hassle without the freedom.

Tiny example: orders and billing both write to the same "payments" table. That is a warning sign: two services secretly coupled through shared data.

Words to know:
- **Monolith**: one application deployed as one unit.
- **Modular monolith**: one deployable split into clearly separated modules.
- **Microservices**: many small, independently deployable services.
- **Bounded context**: an area where a word has one clear meaning.
- **Distributed monolith**: services that must still change and deploy together.
- **Strangler fig**: replacing a monolith piece by piece behind a router.
- **Conway's law**: systems end up shaped like the teams that build them.

## The spectrum

| Style | Deploy unit | Data | Strengths | Costs |
|---|---|---|---|---|
| Monolith | one | one DB | simple dev, debugging, transactions | coupling grows; one scale/deploy unit |
| Modular monolith | one | one DB, schema per module | enforced module boundaries, cheap to run | discipline needed; still one deploy |
| SOA (classic) | several large services | often shared | reuse via ESB, enterprise integration | ESB becomes a smart-pipe bottleneck |
| Microservices | many small services | database per service | independent deploy/scale, team autonomy | network failures, distributed data, ops and observability cost |

Microservices are primarily an **organisational** scaling tool (Conway's law: systems mirror communication structures). If you do not have several teams blocked on each other, a modular monolith is usually the better start.

## Finding boundaries

- **Bounded contexts** (DDD): where a term has one meaning (Order in Sales vs Order in Shipping).
- **Data ownership:** one service owns writes to its data; others use its API or events. A shared database means shared coupling.
- **Change cadence and team ownership:** things that change together stay together.
- **Avoid entity services** (`CustomerService`, `ProductService` as CRUD wrappers): they produce chatty call chains.

## The distributed monolith

Symptoms: services must deploy together, synchronous call chains 5 deep, a shared database, shared domain library versions lockstep. You pay microservice costs without the benefits.

```js run
// Measure coupling: synchronous call depth and fan-out from a call graph.
const calls = {
  gateway: ["orders"],
  orders: ["customers", "inventory", "pricing"],
  pricing: ["catalog", "promotions"],
  promotions: ["customers"],
  inventory: [], customers: [], catalog: [],
};
function depth(svc, seen = new Set()) {
  if (seen.has(svc)) return Infinity; // cycle
  seen.add(svc);
  const d = Math.max(0, ...calls[svc].map(c => depth(c, new Set(seen))));
  return 1 + d;
}
console.log("sync depth from gateway:", depth("gateway"));
const availability = 0.999 ** (Object.keys(calls).length - 1);
console.log("if all 6 downstream calls are required at 99.9% each:", (availability * 100).toFixed(2) + "%");
```

## Strangler fig migration

```text
            +-- /orders/*  -> new orders service
client -> facade (gateway)
            +-- everything else -> monolith
then move route by route; the monolith shrinks until it can be removed
```

Steps: put a routing facade in front, carve one capability with its data (sync data via CDC during transition), switch traffic gradually (canary), repeat. Use an **anti-corruption layer** so the new model is not polluted by the legacy one.

## Exercise: detect a shared-database smell

Given services and the tables they write, print each table written by more than one service (sorted), with the writers, then `ok` if none.

```js exercise id=sd-shared-db
const writes = {
  orders: ["orders", "order_items", "customers"],
  customers: ["customers", "addresses"],
  billing: ["invoices", "orders"],
  shipping: ["shipments"],
};
// TODO
console.log("ok");
```

```text expect id=sd-shared-db
customers <- customers,orders
orders <- billing,orders
```

```js solution id=sd-shared-db
const writes = {
  orders: ["orders", "order_items", "customers"],
  customers: ["customers", "addresses"],
  billing: ["invoices", "orders"],
  shipping: ["shipments"],
};
const owners = {};
for (const [svc, tables] of Object.entries(writes)) for (const t of tables) (owners[t] ||= []).push(svc);
const shared = Object.keys(owners).filter(t => owners[t].length > 1).sort();
for (const t of shared) console.log(t, "<-", owners[t].sort().join(","));
if (!shared.length) console.log("ok");
```

## Interview check

**Q: Would you start a new product with microservices?**
> Usually not. Start with a well-modularised monolith; boundaries are unclear early, and microservices add network, data and operational costs. Split when team autonomy, independent scaling or deploy cadence demands it, along boundaries you have learned.

**Q: What is a distributed monolith?**
> Services that are deployed separately but must change, deploy or fail together because of shared databases, synchronous chains or shared libraries. It combines the costs of both styles.

**Q: Why database per service?**
> So each service owns its schema and can change it without coordinating, and so failures and load are isolated. Cost: no cross-service joins or transactions; use APIs, events, CQRS read models and sagas.

**Q: How does SOA differ from microservices?**
> Classic SOA centralised integration in an ESB with smart pipes, shared canonical models and enterprise-wide reuse. Microservices favour smart endpoints and dumb pipes, decentralised data and team-owned services.

**Q: How do you migrate a monolith safely?**
> Strangler fig behind a facade, one bounded context at a time, with data moved via CDC/dual reads, feature flags and canaries, an anti-corruption layer, and observability to compare old vs new behaviour.
