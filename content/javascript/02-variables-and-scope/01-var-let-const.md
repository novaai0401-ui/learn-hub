---
title: var, let and const
description: Function scope vs block scope, redeclaration, the loop-closure bug and why const is the default.
minutes: 10
objectives:
  - Contrast function scope (var) with block scope (let/const)
  - Explain the classic setTimeout-in-a-loop bug and both fixes
  - Know what const actually freezes
---

## Explain it like I'm 10

A variable is a labelled box that holds a value. JavaScript has three ways to make one. The old way (var) is visible across a whole function. The newer ways (let and const) are visible only inside the curly braces where you made them, and const means the label can never be moved to a different value.

Think of a school. A var is a notice pinned in the main hall, seen from every classroom. A let is a note on one classroom's whiteboard. A const is a name label glued onto a desk: you cannot move the label, but you can still put things in the desk.

Example: a loop that runs 3 times and schedules "say i later". With var, all three share one i and say 3, 3, 3. With let, each round gets its own i and says 0, 1, 2.

**Words to know**
- **Scope**: the region of code where a name can be seen and used.
- **Function scope**: visible anywhere inside the function (var).
- **Block scope**: visible only inside the nearest curly braces (let and const).
- **Redeclaration**: making a variable with the same name again in the same place.
- **Closure**: a function that remembers the variables around it when it was created.

## Three declarations

| | `var` | `let` | `const` |
|---|---|---|---|
| Scope | function | block | block |
| Hoisted | yes, initialized to `undefined` | yes, but **uninitialized** (TDZ) | yes, TDZ |
| Redeclare in same scope | allowed | SyntaxError | SyntaxError |
| Reassign | yes | yes | no |
| Creates global property (`globalThis.x`) at top level of a script | yes | no | no |

```js run
function demo() {
  if (true) {
    var fnScoped = "visible outside the block";
    let blockScoped = "not visible";
  }
  console.log(fnScoped);
  console.log(`${typeof blockScoped}`);     // undefined — typeof is safe on undeclared names
}
demo();

var twice = 1;
var twice = 2;      // fine with var
console.log(`${twice}`);
```

## The loop bug every interviewer asks

```js run
for (var i = 0; i < 3; i++) {
  setTimeout(() => console.log(`var: ${i}`), 0);
}
for (let j = 0; j < 3; j++) {
  setTimeout(() => console.log(`let: ${j}`), 0);
}
await new Promise((r) => setTimeout(r, 0));
```

`var i` is one binding shared by all three callbacks; by the time they run the loop has finished and `i` is 3. `let j` creates a **fresh binding per iteration** — the spec copies the value into a new environment at each iteration, so each closure captures its own `j`.

Pre-ES6 fix: an IIFE to create a scope per iteration:

```js run
for (var i = 0; i < 3; i++) {
  ((captured) => setTimeout(() => console.log(`iife: ${captured}`), 0))(i);
}
await new Promise((r) => setTimeout(r, 0));
```

## What const freezes

`const` makes the **binding** immutable, not the value. Mutating object contents is fine. For a frozen object use `Object.freeze` (shallow).

```js run
const list = [1, 2];
list.push(3);                 // allowed
console.log(list);
try {
  list = [];                  // TypeError: Assignment to constant variable.
} catch (e) {
  console.log(e.message);
}

const frozen = Object.freeze({ a: 1, nested: { b: 2 } });
frozen.a = 100;               // silently ignored in sloppy mode, TypeError in strict mode
frozen.nested.b = 200;        // freeze is shallow — this works
console.log(frozen);
```

## Which to use

Default to `const`; use `let` only when you really reassign (counters, accumulators, swap). Never use `var` in new code — the only legitimate "feature" is function scope, which is better expressed with a function.

## Exercise: fix the closures

Make the output `0 1 2` **without** changing `var` to `let` and without an IIFE — use a `bind`/partial-application approach or a helper function that takes the value as a parameter.

```js exercise id=fix-loop-closure
const out = [];
for (var i = 0; i < 3; i++) {
  // TODO: capture the current i so each callback logs its own value
  setTimeout(() => out.push(i), 0);
}
await new Promise((r) => setTimeout(r, 0));
console.log(out.join(" "));
```

```text expect id=fix-loop-closure
0 1 2
```

```js solution id=fix-loop-closure
const out = [];
function push(value) { out.push(value); }
for (var i = 0; i < 3; i++) {
  setTimeout(push.bind(null, i), 0);   // or setTimeout(push, 0, i) — extra args are passed to the callback
}
await new Promise((r) => setTimeout(r, 0));
console.log(out.join(" "));
```

## Exercise: deep freeze

Write `deepFreeze(obj)` that freezes an object and all nested plain objects/arrays, returning the same object. Verify with `Object.isFrozen`.

```js exercise id=deep-freeze
function deepFreeze(obj) {
  // TODO
  return Object.freeze(obj);
}

const cfg = deepFreeze({ a: 1, nested: { b: [1, { c: 2 }] } });
console.log(`${Object.isFrozen(cfg)} ${Object.isFrozen(cfg.nested)} ${Object.isFrozen(cfg.nested.b)} ${Object.isFrozen(cfg.nested.b[1])}`);
```

```text expect id=deep-freeze
true true true true
```

```js solution id=deep-freeze
function deepFreeze(obj) {
  for (const key of Object.keys(obj)) {
    const v = obj[key];
    if (typeof v === "object" && v !== null && !Object.isFrozen(v)) deepFreeze(v);
  }
  return Object.freeze(obj);
}

const cfg = deepFreeze({ a: 1, nested: { b: [1, { c: 2 }] } });
console.log(`${Object.isFrozen(cfg)} ${Object.isFrozen(cfg.nested)} ${Object.isFrozen(cfg.nested.b)} ${Object.isFrozen(cfg.nested.b[1])}`);
```

## Interview check

**Q: Why does the `var` loop print 3 three times?**
> One function-scoped binding; the callbacks run after the loop, reading the final value. `let` creates a per-iteration binding.

**Q: Does `const` make an object immutable?**
> No — only the variable binding. Use `Object.freeze` (shallow) or a deep-freeze helper / immutable library.

**Q: Is `let` hoisted?**
> Yes: the binding exists from the start of the block, but it is uninitialized until its declaration runs; accessing it before that throws a ReferenceError (the temporal dead zone).

**Q: What's the difference between `var x` and `let x` at the top level of a browser script?**
> `var x` becomes a property of `window`; `let x` lives in the global declarative environment and is not a property of `window`.

**Q: When is `var` still useful?**
> Practically never. Some argue for legacy hoisting-to-function-top patterns, but a function or `let` at the top of the function is clearer.
