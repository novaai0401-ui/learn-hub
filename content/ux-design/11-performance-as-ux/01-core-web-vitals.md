---
title: Core Web Vitals
description: LCP, INP and CLS, thresholds at the 75th percentile, and what to change.
minutes: 14
objectives:
  - Quote thresholds and how they are assessed
  - Calculate a p75 and classify it
  - Name the top fixes for each metric
---

## Explain it like I'm 10

Core Web Vitals are three numbers Google uses to measure how a page feels: how fast the main content shows, how quickly it reacts to taps, and how much it jumps around while loading. They are judged on the experience of most real users.

It is like judging a waiter. How fast does your main dish arrive? When you wave, how quickly do they respond? And does the table wobble and spill your drink?

Tiny example: the biggest image appears at 2 seconds, good, because the target is 2.5 or less. A tap takes 300 milliseconds to respond, needs improvement, because the target is 200 or less. An ad pushes text down, giving a layout shift score of 0.3, poor, because the target is 0.1 or less. Each is judged at the 75th percentile of real visits.

Words to know:
- Core Web Vitals: Google's three key user experience metrics.
- LCP: largest contentful paint, when the main content appears.
- INP: interaction to next paint, how fast the page reacts to input.
- CLS: cumulative layout shift, how much content jumps around.
- 75th percentile: the value 75 percent of visits are at or better than.
- Field data: measurements from real users.

## The metrics

| Metric | Measures | Good | Needs improvement | Poor |
|---|---|---|---|---|
| LCP Largest Contentful Paint | Loading | up to 2.5 s | up to 4 s | over 4 s |
| INP Interaction to Next Paint | Responsiveness | up to 200 ms | up to 500 ms | over 500 ms |
| CLS Cumulative Layout Shift | Visual stability | up to 0.1 | up to 0.25 | over 0.25 |

INP replaced FID in March 2024. Assessment uses the **75th percentile** of real page visits, split by mobile and desktop, from field data (CrUX). Lab tools such as Lighthouse cannot measure real INP, and they use TBT as a proxy. Measure your own with the `web-vitals` library. CrUX reports a rolling 28 days, so a fix takes weeks to show. A page passes only when all three are good at p75.

Details follow-ups reach for:

- **LCP** candidates are images, `<image>` in SVG, video posters or first frames, `url()` backgrounds, and text blocks. Split it into TTFB, load delay, load duration and render delay to find the real cause. TTFB and FCP are supporting metrics, not Core Web Vitals.
- **INP** observes clicks, taps and key presses; hover and scroll are not observed. It reports close to the worst interaction, ignoring one per 50 interactions. Use the Long Animation Frames API or `web-vitals` attribution to find which script caused it.
- **CLS** is the largest session window: shifts under 1 s apart, 5 s at most. Each shift scores impact fraction times distance fraction, so 0.75 × 0.25 = 0.1875.

**Fixes**
- **LCP**: server time, preload the hero image, `fetchpriority="high"`, never lazy-load the LCP image, inline critical CSS, a CDN.
- **INP**: break long tasks, `scheduler.yield()`, `startTransition`, virtualise, and reduce third-party scripts. INP covers input delay, processing and presentation.
- **CLS**: `width` and `height` or `aspect-ratio` on media, reserved ad slots, `size-adjust` on fonts, avoid inserting above content. Shifts within 500 ms of a tap, click or key press are excluded; scrolling does not count as input.

```js run
function p75(xs) { const s = [...xs].sort((a, b) => a - b); return s[Math.ceil(0.75 * s.length) - 1]; }
const lcp = [1200, 1800, 2100, 2400, 2600, 3100, 3900, 5200];
console.log(p75(lcp));
```

## Exercise

```js exercise id=cwv
// Classify metric values.
const limits = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] };
function classify(m, v) {
  return "";
}
console.log(classify("lcp", 2500), classify("inp", 300), classify("cls", 0.3));
```

```text expect id=cwv
good needs-improvement poor
```

```js solution id=cwv
const limits = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] };
function classify(m, v) {
  const [a, b] = limits[m];
  return v <= a ? "good" : v <= b ? "needs-improvement" : "poor";
}
console.log(classify("lcp", 2500), classify("inp", 300), classify("cls", 0.3));
```

```js exercise id=cls
// CLS: largest session window of shifts. A window ends after a 1s gap or at 5s long.
// shifts: [time ms, score]. Return best window sum to 3 places.
function cls(shifts) {
  return 0;
}
console.log(cls([[0, 0.05], [300, 0.05], [2000, 0.2], [2500, 0.02]]).toFixed(3));
```

```text expect id=cls
0.220
```

```js solution id=cls
function cls(shifts) {
  let best = 0, sum = 0, start = 0, last = -Infinity;
  for (const [t, s] of shifts) {
    if (t - last >= 1000 || t - start >= 5000) { sum = 0; start = t; }
    sum += s; last = t;
    best = Math.max(best, sum);
  }
  return best;
}
console.log(cls([[0, 0.05], [300, 0.05], [2000, 0.2], [2500, 0.02]]).toFixed(3));
```

## Interview check

**Q: Why p75?**

> It covers most visits while ignoring outlier devices and networks.

**Q: Why did INP replace FID?**

> FID measured only the input delay of the first interaction. INP covers full latency across all interactions.

**Q: Lighthouse is 100 yet CrUX fails. Why?**

> Lab uses one device and no real interactions. Field data reflects real users.

**Q: Why not lazy-load the hero?**

> It delays the LCP element until layout.

**Q: Main fix for hydration-related INP?**

> Reduce JS, use streaming and selective hydration, and split long tasks.

