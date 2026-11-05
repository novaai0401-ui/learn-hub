---
title: Factory method and abstract factory
description: Decouple callers from concrete classes; factory method lets a subclass or function pick one product, abstract factory produces a consistent family.
minutes: 14
objectives:
  - Implement simple factory, factory method and abstract factory
  - Explain the difference between factory method and abstract factory
  - Use a factory to keep families of objects consistent (themes, platforms)
---

## Explain it like I'm 10

Creational patterns are about how objects get made. A factory hides which exact class is created, so the rest of the code does not need to know.

**Picture it:** you order "a drink" from a vending machine and press "cola". You do not build the can yourself. An abstract factory is like a themed party kit: pick "pirate" and you get matching plates, cups and hats, never a pirate cup with a princess plate.

**Tiny example:** a parser factory: give it "csv" and it returns a CSV parser; give it "kv" and you get a parser that turns "a=1;b=2" into an object; ask for "xml" and it says "unsupported". Adding xml later means registering one new parser, not editing every caller. For a UI kit, a "dark theme factory" makes a dark button and a dark checkbox that match.

**Words to know:**
- **Creational pattern**: a pattern about creating objects.
- **Factory method**: a function or method that decides which class to make.
- **Abstract factory**: an object that creates a whole family of related objects that belong together.
- **Concrete class**: an actual implementation, not just an interface.
- **Product**: the object the factory creates.
- **Registration**: adding new product types to the factory's list.

## The problem

`new ConcreteThing()` scattered across the code couples every caller to a concrete class and its
constructor arguments. Factories centralise the *decision of which class to create*.

| Variant | What it is |
|---|---|
| Simple factory (not GoF) | A function with a switch that returns one of several types |
| Factory method (GoF) | A creator defines `createX()`; subclasses (or injected functions) decide the concrete type |
| Abstract factory (GoF) | An object with **several** factory methods that create a **family** of related products that must match |

## Factory method

```typescript run
interface Transport { deliver(pkg: string): string }
class Truck implements Transport { deliver(p: string) { return `truck: ${p} by road`; } }
class Ship implements Transport { deliver(p: string) { return `ship: ${p} by sea`; } }

abstract class Logistics {
  protected abstract createTransport(): Transport;   // the factory method
  plan(pkg: string) {                                // business logic uses the product only via its interface
    const t = this.createTransport();
    return t.deliver(pkg);
  }
}
class RoadLogistics extends Logistics { protected createTransport() { return new Truck(); } }
class SeaLogistics extends Logistics { protected createTransport() { return new Ship(); } }

for (const l of [new RoadLogistics(), new SeaLogistics()]) console.log(l.plan("box-1"));

// Idiomatic TS: the factory method is just an injected function
const planWith = (create: () => Transport) => (pkg: string) => create().deliver(pkg);
console.log(planWith(() => new Ship())("box-2"));
```

## Abstract factory: families that must match

A UI kit where a dark button must never be paired with a light dialog, or a cross-platform app
(Windows vs macOS widgets). The client gets **one** factory and can only build consistent sets.

```typescript run
interface Button { render(): string }
interface Dialog { render(): string }
interface UiFactory { button(label: string): Button; dialog(title: string): Dialog }

const lightUi: UiFactory = {
  button: (l) => ({ render: () => `[light button ${l}]` }),
  dialog: (t) => ({ render: () => `<light dialog ${t}>` }),
};
const darkUi: UiFactory = {
  button: (l) => ({ render: () => `[dark button ${l}]` }),
  dialog: (t) => ({ render: () => `<dark dialog ${t}>` }),
};

function confirmScreen(ui: UiFactory) {     // never mentions a concrete theme
  return [ui.dialog("Delete?").render(), ui.button("OK").render()].join(" ");
}
console.log(confirmScreen(lightUi));
console.log(confirmScreen(darkUi));
```

In React the abstract factory often appears as a **context-provided component set** (a design system
`ThemeProvider` that supplies matching components). Java's classic example is
`DocumentBuilderFactory.newInstance()` and JDBC's `Connection` creating matching `Statement`s.

```java
// Java: static factory methods (Effective Java item 1) give names and can cache instances
public final class Money {
  private Money(long cents) { this.cents = cents; }
  private final long cents;
  public static Money ofCents(long c) { return new Money(c); }
  public static Money zero() { return ZERO; }
  private static final Money ZERO = new Money(0);
}
```

## Exercise: a parser factory with registration

Implement `createParser(kind)` returning an object with `parse(text)`. Support `"csv"` (split by
comma into an array of trimmed strings) and `"kv"` (`"a=1;b=2"` into an object). Unknown kinds throw
`"unsupported: <kind>"`.

```typescript exercise id=parser-factory
interface Parser { parse(text: string): unknown }

function createParser(kind: string): Parser {
  // TODO
  return { parse: () => null };
}

console.log(createParser("csv").parse("a, b ,c"));
console.log(createParser("kv").parse("a=1;b=2"));
try { createParser("xml"); } catch (e) { console.log((e as Error).message); }
```

```text expect id=parser-factory
[
  "a",
  "b",
  "c"
]
{
  "a": "1",
  "b": "2"
}
unsupported: xml
```

```typescript solution id=parser-factory
interface Parser { parse(text: string): unknown }

const parsers: Record<string, () => Parser> = {
  csv: () => ({ parse: (t) => t.split(",").map((s) => s.trim()) }),
  kv: () => ({ parse: (t) => Object.fromEntries(t.split(";").map((p) => p.split("="))) }),
};

function createParser(kind: string): Parser {
  const make = parsers[kind];
  if (!make) throw new Error(`unsupported: ${kind}`);
  return make();
}

console.log(createParser("csv").parse("a, b ,c"));
console.log(createParser("kv").parse("a=1;b=2"));
try { createParser("xml"); } catch (e) { console.log((e as Error).message); }
```

## Interview check

**Q: Factory method vs abstract factory?**
> Factory method is one method that creates one product, with the concrete type decided by a subclass
> or injected function. Abstract factory is an interface with several factory methods producing a
> family of related products that must be used together.

**Q: Why not just call `new` everywhere?**
> Callers become coupled to concrete classes and constructor signatures; changing the implementation
> or adding a variant means editing every call site. A factory centralises that decision (OCP, DIP).

**Q: What advantages do static factory methods have over constructors (Effective Java)?**
> They have names, can return cached instances or subtypes, can return an interface type, and can
> hide the implementation class entirely.

**Q: Where do you see abstract factory in front-end work?**
> Theme or platform component sets supplied via context, design system adapters (web vs native), and
> test factories that supply a consistent set of fakes.

**Q: When is a factory over-engineering?**
> When there is one concrete type and no realistic second one; a constructor or object literal is
> clearer. Introduce the factory when the second variant appears.
