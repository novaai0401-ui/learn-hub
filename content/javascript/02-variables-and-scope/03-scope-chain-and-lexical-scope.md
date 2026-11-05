---
title: Lexical scope and the scope chain
description: How identifier lookup walks environment records, why scope is decided at author time, and what shadowing and closures really are.
minutes: 12
objectives:
  - Describe environment records and the outer-environment reference
  - Explain lexical (static) vs dynamic scope
  - Predict output with shadowing and nested functions
---

## Explain it like I'm 10

When your code uses a name, JavaScript looks for it in the current area first, then in the area that surrounds it, and keeps going outward until it finds it or reaches the outside world. Which areas surround which is decided by where you wrote the code, not by who calls it.

Think of Russian nesting dolls. If the smallest doll needs a crayon, it looks in its own pocket, then asks the doll around it, then the next one out. It never asks a doll sitting next door.

Example: the outer function has colour "blue"; the inner function has colour "red". Inside the inner one, colour is red (the closer one hides the outer). If the inner one had no colour, it would find blue.

**Words to know**
- **Lexical scope**: scopes are decided by where code is written on the page.
- **Scope chain**: the outward list of areas searched for a name.
- **Environment record**: the engine's little table of names and values for one area.
- **Shadowing**: an inner name with the same spelling hiding an outer one.
- **Closure**: a function that keeps its surrounding area alive and usable after the outer function finishes.

## Environments, not "stack frames"

Every function call and every block creates an **environment record**: a map from names to values plus a pointer to the **outer** environment (the one where the function was *written*, not where it was called). Identifier lookup walks that chain outward until the global environment; if nothing matches you get `ReferenceError: x is not defined`.

Because the outer pointer is fixed when the function is **created**, JavaScript has **lexical (static) scope**: you can determine what any name refers to by reading the source.

```js run
const name = "global";

function outer() {
  const name = "outer";
  function inner() {
    return name;       // resolves through inner → outer → global; finds "outer"
  }
  return inner;
}

function caller() {
  const name = "caller";
  return outer()();    // the call site does not matter
}
console.log(caller());  // outer
```

In a dynamically scoped language `inner` would see `"caller"`. The one place JavaScript *looks* dynamic is `this` — which is not scope at all (next module).

## Shadowing

An inner declaration with the same name hides the outer one for that block. Legal, sometimes useful, often a lint warning (`no-shadow`).

```js run
let x = 1;
{
  let x = 2;        // shadows, does not overwrite
  {
    x = 3;          // assigns to the nearest x (the block's)
    console.log(`${x}`);
  }
  console.log(`${x}`);
}
console.log(`${x}`);   // 1
```

## Closures are just environments that outlive their call

A function keeps a reference to its outer environment. If the function escapes (is returned, stored, passed to `setTimeout`), the environment cannot be garbage collected — that is a closure. Each call to the outer function creates a **new** environment, so closures from different calls are independent.

```js run
function counter() {
  let count = 0;                 // lives in counter's environment
  return {
    inc: () => ++count,
    get: () => count,
  };
}
const a = counter();
const b = counter();
a.inc(); a.inc(); b.inc();
console.log(`a=${a.get()} b=${b.get()}`);   // a=2 b=1 — separate environments
```

Closures capture **variables**, not values. If the variable changes later, the closure sees the new value (that is the whole `var` loop bug from the previous lesson).

```js run
let message = "before";
const read = () => message;
message = "after";
console.log(read());    // after — the closure reads the live binding
```

## Global scope details

* In browsers, top-level `var`/function declarations in classic scripts become properties of `window`. `let`/`const`/`class` do not.
* Assigning to an undeclared name in sloppy mode creates a global (**implicit global**) — strict mode throws instead.
* ES modules have their own module scope; nothing leaks to `window`.

## Exercise: once

Implement `once(fn)` returning a function that calls `fn` only the first time and returns the cached result afterwards (closures hold both the flag and the result).

```js exercise id=once
function once(fn) {
  // TODO
  return fn;
}

let calls = 0;
const init = once((x) => { calls++; return x * 2; });
console.log(`${init(5)} ${init(100)} ${init(1)} calls=${calls}`);
```

```text expect id=once
10 10 10 calls=1
```

```js solution id=once
function once(fn) {
  let called = false;
  let result;
  return function (...args) {
    if (!called) {
      called = true;
      result = fn.apply(this, args);
    }
    return result;
  };
}

let calls = 0;
const init = once((x) => { calls++; return x * 2; });
console.log(`${init(5)} ${init(100)} ${init(1)} calls=${calls}`);
```

## Exercise: private state with closures

Build `createAccount(initial)` exposing `deposit`, `withdraw` (throws on overdraft with message `"insufficient"`) and `balance()`, with no way to touch the balance directly.

```js exercise id=closure-account
function createAccount(initial) {
  // TODO
  return {};
}

const acct = createAccount(100);
acct.deposit(50);
acct.withdraw(30);
try { acct.withdraw(500); } catch (e) { console.log(e.message); }
console.log(`${acct.balance()} ${"balance" in acct ? "has-method" : ""} ${Object.keys(acct).includes("_balance")}`);
```

```text expect id=closure-account
insufficient
120 has-method false
```

```js solution id=closure-account
function createAccount(initial) {
  let balance = initial;
  return {
    deposit(n) { balance += n; },
    withdraw(n) {
      if (n > balance) throw new Error("insufficient");
      balance -= n;
    },
    balance() { return balance; },
  };
}

const acct = createAccount(100);
acct.deposit(50);
acct.withdraw(30);
try { acct.withdraw(500); } catch (e) { console.log(e.message); }
console.log(`${acct.balance()} ${"balance" in acct ? "has-method" : ""} ${Object.keys(acct).includes("_balance")}`);
```

## Interview check

**Q: What is a closure?**
> A function together with the lexical environment it was created in. It lets the function access variables of enclosing scopes after those scopes have returned.

**Q: Lexical vs dynamic scope?**
> Lexical: resolved by the position in source where a function is defined. Dynamic: resolved by the call stack at runtime. JS is lexical; only `this` is call-site dependent.

**Q: Do closures capture values or variables?**
> Variables (bindings). Changes made after the closure is created are visible to it.

**Q: What is the memory cost of closures?**
> The captured environment stays alive as long as any closure referencing it does. Large objects captured accidentally (e.g. a DOM node in an event handler) are a classic leak.

**Q: Why does V8 sometimes keep variables you don't use in a closure?**
> Closures created in the same scope share one context object; if any inner function references a variable it is kept in the shared context, so sibling closures retain it too.
