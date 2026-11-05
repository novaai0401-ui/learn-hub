---
title: "Rendering pipeline, performance APIs and Web Workers"
description: The critical rendering path, defer vs async scripts, layout thrashing, PerformanceObserver and Core Web Vitals, requestIdleCallback, Web Workers, transferables and SharedArrayBuffer with Atomics.
minutes: 16
objectives:
  - Walk the critical rendering path and pick defer, async or type=module for a script
  - Avoid forced synchronous layout by batching reads and writes
  - Measure with performance.mark/measure and PerformanceObserver (LCP, INP, CLS, long tasks)
  - Offload work to Web Workers with transferables, and explain SharedArrayBuffer and its COOP/COEP requirement
---

## Explain it like I'm 10

To show a page, the browser reads the HTML and CSS, works out where everything goes, and paints pixels. Scripts can block that, and some JavaScript forces the browser to redo layout over and over. The browser also offers ways to measure how fast the page feels, and Web Workers to run heavy work on a separate thread so the page stays smooth.

Think of a painter decorating a room. If you keep asking "how wide is that wall?" between every brush stroke while also moving the furniture, they must re-measure every time. Ask all your questions first, then move furniture, and it goes quickly. A Web Worker is a second painter working in another room.

Example: reading the width of 50 boxes and setting each one's height in the same loop forces a fresh layout on almost every read (49 times, since the very first read comes before any write). Reading all 50 first, then writing all 50, forces none: the browser lays out once, afterwards.

**Words to know**
- **Critical rendering path**: steps from HTML and CSS to pixels on screen.
- **defer / async scripts**: load scripts without blocking; defer keeps order and waits for parsing.
- **Layout thrashing**: forcing repeated layout by mixing reads and writes.
- **Core Web Vitals (LCP, INP, CLS)**: measures of loading, responsiveness and visual stability.
- **Web Worker**: a background thread for JavaScript.
- **Transferable / SharedArrayBuffer / Atomics**: ways to move or share memory with workers safely.

## The critical rendering path

From bytes to pixels:

1. **DOM**: HTML is parsed incrementally into the DOM.
2. **CSSOM**: CSS is parsed into the CSSOM. CSS is **render-blocking** (no paint until it is ready) and blocks execution of later classic scripts (scripts may read styles).
3. **Render tree**: DOM + CSSOM, visible nodes only (`display:none` excluded).
4. **Layout** (reflow): compute geometry for every box.
5. **Paint**: fill pixels into layers.
6. **Composite**: the GPU combines layers. `transform` and `opacity` changes can skip layout and paint and run on the compositor thread.

A parser-blocking `<script src>` in `<head>` stops DOM construction until it downloads and executes.

| Script | Download | Executes | Order kept | Use for |
|---|---|---|---|---|
| `<script>` | blocks parser | immediately | yes | almost never in `<head>` |
| `<script async>` | parallel | as soon as downloaded, pausing the parser | **no** | independent scripts (analytics) |
| `<script defer>` | parallel | after parsing, before `DOMContentLoaded` | yes | app scripts that need the DOM |
| `<script type="module">` | parallel | deferred by default (`async` allowed) | yes | modern bundles |

Other levers: `<link rel="preload">` for critical late-discovered resources (fonts, LCP image), `fetchpriority="high"` on the LCP image, `preconnect` to third-party origins, inline critical CSS, `loading="lazy"` for below-the-fold images.

## Layout thrashing

Reading a layout property (`offsetHeight`, `getBoundingClientRect`, `scrollTop`) after writing styles forces the browser to run layout **synchronously**. Interleaving read/write in a loop does it N times.

```js
// BAD: N forced layouts
for (const el of items) el.style.height = el.offsetWidth / 2 + "px";

// GOOD: all reads, then all writes (one layout), ideally inside requestAnimationFrame
const widths = items.map(el => el.offsetWidth);
requestAnimationFrame(() => items.forEach((el, i) => { el.style.height = widths[i] / 2 + "px"; }));
```

We can model the cost in the worker: a fake element that counts forced layouts.

```js run
function makeDom(n) {
  let dirty = false, layouts = 0;
  const els = Array.from({ length: n }, (_, i) => ({
    get offsetWidth() { if (dirty) { layouts++; dirty = false; } return 100 + i; },
    set height(v) { dirty = true; },
  }));
  return { els, layouts: () => layouts };
}
let dom = makeDom(5);
for (const el of dom.els) el.height = el.offsetWidth / 2;
console.log(`interleaved: ${dom.layouts()} forced layouts`);

dom = makeDom(5);
const widths = dom.els.map(el => el.offsetWidth);
dom.els.forEach((el, i) => { el.height = widths[i] / 2; });
console.log(`batched: ${dom.layouts()} forced layouts`);
```

(Interleaved costs 4 here: the first read happens before any write.)

## Performance APIs

These need a page, so they are shown as static code:

```js
performance.mark("search:start");
await runSearch();
performance.mark("search:end");
performance.measure("search", "search:start", "search:end");

new PerformanceObserver(list => {
  for (const e of list.getEntries()) report(e.entryType, e.name, e.startTime, e.duration);
}).observe({ type: "longtask", buffered: true });   // tasks > 50 ms on the main thread

new PerformanceObserver(list => {
  const last = list.getEntries().at(-1);
  report("LCP", last.startTime, last.element);
}).observe({ type: "largest-contentful-paint", buffered: true });
```

Core Web Vitals (the `web-vitals` library wraps the observers): **LCP** at or under 2.5 s (largest image/text paint), **INP** at or under 200 ms (latency from user input to the next paint, worst-ish across the visit; replaced FID in 2024), **CLS** at or under 0.1 (unexpected layout shift). Lab tools (Lighthouse) cannot measure INP; collect field data (RUM).

`requestIdleCallback(cb, { timeout })` runs low-priority work when the main thread is idle, with a `deadline.timeRemaining()` budget. `scheduler.postTask` and `scheduler.yield()` (Chromium) give prioritized scheduling. Break long tasks into chunks to keep INP low.

## Web Workers

A worker is a separate thread with its own event loop and global (`self`), and **no DOM**. Communication is by message passing; data is copied with the **structured clone** algorithm (handles Map, Set, Date, cycles, typed arrays; not functions, DOM nodes or class prototypes).

```js
// main.js
const worker = new Worker(new URL("./hash.worker.js", import.meta.url), { type: "module" });
const buf = new ArrayBuffer(32 * 1024 * 1024);
worker.postMessage({ buf }, [buf]);     // transfer: zero-copy, buf.byteLength is now 0 here
worker.onmessage = e => console.log(e.data.digest);

// hash.worker.js
self.onmessage = async e => {
  const digest = await crypto.subtle.digest("SHA-256", e.data.buf);
  self.postMessage({ digest });
};
```

**Transferables** (`ArrayBuffer`, `MessagePort`, `ImageBitmap`, `OffscreenCanvas`, streams) move ownership instead of copying. The sender's copy becomes detached. This track's own code runs in a worker, so we can demonstrate structured clone and transfer directly:

```js run
const original = { when: new Date(0), tags: new Set(["a", "b"]), nested: {} };
original.nested.self = original;           // cycle
const copy = structuredClone(original);
console.log(copy.when instanceof Date, [...copy.tags].join(","), copy.nested.self === copy, copy !== original);

const buf = new Uint8Array([1, 2, 3]).buffer;
const moved = structuredClone(buf, { transfer: [buf] });
console.log(`sender byteLength ${buf.byteLength}, receiver byteLength ${moved.byteLength}`);

try { structuredClone({ fn() {} }); } catch (e) { console.log(e.name); }
```

### SharedArrayBuffer and Atomics

A `SharedArrayBuffer` is memory **shared** between threads, not copied. Because of Spectre, browsers only expose it in **cross-origin isolated** pages: serve with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (check `self.crossOriginIsolated`). Use `Atomics` for race-free updates and for blocking waits (`Atomics.wait` is not allowed on the main thread; use `Atomics.waitAsync` there).

```js
const sab = new SharedArrayBuffer(4);
const counter = new Int32Array(sab);
worker.postMessage(sab);                 // both threads see the same memory
Atomics.add(counter, 0, 1);              // atomic read-modify-write
Atomics.notify(counter, 0);              // wake a worker blocked in Atomics.wait
```

```js exercise id=chunked-work
// Long tasks hurt INP. Implement processInChunks(items, fn, chunkSize) that processes items
// in slices, yielding to the event loop (await a 0 ms setTimeout) between slices, and returns
// the results array. Record the slice boundaries in `log` as "slice <start>-<end>".
const log = [];
async function processInChunks(items, fn, chunkSize) {
  // TODO
  return items.map(fn);
}
let ticks = 0;
const ticker = setInterval(() => ticks++, 0);
const out = await processInChunks([1, 2, 3, 4, 5, 6, 7], x => x * x, 3);
clearInterval(ticker);
console.log(out.join(","));
console.log(log.join(" | "));
console.log(`yielded: ${log.length > 1}`);
```

```text expect id=chunked-work
1,4,9,16,25,36,49
slice 0-2 | slice 3-5 | slice 6-6
yielded: true
```

```js solution id=chunked-work
const log = [];
async function processInChunks(items, fn, chunkSize) {
  const results = [];
  for (let start = 0; start < items.length; start += chunkSize) {
    const end = Math.min(start + chunkSize, items.length);
    for (let i = start; i < end; i++) results.push(fn(items[i]));
    log.push(`slice ${start}-${end - 1}`);
    await new Promise(r => setTimeout(r, 0));
  }
  return results;
}
let ticks = 0;
const ticker = setInterval(() => ticks++, 0);
const out = await processInChunks([1, 2, 3, 4, 5, 6, 7], x => x * x, 3);
clearInterval(ticker);
console.log(out.join(","));
console.log(log.join(" | "));
console.log(`yielded: ${log.length > 1}`);
```

## Interview check

**Q: `defer` vs `async`?**
> Both download in parallel. `async` executes as soon as it arrives (pausing the parser, order not guaranteed); `defer` executes after parsing finishes, in document order, before `DOMContentLoaded`. Module scripts are deferred by default.

**Q: What is layout thrashing and how do you fix it?**
> Alternating style writes with layout reads forces synchronous layout repeatedly. Batch reads then writes, do writes in `requestAnimationFrame`, and animate `transform`/`opacity` which skip layout.

**Q: How would you improve a poor INP score?**
> Find long tasks (PerformanceObserver `longtask`, or long animation frames), split them and yield (`scheduler.yield`, `setTimeout`), defer non-urgent work (`requestIdleCallback`), move CPU work to a Web Worker, reduce hydration cost, and avoid large synchronous re-renders on input.

**Q: What does `postMessage` copy, and how do you avoid copying a large buffer?**
> It uses structured clone (deep copy, supports cycles, Map/Set/Date/typed arrays, not functions or DOM nodes). Pass the `ArrayBuffer` in the transfer list to move it zero-copy; the sender's buffer is detached.

**Q: Why is SharedArrayBuffer unavailable on my page?**
> It requires cross-origin isolation (COOP `same-origin` + COEP `require-corp` or `credentialless`) as a Spectre mitigation. Then use `Atomics` to coordinate access.
