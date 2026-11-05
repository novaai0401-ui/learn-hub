---
title: Implementing a Promise
description: Build a Promises/A+-style MyPromise with then chaining, resolution of thenables, catch, finally and static resolve/reject.
minutes: 15
objectives:
  - Model promise state, value and queued reactions
  - Implement then() returning a new promise with the resolution procedure
  - Schedule reactions as microtasks and handle thenables and self-resolution
---

## Explain it like I'm 10

In this lesson you build your own promise from scratch to understand how the real one works inside. A promise is just an object that remembers its state, holds a result once it has one, and keeps a list of things to do when that result arrives.

Think of a parcel locker with a waiting list. While the parcel has not arrived, people write their names on the list. When it arrives (or a "lost" note arrives), the locker calls everyone on the list, and anyone who comes later is told straight away.

Example: p = new MyPromise(resolve => resolve(5)). p.then(x => x + 1) gives a new promise holding 6. Attaching then after it is resolved still works, because the value is remembered.

**Words to know**
- **State**: pending, fulfilled or rejected; it changes only once.
- **Reaction**: a queued callback waiting for the promise to settle.
- **Resolution procedure**: the rules for what happens when a then callback returns a value or another promise.
- **Thenable**: any object with a then method, treated like a promise.
- **Microtask**: the queue promise callbacks run on, after the current code finishes.
- **Deferred**: an object that exposes a promise plus its resolve and reject functions.

## The design

A promise needs: a `state` (`pending`/`fulfilled`/`rejected`), a `value`, and a list of **reactions** registered while pending. Key rules from the Promises/A+ spec:

1. `resolve`/`reject` only take effect once.
2. `then(onFulfilled, onRejected)` returns a **new** promise; non-function handlers pass through.
3. Handlers run **asynchronously** (microtask), even if already settled.
4. **Resolution procedure**: if a handler returns a thenable, the new promise adopts its state; returning the promise itself is a `TypeError`.

```js run
class MyPromise {
  #state = "pending";
  #value;
  #reactions = [];

  constructor(executor) {
    let called = false;
    const resolve = v => { if (!called) { called = true; this.#resolveWith(v); } };
    const reject = e => { if (!called) { called = true; this.#settle("rejected", e); } };
    try { executor(resolve, reject); } catch (e) { reject(e); }
  }

  #resolveWith(x) {
    if (x === this) return this.#settle("rejected", new TypeError("Chaining cycle"));
    if (x !== null && (typeof x === "object" || typeof x === "function")) {
      let then;
      try { then = x.then; } catch (e) { return this.#settle("rejected", e); }
      if (typeof then === "function") {
        let done = false;
        try {
          then.call(x,
            y => { if (!done) { done = true; this.#resolveWith(y); } },
            r => { if (!done) { done = true; this.#settle("rejected", r); } });
        } catch (e) { if (!done) { done = true; this.#settle("rejected", e); } }
        return;
      }
    }
    this.#settle("fulfilled", x);
  }

  #settle(state, value) {
    if (this.#state !== "pending") return;
    this.#state = state;
    this.#value = value;
    this.#reactions.forEach(r => this.#run(r));
    this.#reactions = [];
  }

  #run({ onFulfilled, onRejected, resolve, reject }) {
    queueMicrotask(() => {
      const handler = this.#state === "fulfilled" ? onFulfilled : onRejected;
      if (typeof handler !== "function") {
        return this.#state === "fulfilled" ? resolve(this.#value) : reject(this.#value);
      }
      try { resolve(handler(this.#value)); } catch (e) { reject(e); }
    });
  }

  then(onFulfilled, onRejected) {
    return new MyPromise((resolve, reject) => {
      const reaction = { onFulfilled, onRejected, resolve, reject };
      if (this.#state === "pending") this.#reactions.push(reaction);
      else this.#run(reaction);
    });
  }
  catch(onRejected) { return this.then(undefined, onRejected); }
  finally(fn) {
    return this.then(
      v => MyPromise.resolve(fn()).then(() => v),
      e => MyPromise.resolve(fn()).then(() => { throw e; }));
  }
  static resolve(v) { return v instanceof MyPromise ? v : new MyPromise(r => r(v)); }
  static reject(e) { return new MyPromise((_, j) => j(e)); }
}

new MyPromise(r => setTimeout(r, 10, 1))
  .then(v => v + 1)
  .then(v => new MyPromise(r => r(v * 10)))   // adopts a thenable
  .then(v => { throw new Error(`at ${v}`); })
  .catch(e => e.message)
  .finally(() => console.log("finally"))
  .then(v => console.log(v));
MyPromise.resolve("sync?").then(v => console.log(`async: ${v}`));
console.log("first");
const p = MyPromise.resolve(1).then(() => p);
p.catch(e => console.log(e.constructor.name));
const viaAwait = await new MyPromise(r => r("await works on thenables"));
console.log(viaAwait);
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

The class above is the reference. The exercises ask you to build pieces of it yourself.

## Exercise: a minimal promise

Implement `Tiny` with `constructor(executor)`, `then(onFulfilled)` (fulfillment only, no rejection needed), returning a new `Tiny`; callbacks run via `queueMicrotask`; returning a `Tiny` from a handler must be adopted.

```js exercise id=tiny-promise
class Tiny {
  constructor(executor) {
    // TODO
  }
  then(onFulfilled) {
    // TODO
    return this;
  }
}
new Tiny(r => setTimeout(r, 5, 2))
  .then(v => v * 3)
  .then(v => new Tiny(r => r(v + 1)))
  .then(v => console.log(`value ${v}`));
new Tiny(r => r("x")).then(v => console.log(`second ${v}`));
console.log("sync first");
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

```text expect id=tiny-promise
sync first
second x
value 7
```

```js solution id=tiny-promise
class Tiny {
  constructor(executor) {
    this.done = false;
    this.value = undefined;
    this.callbacks = [];
    const resolve = v => {
      if (this.done) return;
      if (v && typeof v.then === "function") return v.then(resolve);
      this.done = true;
      this.value = v;
      this.callbacks.forEach(cb => queueMicrotask(() => cb(v)));
    };
    executor(resolve);
  }
  then(onFulfilled) {
    return new Tiny(resolve => {
      const run = v => resolve(onFulfilled ? onFulfilled(v) : v);
      if (this.done) queueMicrotask(() => run(this.value));
      else this.callbacks.push(run);
    });
  }
}
new Tiny(r => setTimeout(r, 5, 2))
  .then(v => v * 3)
  .then(v => new Tiny(r => r(v + 1)))
  .then(v => console.log(`value ${v}`));
new Tiny(r => r("x")).then(v => console.log(`second ${v}`));
console.log("sync first");
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

## Exercise: a deferred

A *deferred* exposes `resolve`/`reject` outside the executor (useful for tests and queues). Implement `defer()` returning `{ promise, resolve, reject }` using the native `Promise` (this is what `Promise.withResolvers()` does in ES2024).

```js exercise id=deferred
function defer() {
  // TODO
  return { promise: Promise.resolve(), resolve() {}, reject() {} };
}
const d = defer();
d.promise.then(v => console.log(`resolved with ${v}`));
console.log("waiting");
setTimeout(() => d.resolve(42), 5);
const e = defer();
e.reject(new Error("bad"));
e.promise.catch(err => console.log(err.message));
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

```text expect id=deferred
waiting
bad
resolved with 42
```

```js solution id=deferred
function defer() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const d = defer();
d.promise.then(v => console.log(`resolved with ${v}`));
console.log("waiting");
setTimeout(() => d.resolve(42), 5);
const e = defer();
e.reject(new Error("bad"));
e.promise.catch(err => console.log(err.message));
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

## Interview check

**Q: Why must `then` callbacks run asynchronously even when the promise is already resolved?**
> Consistency (Zalgo): callers can rely on code after `.then()` running first, whether or not the promise had settled. The spec requires a fresh stack via the microtask queue.

**Q: What is the "thenable" resolution procedure?**
> If a value with a callable `then` is resolved, the promise calls `then` with its own resolve/reject and adopts the outcome, guarding against multiple calls and exceptions. This is how promises from different libraries interoperate and why `await` works on any thenable.

**Q: What happens if a `then` handler returns the same promise?**
> It would wait on itself forever, so the spec rejects it with a `TypeError` ("Chaining cycle detected").

**Q: How would you add `Promise.all` to your implementation?**
> Return a new promise, keep a results array and a counter, `MyPromise.resolve` each item and store by index; resolve when the counter hits zero, reject on the first rejection, and resolve immediately for an empty input.
