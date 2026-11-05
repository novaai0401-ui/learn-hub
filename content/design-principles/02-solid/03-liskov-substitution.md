---
title: Liskov Substitution Principle
description: Subtypes must honour the contract of their base type; Square extends Rectangle is the classic violation, and contracts explain why.
minutes: 13
objectives:
  - State LSP in terms of preconditions, postconditions and invariants
  - Reproduce the Rectangle/Square failure and fix it
  - Recognise LSP violations in real code (throwing overrides, readonly collections)
---

## Explain it like I'm 10

The Liskov Substitution Principle says that if code works with a general type, it must also work when you hand it any more specific version of that type. A child must keep the parent's promises.

**Picture it:** a sign says "any adult may drive this car". If someone's "adult" turns out to be a cardboard cut-out, the promise breaks. Being called an adult is not enough; it must behave like one.

**Tiny example:** a rectangle lets you set width and height separately. A square "is a" rectangle in maths, but if setting a square's width also changes its height, code that sets width to 5 and height to 4 expects area 20 and gets 16. Square should not extend Rectangle here.

Same with birds: if Bird has fly(), a Penguin subclass breaks callers. Split into flying and non-flying types.

**Words to know:**
- **Subtype**: a more specific type, such as a child class.
- **Substitution**: using a subtype wherever the base type is expected.
- **Contract**: what a type promises: inputs it accepts, outputs, rules.
- **Precondition / postcondition**: what must be true before a call / what is guaranteed after.
- **Violation**: a subtype that surprises code written for the base.

## Definition

Barbara Liskov (1987): if S is a subtype of T, objects of type T may be replaced with objects of
type S **without altering the correctness of the program**. Design-by-contract makes it concrete. A
subtype may:

| Rule | Subtype may... |
|---|---|
| Preconditions | not **strengthen** them (accept at least what the base accepts) |
| Postconditions | not **weaken** them (guarantee at least what the base guarantees) |
| Invariants | must preserve them |
| Exceptions | not throw new kinds the caller is not prepared for |

The type checker only verifies **signatures**. LSP is about **behaviour**, which no compiler checks.

## The Square problem

```typescript run
class Rectangle {
  constructor(protected w: number, protected h: number) {}
  setWidth(w: number) { this.w = w; }
  setHeight(h: number) { this.h = h; }
  area() { return this.w * this.h; }
}
class Square extends Rectangle {
  constructor(side: number) { super(side, side); }
  setWidth(w: number) { this.w = w; this.h = w; }   // keeps the square invariant...
  setHeight(h: number) { this.w = h; this.h = h; }  // ...but breaks Rectangle's postcondition
}

// Client written against Rectangle's contract: setWidth does not change the height.
function stretch(r: Rectangle) {
  r.setWidth(5);
  r.setHeight(4);
  return r.area();   // a Rectangle promises 20
}
console.log("rect:", stretch(new Rectangle(1, 1)));
console.log("square:", stretch(new Square(1)));   // 16: substitution changed correctness
```

A square *is a* rectangle in geometry, but a **mutable** Square is not substitutable for a mutable
Rectangle. Fixes: make shapes immutable (`withWidth` returns a new shape), or drop the hierarchy and
share an `area()` interface only.

```typescript run
interface Shape { area(): number }
class Rect implements Shape { constructor(readonly w: number, readonly h: number) {} area() { return this.w * this.h; } withWidth(w: number) { return new Rect(w, this.h); } }
class Sq implements Shape { constructor(readonly side: number) {} area() { return this.side ** 2; } }
const shapes: Shape[] = [new Rect(5, 4), new Sq(4)];
console.log(shapes.map((s) => s.area()).join(","));
```

## Violations you meet at work

- An override that throws `NotSupported` (Java's `Collections.unmodifiableList().add()` throws
  `UnsupportedOperationException`, a deliberate, documented LSP compromise).
- A `ReadonlyRepo extends Repo` whose `save` is a no-op. Callers believe data was saved.
- A subclass that requires a non-null argument where the base accepted `null` (strengthened
  precondition).
- In TypeScript: method parameters are checked **bivariantly**, so the compiler accepts an override
  whose parameter type is narrower, which is a type-level LSP hole. `strictFunctionTypes` fixes this
  only for function-typed *properties*, not for method syntax.

```typescript run
class Handler { handle(e: { type: string }) { return "base:" + e.type; } }
class ClickHandler extends Handler {
  // narrower parameter: compiles under method bivariance, but breaks substitutability
  handle(e: { type: string; x?: number }) { return "click at " + (e.x ?? "??"); }
}
const hs: Handler[] = [new Handler(), new ClickHandler()];
console.log(hs.map((h) => h.handle({ type: "keydown" })).join(" | "));
```

## Exercise: fix the bird hierarchy

`Penguin extends Bird` throws in `fly()`, so `migrate` crashes. Restructure: `Bird` has `name`;
an interface `Flyer` has `fly(): string`. `migrate` accepts only flyers. Print the results.

```typescript exercise id=lsp-birds
class Bird { constructor(public name: string) {} fly() { return `${this.name} flies`; } }
class Sparrow extends Bird {}
class Penguin extends Bird { fly(): string { throw new Error("penguins cannot fly"); } }

function migrate(birds: Bird[]) { return birds.map((b) => b.fly()); }

// TODO: restructure so this compiles conceptually and never throws.
const flyers = [new Sparrow("sparrow")];
console.log(migrate(flyers).join(", "));
const all = [new Sparrow("sparrow"), new Penguin("penguin")];
console.log(all.map((b) => b.name).join(", "));
try { migrate(all); console.log("no crash"); } catch (e) { console.log("crash"); }
```

```text expect id=lsp-birds
sparrow flies
sparrow, penguin
no crash
```

```typescript solution id=lsp-birds
class Bird { constructor(public name: string) {} }
interface Flyer { name: string; fly(): string }
class Sparrow extends Bird implements Flyer { fly() { return `${this.name} flies`; } }
class Penguin extends Bird { swim() { return `${this.name} swims`; } }

const isFlyer = (b: Bird): b is Bird & Flyer => typeof (b as any).fly === "function";
function migrate(birds: Flyer[]) { return birds.map((b) => b.fly()); }

const flyers = [new Sparrow("sparrow")];
console.log(migrate(flyers).join(", "));
const all: Bird[] = [new Sparrow("sparrow"), new Penguin("penguin")];
console.log(all.map((b) => b.name).join(", "));
try { migrate(all.filter(isFlyer)); console.log("no crash"); } catch (e) { console.log("crash"); }
```

## Interview check

**Q: Explain why Square extends Rectangle violates LSP.**
> Rectangle's contract says `setWidth` leaves the height alone. Square must change both to keep its
> invariant, so code written for Rectangle (set 5 by 4, expect 20) gets 16. The subtype weakened a
> postcondition.

**Q: State the contract rules of LSP.**
> Preconditions cannot be strengthened, postconditions cannot be weakened, invariants must be
> preserved, and no new unexpected exceptions may be thrown.

**Q: Does a type checker enforce LSP?**
> Only the signature part. Behavioural compatibility is up to you and your tests; a shared contract
> test suite run against every implementation is the practical enforcement.

**Q: Is throwing `UnsupportedOperationException` from an override an LSP violation?**
> Strictly yes; Java's unmodifiable collections accept it as a documented trade-off. Better designs
> split read and write interfaces (that is ISP solving an LSP problem).

**Q: Where is TypeScript unsound with respect to LSP?**
> Method parameters are bivariant even under `strictFunctionTypes`, so an override can narrow a
> parameter type and still compile. Declaring the member as a function-typed property gets
> contravariant checking.
