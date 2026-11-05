---
title: Classes and private fields
description: What class syntax desugars to, extends and super, static members, #private fields and accessors.
minutes: 13
objectives:
  - Explain classes as sugar over prototypes, and where they differ
  - Use extends/super correctly, including the derived-constructor rule
  - Use #private fields, static blocks and getters/setters
---

## Explain it like I'm 10

A class is a blueprint for making many objects of the same kind. In JavaScript, class is a neater way to write the prototype system underneath. Classes can extend other classes, have values shared by the class itself, and have truly private fields that outside code cannot see.

Picture a cookie cutter. The class is the cutter; each cookie is an object. A gingerbread-man cutter can be a special version of a basic person cutter (extends). Some details are baked inside the cookie where nobody can poke them (private fields).

Example: class BankAccount has a private #balance starting at 0. deposit(5) makes it 5. Code outside trying to read #balance gets a syntax error, so nobody can set it to a million.

**Words to know**
- **Class**: a blueprint for creating objects with shared methods.
- **Constructor**: the setup function that runs when a new object is made.
- **extends / super**: inherit from another class / call the parent's version.
- **#private field**: a field only code inside the class can read or write.
- **static**: a member that belongs to the class itself, not to each object.
- **Getter / setter**: methods that run when a property is read or assigned.

## Sugar, with sharp edges

A `class` still creates a constructor function whose `.prototype` holds the methods. But it is not *pure* sugar:

| Difference | Effect |
|---|---|
| Must be called with `new` | `Foo()` throws `TypeError` |
| Body is strict mode | unbound `this` is `undefined` |
| Methods are non-enumerable | `for...in` does not list them |
| Declarations are in the TDZ | not usable before the `class` line |
| Derived constructors | `this` is unavailable until `super()` returns |

```js run
class Animal {
  constructor(name) { this.name = name; }
  speak() { return `${this.name} makes a sound`; }
}
class Dog extends Animal {
  speak() { return `${super.speak()} (woof)`; }
}
const d = new Dog("Rex");
console.log(d.speak());
console.log(`${typeof Animal} ${Object.getPrototypeOf(Dog) === Animal} ${Object.getPrototypeOf(Dog.prototype) === Animal.prototype}`);
console.log(Object.keys(Animal.prototype).length); // 0 — methods are non-enumerable
try { Animal("x"); } catch (e) { console.log(e.constructor.name); }
```

`extends` sets up **two** chains: instance-side (`Dog.prototype → Animal.prototype`) and static-side (`Dog → Animal`), which is why static methods are inherited.

## Fields, #private and static

```js run
class Counter {
  static instances = 0;
  #count = 0;                       // truly private: not a property, not reflectable
  step = 1;                         // public field: own property on each instance
  static { Counter.label = "ctr"; } // static initialization block
  constructor() { Counter.instances++; }
  inc() { this.#count += this.step; return this; }
  get value() { return this.#count; }
  static isCounter(o) { return #count in o; }  // brand check
}
const c = new Counter().inc().inc();
console.log(`${c.value} ${Counter.instances} ${Counter.label}`);
console.log(JSON.stringify(c));                 // {"step":1} — #count is invisible
console.log(`${Counter.isCounter(c)} ${Counter.isCounter({})}`);
```

> Class fields are initialized **after** `super()` returns. So a base constructor that calls an overridden method sees the subclass fields as not yet set — a classic gotcha.

```js run
class Base { constructor() { this.init(); } init() {} }
class Child extends Base {
  tag = "child";
  init() { console.log(`init sees tag = ${this.tag}`); }
}
new Child();
```

## Arrow-function fields vs methods

`handle = () => {...}` creates one function **per instance** with `this` lexically bound (handy for callbacks), but it is not on the prototype, so it cannot be called via `super` and costs memory per instance.

## Exercise: bank account

Implement `Account` with a private `#balance`, `deposit(n)`, `withdraw(n)` that throws `Error("Insufficient funds")` when overdrawn, and a `balance` getter. `SavingsAccount extends Account` adds `addInterest(rate)` that deposits `balance * rate`.

```js exercise id=class-account
class Account {
  // TODO
}
class SavingsAccount extends Account {
  // TODO
}
const s = new SavingsAccount();
s.deposit(100);
s.addInterest(0.1);
try { s.withdraw(500); } catch (e) { console.log(e.message); }
s.withdraw(10);
console.log(`${s.balance} ${s instanceof Account} ${Object.keys(s).length}`);
```

```text expect id=class-account
Insufficient funds
100 true 0
```

```js solution id=class-account
class Account {
  #balance = 0;
  deposit(n) { this.#balance += n; }
  withdraw(n) {
    if (n > this.#balance) throw new Error("Insufficient funds");
    this.#balance -= n;
  }
  get balance() { return this.#balance; }
}
class SavingsAccount extends Account {
  addInterest(rate) { this.deposit(this.balance * rate); }
}
const s = new SavingsAccount();
s.deposit(100);
s.addInterest(0.1);
try { s.withdraw(500); } catch (e) { console.log(e.message); }
s.withdraw(10);
console.log(`${s.balance} ${s instanceof Account} ${Object.keys(s).length}`);
```

## Exercise: desugar a class

Rewrite this class with a constructor function and prototypes only (no `class` keyword), so the same log line prints: `class Shape { constructor(n){this.n=n} describe(){return "shape " + this.n} } class Square extends Shape { describe(){ return super.describe() + " square"; } }`.

```js exercise id=desugar-class
function Shape(n) { this.n = n; }
// TODO: Shape.prototype.describe, Square constructor, prototype linking
function Square(n) {}

const sq = new Square(4);
console.log(`${sq.describe()} ${sq instanceof Shape} ${sq.constructor === Square}`);
```

```text expect id=desugar-class
shape 4 square true true
```

```js solution id=desugar-class
function Shape(n) { this.n = n; }
Shape.prototype.describe = function () { return "shape " + this.n; };
function Square(n) { Shape.call(this, n); }
Square.prototype = Object.create(Shape.prototype);
Square.prototype.constructor = Square;
Square.prototype.describe = function () {
  return Shape.prototype.describe.call(this) + " square";
};
Object.setPrototypeOf(Square, Shape); // static inheritance, like extends

const sq = new Square(4);
console.log(`${sq.describe()} ${sq instanceof Shape} ${sq.constructor === Square}`);
```

## Interview check

**Q: Are classes just syntactic sugar?**
> Mostly: they build the same prototype structure. But they enforce `new`, run in strict mode, make methods non-enumerable, live in the TDZ, and support things with no ES5 equivalent: `#private` fields, `super` home objects, and subclassing built-ins like `Array` and `Error` properly.

**Q: Why must you call `super()` before using `this` in a derived constructor?**
> In a derived class the *base* constructor allocates the object. Until `super()` returns there is no `this`; touching it throws a `ReferenceError`.

**Q: `#private` vs `_convention` vs closures?**
> `_x` is just a public property. Closures give privacy but one function per instance. `#x` is enforced by the engine, shared methods stay on the prototype, and `#x in obj` gives a reliable brand check. Downside: Proxies wrapping such an instance break on `#` access.

**Q: Arrow-function class field vs method for an event handler?**
> Arrow field auto-binds `this` (good for passing `this.onClick` around) but is per-instance and not on the prototype (harder to mock/override, no `super`). Methods are shared; bind them where needed.
