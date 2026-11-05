---
title: The four rules of this
description: this is decided at the call site, every time — default, implicit, explicit and new binding, in priority order.
minutes: 14
objectives:
  - Apply the four binding rules in priority order to any call expression
  - Explain why detached methods lose this and how to fix it
  - Predict this inside callbacks, nested functions and classes
---

## Explain it like I'm 10

Inside a function, the word this means "the thing I was called on". It is not fixed when you write the function; it is decided fresh each time someone calls it, by looking at how the call was written.

Imagine a walkie-talkie that says "me" when you press talk. Who "me" is depends on who is holding it right now. Hand it to a friend and "me" is your friend.

Example: dog.speak() makes this the dog. If you copy speak into a loose variable and call it on its own, nobody is holding it, so this becomes undefined (or the global object outside strict mode). You can also force a holder with call, or create a brand new holder with new.

Where the picture stops working: arrow functions do not get their own "me" at all; they borrow this from the code around them.

**Words to know**
- **this**: a hidden value for "the object this call is about".
- **Call site**: the exact place and way a function is called.
- **Default / implicit / explicit / new binding**: the four rules that decide this, in priority order.
- **Detached method**: a method pulled off its object, which loses its this.

## this is a hidden parameter

`this` is **not** lexical scope. It is an implicit argument filled in by the way a function is *called*. Look at the call site and apply, in this priority order:

1. **new binding** — `new f()` → `this` is the freshly created object.
2. **explicit binding** — `f.call(obj)`, `f.apply(obj)`, `f.bind(obj)()` → `this` is `obj`.
3. **implicit binding** — `obj.f()` → `this` is `obj` (the object *immediately* left of the dot).
4. **default binding** — plain `f()` → `undefined` in strict mode, `globalThis` in sloppy mode.

Arrow functions ignore all four: they have no `this` of their own and use the enclosing scope's (lexical `this`).

```js run
"use strict";
function who() { return this?.name ?? String(this); }

const alice = { name: "alice", who };
const bob = { name: "bob", inner: { name: "bob.inner", who } };

console.log(who());                       // undefined   (default, strict)
console.log(alice.who());                 // alice       (implicit)
console.log(bob.inner.who());             // bob.inner   (only the last dot matters)
console.log(who.call({ name: "explicit" }));  // explicit
console.log(new who().constructor === who ? "new object" : "?");  // new binding
```

## Losing this: the detached method

The number one bug: passing a method as a callback. `obj.method` evaluates to the function; the call later is plain → default binding.

```js run
"use strict";
class Counter {
  constructor() { this.count = 0; }
  inc() { this.count++; return this.count; }
}
const c = new Counter();
const detached = c.inc;
try {
  detached();                              // this is undefined
} catch (e) {
  console.log(`${e.name}: ${e.message}`);
}

// Fixes:
const bound = c.inc.bind(c);               // 1) bind once
console.log(`${bound()}`);
console.log(`${[1].map(() => c.inc())[0]}`);  // 2) arrow wrapper keeps the call-site dot
```

Equivalent React-era idiom: `onClick={this.handleClick}` loses `this`; either `this.handleClick = this.handleClick.bind(this)` in the constructor, or a class field arrow `handleClick = () => {…}`.

## Nested functions do not inherit this

```js run
"use strict";
const team = {
  name: "core",
  members: ["a", "b"],
  listOldStyle() {
    return this.members.map(function (m) {
      return `${this?.name}:${m}`;          // plain function → this is undefined here
    });
  },
  listArrow() {
    return this.members.map((m) => `${this.name}:${m}`);   // arrow inherits team
  },
};
console.log(team.listOldStyle().join(" "));
console.log(team.listArrow().join(" "));
```

Pre-arrow code used `const self = this` or `map(fn, thisArg)` — `Array.prototype.map` and friends accept a `thisArg` second parameter.

## Precedence proof

`bind` beats implicit; `new` beats `bind`:

```js run
"use strict";
function f() { return this; }
const boundToA = f.bind({ tag: "A" });
const holder = { tag: "holder", boundToA };
console.log(holder.boundToA().tag);        // A — bound this ignores the dot
console.log(new boundToA().tag ?? "fresh object");  // new ignores bind's this (but keeps bound args)
```

## Exercise: predict this

Fill in `expected` with the five outputs.

```js exercise id=predict-this
"use strict";
const results = [];
const obj = {
  name: "obj",
  regular() { return this?.name; },
  arrow: () => (typeof this === "undefined" ? "no-this" : "has-this"),
  nested() {
    const inner = () => this.name;
    return inner();
  },
};
const { regular } = obj;
results.push(obj.regular());                   // 1
results.push(regular());                       // 2
results.push(obj.arrow());                     // 3  (careful: what is `this` in the code that wraps this cell?)
results.push(obj.nested());                    // 4
results.push(regular.call({ name: "called" })); // 5
// TODO: predict
const expected = [];
console.log(JSON.stringify(results) === JSON.stringify(expected) ? "correct" : `nope: ${JSON.stringify(results)}`);
```

```text expect id=predict-this
correct
```

```js solution id=predict-this
"use strict";
const results = [];
const obj = {
  name: "obj",
  regular() { return this?.name; },
  arrow: () => (typeof this === "undefined" ? "no-this" : "has-this"),
  nested() {
    const inner = () => this.name;
    return inner();
  },
};
const { regular } = obj;
results.push(obj.regular());
results.push(regular());
results.push(obj.arrow());
results.push(obj.nested());
results.push(regular.call({ name: "called" }));
const expected = ["obj", undefined, "has-this", "obj", "called"];
console.log(JSON.stringify(results) === JSON.stringify(expected) ? "correct" : `nope: ${JSON.stringify(results)}`);
```

(Item 3 is `"has-this"` because the cell itself runs inside a wrapper function whose `this` is an object, not `undefined` — the arrow captures *that*. In a real ES module, top-level `this` is `undefined`.)

## Exercise: make the timer work

`Timer.start` schedules a tick via `setTimeout`. Fix it so `ticks` increments **without** converting `tick` to an arrow class field (use `bind` in the constructor).

```js exercise id=fix-timer-this
"use strict";
class Timer {
  constructor() {
    this.ticks = 0;
    // TODO: bind tick here
  }
  tick() { this.ticks++; }
  start() { setTimeout(this.tick, 0); }
}
const t = new Timer();
t.start();
await new Promise((r) => setTimeout(r, 0));
console.log(`${t.ticks}`);
```

```text expect id=fix-timer-this
1
```

```js solution id=fix-timer-this
"use strict";
class Timer {
  constructor() {
    this.ticks = 0;
    this.tick = this.tick.bind(this);
  }
  tick() { this.ticks++; }
  start() { setTimeout(this.tick, 0); }
}
const t = new Timer();
t.start();
await new Promise((r) => setTimeout(r, 0));
console.log(`${t.ticks}`);
```

## Interview check

**Q: How is `this` determined?**
> By the call site, at call time: `new` > explicit (`call`/`apply`/`bind`) > implicit (`obj.f()`) > default (`undefined` in strict, global in sloppy). Arrow functions have no own `this`.

**Q: Why does `setTimeout(obj.method, 0)` lose `this`?**
> Only the function reference is passed; the timer calls it as a plain function → default binding. Fix with `bind`, an arrow wrapper, or a class-field arrow.

**Q: What does `this` refer to in an arrow function defined at the top level of a module?**
> `undefined` — modules have no object `this`. In a classic browser script it would be `window`.

**Q: Can you rebind an arrow function's `this` with `call`?**
> No. `call`/`apply`/`bind` only pass arguments; the lexical `this` is fixed at creation.

**Q: Difference between `this` in a class method vs a class field arrow?**
> Methods live on the prototype and get `this` from the call site (so they can be detached and lost). Field arrows are created per instance in the constructor and capture the instance permanently — safer for callbacks, but one closure per instance.
