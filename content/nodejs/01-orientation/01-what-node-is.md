---
title: "What Node.js is: V8, libuv and the bindings"
description: The three layers of Node, why a single JavaScript thread can serve thousands of connections, and where that model breaks.
minutes: 12
objectives:
  - Name the layers of Node (V8, libuv, C++ bindings, the JS standard library) and what each owns
  - Explain why non-blocking I/O lets one thread serve many concurrent connections
  - Say which kinds of work make Node a poor fit and why
---

## Explain it like I'm 10

Node.js lets you run JavaScript outside a web browser, usually on a server. It has three layers: V8, which runs the JavaScript; libuv, which handles waiting for files, network and timers; and bindings that connect the two. One JavaScript thread can serve thousands of visitors because it never sits waiting; it starts a job and moves on.

Think of one very fast waiter in a big restaurant. They take an order, pass it to the kitchen, and serve the next table instead of standing by the stove. But if the waiter stops to peel a mountain of potatoes, every table waits.

Example: 1,000 visitors each ask for a file. Node asks the system for all of them and replies as each file is ready. A loop that does heavy maths for 2 seconds, though, blocks all 1,000.

**Words to know**
- **Runtime**: the program that runs your code, providing built-in features.
- **V8**: Google's JavaScript engine.
- **libuv**: a C library providing the event loop and async input and output.
- **Bindings**: glue code connecting JavaScript to C and C++ features.
- **Single-threaded**: running your JavaScript on one thread at a time.
- **Non-blocking I/O**: starting input or output without waiting for it to finish.

> Cells in this track run in a browser Web Worker, which has no Node APIs (`fs`, `http`, `process`...). Real Node code is shown in static fences; the runnable cells are **faithful JavaScript models** of the mechanism, and each one says where it simplifies.

## Why Node exists

In 2009 Ryan Dahl's pitch was simple: most server time is spent **waiting** on the network and disk. A thread-per-request server (classic Apache, a Servlet container with a fixed pool) parks a whole OS thread, with its ~1 MB stack, on every wait. Node instead runs your JavaScript on **one thread** and hands every wait to the operating system, getting a callback when the result is ready. Ten thousand idle keep-alive sockets cost ten thousand small objects, not ten thousand threads.

## The layers

```text
┌──────────────────────────────────────────────────────────────┐
│ Your code, npm packages                                      │
├──────────────────────────────────────────────────────────────┤
│ Node standard library (lib/*.js): fs, http, stream, events   │  JavaScript
├──────────────────────────────────────────────────────────────┤
│ C++ bindings (src/*.cc): process.binding / internalBinding   │  C++
├───────────────────────────┬──────────────────────────────────┤
│ V8                         │ libuv                            │
│ - parses, JITs, runs JS    │ - event loop                     │
│ - heap + garbage collector │ - epoll / kqueue / IOCP sockets  │
│ - Promises / microtasks    │ - thread pool (fs, dns.lookup,   │
│                            │   crypto, zlib)                  │
├───────────────────────────┴──────────────────────────────────┤
│ Also bundled: llhttp (HTTP parser), OpenSSL, c-ares (DNS),   │
│ nghttp2, zlib, ICU, undici (fetch)                           │
└──────────────────────────────────────────────────────────────┘
```

* **V8** knows nothing about files or sockets. It runs JS, owns the heap and GC, and has a microtask queue for promises.
* **libuv** is a C library (written for Node, now used by others) that provides the **event loop**, cross-platform non-blocking sockets, timers, signals, child processes, and a **thread pool** for operations the OS cannot do asynchronously (most file system calls, `getaddrinfo`).
* **Bindings** glue them: `fs.readFile` in JS calls into C++, which submits a libuv request; when libuv completes it, C++ calls back into V8 with the result.

The trip for `fs.readFile(path, cb)`:

```text
JS: fs.readFile ──> C++ binding ──> uv_fs_read (queued on thread pool)
                                          │ worker thread does blocking read()
main thread keeps running other JS        │
event loop (poll phase) <── completion ───┘
      └─> C++ calls cb(err, data) inside V8
```

## The model in miniature

The cell below models the key idea: one thread runs callbacks one at a time; "I/O" is handed off and its completion is queued. It simplifies by using a virtual clock instead of real OS I/O.

```js run
// A single-threaded loop over a virtual clock. I/O is "submitted" and completes later.
function makeLoop() {
  let now = 0; const pending = []; const log = [];
  return {
    io(name, ms, cb) { pending.push({ at: now + ms, name, cb }); },
    log: (s) => log.push(`t=${now} ${s}`),
    run() {
      while (pending.length) {
        pending.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
        const job = pending.shift();
        now = job.at;            // the loop sleeps in poll until the next completion
        job.cb();                // callbacks run one at a time on the only JS thread
      }
      return log;
    },
  };
}
const loop = makeLoop();
for (const [req, ms] of [["A", 30], ["B", 10], ["C", 20]]) {
  loop.log(`accept ${req}, query DB`);
  loop.io(req, ms, () => loop.log(`respond ${req}`));
}
console.log(loop.run().join("\n"));
```

Three requests overlap their waiting; total time is 30, not 60. That is the entire value proposition.

## Where it breaks

The flip side: while a callback runs, **nothing else runs**. CPU-heavy work (image resizing, a 50 MB `JSON.parse`, password hashing done synchronously, a catastrophic regex) stalls every connection on the process. Node is a great fit for I/O-bound services, API gateways, BFFs, SSR servers, real-time sockets and tooling; it needs help (worker threads, a separate service) for sustained CPU work.

```js exercise id=orient-cpu
// Same loop model, but request B does 25 units of synchronous CPU work in its callback
// before responding. Model it by advancing `now` inside the callback (cpu(ms)).
// Expected: C's completion is due at t=20 but cannot run until B's CPU work finishes.
function makeLoop() {
  let now = 0; const pending = []; const log = [];
  return {
    io(name, ms, cb) { pending.push({ at: now + ms, name, cb }); },
    cpu(ms) { now += ms; },
    log: (s) => log.push(`t=${now} ${s}`),
    run() {
      while (pending.length) {
        pending.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
        const job = pending.shift();
        now = Math.max(now, job.at);
        job.cb();
      }
      return log;
    },
  };
}
const loop = makeLoop();
for (const [req, ms] of [["A", 30], ["B", 10], ["C", 20]]) {
  loop.io(req, ms, () => {
    // TODO: if req is "B", call loop.cpu(25) before responding
    loop.log(`respond ${req}`);
  });
}
console.log(loop.run().join("\n"));
```

```text expect id=orient-cpu
t=35 respond B
t=35 respond C
t=35 respond A
```

```js solution id=orient-cpu
function makeLoop() {
  let now = 0; const pending = []; const log = [];
  return {
    io(name, ms, cb) { pending.push({ at: now + ms, name, cb }); },
    cpu(ms) { now += ms; },
    log: (s) => log.push(`t=${now} ${s}`),
    run() {
      while (pending.length) {
        pending.sort((a, b) => a.at - b.at || a.name.localeCompare(b.name));
        const job = pending.shift();
        now = Math.max(now, job.at);
        job.cb();
      }
      return log;
    },
  };
}
const loop = makeLoop();
for (const [req, ms] of [["A", 30], ["B", 10], ["C", 20]]) {
  loop.io(req, ms, () => {
    if (req === "B") loop.cpu(25);
    loop.log(`respond ${req}`);
  });
}
console.log(loop.run().join("\n"));
```

C was ready at 20 and A at 30, but both waited for B's 25 units of CPU. That is head-of-line blocking on the event loop, and it is why p99 latency explodes when one endpoint does heavy sync work.

## Interview check

**Q: Is Node single-threaded?**
> Your JavaScript runs on one main thread (per isolate). The process is not single-threaded: libuv has a thread pool (default 4), V8 has GC and compiler threads, and you can start `worker_threads`. Network I/O uses OS readiness APIs, not threads.

**Q: What does libuv do and what does V8 do?**
> V8 compiles and runs JS, manages the heap/GC and the promise microtask queue. libuv provides the event loop, non-blocking sockets via epoll/kqueue/IOCP, timers, signals, child processes and the thread pool for blocking calls like file I/O and `getaddrinfo`.

**Q: Why can Node serve 10k concurrent connections with one thread?**
> Because connections spend almost all their time waiting. Waiting is delegated to the kernel, so an idle connection costs a socket and a few objects rather than a blocked thread with its stack.

**Q: When would you not choose Node?**
> Sustained CPU-bound work (video encoding, heavy numeric work) where every request burns the thread, unless you offload to worker threads or another service. Also where a team's ecosystem needs (e.g. mature JVM libraries, strict typing at runtime) dominate.

**Q: What else ships inside the Node binary?**
> llhttp (HTTP/1 parser), OpenSSL, c-ares (DNS resolve), nghttp2 (HTTP/2), zlib/brotli, ICU, and undici which powers global `fetch`.
