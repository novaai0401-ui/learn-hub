---
title: Class members, modifiers and parameter properties
description: public/private/protected/readonly, parameter properties, TS private vs JS #private, and static members.
minutes: 12
objectives:
  - Apply public, private, protected and readonly correctly
  - Use parameter properties to cut constructor boilerplate
  - Explain why TS private is compile-time only while #private is enforced at runtime
---

## Explain it like I'm 10

TypeScript adds labels to class members saying who may use them: anyone, only the class, or the class and its children, plus read-only. It also has a shortcut to declare and fill a field straight from the constructor's inputs. Note these labels are checks only; JavaScript's own # private fields are truly hidden at runtime.

Think of a house. Public rooms anyone can visit; private rooms only the family; protected rooms the family and the grandchildren. But TypeScript's sign on the door is just a sign; # private is a real lock.

Example: constructor(private name: string) creates and sets this.name in one go. Outside code writing user.name gets a compile error.

**Words to know**
- **public / private / protected**: who may access a member.
- **readonly**: cannot be changed after construction.
- **Parameter property**: a constructor parameter with a modifier that becomes a field.
- **#private**: JavaScript's runtime-enforced private field.
- **static**: belongs to the class, not each instance.

## Modifiers are compile-time checks

```typescript run
class Account {
  public readonly id: string;
  protected balance = 0;
  private history: number[] = [];
  static count = 0;

  constructor(id: string) {
    this.id = id;
    Account.count++;
  }

  deposit(amount: number): this {
    this.balance += amount;
    this.history.push(amount);
    return this;
  }

  get summary(): string {
    return `${this.id}: ${this.balance} (${this.history.length} ops)`;
  }
}

const a = new Account("acc-1").deposit(50).deposit(25);
console.log(a.summary, Account.count);
// a.balance;      // error TS2445: Property 'balance' is protected
// a.id = "x";     // error TS2540: Cannot assign to 'id' because it is a read-only property
```

| Modifier | Visible from | Enforced at runtime? |
|---|---|---|
| `public` (default) | everywhere | n/a |
| `protected` | class + subclasses | no |
| `private` | the declaring class | **no** – `(a as any).history` works |
| `#field` | the declaring class | **yes** – real JS private field |
| `readonly` | assign only in declaration/constructor | no |

## Parameter properties

A modifier on a constructor parameter declares **and** assigns the field.

```typescript run
class Point {
  constructor(public readonly x: number, public readonly y: number, private label = "p") {}
  toString() { return `${this.label}(${this.x}, ${this.y})`; }
}

const p = new Point(3, 4);
console.log(String(p), Object.keys(p).join(","));
```

They are one of the few TS features that **emit code** (the assignments), which is why the
`erasableSyntaxOnly` flag (TS 5.8, used with Node's type stripping) forbids them, alongside `enum`
and runtime `namespace`.

## TS `private` vs `#private`

```typescript run
class Secretive {
  private soft = "visible via any";
  #hard = "truly hidden";
  reveal() { return this.#hard; }
}
const s = new Secretive();
console.log((s as any).soft);
console.log(JSON.stringify(s));
console.log(s.reveal());
```

`#hard` never appears in `JSON.stringify` or `Object.keys`, and accessing it from outside the class
body is a **syntax** error in JS itself.

## Exercise: bounded counter

Implement `Counter` with a parameter property `private readonly max: number`, a private `#value`
starting at 0, `inc()` that never exceeds `max` and returns `this`, and a getter `value`.

```typescript exercise id=bounded-counter
class Counter {
  // TODO: parameter property for max, #value field, inc(), get value()
  constructor(max: number) {}
  inc(): this { return this; }
  get value(): number { return -1; }
}

const c = new Counter(2);
c.inc().inc().inc();
console.log(c.value, Object.keys(c).join(","));
```

```text expect id=bounded-counter
2 max
```

```typescript solution id=bounded-counter
class Counter {
  #value = 0;
  constructor(private readonly max: number) {}
  inc(): this {
    if (this.#value < this.max) this.#value++;
    return this;
  }
  get value(): number { return this.#value; }
}

const c = new Counter(2);
c.inc().inc().inc();
console.log(c.value, Object.keys(c).join(","));
```

## Exercise: protected template

`Shape` has a protected `name` and a public `describe()` that uses the protected abstract-ish
`area()`. Make `Square` extend it, call `super` with `"square"`, and override `area`.

```typescript exercise id=protected-square
class Shape {
  constructor(protected name: string) {}
  protected area(): number { return 0; }
  describe(): string { return `${this.name} area=${this.area()}`; }
}

class Square extends Shape {
  constructor(private side: number) {
    super("shape"); // TODO: correct name
  }
  // TODO: override area
}

console.log(new Square(3).describe());
```

```text expect id=protected-square
square area=9
```

```typescript solution id=protected-square
class Shape {
  constructor(protected name: string) {}
  protected area(): number { return 0; }
  describe(): string { return `${this.name} area=${this.area()}`; }
}

class Square extends Shape {
  constructor(private side: number) {
    super("square");
  }
  protected override area(): number { return this.side * this.side; }
}

console.log(new Square(3).describe());
```

`override` (with `noImplicitOverride`) makes the compiler error if the base method is renamed.

## Interview check

**Q: Is a TS `private` field private at runtime?**
> No. It is erased; the property is an ordinary public JS property, reachable via `any`, bracket
> access and `JSON.stringify`. Use `#field` for hard privacy.

**Q: What does `constructor(private x: number) {}` compile to?**
> A constructor that runs `this.x = x`. Parameter properties emit code, so they are not allowed under
> `erasableSyntaxOnly`.

**Q: `readonly` vs `const`?**
> `const` is for variables; `readonly` is for properties. Both are shallow; `readonly` is compile-time
> only, so use `Object.freeze` for runtime guarantees.

**Q: Why enable `noImplicitOverride`?**
> It forces `override` on overriding members, so renaming or deleting the base method turns silent
> shadowing into a compile error.
