---
title: Composition over inheritance
description: Why deep class hierarchies break, the fragile base class problem, and how to build behaviour from small composed parts instead.
minutes: 13
objectives:
  - Explain the fragile base class problem with a concrete failure
  - Refactor an inheritance explosion into composed capabilities
  - State when inheritance is still the right tool
---

## Explain it like I'm 10

Inheritance builds new things as "a kind of" old things. Composition builds them by plugging small parts together. The advice "prefer composition" exists because deep family trees of classes become hard to change.

**Picture it:** Lego versus a carved wooden toy. With Lego, a car plus wings becomes a plane by adding pieces. With carved toys, you need a new carving for "flying car", "flying boat", "flying boat with sirens" and so on, and changing the base carving can crack all of them.

**Tiny example:** game characters that can fly, swim or shoot. Inheritance needs a class for each mix (FlyingSwimmer, SwimmingShooter...): with 3 abilities that is up to 2 times 2 times 2 = 8 classes. Composition gives three small parts, and a duck simply gets "flies" plus "swims". Also, a child class that leans on how its parent works inside can break: a counter that counts in both `add` and `addAll` counts every item twice, because the parent's `addAll` calls `add`.

Inheritance is still fine for a true, stable "is a kind of" relationship that is shallow.

**Words to know:**
- **Composition**: building behaviour by combining objects or functions.
- **Inheritance**: deriving a class from a parent class.
- **Class explosion**: needing a class for every combination of features.
- **Fragile base class**: a change in a parent class unexpectedly breaks children.
- **Capability**: one small, reusable piece of behaviour.

## The class explosion

Model game characters with inheritance: `Flyer`, `Swimmer`, then `FlyingSwimmer`, then a flying
swimmer that also shoots... Each combination needs a class, and behaviour lives in a single chain.

```text
            Character
           /    |     \
       Flyer Swimmer Shooter
        |  \   /  \
  FlyShoot FlySwim SwimShoot ...   2^n classes for n capabilities
```

## The fragile base class

A subclass depends on **implementation details** of its parent, not just its contract. The classic
Java example (Effective Java, item 18) is `InstrumentedHashSet` overriding `add` and `addAll`, where
`HashSet.addAll` internally calls `add`, so every element is counted twice.

```typescript run
class Collection {
  protected items: string[] = [];
  add(x: string) { this.items.push(x); }
  addAll(xs: string[]) { for (const x of xs) this.add(x); } // implementation detail: calls add()
}

class CountingCollection extends Collection {
  count = 0;
  add(x: string) { this.count++; super.add(x); }
  addAll(xs: string[]) { this.count += xs.length; super.addAll(xs); }
}

const c = new CountingCollection();
c.addAll(["a", "b", "c"]);
console.log("inheritance count:", c.count); // 6, not 3: the parent's internals leaked

// Composition: wrap and forward. We depend only on the public contract.
class CountingWrapper {
  count = 0;
  constructor(private inner: Collection) {}
  add(x: string) { this.count++; this.inner.add(x); }
  addAll(xs: string[]) { this.count += xs.length; this.inner.addAll(xs); }
}
const w = new CountingWrapper(new Collection());
w.addAll(["a", "b", "c"]);
console.log("composition count:", w.count);
```

The wrapper calls `inner.addAll`, which calls `inner.add`, **not** `w.add`, because there is no
virtual dispatch back into the wrapper. That is the safety composition buys.

## Compose capabilities

```typescript run
type Mover = { move(): string };
const flies: Mover = { move: () => "flies" };
const swims: Mover = { move: () => "swims" };

class Character {
  constructor(public name: string, private movers: Mover[], private attack?: () => string) {}
  act() {
    const moves = this.movers.map((m) => m.move()).join(" and ");
    return `${this.name} ${moves}${this.attack ? `, ${this.attack()}` : ""}`;
  }
}

const duck = new Character("duck", [flies, swims]);
const dragon = new Character("dragon", [flies], () => "breathes fire");
console.log(duck.act());
console.log(dragon.act());
```

Behaviour is now a runtime choice (you can even swap movers), there is no hierarchy to keep
consistent, and each capability is testable alone.

## When inheritance is fine

- A true, stable **is-a** relationship with shared invariants (`HttpError extends Error`).
- A framework requires it (`class X extends React.Component` in legacy code, `extends HttpServlet`).
- Template method, where the base class *designed* for extension documents its hooks.

Rule from Effective Java: "design and document for inheritance or else prohibit it". In Java mark
the class `final`; in TypeScript there is no `final`, so prefer not exporting a class meant to be
extended, or make the constructor private behind a factory.

## Exercise: build a logger by composition

Create `makeLogger(sinks, formatter)` returning `{ log(msg) }`. Each call formats the message once
and sends it to every sink. Use the provided sinks and the `upper` formatter.

```typescript exercise id=compose-logger
type Sink = (line: string) => void;
type Formatter = (msg: string) => string;

function makeLogger(sinks: Sink[], formatter: Formatter) {
  return {
    log(msg: string) {
      // TODO
    },
  };
}

const memory: string[] = [];
const toMemory: Sink = (l) => memory.push(l);
const toConsole: Sink = (l) => console.log("console:", l);
const upper: Formatter = (m) => `[INFO] ${m.toUpperCase()}`;

const logger = makeLogger([toConsole, toMemory], upper);
logger.log("started");
logger.log("ready");
console.log(memory.length, memory[1]);
```

```text expect id=compose-logger
console: [INFO] STARTED
console: [INFO] READY
2 [INFO] READY
```

```typescript solution id=compose-logger
type Sink = (line: string) => void;
type Formatter = (msg: string) => string;

function makeLogger(sinks: Sink[], formatter: Formatter) {
  return {
    log(msg: string) {
      const line = formatter(msg);
      for (const s of sinks) s(line);
    },
  };
}

const memory: string[] = [];
const toMemory: Sink = (l) => memory.push(l);
const toConsole: Sink = (l) => console.log("console:", l);
const upper: Formatter = (m) => `[INFO] ${m.toUpperCase()}`;

const logger = makeLogger([toConsole, toMemory], upper);
logger.log("started");
logger.log("ready");
console.log(memory.length, memory[1]);
```

## Interview check

**Q: What is the fragile base class problem?**
> A subclass relies on undocumented implementation details of its parent (for example that `addAll`
> calls `add`). A harmless change in the parent then silently breaks subclasses.

**Q: Why does composition avoid it?**
> The wrapper depends only on the public contract and receives no virtual calls back from the
> wrapped object, so internal changes in the component cannot re-enter the wrapper.

**Q: When do you still choose inheritance?**
> A stable is-a relationship with shared invariants, a class explicitly designed and documented for
> extension (template method), or a framework requirement.

**Q: What does "has-a vs is-a" have to do with this?**
> Inheritance models is-a and fixes it at compile time; composition models has-a and lets you
> combine and swap behaviours at runtime, avoiding a combinatorial number of subclasses.

**Q: How has React embodied this principle?**
> The React docs have long recommended composition (children, props, hooks) over component
> inheritance; Meta reported finding no use case for component inheritance hierarchies.
