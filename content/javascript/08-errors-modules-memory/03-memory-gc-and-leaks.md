---
title: Memory, garbage collection and leaks
description: Reachability, generational mark-and-sweep, the common front-end leaks, and WeakMap/WeakSet/WeakRef/FinalizationRegistry.
minutes: 13
objectives:
  - Explain reachability-based GC and generational collection
  - Recognize the classic leaks in SPAs and how to find them
  - Use WeakMap/WeakSet for metadata caches; know when WeakRef is appropriate
---

## Explain it like I'm 10

Programs use memory to hold data. JavaScript cleans up automatically: anything your program can no longer reach is thrown away by the garbage collector. A memory leak is when you keep a link to something you no longer need, so it can never be thrown away.

Think of a balloon seller. Every balloon is tied by a string to something you hold. Balloons whose strings nobody holds float away (get collected). A leak is forgetting you are still holding strings to old balloons, so your hand fills up.

Example: a page adds a scroll listener every time a popup opens but never removes it. Open the popup 100 times and 100 listeners, plus everything they remember, stay in memory.

**Words to know**
- **Garbage collector (GC)**: the part of the engine that frees memory nobody can reach.
- **Reachability**: whether an object can still be reached from the program's roots.
- **Mark-and-sweep**: mark everything reachable, then sweep away the rest.
- **Generational GC**: checking new objects often and old ones rarely, since most die young.
- **Memory leak**: memory kept alive by an unneeded reference.
- **WeakMap / WeakSet / WeakRef**: holders that do not keep their objects alive by themselves.

## Reachability

An object stays alive while it is **reachable** from a root (globals, the current stack, active closures, pending callbacks/timers, the DOM). V8 uses a **generational** collector: most objects die young, so a fast "scavenger" sweeps the young generation often, and survivors are promoted to the old generation collected by incremental, concurrent **mark-and-sweep(-compact)**. Reference counting is not used, so cycles are collected fine.

## Classic leaks in front-end apps

| Leak | Why it is retained | Fix |
|---|---|---|
| Listener added on mount, never removed | target (window) holds the handler, handler's closure holds the component | remove in cleanup / `AbortController` signal |
| `setInterval` never cleared | timer list is a root | `clearInterval` on unmount |
| Unbounded cache `Map` keyed by objects | Map holds keys strongly | `WeakMap`, or LRU with a size cap |
| Detached DOM nodes held in JS arrays | JS reference keeps the subtree alive | null out references |
| Closures capturing big objects | the closure's scope keeps them | capture only what you need |
| Accidental globals | `window` is a root | strict mode, lint |

Find them with Chrome DevTools: Memory panel heap snapshots (compare before/after, filter "Detached"), allocation timeline, and the Performance monitor's JS heap size.

## WeakMap and WeakSet

Keys must be objects (or non-registered symbols) and are held **weakly**: an entry disappears when its key is otherwise unreachable. Consequently they are not iterable and have no `size`.

```js run
const metadata = new WeakMap();
function track(el) { metadata.set(el, { clicks: 0 }); }
function click(el) { metadata.get(el).clicks++; }
let node = { id: "btn" };
track(node); click(node); click(node);
console.log(metadata.get(node).clicks);
node = null;    // the entry is now collectable; no manual cleanup needed
const seen = new WeakSet();
const visit = o => (seen.has(o) ? "cycle" : (seen.add(o), "new"));
const a = {};
console.log(`${visit(a)} ${visit(a)}`);
```

> Private data per instance, memoizing by object argument, and marking visited nodes in a deep clone are the canonical WeakMap/WeakSet uses.

## WeakRef and FinalizationRegistry

`new WeakRef(obj).deref()` returns the object or `undefined` once collected. `FinalizationRegistry` runs a callback *sometime* after collection. Both are non-deterministic: never rely on them for correctness (closing files, releasing locks); use them only for optional caches.

```js
const cache = new Map();
const registry = new FinalizationRegistry(key => cache.delete(key));
function getImage(url) {
  const hit = cache.get(url)?.deref();
  if (hit) return hit;
  const img = decodeExpensive(url);
  cache.set(url, new WeakRef(img));
  registry.register(img, url);
  return img;
}
```

## Exercise: memoize by object identity

Write `memoizeByObject(fn)` that caches `fn(obj)` per object argument using a `WeakMap`, so cached entries never prevent GC. Log `compute` when `fn` really runs.

```js exercise id=weak-memo
function memoizeByObject(fn) {
  // TODO
  return fn;
}
const area = memoizeByObject(r => { console.log("compute"); return r.w * r.h; });
const r1 = { w: 2, h: 3 }, r2 = { w: 2, h: 3 };
console.log(area(r1));
console.log(area(r1));
console.log(area(r2));
```

```text expect id=weak-memo
compute
6
6
compute
6
```

```js solution id=weak-memo
function memoizeByObject(fn) {
  const cache = new WeakMap();
  return obj => {
    if (!cache.has(obj)) cache.set(obj, fn(obj));
    return cache.get(obj);
  };
}
const area = memoizeByObject(r => { console.log("compute"); return r.w * r.h; });
const r1 = { w: 2, h: 3 }, r2 = { w: 2, h: 3 };
console.log(area(r1));
console.log(area(r1));
console.log(area(r2));
```

## Exercise: fix the listener leak

`mount` subscribes to a shared `bus` but never unsubscribes, so every mounted "component" stays reachable. Make `mount` return an `unmount` function that removes the listener, so `bus.size()` is 0 after unmounting.

```js exercise id=listener-leak
const bus = {
  handlers: new Set(),
  on(fn) { this.handlers.add(fn); },
  off(fn) { this.handlers.delete(fn); },
  size() { return this.handlers.size; },
};
function mount(name) {
  const bigState = new Array(1000).fill(name);
  bus.on(() => bigState.length);
  // TODO: return an unmount function
  return () => {};
}
const unmounts = ["a", "b", "c"].map(mount);
console.log(bus.size());
unmounts.forEach(u => u());
console.log(bus.size());
```

```text expect id=listener-leak
3
0
```

```js solution id=listener-leak
const bus = {
  handlers: new Set(),
  on(fn) { this.handlers.add(fn); },
  off(fn) { this.handlers.delete(fn); },
  size() { return this.handlers.size; },
};
function mount(name) {
  const bigState = new Array(1000).fill(name);
  const handler = () => bigState.length;
  bus.on(handler);
  return () => bus.off(handler);
}
const unmounts = ["a", "b", "c"].map(mount);
console.log(bus.size());
unmounts.forEach(u => u());
console.log(bus.size());
```

## Interview check

**Q: How does garbage collection work in V8?**
> Reachability from roots. A generational design: frequent scavenges of the young generation (copying collector), and incremental/concurrent mark-sweep-compact for the old generation to keep pauses short.

**Q: Map vs WeakMap?**
> Map holds keys strongly, is iterable, has `size`, accepts any key. WeakMap needs object keys, holds them weakly, and is not iterable, which is exactly what makes it safe for per-object metadata without leaks.

**Q: Name common memory leaks in SPAs.**
> Un-removed event listeners and subscriptions, uncleared intervals, unbounded caches, detached DOM nodes referenced from JS, closures retaining large state, and stale references in global stores.

**Q: Can closures cause leaks?**
> A closure keeps its captured scope alive as long as the closure itself is reachable. If a long-lived callback captures a large object, it is retained. The fix is to drop the callback (unsubscribe) or avoid capturing what you do not need.
