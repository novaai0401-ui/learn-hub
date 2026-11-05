---
title: call, apply and bind
description: Explicit this binding, borrowing methods, partial application and how bind really works (including new).
minutes: 12
objectives:
  - Use call/apply to borrow methods and set this explicitly
  - Use bind for permanent this and partial application
  - Implement bind from scratch, including the new case
---

## Explain it like I'm 10

Normally the value of this is decided by how a function is called. Three built-in tools let you decide it yourself. Two of them run the function right now with your chosen this; the third makes a new copy of the function where this is locked in for good, and can pre-fill some arguments too.

Picture a talking toy that says "Hi, I'm ___". With call and apply you press the button while telling it a name to say. With bind you glue a name tag on permanently, so every later press says the same name.

Example: greet says "Hi, " plus this.name. greet.call(sam) says "Hi, Sam". const hiAva = greet.bind(ava) makes a new function; calling hiAva() always says "Hi, Ava".

**Words to know**
- **call**: runs a function now with a chosen this and arguments listed one by one.
- **apply**: same as call, but takes the arguments as one list.
- **bind**: returns a new function with this (and maybe some arguments) fixed.
- **Partial application**: pre-filling some of a function's arguments to get a simpler function.
- **Method borrowing**: using one object's method on another object.

## The three

| | Calls now? | Arguments | Returns |
|---|---|---|---|
| `f.call(thisArg, a, b)` | yes | listed | f's result |
| `f.apply(thisArg, [a, b])` | yes | array (or array-like) | f's result |
| `f.bind(thisArg, a)` | **no** | pre-filled, more appended at call time | new function |

Since spread syntax, `apply` is mostly replaced by `f.call(obj, ...arr)` — except for array-likes without an iterator.

```js run
function introduce(greeting, punctuation) {
  return `${greeting}, I am ${this.name}${punctuation}`;
}
const dev = { name: "Dana" };
console.log(introduce.call(dev, "Hi", "!"));
console.log(introduce.apply(dev, ["Hello", "."]));
const hiDana = introduce.bind(dev, "Hey");       // partial application of greeting
console.log(hiDana("?"));
```

## Borrowing methods

Classic use: calling array methods on array-likes (`arguments`, `NodeList`, strings).

```js run
function argsToUpper() {
  return Array.prototype.map.call(arguments, (s) => s.toUpperCase());
}
console.log(argsToUpper("a", "b"));
console.log(Array.prototype.join.call("abc", "-"));      // a-b-c
console.log(`${Math.max.apply(null, [3, 9, 2])} ${Math.max(...[3, 9, 2])}`);
// Generic type tag — the reliable way to classify built-ins
console.log(Object.prototype.toString.call(null));
```

## bind details interviewers probe

* A bound function **cannot be rebound**: `f.bind(a).bind(b)` still uses `a`.
* `new boundFn()` **ignores** the bound `this` but **keeps** the bound arguments.
* `boundFn.name` is `"bound f"`, `boundFn.length` is the original arity minus pre-filled args.
* `bind` is the clean way to pass extra data to a callback without a closure: `el.addEventListener("click", handler.bind(null, id))`.

```js run
function Point(x, y) { this.x = x; this.y = y; }
const PointAt1 = Point.bind({ ignored: true }, 1);
const p = new PointAt1(2);
console.log(p);                                   // { "x": 1, "y": 2 }
console.log(`${PointAt1.name} ${PointAt1.length}`);  // bound Point 1

function f() { return this.tag; }
console.log(f.bind({ tag: "a" }).bind({ tag: "b" })());   // a
```

## Exercise: implement myBind

Add `Function.prototype.myBind` with these behaviors: fixed `this`, pre-filled arguments, appended call arguments, and correct `new` semantics (when called with `new`, ignore the bound `this` and make the result an instance of the original function).

```js exercise id=my-bind
Function.prototype.myBind = function (ctx, ...preset) {
  // TODO
  return this;
};

function greet(greeting, name) {
  if (this === undefined || this === null) return "no this";
  return `${greeting} ${name} from ${this.city}`;
}
const bound = greet.myBind({ city: "Oslo" }, "Hi");
console.log(bound("Ana"));
console.log(bound.call({ city: "Rome" }, "Bo"));   // bound this wins

function Pair(a, b) { this.a = a; this.b = b; }
const BoundPair = Pair.myBind({ unused: 1 }, 10);
const pair = new BoundPair(20);
console.log(`${pair.a} ${pair.b} ${pair instanceof Pair}`);
```

```text expect id=my-bind
Hi Ana from Oslo
Hi Bo from Oslo
10 20 true
```

```js solution id=my-bind
Function.prototype.myBind = function (ctx, ...preset) {
  const target = this;
  function bound(...args) {
    // `new bound()` → this is an instance created from bound.prototype (which chains to target.prototype)
    const calledWithNew = this instanceof bound;
    return target.apply(calledWithNew ? this : ctx, [...preset, ...args]);
  }
  if (target.prototype) bound.prototype = Object.create(target.prototype);
  return bound;
};

function greet(greeting, name) {
  if (this === undefined || this === null) return "no this";
  return `${greeting} ${name} from ${this.city}`;
}
const bound = greet.myBind({ city: "Oslo" }, "Hi");
console.log(bound("Ana"));
console.log(bound.call({ city: "Rome" }, "Bo"));

function Pair(a, b) { this.a = a; this.b = b; }
const BoundPair = Pair.myBind({ unused: 1 }, 10);
const pair = new BoundPair(20);
console.log(`${pair.a} ${pair.b} ${pair instanceof Pair}`);
```

## Exercise: borrow slice

Without spread or `Array.from`, convert the `arguments` object into a real array using a borrowed method, then return the sum of the arguments after the first.

```js exercise id=borrow-slice
function sumRest() {
  // TODO: borrow Array.prototype.slice to drop the first argument, then sum
  return 0;
}
console.log(`${sumRest(100, 1, 2, 3)} ${sumRest(1)}`);
```

```text expect id=borrow-slice
6 0
```

```js solution id=borrow-slice
function sumRest() {
  const rest = Array.prototype.slice.call(arguments, 1);
  return rest.reduce((a, b) => a + b, 0);
}
console.log(`${sumRest(100, 1, 2, 3)} ${sumRest(1)}`);
```

## Interview check

**Q: `call` vs `apply` vs `bind` in one sentence each.**
> `call` invokes with `this` and listed args; `apply` invokes with `this` and an array of args; `bind` returns a new function with `this` (and optionally leading args) fixed, without invoking.

**Q: What happens with `new` on a bound function?**
> The bound `this` is ignored (a fresh object is used), bound arguments are still prepended, and the result is an instance of the original constructor.

**Q: Can you `bind` an arrow function?**
> You can, and the pre-filled arguments work, but the `this` argument is ignored because arrows have lexical `this`.

**Q: Why is `Array.prototype.slice.call(arguments)` all over old code?**
> `arguments` is array-like, not an array; borrowing `slice` converts it. Today use rest parameters or `Array.from`.

**Q: Is `fn.bind(obj)` on every render a performance problem in React?**
> It allocates a new function each render, which breaks referential equality for memoized children. Prefer `useCallback` or a stable class-field arrow.
