---
title: Hoisting and the temporal dead zone
description: What the engine does in the creation phase, why functions can be called before they are defined, and why let/const throw instead.
minutes: 12
objectives:
  - Describe the two-phase model (creation vs execution) behind hoisting
  - Distinguish function declarations, function expressions and class declarations
  - Explain the TDZ and why typeof is not safe inside it
---

## Hoisting is a consequence, not a feature

Before a scope executes, the engine **scans it for declarations** and registers them in the environment record. Then execution begins. "Hoisting" is just the visible effect of that two-phase model:

* `function f(){}` — registered **and fully initialized** → callable before its line.
* `var x` — registered and initialized to `undefined` → readable (as undefined) before its line.
* `let`/`const`/`class` — registered but **uninitialized** → access before the line throws `ReferenceError` (TDZ).

```js run
console.log(`${typeof hoistedFn} ${hoistedFn()}`);   // function 42
console.log(`${v}`);                                  // undefined, not an error

var v = "assigned";
function hoistedFn() { return 42; }

try {
  console.log(later);                                 // TDZ
} catch (e) {
  console.log(`${e.name}: ${e.message}`);
}
let later = "ok";
```

## Function expressions are NOT hoisted as functions

```js run
try {
  expr();
} catch (e) {
  console.log(`${e.name}: ${e.message}`);     // TypeError: expr is not a function (var hoisted as undefined)
}
var expr = function () {};

try {
  arrow();
} catch (e) {
  console.log(`${e.name}: ${e.message}`);     // ReferenceError: Cannot access 'arrow' before initialization
}
const arrow = () => {};
```

Note the different errors: the `var` version is a **TypeError** (calling `undefined`), the `const` version is a **ReferenceError** (TDZ). Interviewers love this distinction.

## Declarations win over assignments; later functions win

```js run
function pick() { return "first"; }
var pick;                                 // does nothing — already declared
console.log(pick());                      // "second" — var pick does not reset it, and the last declaration wins
function pick() { return "second"; }      // both declarations were processed in the creation phase
```

## The TDZ and typeof

`typeof undeclared` is safe, but `typeof` of a variable *in its TDZ* throws:

```js run
console.log(typeof neverDeclared);         // "undefined"
try {
  console.log(typeof inTdz);
} catch (e) {
  console.log(e.name);                     // ReferenceError
}
let inTdz = 1;
```

The TDZ also applies to default parameters (`function f(a = b, b = 1)` throws) and to `class` declarations (`new Foo()` before `class Foo {}` throws).

## Block-level function declarations

Inside blocks, function declarations are block-scoped in strict mode but have messy legacy semantics in sloppy mode. Avoid them: prefer `const fn = () => {}` inside blocks.

## Exercise: predict and explain

Return an array of the five values/strings produced in order by the code paths below (fill `expected`).

```js exercise id=predict-hoisting
const log = [];
function run() {
  log.push(typeof a);      // 1
  log.push(typeof b);      // 2
  try { c; } catch (e) { log.push(e.name); }   // 3
  log.push(typeof d);      // 4
  var a = 1;
  function b() {}
  let c = 2;
  var d = function () {};
  log.push(typeof d);      // 5
}
run();
// TODO: fill in your prediction
const expected = [];
console.log(JSON.stringify(log) === JSON.stringify(expected) ? "correct" : `nope: ${JSON.stringify(log)}`);
```

```text expect id=predict-hoisting
correct
```

```js solution id=predict-hoisting
const log = [];
function run() {
  log.push(typeof a);
  log.push(typeof b);
  try { c; } catch (e) { log.push(e.name); }
  log.push(typeof d);
  var a = 1;
  function b() {}
  let c = 2;
  var d = function () {};
  log.push(typeof d);
}
run();
const expected = ["undefined", "function", "ReferenceError", "undefined", "function"];
console.log(JSON.stringify(log) === JSON.stringify(expected) ? "correct" : `nope: ${JSON.stringify(log)}`);
```

## Exercise: fix the TDZ bug

The code below throws. Reorder/restructure so it prints `3` while keeping `const`.

```js exercise id=fix-tdz
// TODO: make this work without changing const to var
try {
  console.log(`${total()}`);
  const prices = [1, 2];
  function total() { return prices.reduce((a, b) => a + b, 0); }
} catch (e) {
  console.log(`${e.name}`);
}
```

```text expect id=fix-tdz
3
```

```js solution id=fix-tdz
try {
  const prices = [1, 2];
  function total() { return prices.reduce((a, b) => a + b, 0); }
  console.log(`${total()}`);
} catch (e) {
  console.log(`${e.name}`);
}
```

## Interview check

**Q: What is hoisting, precisely?**
> The engine creates bindings for all declarations in a scope before executing it. Function declarations are initialized immediately; `var` to `undefined`; `let`/`const`/`class` stay uninitialized until their statement runs.

**Q: What is the temporal dead zone?**
> The region from the start of a scope until a `let`/`const`/`class` declaration executes. Reading or writing the binding there throws a ReferenceError — even via `typeof`.

**Q: Why did TC39 add the TDZ instead of initializing `let` to undefined?**
> To catch use-before-define bugs and to make `const` meaningful: a `const` observed as `undefined` and later as a value would have two values.

**Q: `var f = function(){}` vs `function f(){}` when called before the line?**
> The declaration works. The expression throws TypeError because `f` is `undefined` at that point.

**Q: Are arrow functions hoisted?**
> The variable they are assigned to follows its declaration's rules (`var` → undefined, `const` → TDZ). The function value itself is created only when the assignment executes.
