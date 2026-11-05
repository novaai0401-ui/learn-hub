---
title: Polyfills - bind, map, reduce, Promise.all and compose
description: Write the spec-faithful polyfills interviewers ask for, and a compose that handles multiple arguments and async functions.
minutes: 15
objectives:
  - Polyfill Function.prototype.bind including partial args and new
  - Polyfill Array.prototype.map and reduce with holes and initial-value rules
  - Polyfill Promise.all and write compose/pipe variants
---

## Explain it like I'm 10

A polyfill is your own version of a built-in feature, written so it behaves exactly like the real thing. Interviewers ask you to write versions of bind, map, reduce and Promise.all to check you understand the fine print. Compose joins several functions into one pipeline.

Think of making a spare key by hand. It is only useful if it fits the lock exactly the same way the original does, including the awkward notches.

Example: your map on [1, , 3] (with a hole in the middle) must skip the hole, just like the real one. Your reduce on an empty list with no starting value must throw, just like the real one.

**Words to know**
- **Polyfill**: code that adds or imitates a built-in feature.
- **Spec-faithful**: following the official language rules exactly, including edge cases.
- **Hole (sparse array)**: a missing slot in an array, different from undefined.
- **Initial value**: reduce's optional starting accumulator.
- **Promise.all**: waits for all promises, keeps result order, rejects on the first failure.
- **compose**: combine functions so the output of one is the input of the next.

## What "spec-faithful" means here

Interviewers look for: correct `this` handling, `TypeError`s for invalid input, skipping holes in sparse arrays (`i in arr`), passing `(value, index, array)`, and the edge cases (empty arrays, `new` on bound functions). Name your versions `myX` and attach to prototypes only in demos; in real code, never patch built-ins you do not own.

```js run
// Why the edge cases matter:
const sparse = [1, , 3];
let visits = 0;
sparse.map(x => { visits++; return x; });
console.log(`map visits ${visits} of length ${sparse.length}`);
try { [].reduce((a, b) => a + b); } catch (e) { console.log(`${e.constructor.name}: empty reduce`); }
function Point(x, y) { this.x = x; this.y = y; }
const P = Point.bind(null, 1);
const p = new P(2);                       // new ignores the bound this
console.log(`${p.x},${p.y} ${p instanceof Point}`);
```

## Exercise: bind

Implement `Function.prototype.myBind(thisArg, ...preset)`: partial application, the returned function called with `new` must ignore `thisArg` and construct an instance of the original function.

```js exercise id=polyfill-bind
Function.prototype.myBind = function (thisArg, ...preset) {
  // TODO
  return this;
};
const user = { name: "ada" };
function greet(greeting, punct) { return `${greeting}, ${this.name}${punct}`; }
const hi = greet.myBind(user, "Hi");
console.log(hi("!"));
function Point(x, y) { this.x = x; this.y = y; }
Point.prototype.sum = function () { return this.x + this.y; };
const P = Point.myBind({ ignored: true }, 10);
const pt = new P(5);
console.log(`${pt.sum()} ${pt instanceof Point} ${"ignored" in pt}`);
```

```text expect id=polyfill-bind
Hi, ada!
15 true false
```

```js solution id=polyfill-bind
Function.prototype.myBind = function (thisArg, ...preset) {
  if (typeof this !== "function") throw new TypeError("myBind must be called on a function");
  const target = this;
  function bound(...args) {
    const isNew = this instanceof bound;     // called with new
    return target.apply(isNew ? this : thisArg, [...preset, ...args]);
  }
  if (target.prototype) bound.prototype = Object.create(target.prototype);
  return bound;
};
const user = { name: "ada" };
function greet(greeting, punct) { return `${greeting}, ${this.name}${punct}`; }
const hi = greet.myBind(user, "Hi");
console.log(hi("!"));
function Point(x, y) { this.x = x; this.y = y; }
Point.prototype.sum = function () { return this.x + this.y; };
const P = Point.myBind({ ignored: true }, 10);
const pt = new P(5);
console.log(`${pt.sum()} ${pt instanceof Point} ${"ignored" in pt}`);
```

## Exercise: map and reduce

Implement `myMap(cb, thisArg)` and `myReduce(cb, init)` as functions that use `this` as the array, exactly like the prototype methods (you would install them with `Array.prototype.myMap = myMap`; here we call them with `.call(arr, ...)` so built-ins stay untouched). Both skip holes; `myMap` keeps holes in the result; `myReduce` without `init` starts from the first present element and throws `TypeError("Reduce of empty array with no initial value")` if none.

```js exercise id=polyfill-map-reduce
function myMap(cb, thisArg) {
  // TODO
  return [];
}
function myReduce(cb, init) {
  // TODO
  return init;
}
const ctx = { k: 10 };
console.log(JSON.stringify(myMap.call([1, 2, 3], function (x, i) { return x * this.k + i; }, ctx)));
const mapped = myMap.call([1, , 3], x => x * 2);
console.log(`${mapped.length} ${1 in mapped} ${mapped[2]}`);
console.log(myReduce.call([1, 2, 3, 4], (a, b) => a + b));
console.log(myReduce.call([, 5, , 6], (a, b) => a * b));
console.log(JSON.stringify(myReduce.call(["a", "b"], (acc, x, i) => ({ ...acc, [x]: i }), {})));
try { myReduce.call([], (a, b) => a + b); } catch (e) { console.log(`${e.name}: ${e.message}`); }
```

```text expect id=polyfill-map-reduce
[10,21,32]
3 false 6
10
30
{"a":0,"b":1}
TypeError: Reduce of empty array with no initial value
```

```js solution id=polyfill-map-reduce
function myMap(cb, thisArg) {
  if (typeof cb !== "function") throw new TypeError(`${cb} is not a function`);
  const arr = Object(this);
  const len = arr.length >>> 0;
  const out = new Array(len);
  for (let i = 0; i < len; i++) {
    if (i in arr) out[i] = cb.call(thisArg, arr[i], i, arr);
  }
  return out;
}
function myReduce(cb, ...rest) {
  if (typeof cb !== "function") throw new TypeError(`${cb} is not a function`);
  const arr = Object(this);
  const len = arr.length >>> 0;
  let i = 0, acc;
  if (rest.length > 0) {
    acc = rest[0];
  } else {
    while (i < len && !(i in arr)) i++;
    if (i >= len) throw new TypeError("Reduce of empty array with no initial value");
    acc = arr[i++];
  }
  for (; i < len; i++) if (i in arr) acc = cb(acc, arr[i], i, arr);
  return acc;
}
const ctx = { k: 10 };
console.log(JSON.stringify(myMap.call([1, 2, 3], function (x, i) { return x * this.k + i; }, ctx)));
const mapped = myMap.call([1, , 3], x => x * 2);
console.log(`${mapped.length} ${1 in mapped} ${mapped[2]}`);
console.log(myReduce.call([1, 2, 3, 4], (a, b) => a + b));
console.log(myReduce.call([, 5, , 6], (a, b) => a * b));
console.log(JSON.stringify(myReduce.call(["a", "b"], (acc, x, i) => ({ ...acc, [x]: i }), {})));
try { myReduce.call([], (a, b) => a + b); } catch (e) { console.log(`${e.name}: ${e.message}`); }
```

> Note the `...rest` trick: `myReduce(cb, undefined)` must use `undefined` as the initial value, which `init === undefined` cannot distinguish from "not passed".

## Exercise: Promise.all

Implement `promiseAll(iterable)`: input order preserved, non-promises allowed, reject on the first rejection, resolve `[]` immediately for an empty input.

```js exercise id=polyfill-promise-all
function promiseAll(iterable) {
  // TODO
  return Promise.resolve([]);
}
const wait = (ms, v) => new Promise(r => setTimeout(r, ms, v));
console.log(JSON.stringify(await promiseAll([wait(20, "slow"), 7, wait(5, "fast")])));
console.log(JSON.stringify(await promiseAll([])));
try { await promiseAll([wait(20, 1), Promise.reject(new Error("first failure")), wait(5, 2)]); }
catch (e) { console.log(e.message); }
console.log(JSON.stringify(await promiseAll(new Set([wait(1, "a"), "b"]))));
```

```text expect id=polyfill-promise-all
["slow",7,"fast"]
[]
first failure
["a","b"]
```

```js solution id=polyfill-promise-all
function promiseAll(iterable) {
  return new Promise((resolve, reject) => {
    const items = Array.from(iterable);
    const results = new Array(items.length);
    let remaining = items.length;
    if (remaining === 0) return resolve(results);
    items.forEach((item, i) => {
      Promise.resolve(item).then(value => {
        results[i] = value;
        if (--remaining === 0) resolve(results);
      }, reject);
    });
  });
}
const wait = (ms, v) => new Promise(r => setTimeout(r, ms, v));
console.log(JSON.stringify(await promiseAll([wait(20, "slow"), 7, wait(5, "fast")])));
console.log(JSON.stringify(await promiseAll([])));
try { await promiseAll([wait(20, 1), Promise.reject(new Error("first failure")), wait(5, 2)]); }
catch (e) { console.log(e.message); }
console.log(JSON.stringify(await promiseAll(new Set([wait(1, "a"), "b"]))));
```

## compose, the interview version

The rightmost function may take **several arguments**; the rest are unary. `compose()` with no functions is identity. An async version awaits each step.

```js run
const compose = (...fns) =>
  fns.length === 0 ? x => x : fns.reduce((f, g) => (...args) => f(g(...args)));
const composeAsync = (...fns) => (...args) =>
  fns.slice(0, -1).reduceRight((p, f) => p.then(f), Promise.resolve(fns.at(-1)(...args)));

const add = (a, b) => a + b;
const double = x => x * 2;
const square = x => x * x;
console.log(compose(square, double, add)(1, 2));        // square(double(add(1,2))) = 36
console.log(compose()("identity"));
console.log(await composeAsync(async x => x + 1, async (a, b) => a * b)(3, 4));
```

## Interview check

**Q: What does `bind` do that `call`/`apply` do not?**
> It returns a new function with `this` (and leading arguments) permanently fixed, without calling it. A bound function's `this` cannot be re-bound, except that `new` overrides it.

**Q: Why check `i in arr` in a map polyfill?**
> The spec skips holes in sparse arrays: the callback is not called for missing indexes and the result keeps the hole. `arr[i] !== undefined` would wrongly skip real `undefined` values.

**Q: Why use `Promise.resolve(item)` inside a `Promise.all` polyfill?**
> To accept plain values and foreign thenables uniformly, and to guarantee asynchronous, spec-consistent adoption.

**Q: How does `compose` built with `reduce` work?**
> `fns.reduce((f, g) => (...args) => f(g(...args)))` nests functions so the last one runs first with all arguments, and each result flows leftward. This is exactly Redux's `compose`.
