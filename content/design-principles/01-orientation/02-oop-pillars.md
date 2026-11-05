---
title: The four OOP pillars in TypeScript
description: Encapsulation, abstraction, inheritance and polymorphism, what TypeScript actually enforces, and abstract class versus interface.
minutes: 13
objectives:
  - Demonstrate each pillar with runnable TypeScript
  - Distinguish compile-time private from runtime #private
  - Choose between an abstract class and an interface
---

## Explain it like I'm 10

Object-oriented programming builds programs from objects that hold data and the actions on it. Four big ideas, the "pillars", describe how that is done well.

**Picture it:** a TV remote. You press buttons without seeing the wires (abstraction). You cannot poke the battery level directly to a silly number (encapsulation). A fancy remote is a kind of remote and still has all the basic buttons (inheritance). The "power" button works on a TV, a radio or a fan, each doing its own thing (polymorphism).

**Tiny example:** a bank account keeps its balance private, and the only way to change it is deposit or withdraw, which refuse to let the balance go below zero. That rule is an invariant the object protects.

**Words to know:**
- **Encapsulation**: hiding an object's data so only its own methods can change it.
- **Abstraction**: showing what something does, hiding how.
- **Inheritance**: one class reusing and extending another.
- **Polymorphism**: one call doing different things depending on the object.
- **Invariant**: a rule that must always be true, like "balance is never negative".
- **Interface / abstract class**: a type that lists methods to implement / a partly built base class.

## Encapsulation: protect invariants

Encapsulation is not "make fields private". It is **keeping an object's invariants true** by
forcing every change through methods that check them.

```typescript run
class Account {
  #balance = 0;                       // ES private field: enforced at runtime
  private history: number[] = [];     // TS private: erased at runtime, compile-time only

  deposit(amount: number) {
    if (amount <= 0) throw new Error("deposit must be positive");
    this.#balance += amount;
    this.history.push(amount);
  }
  withdraw(amount: number) {
    if (amount > this.#balance) throw new Error("insufficient funds");
    this.#balance -= amount;
    this.history.push(-amount);
  }
  get balance() { return this.#balance; }
}

const acc = new Account();
acc.deposit(100);
try { acc.withdraw(150); } catch (e) { console.log((e as Error).message); }
console.log(acc.balance);
console.log((acc as any).history.length); // TS private is reachable at runtime
console.log((acc as any)["#balance"]);    // #private is not
```

| Modifier | Enforced by | Escape hatch |
|---|---|---|
| `private` / `protected` | TypeScript compiler only | `as any`, plain JS callers |
| `#field` | JavaScript engine (ES2022) | none; not even subclasses see it |
| `readonly` | compiler only | none at runtime; use `Object.freeze` for runtime immutability |

## Abstraction: expose what, hide how

Callers depend on a small surface (`send(msg)`) and not on the mechanism (SMTP, retries, pools).

## Inheritance and polymorphism

Inheritance reuses implementation ("is-a"); polymorphism lets one call site work with many types.
In TypeScript, polymorphism is mostly **structural**: anything with the right shape fits.

```typescript run
abstract class Shape {
  abstract area(): number;                // subclasses must implement
  describe() { return `${this.constructor.name} area=${this.area().toFixed(2)}`; } // shared code
}
class Circle extends Shape { constructor(private r: number) { super(); } area() { return Math.PI * this.r ** 2; } }
class Rect extends Shape { constructor(private w: number, private h: number) { super(); } area() { return this.w * this.h; } }

const shapes: Shape[] = [new Circle(1), new Rect(2, 3)];
for (const s of shapes) console.log(s.describe());   // subtype polymorphism

// Structural typing: no 'implements' needed, the shape is enough
interface HasArea { area(): number }
const triangle = { area: () => 6 };
const total = [...shapes, triangle].reduce((sum, s: HasArea) => sum + s.area(), 0);
console.log(total.toFixed(2));
```

Other kinds of polymorphism you should name: **parametric** (generics, `Array<T>`) and **ad-hoc**
(overloads). TypeScript has overload *signatures*, but one implementation.

## Abstract class or interface?

| | Abstract class | Interface |
|---|---|---|
| Runtime existence | Yes (a JS class) | No, erased |
| Shared implementation | Yes | No |
| Multiple | One base class | Implement many |
| Constructor / state | Yes | No |
| `instanceof` check | Works | Not possible; use a type guard |

Rule of thumb: **interface for the contract, abstract class only when you genuinely share code and
state** among closely related subtypes. In Java the same advice holds, though Java 8+ `default`
methods blur the line:

```java
interface Notifier { void send(String msg); default void sendAll(java.util.List<String> m) { m.forEach(this::send); } }
abstract class BaseRepo<T> { protected final java.util.Map<String, T> store = new java.util.HashMap<>(); }
```

## Exercise: enforce an invariant

Build `Temperature` with a private `#kelvin` field. `setCelsius(c)` must reject values below absolute
zero (−273.15 °C) by throwing `"below absolute zero"`; `celsius` returns the current value.

```typescript exercise id=temperature
class Temperature {
  #kelvin = 273.15;
  setCelsius(c: number) {
    // TODO: validate and store
  }
  get celsius() { return Math.round((this.#kelvin - 273.15) * 100) / 100; }
}

const t = new Temperature();
t.setCelsius(25);
console.log(t.celsius);
try { t.setCelsius(-300); } catch (e) { console.log((e as Error).message); }
console.log(t.celsius);
```

```text expect id=temperature
25
below absolute zero
25
```

```typescript solution id=temperature
class Temperature {
  #kelvin = 273.15;
  setCelsius(c: number) {
    const k = c + 273.15;
    if (k < 0) throw new Error("below absolute zero");
    this.#kelvin = k;
  }
  get celsius() { return Math.round((this.#kelvin - 273.15) * 100) / 100; }
}

const t = new Temperature();
t.setCelsius(25);
console.log(t.celsius);
try { t.setCelsius(-300); } catch (e) { console.log((e as Error).message); }
console.log(t.celsius);
```

## Exercise: polymorphic payroll

Implement `Salaried` (monthly pay = annual / 12) and `Hourly` (hours * rate) so that `payroll`
prints each employee's pay rounded to an integer and the total.

```typescript exercise id=payroll
interface Employee { name: string; monthlyPay(): number }

class Salaried implements Employee {
  constructor(public name: string, private annual: number) {}
  monthlyPay() { return 0; } // TODO
}
class Hourly implements Employee {
  constructor(public name: string, private hours: number, private rate: number) {}
  monthlyPay() { return 0; } // TODO
}

const staff: Employee[] = [new Salaried("Ada", 120000), new Hourly("Bo", 80, 30)];
let total = 0;
for (const e of staff) { const p = Math.round(e.monthlyPay()); total += p; console.log(`${e.name}: ${p}`); }
console.log(`total: ${total}`);
```

```text expect id=payroll
Ada: 10000
Bo: 2400
total: 12400
```

```typescript solution id=payroll
interface Employee { name: string; monthlyPay(): number }

class Salaried implements Employee {
  constructor(public name: string, private annual: number) {}
  monthlyPay() { return this.annual / 12; }
}
class Hourly implements Employee {
  constructor(public name: string, private hours: number, private rate: number) {}
  monthlyPay() { return this.hours * this.rate; }
}

const staff: Employee[] = [new Salaried("Ada", 120000), new Hourly("Bo", 80, 30)];
let total = 0;
for (const e of staff) { const p = Math.round(e.monthlyPay()); total += p; console.log(`${e.name}: ${p}`); }
console.log(`total: ${total}`);
```

## Interview check

**Q: Is encapsulation the same as making fields private?**
> No. Private fields are a tool; encapsulation is guaranteeing invariants by routing all state changes
> through methods that validate them, so the object can never be observed in an invalid state.

**Q: What is the difference between TypeScript `private` and `#private`?**
> `private` is a compile-time check erased in the output; JS callers or `as any` can reach it.
> `#field` is an ES2022 runtime private, inaccessible from outside the class body, even to subclasses.

**Q: Abstract class or interface: how do you choose?**
> Interface for the contract (erased, multiple allowed, best for DI and testing). Abstract class only
> when related subtypes truly share state or implementation, accepting the single-inheritance limit.

**Q: Name three kinds of polymorphism.**
> Subtype (override via a base type), parametric (generics) and ad-hoc (overloading). TypeScript adds
> structural typing, so any object with the right shape is substitutable without `implements`.

**Q: Why can you not use `instanceof` with an interface?**
> Interfaces do not exist at runtime. Use a user-defined type guard (`x is Foo`) checking a property,
> or a discriminant field on a union.
