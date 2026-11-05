---
title: Workers and off-main-thread architecture
description: Choosing between dedicated, shared and service workers and worklets, RPC over postMessage (the Comlink pattern), worker pools, OffscreenCanvas, moving third-party scripts off the main thread, and the costs of crossing threads.
minutes: 15
objectives:
  - Pick the right worker type for a job
  - Build a request/response RPC layer over postMessage with ids
  - Size and schedule a worker pool and reason about serialisation cost
---

## Explain it like I'm 10

Web workers let you run JavaScript on a separate thread, so heavy work does not freeze the page. Different kinds of workers suit different jobs, and talking between threads has a cost.

**Picture it:** a restaurant where only one waiter talks to customers. If the waiter also cooks, customers wait. So cooks work in the kitchen and pass dishes through a hatch. The hatch takes a moment each time, so you pass whole dishes, not one pea at a time.

**Tiny example:** parsing a huge JSON file on the main thread freezes the page. Moving it to a worker keeps scrolling smooth; the worker sends back the result. The Comlink pattern tags each message with an id so calling the worker feels like calling a normal async function. Messages are copied, so keep big data inside the worker. A pool of about one worker per spare CPU core can share a queue of jobs.

**Words to know:**
- **Thread**: a separate path of execution.
- **Dedicated worker**: a worker for one page.
- **Shared worker**: one worker used by several tabs.
- **Service worker**: a network proxy worker, not for heavy computing.
- **Worklet**: a tiny worker for audio or painting.
- **postMessage**: how threads send data; it is copied unless transferred.
- **OffscreenCanvas**: drawing on a canvas from a worker.

Worker basics (structured clone, transferables, SharedArrayBuffer and COOP/COEP) are in the JavaScript track's *Rendering pipeline, performance APIs and Web Workers* lesson. Here: how to use them architecturally.

## Which worker

| Kind | Lifetime and scope | Use for |
|---|---|---|
| **Dedicated Worker** | one page | CPU work: parsing big JSON/CSV, search indexing, diffing, image processing, crypto, WASM |
| **SharedWorker** | shared by same-origin tabs (support on mobile browsers is patchy; check before relying on it) | one WebSocket or one cache shared across tabs |
| **Service Worker** | per scope, event-driven, can be killed when idle | network proxy, offline, push, background sync (module 07 and next lessons) |
| **Worklets** (Paint, Audio, Animation) | tiny, specialised, run in rendering or audio pipeline | custom paint, low-latency audio |
| **OffscreenCanvas in a worker** | | charts, maps, games rendering off the main thread |

Not everything should move. Workers have no DOM, startup costs (tens of ms for script fetch and parse), and every message pays structured-clone serialisation on both sides. Moving 50 ms of work that needs 40 ms of serialising a huge object graph gains little; transfer `ArrayBuffer`s or keep the data in the worker and send only queries and results.

**Partytown** runs third-party scripts (analytics, tags) in a worker, proxying DOM access synchronously through a service worker or Atomics. It can cut main-thread time but breaks scripts that need precise DOM timing; test each tag.

## RPC over postMessage

Raw `postMessage` is fire-and-forget. Libraries like Comlink wrap it in promises using message ids. The same idea, against a simulated port:

```js run
// Simulated message port pair: messages are structured-cloned and delivered asynchronously.
function channel() {
  const a = { onmessage: null }, b = { onmessage: null };
  a.postMessage = msg => { const copy = structuredClone(msg); setTimeout(() => b.onmessage?.({ data: copy }), 0); };
  b.postMessage = msg => { const copy = structuredClone(msg); setTimeout(() => a.onmessage?.({ data: copy }), 0); };
  return [a, b];
}
function expose(api, port) {           // worker side
  port.onmessage = async ({ data: { id, method, args } }) => {
    try { port.postMessage({ id, result: await api[method](...args) }); }
    catch (e) { port.postMessage({ id, error: e.message }); }
  };
}
function wrap(port) {                  // main-thread side: a Proxy turning calls into messages
  let next = 0; const pending = new Map();
  port.onmessage = ({ data: { id, result, error } }) => {
    const p = pending.get(id); pending.delete(id);
    error ? p.reject(new Error(error)) : p.resolve(result);
  };
  return new Proxy({}, { get: (_, method) => (...args) => new Promise((resolve, reject) => {
    const id = ++next; pending.set(id, { resolve, reject }); port.postMessage({ id, method, args });
  }) });
}
const [mainPort, workerPort] = channel();
expose({
  search(index, q) { return index.filter(w => w.includes(q)).slice(0, 3); },
  fail() { throw new Error("worker crashed"); },
}, workerPort);
const worker = wrap(mainPort);
const index = ["react", "redux", "remix", "rollup", "rspack", "vite"];
const [r1, r2] = await Promise.all([worker.search(index, "r"), worker.search(index, "x")]);
console.log(r1, r2);
try { await worker.fail(); } catch (e) { console.log("caught:", e.message); }
```

Note the cost: the whole `index` array is cloned on every call. A real design loads the index **into** the worker once and sends only the query string.

## Worker pools

For many independent jobs, use a pool of `navigator.hardwareConcurrency - 1` workers (leave a core for the main thread), with a queue. Greedy "assign to the earliest-free worker" is the usual scheduler.

```js exercise id=pool
// Implement makespan(jobs, workers): jobs are durations processed in order; each job goes to the
// worker that becomes free earliest (lowest index on ties). Return { makespan, assignment }
// where assignment lists the worker index for each job.
function makespan(jobs, workers) {
  // TODO
  return { makespan: 0, assignment: [] };
}
console.log(makespan([40, 10, 10, 30, 20, 50], 2));
console.log(makespan([40, 10, 10, 30, 20, 50], 3).makespan);
```

```text expect id=pool
{
  "makespan": 100,
  "assignment": [
    0,
    1,
    1,
    1,
    0,
    1
  ]
}
80
```

```js solution id=pool
function makespan(jobs, workers) {
  const free = Array(workers).fill(0), assignment = [];
  for (const d of jobs) {
    let w = 0;
    for (let i = 1; i < workers; i++) if (free[i] < free[w]) w = i;
    assignment.push(w);
    free[w] += d;
  }
  return { makespan: Math.max(...free), assignment };
}
console.log(makespan([40, 10, 10, 30, 20, 50], 2));
console.log(makespan([40, 10, 10, 30, 20, 50], 3).makespan);
```

## Bundling workers

Webpack 5 and Vite both recognise `new Worker(new URL("./x.worker.ts", import.meta.url), { type: "module" })` and emit the worker as its own chunk with a hashed name. In Module Federation setups, remember the worker needs its own `publicPath` (it cannot read `document.currentScript`).

## Interview check

**Q: When does moving work to a Web Worker not help?**
> When the work is small relative to worker startup and message serialisation, when it needs the DOM, or when you clone large structures each call. Keep data resident in the worker, transfer buffers, and send small messages.

**Q: How would you build a promise-based API over a worker?**
> Tag each request with an id, keep a map of pending promises, have the worker reply with the same id and either a result or an error, and resolve or reject accordingly. Comlink does this with a Proxy and also supports transferables and callbacks.

**Q: SharedWorker vs Service Worker?**
> A SharedWorker is a long-lived shared script for same-origin tabs, used for shared connections or state while tabs are open. A Service Worker is an event-driven network proxy with its own lifecycle that can run without any open page for push and sync, and may be terminated when idle, so it must not hold in-memory state.

**Q: How many workers should a pool have?**
> Around `navigator.hardwareConcurrency - 1`, leaving a core for the main thread, capped for memory, and fewer on low-end devices. Measure: CPU-bound jobs scale with cores, memory-bound ones may not.

**Q: What is Partytown and what is the trade-off?**
> A library that runs third-party scripts in a web worker and proxies their DOM access, freeing the main thread. The trade-off is compatibility: scripts relying on synchronous DOM timing, specific events or certain APIs can break, so each tag must be tested.
