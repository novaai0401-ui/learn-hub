---
title: "worker_threads vs child_process vs cluster"
description: Three ways to use more than one core, what each shares, how messages are passed, worker pools, and why cluster is often replaced by more pods.
minutes: 16
objectives:
  - Choose between worker_threads, child_process and cluster for a given workload
  - Explain message passing, structured clone, transferables and SharedArrayBuffer
  - Size and use a worker pool for CPU-bound jobs
  - Explain how cluster distributes connections and why Kubernetes changes the answer
---

## Explain it like I'm 10

Node runs your JavaScript on one thread, but computers have many cores. There are three ways to use more. Worker threads run JavaScript in parallel inside the same process. Child processes run separate programs. Cluster runs several copies of your server sharing one port. In containers, running more copies of the whole app is often simpler than cluster.

Think of a busy kitchen. Worker threads are extra cooks in the same kitchen passing notes. A child process is calling a separate bakery. Cluster is opening several identical kitchens behind one front door.

Example: resizing 100 images on one thread takes 10 seconds and blocks requests. A pool of 4 workers does it in about 2.5 seconds while the main thread keeps answering.

**Words to know**
- **worker_threads**: parallel JavaScript threads in one process.
- **Message passing**: sending data between threads with postMessage.
- **Worker pool**: a fixed set of reusable workers.
- **child_process**: starting separate processes like scripts or tools.
- **cluster**: forking multiple Node processes that share a server port.
- **Pod**: a running container instance in Kubernetes.

## The decision table

| | `worker_threads` | `child_process` | `cluster` |
|---|---|---|---|
| What | threads in the **same process**, each with its own V8 isolate and event loop | separate OS processes running any program | N copies of your Node server sharing listening sockets |
| Memory | separate heaps; can share `SharedArrayBuffer` | fully separate | fully separate |
| Communication | `postMessage` (structured clone), transferables, `MessageChannel`, `Atomics` | stdio pipes, IPC channel (`fork`) with JSON-ish serialisation | IPC between primary and workers |
| Startup cost | ~tens of ms, a few MB | a whole process (~30-50 MB for Node) | a whole process per worker |
| Crash isolation | an uncaught error kills only the worker (emits `'error'`), but native crashes or OOM can take the process | full isolation | full isolation |
| Use for | **CPU-bound JS**: image processing, parsing, crypto in JS, compression of big payloads | running other programs (ffmpeg, git, Python), isolating untrusted or leaky work | using all cores for an **I/O server** on a single VM |

## worker_threads

```js
// main.js
import { Worker } from "node:worker_threads";
function resize(buf, width) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./resize-worker.js", import.meta.url), { workerData: { width } });
    w.once("message", resolve).once("error", reject);
    w.postMessage(buf, [buf.buffer]);        // transfer: zero-copy, buf becomes unusable here
  });
}
// resize-worker.js
import { parentPort, workerData } from "node:worker_threads";
parentPort.once("message", (buf) => { parentPort.postMessage(doResize(buf, workerData.width)); });
```

Creating a worker per request is wasteful; use a **pool** (Piscina is the standard) sized near the number of cores minus one for the main thread. Messages are copied with the **structured clone algorithm** (no functions, no class prototypes, Maps/Sets/Dates/typed arrays fine) unless you transfer `ArrayBuffer`s or share `SharedArrayBuffer` with `Atomics` for synchronisation.

Do not use workers for I/O: the main thread already does I/O concurrently, and each worker has its own event loop and memory overhead.

## A worker pool, modelled

The model schedules CPU jobs onto N workers with a queue, like Piscina. It simplifies with a virtual clock and assumes one core per worker.

```js run
function runPool(workers, jobs) {
  const free = Array(workers).fill(0); const lines = [];
  for (const j of jobs) {
    let w = free.indexOf(Math.min(...free));
    const start = Math.max(free[w], j.at); free[w] = start + j.cpu;
    lines.push({ job: j.id, worker: w, start, end: free[w] });
  }
  return { makespan: Math.max(...free), lines };
}
const jobs = Array.from({ length: 8 }, (_, i) => ({ id: `img${i + 1}`, at: 0, cpu: 100 }));
console.log("main thread only (blocks the loop for):", jobs.reduce((s, j) => s + j.cpu, 0));
for (const n of [1, 3, 4]) console.log(`pool of ${n}: all done at ${runPool(n, jobs).makespan}, main thread stays free`);
```

The key win is not just throughput: with a pool, the main thread keeps answering health checks and cheap requests while images are processed.

## child_process

* `spawn(cmd, args)`: streams stdio, for long-running or big-output processes.
* `execFile(cmd, args)`: buffers output (with `maxBuffer`), no shell.
* `exec(string)`: through a shell; avoid with user input (module 08).
* `fork(modulePath)`: a new Node process with an IPC channel (`process.send` / `on("message")`).

Always handle `'error'` (spawn failure, e.g. ENOENT) and `'exit'`/`'close'` with code and signal, set timeouts, and kill children on shutdown so you do not leave orphans.

## cluster

```js
import cluster from "node:cluster";
import os from "node:os";
if (cluster.isPrimary) {
  for (let i = 0; i < os.availableParallelism(); i++) cluster.fork();
  cluster.on("exit", (w, code, signal) => { console.log(`worker ${w.process.pid} died (${signal ?? code})`); cluster.fork(); });
} else {
  createServer(app).listen(3000);   // workers share port 3000
}
```

The primary accepts connections and hands them out **round-robin** (the default on every platform except Windows); alternatively the OS distributes (`SCHED_NONE`), which tends to be unbalanced. PM2's cluster mode wraps the same module.

**In Kubernetes, prefer one Node process per container** and scale with replicas (and HPA): the orchestrator already restarts, load-balances and resource-limits processes, and one process per pod makes CPU limits, memory limits, metrics and graceful shutdown simple. Set the CPU request to about one core. Cluster still makes sense on plain VMs or when per-pod overhead is a problem.

```js exercise id=pick-primitive
// Classify each workload with the primitive you would use:
// "worker_threads", "child_process", "cluster", or "none" (plain async I/O on the main thread).
// Return a map and print it. Expected:
// {"resize 20MB images":"worker_threads","proxy REST calls to 3 services":"none","run ffmpeg transcode":"child_process","use 8 cores on a bare VM for an API":"cluster","parse 500MB CSV and aggregate":"worker_threads"}
const workloads = ["resize 20MB images", "proxy REST calls to 3 services", "run ffmpeg transcode", "use 8 cores on a bare VM for an API", "parse 500MB CSV and aggregate"];
function classify(w) {
  // TODO: decide per workload (a keyword-based answer is fine)
  return "none";
}
console.log(JSON.stringify(Object.fromEntries(workloads.map(w => [w, classify(w)]))));
```

```text expect id=pick-primitive
{"resize 20MB images":"worker_threads","proxy REST calls to 3 services":"none","run ffmpeg transcode":"child_process","use 8 cores on a bare VM for an API":"cluster","parse 500MB CSV and aggregate":"worker_threads"}
```

```js solution id=pick-primitive
const workloads = ["resize 20MB images", "proxy REST calls to 3 services", "run ffmpeg transcode", "use 8 cores on a bare VM for an API", "parse 500MB CSV and aggregate"];
function classify(w) {
  if (/ffmpeg|git|python|external/.test(w)) return "child_process";   // another program
  if (/cores/.test(w)) return "cluster";                              // I/O server across cores on a VM
  if (/resize|parse|aggregate|hash|compress/.test(w)) return "worker_threads"; // CPU-bound JS
  return "none";                                                      // I/O-bound: the event loop handles it
}
console.log(JSON.stringify(Object.fromEntries(workloads.map(w => [w, classify(w)]))));
```

## Interview check

**Q: worker_threads vs cluster?**
> worker_threads run CPU-bound JS in parallel threads inside one process with message passing and optional shared memory. cluster forks whole Node processes that share a listening port to spread an I/O-bound server over cores. Different problems.

**Q: Do worker threads share memory?**
> Not the JS heap: each has its own isolate. They can share `SharedArrayBuffer` (with `Atomics`) and transfer `ArrayBuffer`s zero-copy; everything else is structured-cloned.

**Q: Why not spawn a Worker per request?**
> Startup cost (new isolate, module loading) and memory per worker. Use a fixed pool (Piscina) near core count and queue jobs, with backpressure when the queue is long.

**Q: Would you use cluster or PM2 in Kubernetes?**
> Usually not: run one process per pod and scale replicas, letting Kubernetes do restarts, load balancing and limits. Multiple processes per pod complicate memory limits, metrics and graceful shutdown.

**Q: How does cluster distribute connections?**
> By default the primary accepts and distributes round-robin to workers (except on Windows); the alternative lets workers accept from the shared socket, which the OS balances poorly.
