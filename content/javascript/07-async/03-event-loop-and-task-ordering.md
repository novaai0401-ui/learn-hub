---
title: The event loop, microtasks and macrotasks
description: Call stack, task queue, microtask queue and rendering; predicting console output for the classic ordering puzzles.
minutes: 15
objectives:
  - Describe one turn of the event loop precisely
  - Predict ordering of sync code, promises, await, queueMicrotask and setTimeout
  - Explain microtask starvation and where rendering fits
---

## Explain it like I'm 10

JavaScript does one thing at a time. Jobs that are ready to run later wait in queues, and a loop keeps picking the next one when the current job is finished. There are two queues with different priority: the small urgent one (promise follow-ups) is always emptied before the big one (timers and events).

Think of a teacher answering questions. Students with quick follow-up questions on the current topic (microtasks) are all answered first. Only then does the teacher take the next student from the main line (macrotask), like the one whose timer just went off.

Example: log A, set a timer to log B, a promise then logs C, log D. The output is A, D, C, B: normal code first, then the promise follow-up, then the timer.

**Words to know**
- **Call stack**: the list of functions currently running.
- **Event loop**: the cycle that takes the next waiting job when the stack is empty.
- **Macrotask (task)**: a bigger queued job, like a setTimeout callback or a click.
- **Microtask**: a high-priority queued job, like a promise then or queueMicrotask.
- **Starvation**: microtasks that keep adding more microtasks, so tasks and rendering never get a turn.

## One turn of the loop

1. Run one **macrotask** (a script, a timer callback, an event handler, a message) until the call stack is empty.
2. Drain the **microtask queue** completely: promise reactions, `await` continuations, `queueMicrotask`, `MutationObserver`. Microtasks queued during this step also run now.
3. (Browser) maybe **render**: `requestAnimationFrame` callbacks, style, layout, paint (about every 16.7 ms at 60 Hz).
4. Repeat.

So: **sync → all microtasks → next macrotask**. `setTimeout(fn, 0)` is a macrotask (clamped to ≥4 ms after nesting depth 5 in browsers).

```js run
console.log("1 sync");
setTimeout(() => console.log("6 timeout"), 0);
Promise.resolve().then(() => console.log("3 micro"));
queueMicrotask(() => console.log("4 micro"));
(async () => {
  console.log("2 async fn body is sync");
  await null;
  console.log("5 after await");
})();
console.log("2b sync end");
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

## Nested queuing

```js run
setTimeout(() => {
  console.log("T1");
  Promise.resolve().then(() => console.log("T1 micro"));   // runs before T2
}, 0);
setTimeout(() => console.log("T2"), 0);
Promise.resolve().then(() => {
  console.log("M1");
  setTimeout(() => console.log("T3 from micro"), 0);
  Promise.resolve().then(() => console.log("M2 nested micro"));
});
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

> **Starvation**: a microtask that keeps queuing microtasks (`function loop(){ queueMicrotask(loop) }`) never lets the loop reach rendering or timers: the page freezes, just like `while(true)`. Long tasks (>50 ms) hurt INP; split work with `setTimeout`, `scheduler.yield()` or `requestIdleCallback`.

## await and extra ticks

`await p` where `p` is a native promise costs one microtask hop. Returning a promise from a `then` handler (or an async function returning a promise) costs **two extra** hops because of the thenable-adoption job. Interview puzzles sometimes probe this:

```js run
const log = [];
Promise.resolve().then(() => log.push("a1")).then(() => log.push("a2")).then(() => log.push("a3")).then(() => log.push("a4"));
Promise.resolve().then(() => { log.push("b1"); return Promise.resolve(); }).then(() => log.push("b2"));
setTimeout(() => console.log(log.join(" ")), 0);
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

## Node notes

Node adds `process.nextTick` (runs before promise microtasks) and `setImmediate` (check phase, after I/O). Inside an I/O callback `setImmediate` always fires before `setTimeout(0)`; from the main module their order is not guaranteed.

## Exercise: predict the output

Without running it first, edit the `prediction` array to list the letters in the order they are logged. The check prints `correct` when it matches.

```js exercise id=predict-order
const prediction = ["A", "B", "C", "D", "E", "F", "G"]; // TODO: reorder
const seen = [];
const log = x => seen.push(x);

setTimeout(() => log("A"), 0);
log("B");
Promise.resolve().then(() => log("C")).then(() => log("D"));
(async () => { log("E"); await undefined; log("F"); })();
queueMicrotask(() => log("G"));

setTimeout(() => console.log(seen.join("") === prediction.join("") ? "correct" : `wrong: actual ${seen.join("")}`), 10);
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

```text expect id=predict-order
correct
```

```js solution id=predict-order
const prediction = ["B", "E", "C", "F", "G", "D", "A"];
const seen = [];
const log = x => seen.push(x);

setTimeout(() => log("A"), 0);
log("B");
Promise.resolve().then(() => log("C")).then(() => log("D"));
(async () => { log("E"); await undefined; log("F"); })();
queueMicrotask(() => log("G"));

setTimeout(() => console.log(seen.join("") === prediction.join("") ? "correct" : `wrong: actual ${seen.join("")}`), 10);
await new Promise(r => setTimeout(r, 50)); // keep the cell alive until timers fire
```

## Exercise: yield to the event loop

`processAll` handles 5 chunks in one long synchronous task, so the timer `tick` cannot run until it finishes. Make it `async` and yield to the macrotask queue after each chunk (await a `setTimeout(0)` promise) so the ticks interleave.

```js exercise id=yield-loop
const out = [];
function processAll(n) {
  for (let i = 0; i < n; i++) {
    out.push(`chunk${i}`);
    // TODO: yield to the event loop between chunks
  }
}
setTimeout(() => out.push("tick"), 0);
await processAll(3);
await new Promise(r => setTimeout(r, 5));
console.log(out.join(" "));
```

```text expect id=yield-loop
chunk0 tick chunk1 chunk2
```

```js solution id=yield-loop
const out = [];
async function processAll(n) {
  for (let i = 0; i < n; i++) {
    out.push(`chunk${i}`);
    await new Promise(r => setTimeout(r, 0));
  }
}
setTimeout(() => out.push("tick"), 0);
await processAll(3);
await new Promise(r => setTimeout(r, 5));
console.log(out.join(" "));
```

## Interview check

**Q: Microtask vs macrotask?**
> Macrotasks (timers, I/O, UI events, `postMessage`) run one per loop turn. Microtasks (promise reactions, `await` continuations, `queueMicrotask`, `MutationObserver`) run after the current task, and the whole queue drains before the next macrotask or render.

**Q: Why does a resolved promise's `then` run before `setTimeout(fn, 0)`?**
> The `then` callback goes to the microtask queue, drained right after the current script; the timer callback is a separate macrotask in a later turn.

**Q: Where does `requestAnimationFrame` fit?**
> In the rendering step, before style/layout/paint, at most once per frame and paused in background tabs. Use it for visual updates, not for general deferral.

**Q: How can heavy microtask work freeze the UI?**
> The browser cannot render until the microtask queue is empty. Recursive microtasks or a long promise chain doing CPU work block paint and input. Break work into macrotasks or move it to a Web Worker.
