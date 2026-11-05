---
title: "The event loop in depth: liveness, poll timeouts, starvation and lag"
description: What keeps a process alive, how the poll phase decides how long to sleep, ref/unref, nextTick starvation and measuring event-loop delay.
minutes: 16
objectives:
  - Explain why a process exits or stays alive (refed handles and requests)
  - Describe how the poll phase computes its timeout from the nearest timer
  - Measure and interpret event-loop delay and utilisation
  - Use unref, setImmediate and chunking deliberately
---

## Explain it like I'm 10

The event loop is the cycle that keeps a Node program running. It checks timers, waits for input and output, runs callbacks, and repeats. A program stays alive as long as something is still waiting, like an open server or a timer. If code keeps adding urgent jobs, or runs one long job, everything else is starved. You can measure how delayed the loop is.

Think of a lifeguard walking laps around a pool. Each lap they check the clock, look for swimmers needing help, and blow the whistle for scheduled breaks. They go home when nobody is left in the pool. If one swimmer keeps calling them back, nobody else gets help.

Example: a setTimeout for 100 ms runs at about 300 ms because a heavy maths loop held the thread for the first 300 ms. A timer means "not before", never "exactly at". That lateness is "event-loop delay" (or lag). Recursive process.nextTick starves the loop the same way; recursive setImmediate does not, because new immediates wait for the next lap.

**Words to know**
- **Liveness**: whether active handles keep the process running.
- **Handle**: a long-lived resource like a server or timer.
- **ref / unref**: whether a handle keeps the process alive.
- **Poll phase**: where the loop waits for I/O, possibly until the next timer is due.
- **Starvation**: other work never getting a turn.
- **Event-loop delay**: how late scheduled callbacks run.

Start with the phase diagram and the nextTick/microtask ordering puzzles in the JavaScript track: [Node.js event loop: phases, libuv, nextTick and backpressure](/learn/javascript/07-async/06-node-event-loop-libuv-and-streams). This lesson covers the parts that lesson leaves out.

## One iteration, precisely

```text
uv_run(loop, UV_RUN_DEFAULT):
  while loop is alive:
    update loop time ("now", cached for the whole iteration)
    run due timers                 ── timers phase (min-heap ordered by expiry)
    run pending callbacks          ── deferred I/O callbacks
    idle / prepare handles         ── internal
    timeout = 0 if immediates are queued or loop is stopping
              else time until nearest timer (or infinite if none)
    poll for I/O up to `timeout`   ── epoll_wait / kevent / GetQueuedCompletionStatus
    run check handles              ── setImmediate callbacks
    run close callbacks            ── 'close' events
```

Between each individual callback Node drains `process.nextTick` then the promise microtasks. Precisely (`processTicksAndRejections` in `lib/internal/process/task_queues.js`): run every queued nextTick, then ask V8 to run microtasks **until the microtask queue is empty**, and repeat while either queue is non-empty. So a `nextTick` queued *from inside* a `.then` callback runs after all the microtasks already queued, not right after that one callback:

```js
Promise.resolve().then(() => { console.log("P1"); process.nextTick(() => console.log("tick")); });
Promise.resolve().then(() => console.log("P2"));
// P1, P2, tick
```

(The JavaScript track's simplified queue model interleaves one microtask at a time and would print `tick` before `P2`; trust the rule above.)

Two consequences interviewers like:

* **The poll phase sleeps.** An idle Node server uses ~0% CPU because poll blocks in the kernel until a socket is ready or the nearest timer is due.
* **Timers are a lower bound.** `setTimeout(fn, 100)` means "not before 100 ms". If a callback hogs the thread for 300 ms, the timer runs at ~300 ms. Node clamps delays below 1 ms (and above 2^31-1 ms) to 1 ms.

## What keeps the process alive

The loop is **alive** while there are *referenced* active handles (listening server, open socket, pending timer, interval) or active requests (an in-flight `fs.readFile`). When none remain, `uv_run` returns, Node emits `'beforeExit'`, and the process exits with `process.exitCode` (default 0).

```js
const t = setInterval(collectMetrics, 10_000);
t.unref();          // do not keep the process alive just for metrics
server.close();     // stops listening; existing keep-alive sockets still hold it alive
```

A common "my script never exits" cause is an open DB pool or a keep-alive socket. A common "my process exits mid-work" cause is awaiting a promise that nothing will ever resolve: a pending promise is **not** a handle, so Node exits with code 13 ("unsettled top-level await") in ESM, or silently in CJS.

```js run
// Model of loop liveness and the poll timeout. Handles have {ref, nextDue}.
function iterate(state) {
  const live = state.handles.filter(h => h.ref);
  if (!live.length && !state.immediates) return { alive: false };
  const timers = state.handles.filter(h => h.nextDue != null).map(h => h.nextDue - state.now);
  const timeout = state.immediates ? 0 : timers.length ? Math.max(0, Math.min(...timers)) : Infinity;
  return { alive: true, pollTimeout: timeout };
}
console.log(iterate({ now: 0, immediates: 0, handles: [{ name: "server", ref: true }] }));
console.log(iterate({ now: 0, immediates: 0, handles: [{ name: "server", ref: true }, { name: "timer", ref: true, nextDue: 250 }] }));
console.log(iterate({ now: 0, immediates: 1, handles: [{ name: "timer", ref: true, nextDue: 250 }] }));
console.log(iterate({ now: 0, immediates: 0, handles: [{ name: "metrics", ref: false, nextDue: 10000 }] }));
```

(`Infinity` prints as `null` in JSON: a server with no timers sleeps in poll until a connection arrives.)

## Starvation, three ways

| Pattern | What starves | Why |
|---|---|---|
| recursive `process.nextTick` | all I/O and timers | the nextTick queue is drained fully before moving on |
| recursive `promise.then` / `queueMicrotask` | all I/O and timers | same for the microtask queue |
| long sync callback | everything | the loop cannot advance phases |
| recursive `setImmediate` | **nothing** | new immediates queued during check run next iteration, after poll |

So `setImmediate` is the correct "yield" when chunking a big job:

```js
function processInChunks(items, fn, chunk = 1000) {
  return new Promise(resolve => {
    let i = 0;
    (function step() {
      const end = Math.min(i + chunk, items.length);
      for (; i < end; i++) fn(items[i]);
      if (i < items.length) setImmediate(step); else resolve();
    })();
  });
}
```

## Measuring blocking

* `perf_hooks.monitorEventLoopDelay({ resolution: 20 })` returns a histogram of how late a high-resolution timer fires: p50/p99/max event-loop delay in nanoseconds.
* `performance.eventLoopUtilization()` (ELU) gives the fraction of time the loop was busy rather than idle in poll. ELU near 1 means CPU-saturated; a better autoscaling signal for Node than CPU%.
* `--cpu-prof` or `clinic flame` tell you *which* function blocks.
* Many Kubernetes liveness failures in Node are really event-loop blocks: the probe handler cannot run.

```js
const { monitorEventLoopDelay, performance } = require("node:perf_hooks");
const h = monitorEventLoopDelay({ resolution: 20 }); h.enable();
setInterval(() => {
  const elu = performance.eventLoopUtilization();
  console.log({ p99ms: h.percentile(99) / 1e6, maxms: h.max / 1e6, elu: elu.utilization.toFixed(2) });
  h.reset();
}, 5000).unref();
```

The idea behind the delay monitor is simple enough to model: schedule a tick every `interval`, record how late it actually ran.

```js exercise id=loop-lag
// A probe timer wants to fire every 10 units. The main thread runs these blocking
// tasks (start, duration). A timer due at time d runs at max(d, end of any task
// covering d). Compute the lag (actual - due) for probes due at 10,20,...,60 and print
// "due=X lag=Y" per line, then "max lag=Z".
const tasks = [{ start: 12, dur: 25 }, { start: 50, dur: 3 }];
function actualRun(due) {
  let t = due;
  for (const k of tasks) if (t >= k.start && t < k.start + k.dur) t = k.start + k.dur;
  return t;
}
// TODO: compute lags; note the next probe is scheduled 10 after the previous DUE time
```

```text expect id=loop-lag
due=10 lag=0
due=20 lag=17
due=30 lag=7
due=40 lag=0
due=50 lag=3
due=60 lag=0
max lag=17
```

```js solution id=loop-lag
const tasks = [{ start: 12, dur: 25 }, { start: 50, dur: 3 }];
function actualRun(due) {
  let t = due;
  for (const k of tasks) if (t >= k.start && t < k.start + k.dur) t = k.start + k.dur;
  return t;
}
let max = 0;
for (let due = 10; due <= 60; due += 10) {
  const lag = actualRun(due) - due;
  max = Math.max(max, lag);
  console.log(`due=${due} lag=${lag}`);
}
console.log(`max lag=${max}`);
```

The model simplifies: real `setInterval` reschedules from when the callback ran, and the probes due at 20 and 30 would coalesce into one late run. The diagnostic signal (a spike of ~17) is the same.

## Interview check

**Q: Why does a Node process with nothing to do not spin the CPU?**
> The poll phase blocks in the kernel (epoll_wait etc.) with a timeout equal to the time until the nearest timer, or indefinitely if there are no timers and no immediates.

**Q: What keeps a Node process alive, and what does `unref()` do?**
> Referenced active handles (servers, sockets, timers) and in-flight requests. `unref()` marks a handle as not keeping the loop alive; the process can exit while it is still scheduled. A pending promise alone does not keep it alive.

**Q: Why is recursive `setImmediate` safe but recursive `nextTick` dangerous?**
> Immediates scheduled during the check phase run on the next iteration, after poll, so I/O gets serviced. The nextTick queue is drained to empty before anything else, so a recursive nextTick never lets the loop advance.

**Q: How do you detect event-loop blocking in production?**
> `monitorEventLoopDelay` percentiles and `eventLoopUtilization` exported as metrics, alerting on p99 delay; then `--cpu-prof`/clinic flame or a sampling profiler on the hot instance to find the function.

**Q: Your liveness probe fails under load but the process is not crashed. Hypothesis?**
> The event loop is blocked (sync CPU work or a long GC), so the probe handler cannot respond within its timeout and Kubernetes restarts healthy-but-busy pods, often cascading. Fix the blocking, make the liveness probe cheap, and give it a generous timeout and failure threshold.
