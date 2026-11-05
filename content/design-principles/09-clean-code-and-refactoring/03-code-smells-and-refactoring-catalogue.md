---
title: Code smells, anti-patterns and the refactoring catalogue
description: The smells reviewers name, the Fowler refactorings that cure them, and how to refactor safely in small behaviour-preserving steps.
minutes: 16
objectives:
  - Name the main smell families and their cures
  - Perform Extract Function, Replace Conditional with Polymorphism and Introduce Parameter Object
  - Describe a safe refactoring workflow on legacy code
---

## Explain it like I'm 10

A code smell is a hint that something in the code may be wrong. Refactoring means changing the structure of code without changing what it does, in small safe steps.

**Picture it:** a messy bedroom. A smell is the sock under the bed: not a disaster, but a hint. Refactoring is tidying one shelf at a time, checking you can still find everything, rather than throwing everything in a skip and starting over.

**Tiny example:** `inRange(value, min, max, inclusiveMin, inclusiveMax)` has fields that always travel together plus confusing true/false flags. Introduce a parameter object, a `Range` made with `Range.closed(0, 100)` or `Range.halfOpen(0, 10)`, and ask it `contains(n)` instead. A function that mostly uses another object's data has "feature envy"; move it to that object.

With legacy code, first add tests that capture current behaviour, then change in small steps, running tests each time.

**Words to know:**
- **Code smell**: a surface sign of a deeper design problem.
- **Refactoring**: restructuring without changing behaviour.
- **Long method / large class**: code that does too much.
- **Feature envy**: a method more interested in another class's data.
- **Parameter object**: grouping related arguments into one object.
- **Characterisation test**: a test that records what legacy code currently does.

## What refactoring is

Fowler (Refactoring, 2nd ed., 2018, examples in JavaScript): "a change made to the internal structure
of software to make it easier to understand and cheaper to modify **without changing its observable
behaviour**." Small steps, tests green after each, commit often. Refactoring and adding features are
separate "hats"; do not wear both in one commit.

## Smells and cures

| Smell (family) | Symptom | Typical refactorings |
|---|---|---|
| Long Function (bloater) | scrolling, comments describing blocks | Extract Function, Decompose Conditional |
| Large Class / God Object | many unrelated fields and imports | Extract Class, Move Function |
| Long Parameter List | 4+ args, boolean args | Introduce Parameter Object, Preserve Whole Object, Remove Flag Argument |
| Primitive Obsession | strings for money, emails, IDs | Replace Primitive with Object (value object) |
| Data Clumps | the same 3 fields travel together | Extract Class / parameter object |
| Repeated Switches (OO abuser) | same `switch (type)` in many places | Replace Conditional with Polymorphism |
| Feature Envy (coupler) | method uses another object's data more than its own | Move Function |
| Message Chains | `a.b().c().d()` | Hide Delegate, Move Function |
| Middle Man | class that only forwards | Remove Middle Man, Inline |
| Divergent Change (change preventer) | one class changes for many reasons | Split Phase, Extract Class (SRP) |
| Shotgun Surgery | one change edits many classes | Move Function, Combine into Class |
| Speculative Generality (dispensable) | unused hooks, params, abstractions | Collapse Hierarchy, Inline, Remove Dead Code |
| Duplicated Code | same knowledge twice | Extract Function, Pull Up Method |
| Mutable Data / Global Data | changes from anywhere | Encapsulate Variable, Separate Query from Modifier |

Architecture-level **anti-patterns** to name: Big Ball of Mud, God Object, Golden Hammer (one tool for
every problem), Lava Flow (dead code nobody dares remove), Copy-Paste Programming, Cargo Cult
(patterns without understanding), Anemic Domain Model, Distributed Monolith, Premature Optimisation.

## Replace Conditional with Polymorphism

```typescript run
// Before: repeated switch on type
type Bird = { type: "european" | "african" | "norwegian"; coconuts: number; voltage: number; nailed: boolean };
function speedV1(b: Bird) {
  switch (b.type) {
    case "european": return 35;
    case "african": return 40 - 2 * b.coconuts;
    case "norwegian": return b.nailed ? 0 : 10 + b.voltage / 10;
  }
}

// After: each variant owns its rule
interface Flyer { speed(): number }
const european = (): Flyer => ({ speed: () => 35 });
const african = (coconuts: number): Flyer => ({ speed: () => 40 - 2 * coconuts });
const norwegian = (voltage: number, nailed: boolean): Flyer => ({ speed: () => (nailed ? 0 : 10 + voltage / 10) });
const fromData = (b: Bird): Flyer => b.type === "european" ? european() : b.type === "african" ? african(b.coconuts) : norwegian(b.voltage, b.nailed);

const birds: Bird[] = [{ type: "european", coconuts: 0, voltage: 0, nailed: false }, { type: "african", coconuts: 2, voltage: 0, nailed: false }, { type: "norwegian", coconuts: 0, voltage: 100, nailed: false }];
console.log(birds.map(speedV1).join(), birds.map((b) => fromData(b).speed()).join());
```

The switch now exists **once**, in the factory at the boundary. (The example is adapted from Fowler's
own bird example.)

## Safe refactoring of legacy code

Michael Feathers (Working Effectively with Legacy Code, 2004) defines legacy code as code without
tests. Workflow:

1. Identify change points.
2. Find a **seam** (a place to alter behaviour without editing there: a parameter, an injected
   dependency, a module boundary).
3. Write **characterisation tests** that pin current behaviour, bugs included.
4. Refactor in tiny steps (IDE automated refactorings where possible); keep tests green.
5. Then change behaviour, test-first.

Large-scale: **strangler fig** (Fowler, 2004): route traffic through a facade, replace pieces behind
it incrementally (a classic path for migrating a legacy SPA to micro-frontends or Next.js page by
page). **Branch by abstraction** for replacing an internal library on trunk.

## Exercise: introduce a parameter object

`inRange(value, min, max, inclusiveMin, inclusiveMax)` is a data clump with flag arguments. Introduce
a `Range` class with `contains(n)`, constructed as `Range.closed(a, b)` (both inclusive) or
`Range.halfOpen(a, b)` (min inclusive, max exclusive).

```typescript exercise id=param-object
class Range {
  // TODO: private constructor + static closed/halfOpen + contains
  static closed(min: number, max: number) { return new Range(); }
  static halfOpen(min: number, max: number) { return new Range(); }
  contains(n: number) { return false; }
}

const pct = Range.closed(0, 100);
const idx = Range.halfOpen(0, 10);
console.log(pct.contains(0), pct.contains(100), pct.contains(101));
console.log(idx.contains(0), idx.contains(9), idx.contains(10));
```

```text expect id=param-object
true true false
true true false
```

```typescript solution id=param-object
class Range {
  private constructor(private min: number, private max: number, private maxInclusive: boolean) {}
  static closed(min: number, max: number) { return new Range(min, max, true); }
  static halfOpen(min: number, max: number) { return new Range(min, max, false); }
  contains(n: number) { return n >= this.min && (this.maxInclusive ? n <= this.max : n < this.max); }
}

const pct = Range.closed(0, 100);
const idx = Range.halfOpen(0, 10);
console.log(pct.contains(0), pct.contains(100), pct.contains(101));
console.log(idx.contains(0), idx.contains(9), idx.contains(10));
```

## Exercise: move the envious function

`invoiceLine` reaches into `product` for everything (feature envy). Move the logic into
`Product.lineTotal(qty)` (price × qty, minus 10% when qty ≥ `bulkFrom`), and make `invoiceLine`
delegate.

```typescript exercise id=feature-envy
class Product {
  constructor(public name: string, public price: number, public bulkFrom: number) {}
  // TODO: lineTotal(qty)
}

function invoiceLine(p: Product, qty: number) {
  const base = p.price * qty;
  const total = qty >= p.bulkFrom ? base * 0.9 : base;   // TODO: delegate to p.lineTotal(qty)
  return `${p.name} x${qty} = ${total}`;
}

const pen = new Product("pen", 2, 10);
console.log(invoiceLine(pen, 5));
console.log(invoiceLine(pen, 10));
console.log(typeof (pen as any).lineTotal);
```

```text expect id=feature-envy
pen x5 = 10
pen x10 = 18
function
```

```typescript solution id=feature-envy
class Product {
  constructor(public name: string, public price: number, public bulkFrom: number) {}
  lineTotal(qty: number) {
    const base = this.price * qty;
    return qty >= this.bulkFrom ? base * 0.9 : base;
  }
}

function invoiceLine(p: Product, qty: number) {
  return `${p.name} x${qty} = ${p.lineTotal(qty)}`;
}

const pen = new Product("pen", 2, 10);
console.log(invoiceLine(pen, 5));
console.log(invoiceLine(pen, 10));
console.log(typeof (pen as any).lineTotal);
```

## Interview check

**Q: Define refactoring precisely.**
> Changing internal structure to make code easier to understand and modify without changing observable
> behaviour, in small verified steps.

**Q: Name five code smells and their cures.**
> Long function (extract function), feature envy (move function), primitive obsession (value object),
> repeated switches (polymorphism), shotgun surgery (move and combine related code), long parameter
> list (parameter object).

**Q: How do you refactor code that has no tests?**
> Find seams, write characterisation tests that capture current behaviour, then refactor in tiny steps
> with automated IDE refactorings, keeping tests green; change behaviour only afterwards.

**Q: What is the strangler fig pattern?**
> Incrementally replacing a legacy system by routing requests through a facade and moving features to
> the new implementation one at a time until the old one can be removed.

**Q: How do you persuade a team to budget time for refactoring?**
> Tie it to delivery: refactor the code you are about to change (the "boy scout" / preparatory
> refactoring), measure lead time and defect rates in hot spots, and avoid big-bang rewrites.
