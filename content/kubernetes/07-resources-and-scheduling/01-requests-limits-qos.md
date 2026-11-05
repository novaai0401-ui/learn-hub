---
title: Requests, limits, QoS, OOMKilled and CPU throttling
description: What requests and limits do for scheduling vs runtime, CPU (compressible) vs memory (incompressible), QoS classes and eviction order, CFS throttling, and sizing a JVM and a Node.js process.
minutes: 16
objectives:
  - Explain what requests are used for and what limits enforce
  - Determine a Pod's QoS class from its containers
  - Explain OOMKilled vs eviction and CPU throttling
  - Size memory for JVM and Node.js containers correctly
---

## Explain it like I'm 10

Each container can say how much CPU and memory it needs (request) and the most it may use (limit). Requests decide where it can be placed; limits are enforced while it runs. CPU over the limit gets slowed down; memory over the limit gets the container killed.

Think of a school trip bus. Each pupil books a seat (request), so the bus is never overbooked. The limit is how much luggage each pupil may bring. Extra bags of "CPU" can be squashed and slowed; but if someone tries to fit more "memory" than allowed, they are taken off the bus.

Tiny example: request 250m CPU and 512 Mi memory, limit 1 CPU and 512 Mi. Using more than 1 CPU means throttling, so responses slow down. Using 600 Mi means an OOM kill, exit code 137. Equal requests and limits for everything give the Guaranteed QoS class, evicted last under pressure. A JVM must be told to keep its heap well under the memory limit.

Words to know:
- **Request**: amount reserved for scheduling.
- **Limit**: maximum allowed at runtime.
- **m (millicores)**: thousandths of a CPU.
- **Compressible / incompressible**: CPU can be slowed / memory cannot be shared back.
- **Throttling**: CPU slowed after using its quota.
- **OOMKilled**: killed for exceeding memory.
- **QoS class**: Guaranteed, Burstable or BestEffort.
- **Eviction**: removing Pods when a node runs short.

## Requests vs limits

```yaml
resources:
  requests: { cpu: 250m, memory: 512Mi }   # scheduling + guaranteed share
  limits:   { memory: 512Mi }              # hard cap (cpu limit deliberately omitted)
```

| | requests | limits |
|---|---|---|
| Used by | **Scheduler** (node must have allocatable minus the sum of requests at least this) and the kernel's CPU weight | **Kernel** cgroups at runtime |
| CPU | Proportional share under contention (`cpu.weight`) | CFS quota: **throttled** beyond it, never killed |
| Memory | Scheduling only, plus eviction ranking | Exceed it and the **OOM killer** kills the container: `OOMKilled`, exit 137 |

Units: `1` CPU = 1000m = one vCPU or core. Memory `Mi`/`Gi` are binary (1Mi = 2^20 bytes). `M` is decimal, so
`512M` is not `512Mi`.

## CPU throttling

CFS enforces a limit as **quota per 100 ms period**: `limit 500m` means 50 ms of CPU time per 100 ms across all
threads. A multi-threaded app (JVM GC threads, a Node.js libuv pool) can burn the quota in 15 ms and then **stall for
85 ms**. That shows up as p99 latency spikes with low average CPU. Watch
`container_cpu_cfs_throttled_periods_total`. Many teams **set CPU requests but no CPU limits** for latency-sensitive
services, and keep **memory limit = memory request**.

```js run
function throttle({ limitMillicores, threads, workMsPerThread }) {
  const quotaPerPeriod = limitMillicores / 1000 * 100;     // ms of CPU per 100 ms period
  let remaining = threads * workMsPerThread, wall = 0, periods = 0, throttled = 0;
  while (remaining > 0) {
    const used = Math.min(quotaPerPeriod, remaining, threads * 100);
    remaining -= used; periods++;
    if (remaining > 0 && used === quotaPerPeriod) { throttled++; wall += 100; }
    else wall += used / threads;
  }
  return { periods, throttled, wallMs: Math.round(wall) };
}
console.log("4 threads x 30ms, limit 500m:", throttle({ limitMillicores: 500, threads: 4, workMsPerThread: 30 }));
console.log("4 threads x 30ms, limit 2000m:", throttle({ limitMillicores: 2000, threads: 4, workMsPerThread: 30 }));
```

120 ms of CPU work finishes in about 30 ms wall time unthrottled, but takes over 200 ms with a 500m limit.
**Simplification:** perfect parallelism and no other load.

## QoS classes

| Class | Rule (all containers, including init) | Eviction order under node pressure |
|---|---|---|
| **Guaranteed** | Every container has CPU **and** memory limits, with requests **equal** to limits (omitted requests default to limits) | Last |
| **Burstable** | Not Guaranteed, but at least one container has a CPU or memory request or limit | Middle (ranked by usage above request) |
| **BestEffort** | No requests or limits anywhere | First |

Eviction is different from OOMKill. **kubelet eviction** happens when the *node* runs low (`memory.available <
100Mi` by default). It ranks Pods by whether usage exceeds requests, then priority, then usage. The **kernel OOM
killer** acts when a *container* hits its cgroup limit (or the node is truly out of memory, using `oom_score_adj`
derived from QoS).

## JVM and Node.js sizing

* **JVM (Spring Boot):** JDK 10+ (and 8u191+) are container-aware. Use `-XX:MaxRAMPercentage=75` rather than a fixed
  `-Xmx`, so that heap + metaspace + threads + direct buffers + code cache fit under the limit. Without CPU limits the
  JVM sees all node cores via `availableProcessors()`, so set `-XX:ActiveProcessorCount` if needed.
* **Node.js (Next.js):** V8 picks its default heap limit heuristically, and whether that respects
  the cgroup limit depends on the Node version and setup. Do not rely on it: set `NODE_OPTIONS=--max-old-space-size=<~75% of limit in MB>` explicitly to be sure.
  Otherwise V8 grows past the limit and gets OOMKilled instead of collecting garbage harder.

## Exercise: QoS class

Implement `qosClass(pod)` from the real rules. Container `resources` look like
`{ requests: { cpu, memory }, limits: { cpu, memory } }` with any field optional. Remember that a missing request
defaults to the limit.

```js exercise id=qos-class
function qosClass(pod) {
  // TODO
  return "?";
}
const c = (requests, limits) => ({ resources: { requests, limits } });
const pods = {
  none: { containers: [c(undefined, undefined), c(undefined, undefined)] },
  guaranteed: { containers: [c({ cpu: "500m", memory: "1Gi" }, { cpu: "500m", memory: "1Gi" })] },
  limitsOnly: { containers: [c(undefined, { cpu: "1", memory: "512Mi" })] },
  noCpuLimit: { containers: [c({ cpu: "250m", memory: "512Mi" }, { memory: "512Mi" })] },
  mixed: { containers: [c({ cpu: "1", memory: "1Gi" }, { cpu: "1", memory: "1Gi" }), c(undefined, undefined)] },
  initBreaks: { initContainers: [c({ cpu: "100m" }, undefined)],
                containers: [c({ cpu: "1", memory: "1Gi" }, { cpu: "1", memory: "1Gi" })] },
};
for (const [name, p] of Object.entries(pods)) console.log(name, qosClass(p));
```

```text expect id=qos-class
none BestEffort
guaranteed Guaranteed
limitsOnly Guaranteed
noCpuLimit Burstable
mixed Burstable
initBreaks Burstable
```

```js solution id=qos-class
function qosClass(pod) {
  const all = [...(pod.initContainers ?? []), ...pod.containers];
  let any = false, guaranteed = true;
  for (const ct of all) {
    const req = ct.resources?.requests ?? {}, lim = ct.resources?.limits ?? {};
    for (const r of ["cpu", "memory"]) {
      const request = req[r] ?? lim[r];
      if (request !== undefined || lim[r] !== undefined) any = true;
      if (lim[r] === undefined || request !== lim[r]) guaranteed = false;
    }
  }
  return guaranteed ? "Guaranteed" : any ? "Burstable" : "BestEffort";
}
const c = (requests, limits) => ({ resources: { requests, limits } });
const pods = {
  none: { containers: [c(undefined, undefined), c(undefined, undefined)] },
  guaranteed: { containers: [c({ cpu: "500m", memory: "1Gi" }, { cpu: "500m", memory: "1Gi" })] },
  limitsOnly: { containers: [c(undefined, { cpu: "1", memory: "512Mi" })] },
  noCpuLimit: { containers: [c({ cpu: "250m", memory: "512Mi" }, { memory: "512Mi" })] },
  mixed: { containers: [c({ cpu: "1", memory: "1Gi" }, { cpu: "1", memory: "1Gi" }), c(undefined, undefined)] },
  initBreaks: { initContainers: [c({ cpu: "100m" }, undefined)],
                containers: [c({ cpu: "1", memory: "1Gi" }, { cpu: "1", memory: "1Gi" })] },
};
for (const [name, p] of Object.entries(pods)) console.log(name, qosClass(p));
```

**Simplification:** values are compared as strings. The real code compares parsed quantities, so `1` equals `1000m`.

## Interview check

**Q: What does the scheduler use: requests or limits?**
> Requests only. It sums the requests of Pods on a node against node allocatable. Actual usage and limits are ignored for placement, which is why overcommit by limits is possible.

**Q: Container exceeds its CPU limit vs its memory limit?**
> CPU is compressible, so the container is throttled by CFS quota and slows down. Memory is not, so the kernel OOM killer kills it: `OOMKilled`, exit 137, then restarted per policy.

**Q: Why do some teams remove CPU limits?**
> CFS quota throttles multi-threaded apps in bursts within each 100 ms period, causing tail-latency spikes even at low average usage. With accurate CPU requests, the weights already guarantee each Pod its share under contention, and idle CPU can be used. Keep memory limits.

**Q: How do you make a Pod Guaranteed, and why would you?**
> Give every container, including init containers, CPU and memory limits equal to its requests. It is evicted last under node pressure and is eligible for exclusive CPUs with the static CPU manager policy, which suits latency-critical or licence-bound workloads.

**Q: A Spring Boot Pod with a 1Gi limit is OOMKilled though the heap is only 700 MB. Why?**
> Non-heap memory: metaspace, thread stacks (about 1 MB each times hundreds of threads), direct and NIO buffers, code cache and GC overhead. Use `MaxRAMPercentage` around 70-75%, measure native memory tracking, and size the limit to total RSS.
