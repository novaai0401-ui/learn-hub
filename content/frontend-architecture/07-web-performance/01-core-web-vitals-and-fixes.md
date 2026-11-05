---
title: Core Web Vitals and how to fix them
description: How LCP, INP and CLS are actually computed (candidates, interaction phases, session windows), their thresholds at the 75th percentile, a scoring calculator, and the fixes that move each metric.
minutes: 20
objectives:
  - Compute LCP from candidates, INP from interactions and CLS from layout shifts with session windows
  - Rate a page against the thresholds at p75
  - Break LCP into sub-parts and INP into phases and map each to fixes
---

## Explain it like I'm 10

Core Web Vitals are three Google measurements of how a page feels to real users: how fast the main content appears, how quickly the page responds to taps, and how much things jump around.

**Picture it:** visiting a shop. LCP is how long until the main display is lit up. INP is how long the shopkeeper takes to respond when you ring the bell. CLS is how much the shelves shuffle around while you are reaching for something.

**Tiny example:** good scores, at the 75th percentile of visits: LCP at most 2.5 seconds, INP at most 200 milliseconds, CLS at most 0.1. If your hero image appears at 3.1 seconds, you might preload it and serve a smaller size. If a banner pushes text down, reserving its space fixes CLS.

**Words to know:**
- **LCP**: Largest Contentful Paint, when the biggest visible element appears.
- **INP**: Interaction to Next Paint, the delay from a tap to the next screen update.
- **CLS**: Cumulative Layout Shift, a score for unexpected movement.
- **75th percentile (p75)**: the value 75 percent of visits are at or better than.
- **Long task**: main-thread work over 50 ms that blocks responses.
- **Session window**: a burst of shifts grouped together for CLS.

The JavaScript track introduced the metrics and the PerformanceObserver API. Here we go into how they are computed and what you change to move them.

## Thresholds

Assessed at the **75th percentile** of page loads, per device class (mobile and desktop separately), from field data:

| Metric | Good | Needs improvement | Poor |
|---|---|---|---|
| **LCP** Largest Contentful Paint | at most 2.5 s | up to 4.0 s | over 4.0 s |
| **INP** Interaction to Next Paint (replaced FID on 12 March 2024) | at most 200 ms | up to 500 ms | over 500 ms |
| **CLS** Cumulative Layout Shift | at most 0.1 | up to 0.25 | over 0.25 |

A page "passes" when all three are good at p75.

## How each is computed

**LCP**: the browser emits a `largest-contentful-paint` entry each time a larger image, video poster, background image or text block paints. Reporting stops at the first user input (tap, click, key) or scroll. The last candidate is the LCP.

**INP**: for every click, tap and key press, the latency from input to the **next frame painted** after its handlers run (input delay + processing time + presentation delay). Interactions with the same `interactionId` are grouped. The page's INP is the **worst** interaction, except that for pages with many interactions one highest value is ignored per 50 interactions (approximately the 98th percentile).

**CLS**: each unexpected `layout-shift` has a score = impact fraction x distance fraction. Shifts within 500 ms after user input are excluded (`hadRecentInput`). Shifts are grouped into **session windows**: a window ends after a 1 s gap between shifts or when it reaches 5 s; CLS is the **largest window sum**, not the total over the page's life (this change in 2021 stopped long-lived SPAs from accumulating unbounded CLS).

```js run
function lcp(candidates, firstInputAt = Infinity) {
  const valid = candidates.filter(c => c.time < firstInputAt);
  return valid.reduce((best, c) => (c.size > (best?.size ?? -1) ? c : best), null);
}
function inp(latencies) {
  const sorted = [...latencies].sort((a, b) => b - a);
  const skip = Math.min(Math.floor(latencies.length / 50), sorted.length - 1);
  return sorted[skip];
}
function cls(shifts) {
  let best = 0, cur = 0, winStart = -Infinity, last = -Infinity;
  for (const s of shifts.filter(s => !s.hadRecentInput)) {
    if (s.time - last > 1000 || s.time - winStart > 5000) { cur = 0; winStart = s.time; }
    cur += s.value; last = s.time; best = Math.max(best, cur);
  }
  return Math.round(best * 1000) / 1000;
}
const rate = (v, good, poor) => (v <= good ? "good" : v <= poor ? "needs improvement" : "poor");

const page = {
  lcpCandidates: [{ el: "h1", size: 12000, time: 900 }, { el: "img.hero", size: 90000, time: 2900 },
                  { el: "img.promo", size: 120000, time: 4100 }],
  firstInputAt: 3500,
  interactions: [80, 120, 640, 90, 150],
  shifts: [{ time: 1000, value: 0.05 }, { time: 1500, value: 0.04 }, { time: 2000, value: 0.3, hadRecentInput: true },
           { time: 4000, value: 0.02 }, { time: 4300, value: 0.03 }],
};
const L = lcp(page.lcpCandidates, page.firstInputAt);
const I = inp(page.interactions);
const C = cls(page.shifts);
console.log(`LCP ${L.time} ms (${L.el}) -> ${rate(L.time, 2500, 4000)}`);
console.log(`INP ${I} ms -> ${rate(I, 200, 500)}`);
console.log(`CLS ${C} -> ${rate(C, 0.1, 0.25)}`);
```

`img.promo` is larger but paints after the first input, so it is not the LCP. The 0.3 shift followed a click, so it is excluded.

```js exercise id=cls-windows
// Implement clsWindows(shifts): return the list of session-window sums (rounded to 3 decimals) in order,
// excluding shifts with hadRecentInput. New window when the gap since the previous shift exceeds 1000 ms
// or the window would exceed 5000 ms from its first shift. Then print the CLS (the max).
function clsWindows(shifts) {
  // TODO
  return [];
}
const shifts = [
  { time: 0, value: 0.01 }, { time: 900, value: 0.02 }, { time: 1800, value: 0.03 }, { time: 2700, value: 0.04 },
  { time: 3600, value: 0.05 }, { time: 4500, value: 0.06 }, { time: 5400, value: 0.07 },
  { time: 9000, value: 0.2, hadRecentInput: true }, { time: 12000, value: 0.15 },
];
const w = clsWindows(shifts);
console.log(w.join(" "));
console.log(`CLS = ${Math.max(...w)}`);
```

```text expect id=cls-windows
0.21 0.07 0.15
CLS = 0.21
```

```js solution id=cls-windows
function clsWindows(shifts) {
  const windows = [];
  let cur = null, start = 0, last = 0;
  for (const s of shifts) {
    if (s.hadRecentInput) continue;
    if (cur === null || s.time - last > 1000 || s.time - start > 5000) {
      if (cur !== null) windows.push(Math.round(cur * 1000) / 1000);
      cur = 0; start = s.time;
    }
    cur += s.value; last = s.time;
  }
  if (cur !== null) windows.push(Math.round(cur * 1000) / 1000);
  return windows;
}
const shifts = [
  { time: 0, value: 0.01 }, { time: 900, value: 0.02 }, { time: 1800, value: 0.03 }, { time: 2700, value: 0.04 },
  { time: 3600, value: 0.05 }, { time: 4500, value: 0.06 }, { time: 5400, value: 0.07 },
  { time: 9000, value: 0.2, hadRecentInput: true }, { time: 12000, value: 0.15 },
];
const w = clsWindows(shifts);
console.log(w.join(" "));
console.log(`CLS = ${Math.max(...w)}`);
```

## Fixing LCP

Break LCP into four sub-parts (visible in Chrome DevTools and the `web-vitals` attribution build):

| Sub-part | Typical fix |
|---|---|
| **TTFB** (server response) | CDN/edge caching of HTML, streaming SSR, avoid redirects, faster backend/BFF, `103 Early Hints` |
| **Resource load delay** (LCP resource discovered late) | put the LCP image in the HTML (not injected by JS), `<link rel="preload">` or `fetchpriority="high"`, never `loading="lazy"` on the LCP image, SSR instead of client render |
| **Resource load duration** | right-size and modern formats (AVIF/WebP), responsive `srcset`/`sizes`, image CDN, fewer competing requests |
| **Element render delay** | remove render-blocking CSS/JS, inline critical CSS, `font-display: swap/optional`, avoid hiding content until hydration or A/B test scripts finish |

## Fixing INP

| Phase | Cause | Fix |
|---|---|---|
| **Input delay** | main thread busy with other tasks (hydration, third-party scripts, timers) | break up long tasks, defer third parties, partial/selective hydration, React 18 concurrent rendering |
| **Processing time** | slow event handlers, huge synchronous re-renders | do minimal work before the next paint, `startTransition`/`useDeferredValue` for non-urgent updates, memoisation, virtualise long lists, `scheduler.yield()` |
| **Presentation delay** | big DOM, expensive style/layout | smaller DOM, `content-visibility: auto`, avoid layout thrashing, CSS containment |

Long Animation Frames (`long-animation-frame` entries, LoAF, Chrome 123+) attribute slow frames to the scripts responsible; use them in RUM to find INP culprits.

## Fixing CLS

- Reserve space: `width`/`height` attributes or `aspect-ratio` on images, video and embeds; min-height skeletons for ads and late content.
- Do not insert content above existing content except in response to user input.
- Fonts: `size-adjust`/`ascent-override` fallback metrics (next/font does this), `font-display: optional`, preload key fonts.
- Animate with `transform` instead of `top`/`height`.
- Back/forward cache (bfcache) eligibility helps all three metrics on back navigations: avoid `unload` handlers and `Cache-Control: no-store` on HTML where possible.

## Interview check

**Q: How is CLS calculated?**
> Each unexpected layout shift scores impact fraction times distance fraction; shifts within 500 ms of user input are excluded. Shifts are grouped into session windows (gap at most 1 s, window at most 5 s), and CLS is the largest window's sum.

**Q: What replaced FID and why?**
> INP, as a Core Web Vital since March 2024. FID only measured the input delay of the first interaction; INP measures the full latency (input delay, processing, presentation) of essentially the worst interaction across the whole visit.

**Q: Your LCP is 4 s on mobile. How do you approach it?**
> Check field data at p75 and identify the LCP element. Break the time into TTFB, load delay, load duration and render delay. Typical wins: make the LCP image discoverable in HTML with `fetchpriority="high"`, stop lazy-loading it, serve AVIF at the right size from a CDN, cache or stream HTML, and remove render-blocking resources.

**Q: Your INP is 450 ms. What do you do?**
> Use RUM with attribution (event type, target, LoAF scripts) to find the slow interactions, then see whether input delay, processing or presentation dominates. Break up long tasks, defer hydration and third parties, make handlers do minimal synchronous work and mark the rest as transitions, and reduce DOM and rendering cost.

**Q: Why must the LCP image never be lazy-loaded?**
> `loading="lazy"` delays the fetch until layout determines the image is in the viewport, which adds a full layout pass and lowers priority, directly inflating resource load delay.
