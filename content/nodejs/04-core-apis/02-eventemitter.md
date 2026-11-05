---
title: "EventEmitter: implementation and pitfalls"
description: Build an EventEmitter with on, once, off, emit and the special 'error' event, then study listener leaks, synchronous emit and events.once.
minutes: 15
objectives:
  - Implement on/once/off/emit with Node's semantics, including the 'error' event rule
  - Explain that emit is synchronous and what that means for ordering and exceptions
  - Diagnose MaxListenersExceededWarning and listener leaks
  - Use events.once and events.on to bridge emitters and promises
---

## Explain it like I'm 10

An EventEmitter lets parts of a program say "this happened" and other parts listen. Many Node features, like servers and streams, are built on it. The lesson builds one, then covers the traps: emitting runs listeners immediately, an "error" event with no listener crashes the program, and forgetting to remove listeners wastes memory.

Think of a school bell. When it rings (emit), every class listening reacts straight away, in order. If the fire alarm rings and nobody is assigned to respond, the whole school is evacuated (crash).

Example: emitter.on("order", fn) then emitter.emit("order", 5) calls fn(5) immediately, before the next line runs. once runs a listener only one time.

**Words to know**
- **EventEmitter**: Node's class for named events.
- **on / once / off**: add a listener / add a one-time listener / remove one.
- **emit**: trigger an event, calling listeners synchronously.
- **"error" event**: special; with no listener it throws.
- **Listener leak**: listeners piling up; Node warns past 10 by default.
- **events.once**: a promise that resolves when an event fires.

`EventEmitter` (`node:events`) is the base of streams, `http.Server`, sockets, `process` and child processes. Knowing its exact semantics explains half of Node's surprising behaviour.

## Semantics to reproduce

* `emit(name, ...args)` calls listeners **synchronously**, in registration order, and returns `true` if there were listeners.
* Listeners are copied before iterating, so adding/removing during an emit does not affect the current one.
* `once` wraps the listener so it removes itself **before** calling the original.
* `off(name, fn)` removes the most recently added matching listener, including a `once` wrapper registered with that `fn`.
* **`'error'` is special**: emitting `'error'` with no listener **throws** the error (or an `ERR_UNHANDLED_ERROR` if it is not an Error). On a socket or stream this crashes the process.
* `newListener` is emitted before a listener is added; `prependListener` adds to the front.
* More than `defaultMaxListeners` (10) listeners for one event prints `MaxListenersExceededWarning` once. It is a **warning**, not a limit.

## Implementation

```js run
class EventEmitter {
  static defaultMaxListeners = 10;
  #events = new Map(); #max = EventEmitter.defaultMaxListeners; #warned = new Set();
  warnings = [];
  on(name, fn, prepend = false) {
    if (typeof fn !== "function") throw new TypeError('The "listener" argument must be of type function');
    if (this.#events.has("newListener")) this.emit("newListener", name, fn.listener ?? fn);
    const list = this.#events.get(name) ?? [];
    prepend ? list.unshift(fn) : list.push(fn);
    this.#events.set(name, list);
    if (this.#max > 0 && list.length > this.#max && !this.#warned.has(name)) {
      this.#warned.add(name);
      this.warnings.push(`MaxListenersExceededWarning: ${list.length} ${String(name)} listeners added`);
    }
    return this;
  }
  addListener(n, f) { return this.on(n, f); }
  prependListener(n, f) { return this.on(n, f, true); }
  once(name, fn) {
    const wrapper = (...args) => { this.off(name, wrapper); return fn.apply(this, args); };
    wrapper.listener = fn;                       // lets off(name, fn) find it
    return this.on(name, wrapper);
  }
  off(name, fn) {
    const list = this.#events.get(name); if (!list) return this;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i] === fn || list[i].listener === fn) { list.splice(i, 1); break; }
    }
    if (!list.length) this.#events.delete(name);
    return this;
  }
  removeListener(n, f) { return this.off(n, f); }
  removeAllListeners(name) { name === undefined ? this.#events.clear() : this.#events.delete(name); return this; }
  emit(name, ...args) {
    const list = this.#events.get(name);
    if (!list) {
      if (name === "error") {
        const err = args[0];
        throw err instanceof Error ? err : new Error(`Unhandled error. (${String(err)})`);
      }
      return false;
    }
    for (const fn of [...list]) fn.apply(this, args);  // snapshot: mutations during emit don't affect this round
    return true;
  }
  listenerCount(name) { return this.#events.get(name)?.length ?? 0; }
  setMaxListeners(n) { this.#max = n; return this; }
}

const e = new EventEmitter();
const log = [];
e.on("data", x => log.push(`a:${x}`));
e.once("data", x => log.push(`once:${x}`));
e.prependListener("data", x => log.push(`first:${x}`));
e.emit("data", 1); e.emit("data", 2);
log.push(`emit returns ${e.emit("nobody")}`);
try { e.emit("error", new Error("ECONNRESET")); } catch (err) { log.push(`thrown: ${err.message}`); }
console.log(log.join("\n"));
```

## emit is synchronous

```js
const emitter = new EventEmitter();
emitter.on("x", () => console.log("listener"));
console.log("before"); emitter.emit("x"); console.log("after");
// before, listener, after
```

* A throwing listener propagates **out of `emit`** to the emitter, skipping later listeners.
* An emitter that emits in its constructor fires before anyone could subscribe; Node's own classes defer such emits with `process.nextTick` so callers can attach listeners first. Do the same.
* `async` listeners: their rejections are **not** caught by the emitter. Use `captureRejections: true` (routes them to `'error'`), or catch inside the listener.

```js exercise id=ee-snapshot
// Implement emit so that (1) listeners run over a snapshot copy, and (2) a once-listener
// removes itself before running. With the program below the output must be:
// round1: A B
// round2: A C
class Mini {
  constructor() { this.l = {}; }
  on(n, f) { (this.l[n] ??= []).push(f); return this; }
  off(n, f) { const a = this.l[n] || []; const i = a.lastIndexOf(f); if (i >= 0) a.splice(i, 1); return this; }
  once(n, f) { const w = (...a) => { this.off(n, w); f(...a); }; return this.on(n, w); }
  emit(n, ...args) {
    // TODO: iterate over a copy
    const a = this.l[n] || [];
    for (let i = 0; i < a.length; i++) a[i](...args);
    return a.length > 0;
  }
}
const m = new Mini(); let out = [];
m.on("tick", () => { out.push("A"); });
m.once("tick", () => { out.push("B"); m.on("tick", () => out.push("C")); });
m.emit("tick"); console.log("round1: " + out.join(" ")); out = [];
m.emit("tick"); console.log("round2: " + out.join(" "));
```

```text expect id=ee-snapshot
round1: A B
round2: A C
```

```js solution id=ee-snapshot
class Mini {
  constructor() { this.l = {}; }
  on(n, f) { (this.l[n] ??= []).push(f); return this; }
  off(n, f) { const a = this.l[n] || []; const i = a.lastIndexOf(f); if (i >= 0) a.splice(i, 1); return this; }
  once(n, f) { const w = (...a) => { this.off(n, w); f(...a); }; return this.on(n, w); }
  emit(n, ...args) {
    const a = [...(this.l[n] || [])];
    for (const f of a) f(...args);
    return a.length > 0;
  }
}
const m = new Mini(); let out = [];
m.on("tick", () => { out.push("A"); });
m.once("tick", () => { out.push("B"); m.on("tick", () => out.push("C")); });
m.emit("tick"); console.log("round1: " + out.join(" ")); out = [];
m.emit("tick"); console.log("round2: " + out.join(" "));
```

(With the starter's live-array loop, the once-listener removes itself and shifts C into its index, so round 1 runs C too: exactly the bug the snapshot prevents.)

## Listener leaks

The classic leak: subscribing per request to a long-lived emitter and never unsubscribing.

```js
app.get("/stream", (req, res) => {
  const onPrice = p => res.write(`data: ${p}\n\n`);
  prices.on("price", onPrice);                       // one more listener per request
  req.on("close", () => prices.off("price", onPrice)); // without this: leak + writes to dead sockets
});
```

`MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 price listeners added` is the symptom. Raising the limit with `setMaxListeners` silences it without fixing it; do that only when many listeners are legitimate (then set it deliberately, e.g. `setMaxListeners(1000)`). `AbortSignal` integrates well: `emitter.on("x", fn, { signal })` is not supported, but `events.on(emitter, "x", { signal })` and `addEventListener(..., { signal })` on `EventTarget` are.

## Promise bridges

```js
import { once, on } from "node:events";
const [socket] = await once(server, "connection");      // rejects if 'error' fires first
for await (const [msg] of on(ws, "message", { signal })) handle(msg);   // async iterator, buffers events
```

## Interview check

**Q: Is `emit` synchronous or asynchronous?**
> Synchronous: listeners run in order inside the `emit` call, and an exception thrown by a listener propagates out of `emit`. Only the scheduling around it (e.g. Node deferring constructor-time emits with nextTick) makes it look async.

**Q: What happens if you emit `'error'` with no listener?**
> The emitter throws the error. On a socket or stream that typically becomes an uncaught exception and kills the process, so always attach `'error'` handlers (or use `pipeline`).

**Q: What does `MaxListenersExceededWarning` mean?**
> More than 10 (by default) listeners were added to one event on one emitter: usually a leak from subscribing per request without removing. It is a warning, not a cap; fix the subscription lifecycle rather than raising the limit.

**Q: How does `once` work and how does `off(fn)` still find it?**
> It registers a wrapper that removes itself then calls `fn`; the wrapper stores `fn` as `.listener` so `removeListener(name, fn)` can match it.

**Q: EventEmitter vs EventTarget?**
> EventTarget is the web standard (also global in Node): `addEventListener`, `Event` objects, `{ once, signal }` options, no special `'error'` semantics and no throw on unhandled errors. EventEmitter is Node's richer, faster API used by core modules.
