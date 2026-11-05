---
title: GRASP and package (component) principles
description: Larman's nine GRASP principles for assigning responsibilities to classes, and Martin's six component principles (REP, CCP, CRP, ADP, SDP, SAP) with the instability and abstractness metrics you can compute.
minutes: 18
objectives:
  - Assign a responsibility with Information Expert, Creator, Controller and the other GRASP principles
  - State the three cohesion and three coupling principles for packages and the tension between them
  - Compute instability, abstractness and distance from the main sequence, and detect dependency cycles
---

## Explain it like I'm 10

This lesson covers two sets of rules. GRASP helps decide which class should own a job. Package principles help decide which classes go into which library and how libraries depend on each other.

**Picture it:** in a classroom, whoever has the register should take attendance (information expert). Whoever packs the lunchbox puts the sandwiches into it, because the box holds them (creator). At school level, put things that change together in the same cupboard, and make sure the often-changing cupboards lean on the ones that many others already lean on (hard to move, so "stable"), not the reverse.

**Tiny example:** an order knows its lines, so the order, not a separate helper, should compute its total. For packages: a library with 2 incoming and 6 outgoing dependencies has instability 6 divided by 8, which is 0.75, fairly unstable.

**Words to know:**
- **GRASP**: nine guidelines for assigning responsibilities, such as Information Expert, Creator, Controller, Low Coupling, High Cohesion, Polymorphism, Pure Fabrication, Indirection, Protected Variations.
- **Information expert**: give a job to the class that has the needed data.
- **Package / component**: a group of classes released together.
- **Acyclic dependencies**: no loops among packages.
- **Instability (I)**: outgoing divided by total dependencies.
- **Abstractness (A)**: share of abstract types in a package.
- **Main sequence**: the healthy line where A plus I is about 1.

## GRASP: who should own this responsibility?

SOLID tells you how to shape a class. **GRASP** (General Responsibility Assignment Software Patterns,
Craig Larman, *Applying UML and Patterns*) answers the question that comes first in an LLD
interview: *which class should do this?* There are nine.

| Principle | Rule | Example |
|---|---|---|
| **Information Expert** | Give the responsibility to the class that has the information to fulfil it | `Order.total()` sums its own lines; not `OrderService` reaching into `order.lines` |
| **Creator** | B creates A if B contains/aggregates A, records A, closely uses A, or has A's initialising data | `Order.addLine(sku, qty)` creates the `OrderLine` |
| **Controller** | The first object beyond the UI that receives a system operation: a use-case or facade controller | `CheckoutController.placeOrder()` / an application service; not the React button |
| **Low Coupling** | Choose the assignment that adds the fewest dependencies | prefer the option that does not import another module |
| **High Cohesion** | Keep each class's responsibilities focused and related | split `UserManager` that also formats emails |
| **Polymorphism** | When behaviour varies by type, put it in the types (not a switch) | `Shape.area()` instead of `switch (shape.kind)` |
| **Pure Fabrication** | Invent a class with no domain counterpart to keep cohesion and coupling right | `OrderRepository`, `PriceFormatter`, `EventBus` |
| **Indirection** | Put an intermediary between two things to decouple them | an adapter, a port, a message queue |
| **Protected Variations** | Wrap points of predicted variation or instability behind a stable interface | `PaymentGateway` interface in front of Stripe and Adyen |

How they relate to the rest of the track: Information Expert is tell-don't-ask, Polymorphism is OCP,
Protected Variations is the general principle behind OCP, DIP, adapter and information hiding
(Parnas), and Pure Fabrication is why repositories and services exist at all.

> **Tension to mention.** Information Expert can pull persistence or UI into a domain class ("the
> `Order` has the data, so `Order.saveToDb()`"). Larman's answer is that High Cohesion and Low Coupling
> override Expert there, so you create a Pure Fabrication (`OrderRepository`) instead.

```typescript run
// Before: an anemic Order and a service that does everything (violates Expert and Creator)
type LineData = { sku: string; qty: number; unitCents: number };
const serviceTotal = (order: { lines: LineData[] }) => order.lines.reduce((s, l) => s + l.qty * l.unitCents, 0);
console.log("service computes:", serviceTotal({ lines: [{ sku: "A", qty: 2, unitCents: 500 }] }));

// After: GRASP assignment
class OrderLine {                                            // Information Expert for its own subtotal
  constructor(readonly sku: string, readonly qty: number, readonly unitCents: number) {}
  subtotal() { return this.qty * this.unitCents; }
}
class Order {
  #lines: OrderLine[] = [];
  addLine(sku: string, qty: number, unitCents: number) {     // Creator: Order aggregates lines
    this.#lines.push(new OrderLine(sku, qty, unitCents));
    return this;
  }
  total() { return this.#lines.reduce((s, l) => s + l.subtotal(), 0); }   // Expert: delegates to lines
}
interface OrderRepository { save(o: Order): void }          // Pure Fabrication + Protected Variations
class PlaceOrderController {                                 // Controller: first object past the UI
  constructor(private repo: OrderRepository) {}
  place(items: LineData[]) {
    const o = new Order();
    for (const i of items) o.addLine(i.sku, i.qty, i.unitCents);
    this.repo.save(o);
    return o.total();
  }
}
const saved: Order[] = [];
const ctrl = new PlaceOrderController({ save: (o) => saved.push(o) });
console.log("controller places:", ctrl.place([{ sku: "A", qty: 2, unitCents: 500 }, { sku: "B", qty: 1, unitCents: 250 }]), "saved:", saved.length);
```

## Package (component) principles

Robert Martin's six principles (*Agile Software Development*, 2002; renamed "component principles" in
*Clean Architecture*, 2017) apply SOLID one level up, to the units you release: npm packages,
workspaces in a monorepo, Java modules and JARs, micro-frontends.

### Cohesion: what goes into a package

| Principle | Statement | Pulls towards |
|---|---|---|
| **REP**, Reuse/Release Equivalence | The granule of reuse is the granule of release: a reusable package must be versioned, released and documented as a unit | packages that make sense to consumers |
| **CCP**, Common Closure | Gather classes that change for the same reasons at the same times (SRP for packages) | bigger packages, organised for maintainers |
| **CRP**, Common Reuse | Do not force users to depend on things they do not use (ISP for packages) | smaller packages, organised for users |

The three conflict. Martin draws them as a **tension triangle**: favour REP and CCP and you get
packages that are easy to maintain, but every consumer re-releases on unrelated changes. Favour CCP
and CRP and you get releases that are hard to reuse. Young projects lean on CCP (developer
convenience). Mature, widely reused libraries lean on REP and CRP. The classic front-end example: a
`@company/utils` package violates CRP (you import `formatDate` and also pull in a charting helper
with a heavy dependency), so every consumer upgrades for changes it does not care about.

### Coupling: how packages depend on each other

| Principle | Statement | Check |
|---|---|---|
| **ADP**, Acyclic Dependencies | No cycles in the package dependency graph | a cycle means the packages must be built, versioned and released together; break it with DIP (move an interface) or a new package |
| **SDP**, Stable Dependencies | Depend in the direction of stability | `I(dependee) <= I(depender)` for every edge |
| **SAP**, Stable Abstractions | A package should be as abstract as it is stable | stable packages are mostly interfaces; unstable ones hold concrete code |

Metrics (per package):

```text
Ca  afferent coupling  = packages that depend ON this one (incoming)
Ce  efferent coupling  = packages this one depends on (outgoing)
I   instability        = Ce / (Ca + Ce)          0 = maximally stable, 1 = maximally unstable
A   abstractness       = abstract types / all types in the package
D   distance from the main sequence = |A + I - 1|  near 0 is good
    zone of pain:        A≈0, I≈0  concrete and heavily depended on (hard to change: a shared util, a DB schema)
    zone of uselessness: A≈1, I≈1  abstract and nobody depends on it (dead interfaces)
```

"Stable" here means **hard to change** because many things depend on it, not "rarely buggy". A
design-system package with 40 consumers is stable whether you like it or not. SDP says it must not
depend on a volatile feature package. SAP says it should expose abstractions (tokens, headless
primitives, interfaces) so it can be extended without being edited.

Tooling: `dependency-cruiser` or `madge --circular` for JS/TS, Nx `enforce-module-boundaries` lint
rules, ESLint `import/no-cycle`, ArchUnit and JDepend for Java. Turborepo and Nx both refuse to build
workspace graphs with cycles.

```typescript run
// Compute Ca, Ce, I and report SDP violations and cycles for a small monorepo.
const deps: Record<string, string[]> = {
  app: ["checkout", "catalog", "ui"],
  checkout: ["domain", "ui", "analytics"],
  catalog: ["domain", "ui"],
  ui: ["tokens"],
  analytics: ["checkout"],          // oops: creates checkout -> analytics -> checkout
  domain: [],
  tokens: [],
};
const pkgs = Object.keys(deps);
const ca = (p: string) => pkgs.filter((q) => deps[q].includes(p)).length;
const instability = (p: string) => { const out = deps[p].length, inc = ca(p); return out + inc === 0 ? 0 : out / (out + inc); };
for (const p of pkgs) console.log(p.padEnd(9), "Ca", ca(p), "Ce", deps[p].length, "I", instability(p).toFixed(2));
const sdp = pkgs.flatMap((p) => deps[p].filter((d) => instability(d) > instability(p)).map((d) => `${p}(${instability(p).toFixed(2)}) -> ${d}(${instability(d).toFixed(2)})`));
console.log("SDP violations:", sdp);
function findCycle(): string[] | null {
  const state = new Map<string, "visiting" | "done">();
  const stack: string[] = [];
  const visit = (p: string): string[] | null => {
    if (state.get(p) === "done") return null;
    if (state.get(p) === "visiting") return [...stack.slice(stack.indexOf(p)), p];
    state.set(p, "visiting"); stack.push(p);
    for (const d of deps[p]) { const c = visit(d); if (c) return c; }
    stack.pop(); state.set(p, "done");
    return null;
  };
  for (const p of pkgs) { const c = visit(p); if (c) return c; }
  return null;
}
console.log("cycle:", findCycle()?.join(" -> "));
```

Breaking that cycle, the two standard moves:

1. **Dependency inversion**: `checkout` defines an `AnalyticsPort` interface it owns and calls it;
   `analytics` implements it. The edge `checkout -> analytics` disappears and `analytics -> checkout`
   remains (or both depend on a tiny `analytics-contract` package).
2. **Extract a new package** holding what both need, so both depend on it instead of on each other.

## Exercise: a GRASP refactor

`ShoppingSession` computes a cart total by reaching into every item, and creates `CartItem`s that the
`Cart` should own. Move the logic so that `CartItem.subtotal()` is the Information Expert (unit price
× qty, minus `discountPct` percent), `Cart.add(name, unitPrice, qty, discountPct)` is the Creator, and
`Cart.total()` delegates. `ShoppingSession.checkout()` should only tell the cart. Totals are rounded
to 2 decimals.

```typescript exercise id=grasp-refactor
class CartItem {
  constructor(public name: string, public unitPrice: number, public qty: number, public discountPct: number) {}
  // TODO: subtotal()
}
class Cart {
  items: CartItem[] = [];
  // TODO: add(...) creating CartItem, total() delegating to items
}
class ShoppingSession {
  constructor(private cart: Cart) {}
  checkout(): string {
    // TODO: replace with this.cart.total()
    let t = 0;
    for (const i of this.cart.items) t += i.unitPrice * i.qty * (1 - i.discountPct / 100);
    return `pay ${Math.round(t * 100) / 100}`;
  }
}
const cart = new Cart();
(cart as any).add?.("pen", 1.5, 4, 0);
(cart as any).add?.("book", 20, 1, 10);
const s = new ShoppingSession(cart);
console.log(s.checkout());
console.log(typeof (CartItem.prototype as any).subtotal, typeof (Cart.prototype as any).total);
console.log(ShoppingSession.prototype.checkout.toString().includes("unitPrice") ? "session still envious" : "session tells");
```

```text expect id=grasp-refactor
pay 24
function function
session tells
```

```typescript solution id=grasp-refactor
class CartItem {
  constructor(public name: string, public unitPrice: number, public qty: number, public discountPct: number) {}
  subtotal() { return this.unitPrice * this.qty * (1 - this.discountPct / 100); }
}
class Cart {
  private items: CartItem[] = [];
  add(name: string, unitPrice: number, qty: number, discountPct: number) {
    this.items.push(new CartItem(name, unitPrice, qty, discountPct));
    return this;
  }
  total() { return Math.round(this.items.reduce((s, i) => s + i.subtotal(), 0) * 100) / 100; }
}
class ShoppingSession {
  constructor(private cart: Cart) {}
  checkout(): string { return `pay ${this.cart.total()}`; }
}
const cart = new Cart();
(cart as any).add?.("pen", 1.5, 4, 0);
(cart as any).add?.("book", 20, 1, 10);
const s = new ShoppingSession(cart);
console.log(s.checkout());
console.log(typeof (CartItem.prototype as any).subtotal, typeof (Cart.prototype as any).total);
console.log(ShoppingSession.prototype.checkout.toString().includes("unitPrice") ? "session still envious" : "session tells");
```

## Exercise: package metrics and the main sequence

Given each package's dependencies and its count of abstract and total types, implement `report()`
printing, per package, `I` and `D = |A + I - 1|` to 2 decimals, and a zone label: `"pain"` when
`A <= 0.2 && I <= 0.2`, `"useless"` when `A >= 0.8 && I >= 0.8`, otherwise `"ok"`. Then print each
SDP violation as `from -> to`, in dependency-list order.

```typescript exercise id=package-metrics
const deps: Record<string, string[]> = {
  web: ["core", "ui", "legacyUtils"],
  ui: ["contracts", "legacyUtils"],
  core: ["contracts", "legacyUtils", "flags"],
  flags: ["contracts", "legacyUtils", "vendorSdk", "remoteConfig"],
  contracts: [],
  legacyUtils: [],
  vendorSdk: [],
  remoteConfig: [],
  plugins: ["contracts", "web"],
  emptyApi: ["contracts"],
};
const types: Record<string, { abstract: number; total: number }> = {
  web: { abstract: 0, total: 10 }, ui: { abstract: 2, total: 10 }, core: { abstract: 3, total: 12 },
  flags: { abstract: 0, total: 6 }, contracts: { abstract: 9, total: 10 }, legacyUtils: { abstract: 0, total: 20 },
  vendorSdk: { abstract: 1, total: 2 }, remoteConfig: { abstract: 0, total: 3 }, plugins: { abstract: 0, total: 4 },
  emptyApi: { abstract: 5, total: 5 },
};
function report() {
  // TODO
}
report();
```

```text expect id=package-metrics
web I=0.75 D=0.25 ok
ui I=0.67 D=0.13 ok
core I=0.75 D=0.00 ok
flags I=0.80 D=0.20 ok
contracts I=0.00 D=0.10 ok
legacyUtils I=0.00 D=1.00 pain
vendorSdk I=0.00 D=0.50 ok
remoteConfig I=0.00 D=1.00 pain
plugins I=1.00 D=0.00 ok
emptyApi I=1.00 D=1.00 useless
SDP: core -> flags
```

```typescript solution id=package-metrics
const deps: Record<string, string[]> = {
  web: ["core", "ui", "legacyUtils"],
  ui: ["contracts", "legacyUtils"],
  core: ["contracts", "legacyUtils", "flags"],
  flags: ["contracts", "legacyUtils", "vendorSdk", "remoteConfig"],
  contracts: [],
  legacyUtils: [],
  vendorSdk: [],
  remoteConfig: [],
  plugins: ["contracts", "web"],
  emptyApi: ["contracts"],
};
const types: Record<string, { abstract: number; total: number }> = {
  web: { abstract: 0, total: 10 }, ui: { abstract: 2, total: 10 }, core: { abstract: 3, total: 12 },
  flags: { abstract: 0, total: 6 }, contracts: { abstract: 9, total: 10 }, legacyUtils: { abstract: 0, total: 20 },
  vendorSdk: { abstract: 1, total: 2 }, remoteConfig: { abstract: 0, total: 3 }, plugins: { abstract: 0, total: 4 },
  emptyApi: { abstract: 5, total: 5 },
};
function report() {
  const pkgs = Object.keys(deps);
  const ca = (p: string) => pkgs.filter((q) => deps[q].includes(p)).length;
  const I = (p: string) => { const ce = deps[p].length, a = ca(p); return ce + a === 0 ? 0 : ce / (ce + a); };
  for (const p of pkgs) {
    const A = types[p].abstract / types[p].total, i = I(p), D = Math.abs(A + i - 1);
    const zone = A <= 0.2 && i <= 0.2 ? "pain" : A >= 0.8 && i >= 0.8 ? "useless" : "ok";
    console.log(`${p} I=${i.toFixed(2)} D=${D.toFixed(2)} ${zone}`);
  }
  for (const p of pkgs) for (const d of deps[p]) if (I(d) > I(p)) console.log(`SDP: ${p} -> ${d}`);
}
report();
```

## Interview check

**Q: What is GRASP and how is it different from SOLID?**
> Larman's nine principles for deciding which class gets a responsibility: Information Expert,
> Creator, Controller, Low Coupling, High Cohesion, Polymorphism, Pure Fabrication, Indirection and
> Protected Variations. SOLID shapes classes and their dependencies; GRASP is the earlier step of
> assigning behaviour to classes in the first place, which is what an LLD interview tests.

**Q: Information Expert says the `Order` has the data, so should `Order` save itself to the database?**
> No. Expert is one force among several. Persistence in the domain class hurts cohesion and couples
> the domain to infrastructure, so you create a Pure Fabrication, a repository, behind an interface
> (Protected Variations). Expert is right for `total()`, wrong for `save()`.

**Q: What is a GRASP Controller, and is it an MVC controller?**
> The first object beyond the UI layer that receives and coordinates a system operation, either one
> per use case (`PlaceOrderHandler`) or a facade for the subsystem. It delegates to domain objects
> and holds no business rules. An MVC or HTTP controller often plays the role but should stay thin
> and call an application service.

**Q: Explain the Stable Dependencies and Stable Abstractions principles with metrics.**
> Instability `I = Ce / (Ca + Ce)`. SDP: every dependency should point to a package with lower or
> equal `I`, because depending on something volatile makes you volatile. SAP: stable packages (low
> `I`) should be abstract (high `A`) so they can be extended without edits. Plotting `A` against `I`,
> good packages sit near the line `A + I = 1`. A concrete, heavily used utils package sits in the
> zone of pain.

**Q: You find a dependency cycle between two packages in a monorepo. What do you do?**
> Show it with `madge --circular` or dependency-cruiser, then break it: invert one edge by moving an
> interface into the package that uses it (DIP), or extract what both share into a new package. Then
> add a lint rule (Nx module boundaries, `import/no-cycle`) to stop it coming back. Cycles force the
> packages to build and release together and defeat incremental builds.
