---
title: "Async context: AsyncLocalStorage and request IDs"
description: How Node carries per-request context across awaits and callbacks, how it is implemented, and its pitfalls.
minutes: 12
objectives:
  - Use AsyncLocalStorage to propagate a request ID and user without threading parameters
  - Explain the capture-at-schedule, restore-at-run mechanism
  - Recognise context loss and the cost model
---

## Explain it like I'm 10

A server handles many requests at once, jumping between them while each waits. Sometimes you want every log line to carry its own request's ID without passing that ID through every function. AsyncLocalStorage keeps a value that follows one request through all its waiting steps.

Think of a coat-check ticket clipped to your sleeve. Whatever room you wander into during the party, staff can glance at your sleeve and know your number without asking.

Example: request A has id 7 and request B has id 8. Both await a database call. When each logs afterwards, A's log shows 7 and B's shows 8, even though they ran interleaved.

**Words to know**
- **Async context**: data tied to one logical chain of async operations.
- **AsyncLocalStorage**: Node's API to store and read such context.
- **run(store, fn)**: starts a context for everything fn triggers.
- **getStore()**: reads the current context.
- **Context loss**: when some code, like a custom queue, breaks the chain and the value disappears.

## The problem

In a thread-per-request server (Spring, for example) a `ThreadLocal` holds the current request's trace ID. Node has one thread serving interleaved requests, so a global variable would be overwritten by the next request between two `await`s. You need context that follows the **async call chain**, not the thread.

## AsyncLocalStorage

```js
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

export const als = new AsyncLocalStorage();

app.use((req, res, next) => {
  const ctx = { requestId: req.headers["x-request-id"] ?? randomUUID(), user: null };
  als.run(ctx, next);          // everything started from next() sees ctx
});

export function log(msg) {
  const ctx = als.getStore();  // works 5 awaits deep, inside setTimeout, in a DB driver callback
  console.log(JSON.stringify({ msg, requestId: ctx?.requestId }));
}
```

It is how pino's `mixin`, OpenTelemetry's context manager, NestJS's `nestjs-cls`, and Next.js's `headers()`/`cookies()` in server components find "the current request". Stable since Node 16.4. Since Node 24 the default implementation is built on V8's `AsyncContextFrame` rather than `async_hooks` promise hooks, which makes it substantially cheaper.

## The mechanism

Every time async work is **scheduled** (a promise reaction, a timer, an I/O request) the runtime captures the current context. When the callback **runs**, it restores that captured context, then puts the previous one back. That is all. The model below wraps a scheduler the same way. It simplifies by modelling only `setTimeout`-style scheduling; Node also hooks promises and every libuv request.

```js run
function createALS() {
  let current;                                   // the "frame" active right now
  return {
    run(store, fn) { const prev = current; current = store; try { return fn(); } finally { current = prev; } },
    getStore: () => current,
    // what the runtime does for every async boundary:
    bind(fn) { const captured = current; return (...a) => { const prev = current; current = captured; try { return fn(...a); } finally { current = prev; } }; },
  };
}
const als = createALS();
const queue = [];
const schedule = (fn) => queue.push(als.bind(fn));          // capture at schedule time
const log = [];
function handler(name) {
  log.push(`${name} start sees ${als.getStore().id}`);
  schedule(() => {
    log.push(`${name} after I/O sees ${als.getStore().id}`);
    schedule(() => log.push(`${name} after 2nd I/O sees ${als.getStore().id}`));
  });
}
als.run({ id: "req-1" }, () => handler("A"));
als.run({ id: "req-2" }, () => handler("B"));
while (queue.length) queue.shift()();                         // the event loop, interleaving A and B
log.push(`outside sees ${als.getStore()}`);
console.log(log.join("\n"));
```

## Pitfalls

* **Context loss** happens when a library queues your callback on its own pool and runs it later from a different context, e.g. hand-rolled connection pools or event emitters created outside the request. Fix with `AsyncResource.bind(fn)` / `AsyncLocalStorage.bind(fn)` at the point of registration.
* **EventEmitter listeners** run in the context of whoever calls `emit`, not whoever called `on`.
* **Mutating vs replacing.** `als.getStore().user = u` mutates the shared object (visible to everything in the request). `als.run(newStore, ...)` creates a nested scope.
* **`enterWith`** sets the store for the rest of the current synchronous execution and its descendants; easy to leak across requests. Prefer `run`.
* **Do not** use it as a hidden dependency-injection container for business data; keep it for cross-cutting concerns (trace IDs, tenant, locale, auth principal).

```js exercise id=als-emitter
// Reproduce the EventEmitter pitfall with the model: a listener registered inside req-1
// runs with the EMITTER'S context. Then fix it by binding the listener at registration.
// Print exactly two lines:
// unbound listener sees req-2
// bound listener sees req-1
function createALS() {
  let current;
  return {
    run(store, fn) { const prev = current; current = store; try { return fn(); } finally { current = prev; } },
    getStore: () => current,
    bind(fn) { const captured = current; return (...a) => { const prev = current; current = captured; try { return fn(...a); } finally { current = prev; } }; },
  };
}
const als = createALS();
const listeners = [];
const on = (fn) => listeners.push(fn);
const emit = () => listeners.forEach(fn => fn());
const out = [];
als.run({ id: "req-1" }, () => {
  on(() => out.push(`unbound listener sees ${als.getStore().id}`));
  // TODO: register a second listener, bound with als.bind, pushing "bound listener sees ..."
});
als.run({ id: "req-2" }, () => emit());
console.log(out.join("\n"));
```

```text expect id=als-emitter
unbound listener sees req-2
bound listener sees req-1
```

```js solution id=als-emitter
function createALS() {
  let current;
  return {
    run(store, fn) { const prev = current; current = store; try { return fn(); } finally { current = prev; } },
    getStore: () => current,
    bind(fn) { const captured = current; return (...a) => { const prev = current; current = captured; try { return fn(...a); } finally { current = prev; } }; },
  };
}
const als = createALS();
const listeners = [];
const on = (fn) => listeners.push(fn);
const emit = () => listeners.forEach(fn => fn());
const out = [];
als.run({ id: "req-1" }, () => {
  on(() => out.push(`unbound listener sees ${als.getStore().id}`));
  on(als.bind(() => out.push(`bound listener sees ${als.getStore().id}`)));
});
als.run({ id: "req-2" }, () => emit());
console.log(out.join("\n"));
```

## Interview check

**Q: How do you get a request ID into every log line without passing it through every function?**
> `AsyncLocalStorage.run({ requestId }, next)` in the first middleware, and the logger reads `als.getStore()` (pino `mixin`). Context follows awaits, timers and I/O callbacks.

**Q: How does AsyncLocalStorage work?**
> At every async boundary the runtime captures the current context and restores it when the continuation runs. Historically implemented with `async_hooks` promise hooks; from Node 24 with V8's `AsyncContextFrame`, which is cheaper.

**Q: When does context get lost?**
> When a callback is queued by user-land code (custom pools, emitters created at startup, some older libraries) and invoked from another context. Bind it with `AsyncLocalStorage.bind` or `AsyncResource`.

**Q: Why not just use a module-level variable for the current user?**
> Requests interleave on one thread; between two awaits another request's middleware would overwrite it, leaking one user's identity into another's request. That is a security bug, not just a logging bug.

**Q: What is the TC39 equivalent?**
> The `AsyncContext` proposal (`AsyncContext.Variable` / `Snapshot`) standardises the same capture/restore semantics for all JS runtimes and browsers; AsyncLocalStorage is Node's existing API for it.
