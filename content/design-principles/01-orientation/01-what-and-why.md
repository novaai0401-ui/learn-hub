---
title: What design principles and patterns are
description: Principles are forces you balance, patterns are named solutions to recurring problems, and interviews test whether you know when not to use them.
minutes: 10
objectives:
  - Tell a principle, a pattern, an idiom and an architecture style apart
  - Explain the one force behind most principles (managing change)
  - Know how this track is organised and what you need before starting
---

## Explain it like I'm 10

Design principles are rules of thumb that help code stay easy to change. Design patterns are well-known, named solutions to problems that keep coming up. Interviews check that you know them and, just as much, when not to use them.

**Picture it:** a kitchen. A principle is "keep knives in one drawer so anyone can find them". A pattern is a known recipe, like "how to make a white sauce", that many dishes reuse. A good cook does not use the white-sauce recipe for a salad.

The central trick behind most of them: find the part that is likely to change and keep it separate from the part that stays the same.

**Tiny example:** an online shop's tax rules change every year, but its checkout steps rarely do. Put tax rules in their own small piece so next year you change only that piece.

**Words to know:**
- **Principle**: a guideline that pulls a design in a good direction.
- **Pattern**: a named, reusable solution to a common design problem.
- **GoF**: the "Gang of Four" book that named 23 classic patterns.
- **What varies**: the part of a system likely to change.
- **Over-engineering**: adding structure you do not need yet.

## Why this track exists

Every non-trivial codebase is shaped by one pressure: **it will change**. Requirements move, teams
rotate, frameworks get replaced. Design principles are heuristics for keeping the *cost of change*
low; patterns are named, reusable shapes that experienced engineers reach for when a recurring problem
appears.

| Term | What it is | Example |
|---|---|---|
| Principle | A guideline you trade off against others | SRP, DRY, YAGNI, Law of Demeter |
| Pattern | A named solution to a recurring problem in a context | Strategy, Observer, Builder |
| Idiom | A language-specific way to express something | TS discriminated unions, React hooks |
| Architecture style | System-level organisation | Hexagonal, layered, micro-frontends |

The 1994 "Gang of Four" book (Gamma, Helm, Johnson, Vlissides) catalogued **23 patterns** in three
families: **creational** (how objects are made), **structural** (how they are composed) and
**behavioral** (how they collaborate). SOLID was assembled by Robert C. Martin around 2000; the
acronym itself was coined by Michael Feathers.

> Senior interviews rarely ask you to recite a pattern. They ask *why* a design is hard to change,
> what you would refactor, and what the trade-off of your fix is. A pattern applied where a function
> would do is marked down as over-engineering.

## The core move: find what varies and isolate it

Almost every pattern in this track is the same idea wearing a different hat: identify the part of the
code that changes for a different reason, and put it behind a stable interface.

```typescript run
// Before: pricing rules tangled into checkout. Each new rule edits this function.
function checkoutV1(total: number, customer: "regular" | "vip" | "staff"): number {
  if (customer === "vip") return total * 0.9;
  if (customer === "staff") return total * 0.7;
  return total;
}

// After: the varying part (the discount rule) sits behind an interface.
interface Discount { apply(total: number): number }
const none: Discount = { apply: (t) => t };
const percent = (p: number): Discount => ({ apply: (t) => t * (1 - p / 100) });

function checkoutV2(total: number, discount: Discount): number {
  return Math.round(discount.apply(total) * 100) / 100;
}

console.log(checkoutV1(200, "vip"), checkoutV2(200, percent(10)), checkoutV2(200, none));
```

The second version is not "better" in the abstract. It is better *if* discount rules change often.
If there will only ever be three hard-coded customer types, version 1 is simpler (KISS). That
judgement is what the rest of the track trains.

## How the track is organised

```text
01 Orientation        OOP pillars, composition over inheritance
02 SOLID              violation -> refactor for each letter
03 Core principles    DRY/KISS/YAGNI, coupling/cohesion, Demeter
04 Functional design  immutability, purity, functional core
05-07 GoF patterns    creational, structural, behavioral
08 Front-end patterns hooks, HOCs, render props, DI in TS
09 Clean code         naming, errors, smells, refactoring, testability
10 API design + DDD   entities, value objects, aggregates, events
11 Low-level design   parking lot, LRU, rate limiter, elevator, ...
12 Interview prep     rapid fire, scenarios, design questions
```

**Prerequisites:** comfortable TypeScript (interfaces, classes, generics, unions) and basic React.
Cells run TypeScript with types stripped (no type checker), so exercises check behaviour through
`console.log`. Where a Java interviewer might ask, a static Java snippet is shown alongside.

## Exercise: isolate what varies

`shippingCost` hard-codes carriers. Rewrite it so it takes a `Carrier` object with a `quote(kg)`
method, then implement `flat` (always 5) and `perKg` (2 per kg, rounded up to whole kg).

```typescript exercise id=isolate-varies
interface Carrier { quote(kg: number): number }

// TODO: implement these two carriers
const flat: Carrier = { quote: (kg) => 0 };
const perKg: Carrier = { quote: (kg) => 0 };

function shippingCost(kg: number, carrier: Carrier): number {
  return carrier.quote(kg);
}

console.log(shippingCost(1.2, flat));
console.log(shippingCost(1.2, perKg));
console.log(shippingCost(3, perKg));
```

```text expect id=isolate-varies
5
4
6
```

```typescript solution id=isolate-varies
interface Carrier { quote(kg: number): number }

const flat: Carrier = { quote: () => 5 };
const perKg: Carrier = { quote: (kg) => 2 * Math.ceil(kg) };

function shippingCost(kg: number, carrier: Carrier): number {
  return carrier.quote(kg);
}

console.log(shippingCost(1.2, flat));
console.log(shippingCost(1.2, perKg));
console.log(shippingCost(3, perKg));
```

## Interview check

**Q: What is the difference between a principle and a pattern?**
> A principle is a guideline you weigh against others (SRP vs KISS). A pattern is a named,
> reusable solution to a recurring problem in a specific context, with known consequences.

**Q: What are the three GoF pattern families?**
> Creational (object creation: factory, builder, singleton...), structural (composition: adapter,
> decorator, facade...) and behavioral (collaboration and responsibility: strategy, observer, state...).

**Q: What single force do most design principles address?**
> The cost of change. They aim to localise the effect of a change so one new requirement touches one
> place, and to make code easy to understand and test.

**Q: When would you push back on adding a pattern?**
> When there is only one variant and no evidence of a second, when the indirection costs more
> readability than it buys, or when a plain function or union type expresses the same thing.

**Q: How do patterns translate to a functional, TypeScript-first codebase?**
> Many collapse into language features: Strategy becomes a function parameter, Command a closure,
> Iterator a generator, Visitor an exhaustive switch on a discriminated union. The intent stays; the
> ceremony disappears.
