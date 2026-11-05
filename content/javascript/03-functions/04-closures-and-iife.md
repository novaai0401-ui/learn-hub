---
title: Closures in practice and IIFEs
description: Encapsulation, factories, the module pattern, stale closures in React, and why IIFEs existed.
minutes: 12
objectives:
  - Build factories and private state with closures
  - Recognize and fix the stale-closure bug
  - Explain the IIFE and what replaced it
---

## Explain it like I'm 10

A closure is a function that remembers the variables that were around it when it was made, even after the outer code has finished. That lets you keep private data that nobody else can touch, and build little factories that each have their own memory.

Picture a backpack. When a function is created, it packs the nearby variables into its backpack and carries them wherever it goes. Later it can open the backpack and use or change them.

Example: makeCounter() creates count = 0 and returns a function that adds 1. Call it three times and you get 1, 2, 3. Make a second counter and it starts at 0 again, with its own backpack.

Where the picture stops working: the backpack holds the live variables, not a photo of them, so it sees later changes; a "stale closure" is one holding an old variable you no longer update.

**Words to know**
- **Closure**: a function plus the variables it remembers from where it was created.
- **Factory**: a function that builds and returns new objects or functions.
- **Module pattern**: using a closure to hide private parts and expose a public object.
- **IIFE**: a function that is defined and run immediately, used for privacy before modules existed.
- **Stale closure**: a function still reading an out-of-date value it captured earlier.

## Closures as a design tool

A closure is the only privacy mechanism JavaScript had before `#private` fields, and it still underpins hooks, memoization, event handlers and module scoping.

```js run
function makeIdGenerator(prefix) {
  let next = 1;                                  // private
  return () => `${prefix}-${next++}`;
}
const userId = makeIdGenerator("u");
const orderId = makeIdGenerator("o");
console.log(`${userId()} ${userId()} ${orderId()}`);   // u-1 u-2 o-1
```

## The module pattern (pre-ES6)

An IIFE — *Immediately Invoked Function Expression* — creates a scope, runs once and returns a public API. It kept helpers off the global object before modules existed.

```js run
const cart = (function () {
  const items = [];                              // private
  function total() { return items.reduce((s, i) => s + i.price * i.qty, 0); }
  return {
    add(item) { items.push(item); return this; },
    total,
    get size() { return items.length; },
  };
})();

cart.add({ price: 10, qty: 2 }).add({ price: 5, qty: 1 });
console.log(`${cart.size} items, total ${cart.total()}`);
console.log(`${cart.items}`);                    // undefined — truly private
```

Why the parentheses? `function () {}()` at statement start is parsed as a declaration (needs a name) → SyntaxError. Wrapping in `(…)` (or prefixing `!`, `void`, `+`) forces expression context. Today you use ES modules for scoping and blocks `{ }` with `let` for one-off scopes; async IIFEs `(async () => {…})()` still appear for top-level await in CommonJS.

## Stale closures

A closure captures a *variable*. If you capture a snapshot (a parameter or a `const` created per render), you keep seeing the old value. This is the React `useEffect`/`setInterval` stale-state bug.

```js run
function simulateComponent() {
  let renders = [];
  function render(count) {
    // each render creates a new closure over THIS render's count
    const handler = () => `count was ${count}`;
    renders.push(handler);
  }
  render(0); render(1); render(2);
  // an effect that subscribed once keeps the first handler forever:
  const subscribedOnce = renders[0];
  console.log(subscribedOnce());                 // count was 0 — stale
  console.log(renders.at(-1)());                 // count was 2 — current
}
simulateComponent();
```

Fixes: re-subscribe when dependencies change (effect deps), read through a mutable ref (`ref.current`), or use functional updates (`setCount(c => c + 1)`) so the callback does not need the captured value.

## Closures and loops — the memory angle

Every closure keeps its whole captured environment alive. Returning `() => bigArray.length` keeps `bigArray` in memory even though only the length is used. Copy what you need into a local before creating the closure.

## Exercise: memoized counter with reset

Build `makeCounter(start)` returning `{ inc, dec, reset, value }` where `value` is a getter and `reset` restores the start value. All state must be private.

```js exercise id=counter-factory
function makeCounter(start = 0) {
  // TODO
  return {};
}
const c = makeCounter(10);
c.inc(); c.inc(); c.dec();
console.log(`${c.value}`);
c.reset();
console.log(`${c.value} ${Object.keys(c).sort().join(",")}`);
```

```text expect id=counter-factory
11
10 dec,inc,reset,value
```

```js solution id=counter-factory
function makeCounter(start = 0) {
  let n = start;
  return {
    inc() { n++; },
    dec() { n--; },
    reset() { n = start; },
    get value() { return n; },
  };
}
const c = makeCounter(10);
c.inc(); c.inc(); c.dec();
console.log(`${c.value}`);
c.reset();
console.log(`${c.value} ${Object.keys(c).sort().join(",")}`);
```

## Exercise: fix the stale closure

`poll` captures `latest` once. Change `subscribe` so that the handler always reports the latest value **without** re-subscribing (hint: close over a mutable box, like a React ref).

```js exercise id=stale-closure
function createStore() {
  let latest = 0;
  const box = { current: 0 };
  return {
    set(v) { latest = v; box.current = v; },
    // TODO: make the returned handler read the live value
    subscribe() {
      const snapshot = latest;
      return () => `latest=${snapshot}`;
    },
  };
}
const store = createStore();
const handler = store.subscribe();
store.set(5);
store.set(9);
console.log(handler());
```

```text expect id=stale-closure
latest=9
```

```js solution id=stale-closure
function createStore() {
  let latest = 0;
  const box = { current: 0 };
  return {
    set(v) { latest = v; box.current = v; },
    subscribe() {
      return () => `latest=${box.current}`;   // or simply `latest` — both are live bindings
    },
  };
}
const store = createStore();
const handler = store.subscribe();
store.set(5);
store.set(9);
console.log(handler());
```

## Interview check

**Q: Give a real production use of closures.**
> Private state in factories/hooks, memoization caches, debounce timers, event handlers carrying context, module pattern, partial application.

**Q: What is a stale closure and how do you fix it in React?**
> A callback that captured state from an earlier render. Fix with correct effect dependencies, functional state updates, or a ref holding the latest value.

**Q: Why wrap a function in parentheses to invoke it immediately?**
> A `function` keyword at statement start is a declaration; parentheses force an expression so it can be invoked inline.

**Q: Do IIFEs still matter?**
> Rarely — modules and block scope replaced them. Bundlers still emit IIFE wrappers for scripts, and async IIFEs wrap top-level await in non-module code.

**Q: Can closures leak memory?**
> Yes: a long-lived closure retains everything in its captured environments. Detached DOM nodes captured by handlers are the classic case.
