---
title: The prototype chain
description: "[[Prototype]] vs .prototype, property lookup, shadowing, instanceof and what new really does."
minutes: 14
objectives:
  - Distinguish an object's [[Prototype]] from a function's .prototype property
  - Trace property lookup and shadowing along the chain
  - Explain the four steps of new and how instanceof works
---

## Explain it like I'm 10

Every object can have a hidden link to another object, its prototype. If you ask an object for something it does not have, JavaScript follows that link and asks the prototype, then the prototype's prototype, and so on. This is how objects share methods without each carrying its own copy.

Think of asking at home for a recipe. If you do not know it, you ask your parent; if they do not know, they ask grandma. Everyone can use grandma's recipe without copying it into their own book.

Example: a dog object has name "Rex" but no speak method. Its prototype, Animal, has speak. So rex.speak() works. If you give rex its own speak, that one is used first and hides grandma's.

**Words to know**
- **Prototype ([[Prototype]])**: the hidden link from an object to the object it inherits from.
- **.prototype**: a property on functions; objects made with new link to it.
- **Prototype chain**: the line of linked objects searched for a property.
- **Shadowing**: an object's own property hiding one with the same name further up.
- **new**: makes an object, links it to a prototype, runs the constructor, and returns it.
- **instanceof**: checks whether a prototype appears in an object's chain.

## Two different "prototypes"

1. **`[[Prototype]]`** — the hidden link every object has to another object (or `null`). Read it with `Object.getPrototypeOf(obj)` (legacy: `obj.__proto__`).
2. **`F.prototype`** — an ordinary property that *functions* have. It is the object that `new F()` will install as the new instance's `[[Prototype]]`.

They are related only through `new`.

```js run
function Animal(name) { this.name = name; }
Animal.prototype.speak = function () { return `${this.name} makes a sound`; };

const dog = new Animal("Rex");
console.log(`${Object.getPrototypeOf(dog) === Animal.prototype}`);   // true
console.log(dog.speak());                                           // found on the prototype
console.log(`${dog.hasOwnProperty("speak")} ${"speak" in dog}`);     // false true
console.log(Object.keys(dog));                                      // ["name"] — own only
```

## Lookup walks up; assignment stays local

Reading `obj.x` walks the chain until found or `null`. **Writing** `obj.x = v` creates/updates an *own* property on `obj` (unless the chain has a setter or a non-writable property with that name) — this is **shadowing**, and it is why instances do not accidentally modify shared prototype state.

```js run
const base = { greeting: "hi", shared: [] };
const child = Object.create(base);
child.greeting = "hello";          // shadows, base untouched
child.shared.push(1);              // mutates the SHARED array through the reference — classic bug
console.log(`${child.greeting} / ${base.greeting} / ${base.shared.length}`);
delete child.greeting;
console.log(child.greeting);       // hi — the shadow is gone, base shows through
```

## What new does

`new F(args)`:

1. Create a fresh object whose `[[Prototype]]` is `F.prototype`.
2. Call `F` with `this` bound to that object.
3. If `F` returns an **object**, that object is the result; otherwise the fresh object is.
4. (Hence) a missing `new` runs the function with `this` as `undefined`/global — pre-class code guarded with `if (!(this instanceof F)) return new F(...)`.

```js run
function manualNew(F, ...args) {
  const obj = Object.create(F.prototype);
  const ret = F.apply(obj, args);
  return typeof ret === "object" && ret !== null ? ret : obj;
}
function Point(x, y) { this.x = x; this.y = y; }
Point.prototype.len = function () { return Math.hypot(this.x, this.y); };
const p = manualNew(Point, 3, 4);
console.log(`${p.len()} ${p instanceof Point}`);
```

## instanceof

`a instanceof F` walks `a`'s chain looking for `F.prototype`. It is not about "created by F": you can satisfy it with `Object.create(F.prototype)` and break it by reassigning `F.prototype` after creation. `Symbol.hasInstance` can customize it.

```js run
class Even { static [Symbol.hasInstance](n) { return n % 2 === 0; } }
console.log(`${4 instanceof Even} ${5 instanceof Even}`);
```

## The chain of built-ins

`[]` → `Array.prototype` → `Object.prototype` → `null`. Functions: `f` → `Function.prototype` → `Object.prototype`. `Object.create(null)` gives a "dictionary" object with no `toString`, no `__proto__` — safe for user-supplied keys (no prototype pollution).

```js run
const dict = Object.create(null);
dict["__proto__"] = "safe";               // just a normal key now
dict.constructor = "also safe";
console.log(`${Object.getPrototypeOf(dict)} ${dict.__proto__} ${"toString" in dict}`);
```

## Exercise: implement instanceof

Write `isInstance(obj, F)` without using `instanceof`: walk the chain with `Object.getPrototypeOf`.

```js exercise id=my-instanceof
function isInstance(obj, F) {
  // TODO
  return false;
}
class A {}
class B extends A {}
class C {}
const b = new B();
console.log(`${isInstance(b, B)} ${isInstance(b, A)} ${isInstance(b, C)} ${isInstance(Object.create(null), A)} ${isInstance(null, A)}`);
```

```text expect id=my-instanceof
true true false false false
```

```js solution id=my-instanceof
function isInstance(obj, F) {
  if (obj === null || (typeof obj !== "object" && typeof obj !== "function")) return false;
  let proto = Object.getPrototypeOf(obj);
  while (proto !== null) {
    if (proto === F.prototype) return true;
    proto = Object.getPrototypeOf(proto);
  }
  return false;
}
class A {}
class B extends A {}
class C {}
const b = new B();
console.log(`${isInstance(b, B)} ${isInstance(b, A)} ${isInstance(b, C)} ${isInstance(Object.create(null), A)} ${isInstance(null, A)}`);
```

## Exercise: shared state bug

`Widget` instances are sharing one `listeners` array through the prototype. Fix it so each instance has its own, keeping `on` on the prototype.

```js exercise id=shared-prototype-state
function Widget(name) {
  this.name = name;
  // TODO
}
Widget.prototype.listeners = [];
Widget.prototype.on = function (evt) { this.listeners.push(evt); return this.listeners.length; };

const w1 = new Widget("a");
const w2 = new Widget("b");
w1.on("click"); w1.on("hover");
console.log(`${w2.on("focus")} ${w1.listeners.length} ${w1.hasOwnProperty("listeners")}`);
```

```text expect id=shared-prototype-state
1 2 true
```

```js solution id=shared-prototype-state
function Widget(name) {
  this.name = name;
  this.listeners = [];          // own per-instance state
}
Widget.prototype.on = function (evt) { this.listeners.push(evt); return this.listeners.length; };

const w1 = new Widget("a");
const w2 = new Widget("b");
w1.on("click"); w1.on("hover");
console.log(`${w2.on("focus")} ${w1.listeners.length} ${w1.hasOwnProperty("listeners")}`);
```

## Interview check

**Q: `__proto__` vs `prototype`?**
> `__proto__` (really `[[Prototype]]`) is the link an object has to its parent; `prototype` is a property on constructor functions that becomes the `[[Prototype]]` of instances created with `new`.

**Q: What are the steps of `new`?**
> Create an object linked to `F.prototype`, call `F` with that `this`, return the explicit object return value if there is one, otherwise the created object.

**Q: Why put methods on the prototype instead of in the constructor?**
> One shared function instead of one per instance — memory and allocation savings, and `instanceof`-style polymorphism. Data that is mutated must be per-instance, though.

**Q: What is prototype pollution?**
> Setting properties on `Object.prototype` via user input (`obj["__proto__"]["isAdmin"] = true` through a naive deep-merge). Mitigate with `Object.create(null)` dictionaries, `Map`, key allow-lists, or `Object.hasOwn` checks.

**Q: Does changing `F.prototype.x` affect existing instances?**
> Yes — lookup is live. Reassigning `F.prototype` to a new object does not affect existing instances (they keep the old link) but changes future ones.
