---
title: Frames, the event loop and compositing
description: The browser's process and thread model, where rendering fits in the event loop, the frame budget, layers and compositor-only animations, and a frame-timeline simulation of long tasks.
minutes: 16
objectives:
  - Describe the browser process model (browser, renderer, GPU, network) and the renderer's main and compositor threads
  - Place style, layout, paint and composite inside an event-loop iteration and explain the frame budget
  - Explain layers and why transform/opacity animations survive a blocked main thread
  - Model dropped frames from a task timeline
---

## Explain it like I'm 10

A browser redraws the screen many times a second. Your JavaScript, the page layout and the drawing all share one main worker, so long jobs make the page stutter. Some animations can be handed to a separate worker that only moves layers.

**Picture it:** a cartoonist drawing a flip book at 60 pages a second. Each page has about 16 milliseconds. If someone hands them a long sum to do, pages are missed and the cartoon jerks. But sliding a transparent sheet across an existing drawing is quick, and a helper can do it without bothering the cartoonist.

**Tiny example:** a 120 ms task blocks about 7 frames. Splitting it into pieces under 50 ms lets the browser draw between them. Animating `transform` and `opacity` runs on the compositor, while animating `top` or `width` forces layout each frame.

**Words to know:**
- **Frame**: one screen update, about 16.7 ms at 60 per second.
- **Main thread**: runs JavaScript, style, layout and paint.
- **Event loop**: the cycle that runs tasks, then microtasks, then rendering.
- **Long task**: work over 50 ms.
- **Layer**: a separately drawn part of the page.
- **Compositor**: the thread that combines layers and can move them alone.
- **Layout / paint**: computing positions / drawing pixels.

The JavaScript track covered the microtask/macrotask order and the rendering pipeline steps. This lesson connects them to frames and threads.

## Processes and threads (Chromium)

```text
browser process: UI, navigation, storage, permission prompts
network service: all HTTP, cache
GPU process:     rasterisation and drawing for all tabs
renderer process (per site, sandboxed, site isolation):
   main thread       JS, DOM, style, layout, paint (records display lists), hydration, React
   compositor thread scrolling, layer composition, compositor-driven animations
   raster workers    turn display lists into pixel tiles (often GPU raster)
   web workers       your workers, no DOM
```

Site isolation means a cross-site iframe (for example a micro-frontend in an iframe on another origin) runs in a different renderer process, which is part of why iframes are heavy.

## A frame inside the event loop

```text
 one event-loop iteration:
   run ONE task (script, event handler, timer, message)
   run ALL microtasks (promises, queueMicrotask, MutationObserver)
   if it is time to render (about every 16.7 ms at 60 Hz, only if something changed):
       resize/scroll events, media queries
       requestAnimationFrame callbacks
       style -> layout -> (ResizeObserver callbacks) -> paint (display lists)
       commit layers to the compositor thread -> raster -> composite -> display
   requestIdleCallback if time remains before the next frame
```

A task longer than 50 ms is a **long task**. During it the main thread cannot run input handlers or produce frames: input waits (INP input delay) and animations driven by JS stutter.

## Layers and the compositor

The compositor can move, fade and scroll **already-painted layers** on its own thread. So:

- Animating `transform` and `opacity` (and `filter` in most cases) can run entirely on the compositor: smooth even while the main thread is blocked.
- Animating `top`, `left`, `width`, `height`, `margin` triggers layout and paint on the main thread every frame.
- `will-change: transform` promotes an element to its own layer ahead of time. Each layer costs GPU memory, so do not apply it to hundreds of elements ("layer explosion").
- CSS animations and the Web Animations API on compositable properties are compositor-driven; `requestAnimationFrame`-driven JS animations are not.

```js run
// Frame timeline at 60 Hz. The main thread runs tasks; a frame is produced at each vsync only if the
// main thread is free at that moment (simplification: rendering work itself takes 4 ms).
const VSYNC = 1000 / 60, RENDER = 4, DURATION = 200;
const tasks = [{ start: 10, dur: 8 }, { start: 40, dur: 120 }, { start: 170, dur: 6 }];   // one long task
function simulate(compositorAnimation) {
  let busyUntil = 0, frames = 0, dropped = 0;
  const queue = [...tasks];
  for (let t = 0; t < DURATION; t += VSYNC) {
    while (queue.length && queue[0].start <= t) { const k = queue.shift(); busyUntil = Math.max(busyUntil, k.start) + k.dur; }
    if (compositorAnimation) { frames++; continue; }   // compositor ticks independently of the main thread
    if (busyUntil <= t) { frames++; busyUntil = t + RENDER; } else dropped++;
  }
  return { frames, dropped };
}
console.log("JS (rAF) animation of `left`: ", simulate(false));
console.log("CSS transform animation:      ", simulate(true));
```

(Simplified: real tasks that started before a vsync block that frame; a real compositor still needs a fresh commit for content changes, but transform/opacity animation of existing layers does not.)

```js exercise id=long-tasks
// Implement longTaskReport(tasks): return { longTasks, totalBlockingTime } where a long task is one
// with dur > 50 and TBT is the sum over long tasks of (dur - 50). This is Lighthouse's TBT definition
// (it only counts tasks between FCP and TTI; ignore that here).
function longTaskReport(tasks) {
  // TODO
  return { longTasks: 0, totalBlockingTime: 0 };
}
console.log(longTaskReport([{ dur: 30 }, { dur: 120 }, { dur: 51 }, { dur: 50 }, { dur: 300 }]));
```

```text expect id=long-tasks
{
  "longTasks": 3,
  "totalBlockingTime": 321
}
```

```js solution id=long-tasks
function longTaskReport(tasks) {
  const long = tasks.filter(t => t.dur > 50);
  return { longTasks: long.length, totalBlockingTime: long.reduce((s, t) => s + (t.dur - 50), 0) };
}
console.log(longTaskReport([{ dur: 30 }, { dur: 120 }, { dur: 51 }, { dur: 50 }, { dur: 300 }]));
```

## Rendering levers for large apps

- **`content-visibility: auto`** with `contain-intrinsic-size` skips style, layout and paint for off-screen sections.
- **CSS containment** (`contain: layout paint`) limits how far a change can invalidate layout.
- **Virtualisation** of long lists (TanStack Virtual, react-window): render only visible rows.
- **Yielding**: `scheduler.yield()` (Chromium 129+), `setTimeout(0)`, or React's concurrent rendering (time-sliced in 5 ms chunks) to keep frames flowing during heavy work.
- **View Transitions API** for animated route changes that the browser composites.

## Interview check

**Q: Why does a CSS transform animation stay smooth when the main thread is busy, but a JS animation does not?**
> Transform and opacity animations of an existing layer are run by the compositor thread, which does not need the main thread to produce frames. A requestAnimationFrame animation runs on the main thread, so a long task blocks its callbacks and the frames are dropped.

**Q: Where does rendering happen relative to tasks and microtasks?**
> After a task and its full microtask checkpoint, at a rendering opportunity (around the display refresh rate) the browser runs rAF callbacks, style, layout, paint and commits to the compositor. A microtask loop that never empties blocks rendering entirely.

**Q: What is a long task and why 50 ms?**
> A main-thread task over 50 ms. To respond to input within 100 ms (the RAIL guideline), the main thread must be free at least every 50 ms, leaving the other 50 ms to process the event and render.

**Q: What does `will-change` do and what is the risk?**
> It hints that a property will animate, so the browser promotes the element to its own compositor layer in advance. Overuse creates many layers, consuming GPU memory and increasing compositing cost.

**Q: How would you render a 10,000-row table smoothly?**
> Virtualise rows so only those in view (plus overscan) exist in the DOM, give rows fixed or measured heights, keep row components cheap and memoised, use `content-visibility` for heavy sections, and move sorting/filtering of large datasets to a worker.
