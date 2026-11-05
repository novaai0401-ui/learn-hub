---
title: "The libuv thread pool and UV_THREADPOOL_SIZE"
description: Exactly which Node APIs use the thread pool, how the queue behaves when it saturates, and how to size it.
minutes: 14
objectives:
  - List the APIs that go to the thread pool and those that do not
  - Predict completion times for a burst of pool work with a given UV_THREADPOOL_SIZE
  - Diagnose cross-talk such as slow file reads delaying DNS lookups
---

## Explain it like I'm 10

Some jobs in Node, like reading files, hashing passwords, compressing data and looking up addresses, run on a small pool of background threads. The pool has 4 threads by default. If more jobs arrive than threads, they queue up, and one slow kind of job can delay all the others.

Think of a laundrette with 4 washing machines. If 10 people arrive with laundry, 4 start straight away and the rest wait in line, whether they are washing socks or heavy blankets.

Example: you start 8 password hashes that each take 100 ms. With 4 threads, the first 4 finish at about 100 ms and the next 4 at about 200 ms. Meanwhile a file read also has to wait for a free thread.

**Words to know**
- **Thread pool**: a fixed set of background threads that run blocking jobs.
- **UV_THREADPOOL_SIZE**: the environment variable that sets the pool size.
- **Saturation**: when all threads are busy and jobs queue.
- **Cross-talk**: one type of work slowing down an unrelated type by sharing the pool.
- **Network I/O**: sockets use the operating system's own async features, not the pool.

The basics (what the pool is, default 4) are in the JavaScript track's [Node event loop lesson](/learn/javascript/07-async/06-node-event-loop-libuv-and-streams). Here we go into how it actually schedules.

## What goes where

libuv has two ways to make something asynchronous:

1. **Readiness-based I/O on the loop thread.** Sockets, pipes, TTYs, signals, timers. The kernel (epoll on Linux, kqueue on macOS/BSD, IOCP on Windows) tells the loop "this fd is readable", and the read happens without blocking. **No pool thread involved**, which is why 10k sockets need no threads.
2. **The thread pool** for calls that have no non-blocking OS equivalent, or are CPU-heavy native code:

| Uses the pool | Does **not** use the pool |
|---|---|
| all `fs.*` async calls except `fs.watch` (and `FileHandle`, `fs.promises`) | `net`, `http`, `https` socket I/O |
| `dns.lookup` (calls `getaddrinfo`), so `http.get("api.example.com")` by default | `dns.resolve*` (c-ares, network) |
| `crypto.pbkdf2`, `scrypt`, `randomBytes`/`randomFill` (async), `generateKeyPair`, async `crypto.subtle` work | sync variants (`pbkdf2Sync`) — they block the **main** thread instead |
| `zlib` async (`gzip`, `brotliCompress`, streams) | `zlib.gzipSync` (main thread) |
| some native addons using `uv_queue_work` | `worker_threads` (each is its own thread with its own loop) |

## Queue semantics

The pool is a fixed number of threads (`UV_THREADPOOL_SIZE`, default 4, max 1024) pulling from **one shared FIFO queue**. There is no priority: a cheap `dns.lookup` waits behind every `fs.readFile` already queued.

The size is read **once**, when the pool is first used. Setting `process.env.UV_THREADPOOL_SIZE` at the top of your entry file works only if nothing has touched the pool yet (some imports do); set it in the environment instead:

```bash
UV_THREADPOOL_SIZE=16 node server.js
```

```js
// Real Node: 6 pbkdf2 calls on the default 4-thread pool finish in two waves.
const crypto = require("node:crypto");
const start = Date.now();
for (let i = 1; i <= 6; i++) {
  crypto.pbkdf2("pw", "salt", 200_000, 64, "sha512", () =>
    console.log(i, Date.now() - start, "ms"));
}
```

```text
Sample output (4 cores, UV_THREADPOOL_SIZE unset)
2 212 ms
1 214 ms
4 215 ms
3 217 ms
6 426 ms
5 428 ms
```

## Simulating the pool

This model reproduces the queue: a fixed number of workers, one FIFO, a virtual clock. It simplifies by assuming each job's duration is fixed and that there are at least as many CPU cores as threads (in reality, 16 pool threads on 4 cores do not run 16 hashes in parallel).

```js run
function simulatePool(size, jobs) {
  const free = Array(size).fill(0);          // time at which each thread is next free
  const results = [];
  for (const job of jobs) {                  // FIFO: jobs start in submission order
    let t = 0;
    for (let i = 1; i < size; i++) if (free[i] < free[t]) t = i;
    const start = Math.max(free[t], job.submit ?? 0);
    const end = start + job.ms;
    free[t] = end;
    results.push({ job: job.name, thread: t, start, end });
  }
  return results.sort((a, b) => a.end - b.end || a.job.localeCompare(b.job))
    .map(r => `${r.job.padEnd(8)} thread ${r.thread} ${r.start}->${r.end}`).join("\n");
}

const hashes = Array.from({ length: 6 }, (_, i) => ({ name: `pbkdf2-${i + 1}`, ms: 200 }));
console.log("UV_THREADPOOL_SIZE=4\n" + simulatePool(4, hashes));
console.log("\nUV_THREADPOOL_SIZE=8\n" + simulatePool(8, hashes));
```

## The classic cross-talk bug

A service reads several large files per request with `fs.promises.readFile` and also calls a downstream API by hostname. Under load, outbound HTTP latency jumps by hundreds of milliseconds, yet the downstream reports fast responses. The reason: `dns.lookup` for every new outbound connection queues behind file reads in the same pool.

Fixes, best first: reuse connections with a keep-alive agent (no lookup per request), cache DNS results, use `dns.resolve4` / a custom `lookup`, stream files instead of `readFile`ing big ones, and raise the pool size.

```js exercise id=pool-dns-starvation
// Using simulatePool, model 4 file reads of 100ms each submitted at t=0, then a
// dns.lookup of 5ms submitted at t=1. Print when the lookup finishes with
// size 4, then with size 5. Output format: "size=4 dns done at X".
function simulatePool(size, jobs) {
  const free = Array(size).fill(0);
  const out = {};
  for (const job of jobs) {
    let t = 0;
    for (let i = 1; i < size; i++) if (free[i] < free[t]) t = i;
    const start = Math.max(free[t], job.submit ?? 0);
    free[t] = start + job.ms;
    out[job.name] = free[t];
  }
  return out;
}
// TODO: build the jobs array and print both lines
```

```text expect id=pool-dns-starvation
size=4 dns done at 105
size=5 dns done at 6
```

```js solution id=pool-dns-starvation
function simulatePool(size, jobs) {
  const free = Array(size).fill(0);
  const out = {};
  for (const job of jobs) {
    let t = 0;
    for (let i = 1; i < size; i++) if (free[i] < free[t]) t = i;
    const start = Math.max(free[t], job.submit ?? 0);
    free[t] = start + job.ms;
    out[job.name] = free[t];
  }
  return out;
}
const jobs = [
  ...[1, 2, 3, 4].map(i => ({ name: `read${i}`, ms: 100, submit: 0 })),
  { name: "dns", ms: 5, submit: 1 },
];
for (const size of [4, 5]) console.log(`size=${size} dns done at ${simulatePool(size, jobs).dns}`);
```

## Sizing guidance

* Raise it when you have measured pool-bound work: heavy `fs`, `zlib`, or `crypto` async. Typical values are the core count to 2x core count; beyond the core count CPU-bound jobs just time-slice.
* Raising it does nothing for CPU-bound JavaScript (that is the main thread) or for sockets.
* For password hashing at scale, a pool of 4 caps you at roughly 4 hashes in parallel per process: that is the real throughput ceiling of your login endpoint.

## Interview check

**Q: Which operations use the libuv thread pool?**
> Async `fs` (not `fs.watch`), `dns.lookup`, async crypto like `pbkdf2`/`scrypt`/`randomBytes`, async `zlib`, and native addons using `uv_queue_work`. Socket I/O and `dns.resolve*` do not.

**Q: Why might 6 concurrent `pbkdf2` calls take twice as long as 4?**
> The default pool has 4 threads, so jobs 5 and 6 wait in the FIFO for a free thread and finish in a second wave.

**Q: Outbound HTTP calls get slow when the service is reading files heavily. Why?**
> `http.request` to a hostname calls `dns.lookup`, which runs on the same pool as `fs`. Lookups queue behind reads. Use keep-alive agents, DNS caching or `resolve4`, stream instead of buffering whole files, or raise `UV_THREADPOOL_SIZE`.

**Q: How and when do you set `UV_THREADPOOL_SIZE`?**
> As an environment variable before start; it is read once at first pool use, so setting it inside the code is unreliable. Max 1024. Size it from measurements, usually around the core count.

**Q: Does `pbkdf2Sync` use the pool?**
> No. Sync variants run on the main JS thread and block the event loop for their whole duration; never use them in request paths.
