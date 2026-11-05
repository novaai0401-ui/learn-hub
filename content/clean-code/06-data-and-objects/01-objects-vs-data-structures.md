---
title: Objects versus data structures
description: The symmetry between adding operations and adding types, and how to avoid hybrids.
minutes: 11
objectives:
  - Explain the expression problem
  - Choose data plus functions or objects
  - Avoid hybrids and anemic models
---

## Explain it like I'm 10

There are two ways to organise data in code. An object hides its data and gives you actions to ask for. A data structure shows its data openly and lets outside functions work on it. Each makes some changes easy and others hard.

Think of a vending machine versus a fruit bowl. The machine hides its snacks; you press buttons. The bowl shows everything; anyone can grab and count. Adding a new kind of snack to the machine is easy; adding a new button to every machine is hard. With the bowl it is the reverse.

Tiny example: shapes as objects (`circle.area()`) make adding a Triangle easy, but adding `perimeter` means editing every shape. Shapes as plain data with an `area(shape)` switch make adding `perimeter` easy, but adding Triangle means editing every switch.

Words to know:
- **Encapsulation**: hiding data behind behaviour so outsiders cannot misuse it.
- **Expression problem**: the trade-off between adding new types easily and adding new operations easily.
- **Anemic domain model**: objects that only hold data with getters and setters, and no real behaviour.
- **DTO**: a "data transfer object", plain data for carrying values across a boundary.

## The symmetry

- A **data structure** exposes data and has no behaviour. Functions operate on it.
- An **object** hides data and exposes behaviour.

Neither is better. They trade: with data plus functions, **adding an operation is easy** (one new function) and adding a type is hard (edit every
function). With objects, **adding a type is easy** and adding an operation is hard (edit every class). This is the **expression problem**.

```typescript run
// Data + functions: a new operation touches nothing existing
type Discount = { kind: "percent"; rate: number } | { kind: "fixed"; cents: number };
const apply = (d: Discount, price: number) => (d.kind === "percent" ? price * (1 - d.rate) : price - d.cents);
const describe = (d: Discount) => (d.kind === "percent" ? `${d.rate * 100}% off` : `${d.cents}c off`);

// Objects: a new type touches nothing existing
interface Promo { apply(price: number): number; describe(): string }
class Bogo implements Promo {
  apply(price: number) { return price / 2; }
  describe() { return "buy one get one"; }
}
const p: Promo = new Bogo();
console.log(apply({ kind: "percent", rate: 0.5 }, 100), describe({ kind: "fixed", cents: 30 }));
console.log(p.apply(100), p.describe());
```

TypeScript discriminated unions, Python dataclasses with `match`, and Java sealed interfaces with records all support the data style idiomatically.

```java run
public class Main {
    sealed interface Discount permits Percent, Fixed {}
    record Percent(double rate) implements Discount {}
    record Fixed(int cents) implements Discount {}

    static double apply(Discount d, double price) {
        return switch (d) {
            case Percent p -> price * (1 - p.rate());
            case Fixed f -> price - f.cents();
        };
    }
    public static void main(String[] args) {
        System.out.println(apply(new Percent(0.5), 100));
    }
}
```

## Hybrids and anemia

The worst case is a **hybrid**: public fields and also behaviour, so neither side's benefits apply. Getters and setters for every field are this in disguise.
The **anemic domain model** is objects with no behaviour plus services holding all rules; fine for simple CRUD, poor when invariants matter. DTOs at
boundaries should be plain data on purpose.

## Exercise: add an operation

Add `perimeter` to the data-style shapes without changing `area`.

```typescript exercise id=perim
type Shape = { kind: "square"; side: number } | { kind: "rect"; w: number; h: number };
const area = (s: Shape) => (s.kind === "square" ? s.side ** 2 : s.w * s.h);
function perimeter(s: Shape): number {
  return 0; // TODO
}
const shapes: Shape[] = [{ kind: "square", side: 3 }, { kind: "rect", w: 2, h: 5 }];
console.log(shapes.map(area).join(), shapes.map(perimeter).join());
```

```text expect id=perim
9,10 12,14
```

```typescript solution id=perim
type Shape = { kind: "square"; side: number } | { kind: "rect"; w: number; h: number };
const area = (s: Shape) => (s.kind === "square" ? s.side ** 2 : s.w * s.h);
function perimeter(s: Shape): number {
  return s.kind === "square" ? 4 * s.side : 2 * (s.w + s.h);
}
const shapes: Shape[] = [{ kind: "square", side: 3 }, { kind: "rect", w: 2, h: 5 }];
console.log(shapes.map(area).join(), shapes.map(perimeter).join());
```

## Interview check

**Q: What is the expression problem?**
> Types and operations form a grid. Objects make new rows cheap, data plus functions make new columns cheap; neither makes both cheap.

**Q: When is a switch on type fine?**
> When types are stable and operations grow, and when a compiler checks exhaustiveness.

**Q: Why are auto-generated getters and setters not encapsulation?**
> The representation is still exposed. Encapsulation hides decisions behind behaviour.

**Q: What is an anemic domain model?**
> Data-only classes with rules in services. Bad when invariants are scattered, acceptable for simple CRUD.

**Q: What is a DTO's role?**
> Plain data crossing a boundary, deliberately free of behaviour, separate from the domain model.
