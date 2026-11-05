---
title: Resource limits for Node and JVM containers
description: Memory and CPU flags, how the kernel enforces them, and sizing the V8 heap and JVM heap so the runtime fails gracefully instead of being OOM-killed.
minutes: 14
objectives:
  - Set memory, swap, CPU and pids limits and read docker stats
  - Size Node's old-space and the JVM heap relative to the container limit
  - Explain thread-pool and GC sizing effects of CPU limits
---

## Explain it like I'm 10

You can limit how much memory and CPU a container may use. If it goes over the memory limit, the kernel kills it. Programs like Node.js and Java must be told their limits so they stay inside them gracefully.

Think of a child with a lunchbox that only fits so much. If they try to stuff in more, the lid pops and everything falls out (killed for out of memory). A sensible child knows the box size and packs a bit less, leaving room for the drink.

Tiny example: --memory=512m. A Node app should set its heap to about 384 MB, leaving room for buffers and native memory. A Java app uses MaxRAMPercentage=75 to use about 384 MB of heap; by default it takes only 25%. If heap plus everything else grows past 512 MB, the kernel OOM-kills it with exit code 137. --cpus=1.5 gives one and a half cores' worth of time.

**Words to know**
- **--memory**: the hard memory limit.
- **--cpus**: the CPU time limit, in cores.
- **OOM kill**: the kernel killing a process for using too much memory.
- **Heap**: memory a runtime uses for objects.
- **V8 heap / max-old-space-size**: Node's object memory and its size setting.
- **MaxRAMPercentage**: the JVM setting for heap as a share of the container limit.
- **Headroom**: memory left for things outside the heap.

## Flags

```bash
docker run -d --name api \
  --memory=1g --memory-swap=1g \   # memory-swap == memory: no swap
  --cpus=2 --pids-limit=512 \
  --ulimit nofile=65536:65536 \
  api:1.4.2
docker stats --no-stream api
```

Sample output:

```text
CONTAINER ID   NAME   CPU %    MEM USAGE / LIMIT   MEM %   NET I/O        BLOCK I/O   PIDS
a91c0f2e4b11   api    37.21%   612MiB / 1GiB       59.77%  1.2MB / 900kB  0B / 0B     23
```

* No `--memory` means **unlimited**: one leaking container can push the whole host into OOM.
* `--memory-swap` is memory **plus** swap; if unset it defaults to 2x memory where swap is available.
* `--memory-reservation` is a soft limit used under host pressure.
* `--oom-kill-disable` without a memory limit is dangerous (host processes get killed instead).

## Node.js

V8's default old-space limit depends on Node version and available memory; recent Node versions take the cgroup
limit into account, but the default is a heuristic, not a promise. Production practice:

```dockerfile
ENV NODE_OPTIONS="--max-old-space-size=768"   # ~75% of a 1 GiB limit
```

Leave headroom for buffers, native memory (sharp, zlib), thread stacks and the code itself. With the heap capped
below the cgroup limit, a leak ends in a V8 "heap out of memory" crash with a stack trace (debuggable) rather than a
silent SIGKILL. Node is mostly single-threaded; `--cpus` above 1 helps only libuv's thread pool (`UV_THREADPOOL_SIZE`,
default 4), GC helper threads and `worker_threads`/cluster.

## JVM

* Container support (JDK 10+, 8u191+) reads cgroup limits (cgroup v2 since JDK 15 and 11.0.16).
* Default max heap = **25%** of the limit; set `-XX:MaxRAMPercentage=75` (heap) and keep ~25% for metaspace, thread
  stacks (1 MB each by default), code cache, direct buffers.
* `Runtime.availableProcessors()` follows `--cpus` (rounded up); it sizes GC threads, ForkJoinPool and many pools.
  With `--cpus=0.5` you get 1 processor, and the JVM picks **SerialGC** on a "client-class" machine (<2 CPUs or <1792 MB).

## Simulation: memory budget

```js setup
function budget({ limitMb, runtime, heapPct, threads = 0, nativeMb = 0 }) {
  const heap = Math.floor(limitMb * heapPct / 100);
  const nonHeap = runtime === "jvm" ? 90 + threads * 1 + nativeMb : 60 + nativeMb; // metaspace/code cache or V8 code/buffers, rough
  const total = heap + nonHeap;
  return { heap, nonHeap, total, verdict: total > limitMb ? "OOM-kill risk (137)" : "fits" };
}
```

```js run
console.log(budget({ limitMb: 1024, runtime: "jvm", heapPct: 25, threads: 200 }));
console.log(budget({ limitMb: 1024, runtime: "jvm", heapPct: 90, threads: 200 }));
console.log(budget({ limitMb: 1024, runtime: "jvm", heapPct: 70, threads: 200 }));
console.log(budget({ limitMb: 512, runtime: "node", heapPct: 75, nativeMb: 40 }));
```

The non-heap numbers are rough assumptions; measure with Native Memory Tracking (`-XX:NativeMemoryTracking=summary`)
or `process.memoryUsage()` in your service.

## Exercise: biggest safe heap

For a JVM with a 2048 MB limit, 300 threads and 100 MB of direct buffers (`nativeMb`), find the largest integer
`heapPct` (1-95) for which `budget` still says `fits`. Print it.

```js exercise id=max-heap
// TODO: loop heapPct from 95 down
console.log(0);
```

```text expect id=max-heap
76
```

```js solution id=max-heap
let best = 0;
for (let p = 95; p >= 1; p--) {
  if (budget({ limitMb: 2048, runtime: "jvm", heapPct: p, threads: 300, nativeMb: 100 }).verdict === "fits") { best = p; break; }
}
console.log(best);
```

## Interview check

**Q: A Spring Boot container with a 2 GiB limit uses only 512 MB of heap. Why?**
> The JVM's default MaxRAMPercentage is 25%. Set `-XX:MaxRAMPercentage=70-75` (or `-Xmx`), leaving room for non-heap memory.

**Q: Why cap Node's heap below the container limit?**
> So V8 fails with a heap OOM (stack, heap snapshot possible, clean exit code) or GCs harder before the cgroup limit
> triggers a kernel SIGKILL that gives you nothing but 137.

**Q: What happens with no memory limit?**
> The container can consume all host memory; the host OOM killer then picks victims, possibly the daemon or other
> containers. Always set limits in production.

**Q: How does `--cpus` affect the JVM?**
> `availableProcessors` follows it, which sizes GC threads, common ForkJoinPool and frameworks' default pools. Below 2 CPUs
> (or under 1792 MB) the JVM uses SerialGC by default. Fractional CPUs also mean CFS throttling.

**Q: Should Node services have CPU limits?**
> They are single-threaded for JS, so a limit below 1 throttles request handling and inflates latency. Many teams set a
> CPU request for scheduling and no limit (or a limit of at least 1) and scale horizontally.
