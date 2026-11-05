---
title: "Node.js event loop: phases, libuv, nextTick and backpressure"
description: The six libuv phases, what runs on the thread pool, process.nextTick vs setImmediate ordering, blocking the loop, and stream backpressure.
minutes: 15
objectives:
  - Name the libuv loop phases and what each one runs
  - Predict ordering of process.nextTick, promises, setTimeout and setImmediate
  - Explain which work uses the libuv thread pool and how sync CPU work blocks everything
  - Explain stream backpressure and model it with async generators
---

## Explain it like I'm 10

Node.js runs JavaScript on one main thread and uses a helper library called libuv to handle waiting for files, network and timers. Its loop goes round in fixed stages, each handling one kind of job. Heavy work done directly on the main thread blocks every stage. Streams move data in small pieces, and backpressure is how a slow receiver tells a fast sender to wait.

Think of a theme-park ride operator walking a fixed loop of stations: timers, waiting input and output, "check now" jobs, clean-up. A few helpers in the back room do slow chores like reading big files. If the operator stops to solve a long puzzle, every station waits.

Example: a fast tap fills a small bucket that drains slowly. Backpressure is the bucket saying "stop pouring" until it has room.

**Words to know**
- **libuv**: the C library that runs Node's event loop and thread pool.
- **Phase**: one stage of Node's loop, such as timers, poll, or check.
- **Thread pool**: a few background threads for work like file access and hashing.
- **process.nextTick / setImmediate**: run very soon before other queued work / run in the check phase.
- **Stream**: data delivered in chunks over time.
- **Backpressure**: slowing the producer when the consumer cannot keep up.

> This track runs in a browser Web Worker, which has no Node APIs. The ordering exercise below *simulates* Node's queues so you can reason about them deterministically.

## The phases

Node's event loop is libuv's loop. Each iteration ("tick") walks these phases in order:

```text
   ┌──────────────────────────┐
┌─>│ timers                   │  setTimeout / setInterval callbacks whose time has come
│  ├──────────────────────────┤
│  │ pending callbacks        │  some deferred system errors (e.g. TCP ECONNREFUSED)
│  ├──────────────────────────┤
│  │ idle, prepare            │  internal
│  ├──────────────────────────┤
│  │ poll                     │  wait for I/O; run I/O callbacks (fs, sockets)
│  ├──────────────────────────┤
│  │ check                    │  setImmediate callbacks
│  ├──────────────────────────┤
└──┤ close callbacks          │  socket.on("close")
   └──────────────────────────┘
```

Between **every callback** (Node 11+), Node drains two queues before moving on:

1. the **`process.nextTick` queue**, completely;
2. then the **promise microtask queue**, completely. A nextTick queued by one of those microtasks waits until the microtask queue is empty; then Node goes back to step 1 and repeats until both queues are empty.

So `nextTick` beats `Promise.then`, and both beat any timer or immediate.

### The classic puzzles

```js
setTimeout(() => console.log("timeout"), 0);
setImmediate(() => console.log("immediate"));
process.nextTick(() => console.log("nextTick"));
Promise.resolve().then(() => console.log("promise"));
console.log("sync");
// CommonJS: sync, nextTick, promise, then timeout/immediate in EITHER order from the main module
// ES module: sync, promise, nextTick (top-level ESM code already runs inside a promise job)
```

From the main module, `timeout` vs `immediate` is non-deterministic: `setTimeout(0)` is really 1 ms, and whether 1 ms has elapsed when the loop first enters the timers phase depends on process startup speed. **Inside an I/O callback** the order is always `immediate` first, because poll is followed directly by check:

```js
require("fs").readFile(__filename, () => {
  setTimeout(() => console.log("timeout"), 0);
  setImmediate(() => console.log("immediate"));
}); // immediate, timeout (always)
```

Recursive `process.nextTick` starves I/O exactly like recursive microtasks starve rendering in the browser. `setImmediate` is the "yield to I/O" primitive.

### Simulating the queues

```js run
// A tiny model of Node's queues: sync code, nextTick queue, microtasks, timers, check.
function simulate(program) {
  const out = [], ticks = [], micro = [], timers = [], checks = [];
  const api = {
    log: s => out.push(s),
    nextTick: f => ticks.push(f),
    then: f => micro.push(f),
    setTimeout: f => timers.push(f),
    setImmediate: f => checks.push(f),
  };
  const drain = () => {
    while (ticks.length || micro.length) {
      while (ticks.length) ticks.shift()(api);
      while (micro.length) micro.shift()(api);
    }
  };
  program(api); drain();
  // assume we start inside an I/O callback: check runs before timers
  while (checks.length || timers.length) {
    for (const f of checks.splice(0)) { f(api); drain(); }
    for (const f of timers.splice(0)) { f(api); drain(); }
  }
  return out.join(" ");
}

console.log(simulate(n => {
  n.setTimeout(n => n.log("T"));
  n.setImmediate(n => n.log("I"));
  n.then(n => { n.log("P1"); n.nextTick(n => n.log("tick-from-P1")); });
  n.then(n => n.log("P2"));
  n.nextTick(n => n.log("tick"));
  n.log("sync");
}));
```

Notice `tick-from-P1` runs after `P2`: Node first empties the nextTick queue, then drains the promise microtask queue completely, and only then goes back to nextTicks queued along the way. Real Node 24 prints exactly this order for a **CommonJS** file (`.cjs`, or `.js` without `"type": "module"`): `sync tick P1 P2 tick-from-P1`. In an **ES module** the top-level code itself runs inside a promise job, so the microtask queue drains before Node first looks at the nextTick queue, and you get `sync P1 P2 tick tick-from-P1`. (The model also places `I` before `T` because it assumes an I/O callback; from the main module that pair can come out either way.)

```js exercise id=node-order
// Using the same simulate() model, predict the output, then complete the
// expected line by building this program and logging the result.
function simulate(program) {
  const out = [], ticks = [], micro = [], timers = [], checks = [];
  const api = { log: s => out.push(s), nextTick: f => ticks.push(f), then: f => micro.push(f),
    setTimeout: f => timers.push(f), setImmediate: f => checks.push(f) };
  const drain = () => { while (ticks.length || micro.length) { while (ticks.length) ticks.shift()(api); while (micro.length) micro.shift()(api); } };
  program(api); drain();
  while (checks.length || timers.length) {
    for (const f of checks.splice(0)) { f(api); drain(); }
    for (const f of timers.splice(0)) { f(api); drain(); }
  }
  return out.join(" ");
}

// TODO: write a program that, inside the model, does exactly this:
// 1. schedules setImmediate logging "I1" which itself schedules nextTick logging "I1-tick"
// 2. schedules setTimeout logging "T1"
// 3. schedules setImmediate logging "I2"
// 4. queues a promise callback logging "P"
// 5. queues nextTick logging "N"
// 6. logs "S" synchronously
console.log(simulate(n => {
  n.log("S");
}));
```

```text expect id=node-order
S N P I1 I1-tick I2 T1
```

```js solution id=node-order
function simulate(program) {
  const out = [], ticks = [], micro = [], timers = [], checks = [];
  const api = { log: s => out.push(s), nextTick: f => ticks.push(f), then: f => micro.push(f),
    setTimeout: f => timers.push(f), setImmediate: f => checks.push(f) };
  const drain = () => { while (ticks.length || micro.length) { while (ticks.length) ticks.shift()(api); while (micro.length) micro.shift()(api); } };
  program(api); drain();
  while (checks.length || timers.length) {
    for (const f of checks.splice(0)) { f(api); drain(); }
    for (const f of timers.splice(0)) { f(api); drain(); }
  }
  return out.join(" ");
}
console.log(simulate(n => {
  n.setImmediate(n => { n.log("I1"); n.nextTick(n => n.log("I1-tick")); });
  n.setTimeout(n => n.log("T1"));
  n.setImmediate(n => n.log("I2"));
  n.then(n => n.log("P"));
  n.nextTick(n => n.log("N"));
  n.log("S");
}));
```

## The libuv thread pool

JavaScript runs on one thread, but libuv owns a **thread pool** (default 4 threads, set with `UV_THREADPOOL_SIZE` before the pool is first used, max 1024) for work the OS cannot do asynchronously:

* `fs.*` file operations (except `fs.watch`)
* `dns.lookup` (used by `http.get("host")`), but **not** `dns.resolve*`, which uses c-ares on the network
* `crypto.pbkdf2`, `scrypt`, `randomBytes` (async forms), `zlib` async compression

Network sockets do **not** use the pool; they use the OS's readiness APIs (epoll, kqueue, IOCP) directly in the poll phase.

Consequence: 5 concurrent `pbkdf2` calls on a 4-thread pool finish in two waves, and a burst of slow `fs` reads can delay `dns.lookup` for an unrelated HTTP request.

### Blocking the loop

Any synchronous CPU work, such as `JSON.parse` of a 50 MB string, a catastrophic regex, `fs.readFileSync`, or `crypto.pbkdf2Sync`, stops *every* request on that process. Diagnose with `--cpu-prof`, `clinic doctor`, or `perf_hooks.monitorEventLoopDelay()`. Fix by chunking work (yield with `setImmediate`), moving it to `worker_threads`, or moving it out of the process.

## Streams and backpressure

A fast producer piped into a slow consumer will buffer unboundedly unless the producer slows down. Node streams signal this with **backpressure**:

* every writable has a `highWaterMark` (byte streams: 64 KiB on Linux/macOS since Node 22, 16 KiB on Windows and on older versions; 16 objects in object mode; check with `stream.getDefaultHighWaterMark(false)`);
* `writable.write(chunk)` returns **`false`** once the internal buffer reaches that mark; the producer should stop and wait for the `"drain"` event;
* `readable.pipe(dest)` and, better, `stream.pipeline(src, ...transforms, dest, cb)` do this for you, and `pipeline` also destroys every stream and forwards the error if any fails (plain `.pipe` leaks on error).

```js
import { pipeline } from "node:stream/promises";
await pipeline(fs.createReadStream("in.log"), zlib.createGzip(), fs.createWriteStream("in.log.gz"));
```

Async iteration gives you pull-based backpressure for free: `for await (const chunk of readable)` only reads the next chunk after the loop body finishes. The same model in plain JS:

```js run
async function* produce(n, log) {
  for (let i = 1; i <= n; i++) { log.push(`produce ${i}`); yield i; }
}
async function consume(source, log) {
  for await (const x of source) {
    await new Promise(r => setTimeout(r, 1));   // slow consumer
    log.push(`consume ${x}`);
  }
}
const log = [];
await consume(produce(3, log), log);
console.log(log.join("\n"));
```

The producer never runs ahead: generators are lazy, so the consumer's pace controls the pipeline.

```js exercise id=bounded-buffer
// Implement a push-based Channel with a highWaterMark. write(x) returns a promise that
// resolves immediately while buffer.length < hwm, otherwise waits until a read frees space.
// read() resolves with the next item (waiting if empty).
class Channel {
  constructor(hwm) { this.hwm = hwm; this.buffer = []; this.readers = []; this.writers = []; }
  write(x) {
    // TODO
    this.buffer.push(x);
    return Promise.resolve();
  }
  read() {
    // TODO
    return Promise.resolve(this.buffer.shift());
  }
}

const ch = new Channel(2);
const log = [];
const producer = (async () => {
  for (let i = 1; i <= 4; i++) { await ch.write(i); log.push(`wrote ${i} (buffered ${ch.buffer.length})`); }
})();
const consumer = (async () => {
  await new Promise(r => setTimeout(r, 5));
  for (let i = 0; i < 4; i++) log.push(`read ${await ch.read()}`);
})();
await Promise.all([producer, consumer]);
console.log(log.join("\n"));
```

```text expect id=bounded-buffer
wrote 1 (buffered 1)
wrote 2 (buffered 2)
wrote 3 (buffered 2)
read 1
wrote 4 (buffered 2)
read 2
read 3
read 4
```

```js solution id=bounded-buffer
class Channel {
  constructor(hwm) { this.hwm = hwm; this.buffer = []; this.readers = []; this.writers = []; }
  write(x) {
    if (this.readers.length) { this.readers.shift()(x); return Promise.resolve(); }
    if (this.buffer.length < this.hwm) { this.buffer.push(x); return Promise.resolve(); }
    return new Promise(resolve => this.writers.push(() => { this.buffer.push(x); resolve(); }));
  }
  read() {
    if (this.buffer.length) {
      const x = this.buffer.shift();
      if (this.writers.length) this.writers.shift()();
      return Promise.resolve(x);
    }
    return new Promise(resolve => this.readers.push(resolve));
  }
}

const ch = new Channel(2);
const log = [];
const producer = (async () => {
  for (let i = 1; i <= 4; i++) { await ch.write(i); log.push(`wrote ${i} (buffered ${ch.buffer.length})`); }
})();
const consumer = (async () => {
  await new Promise(r => setTimeout(r, 5));
  for (let i = 0; i < 4; i++) log.push(`read ${await ch.read()}`);
})();
await Promise.all([producer, consumer]);
console.log(log.join("\n"));
```

## Interview check

**Q: Name the Node event loop phases and where `setImmediate` and `setTimeout` callbacks run.**
> timers, pending callbacks, idle/prepare, poll, check, close. `setTimeout`/`setInterval` run in timers; `setImmediate` in check, right after poll. nextTick and promise microtasks are drained between every callback, not in a phase.

**Q: Why is `setTimeout(0)` vs `setImmediate` ordering random in the main module but fixed inside an fs callback?**
> In the main module it depends on whether 1 ms has elapsed before the first timers phase. Inside an I/O callback we are in poll, and check always comes before the next timers phase, so immediate wins.

**Q: `process.nextTick` vs `queueMicrotask`?**
> nextTick has its own queue that drains before the promise microtask queue. Both run before any I/O. Recursive nextTick starves the loop; prefer `queueMicrotask` or `setImmediate` in library code.

**Q: Your API's p99 jumps when a report endpoint is hit. What do you check?**
> Sync CPU work blocking the loop (big JSON, sync crypto, regex), or thread-pool saturation (fs/crypto/zlib/dns.lookup competing for 4 threads). Measure event-loop delay, profile with `--cpu-prof`, move heavy work to `worker_threads`, raise `UV_THREADPOOL_SIZE` if pool-bound.

**Q: What is backpressure and what goes wrong without it?**
> The consumer signalling the producer to slow down. `write()` returns false past `highWaterMark`; wait for `drain`. Ignoring it buffers everything in memory until the process OOMs. Use `pipeline` (handles backpressure and error teardown) or `for await` over readables.
