---
title: Performance budgets, Core Web Vitals and offline/PWA
description: Core Web Vitals thresholds, setting and enforcing budgets in CI, and offline-first design with service workers, caching strategies and background sync.
minutes: 16
objectives:
  - State Core Web Vitals thresholds and what drives each
  - Set a performance budget and enforce it in CI
  - Design offline support with service worker strategies and a sync queue
---

## Explain it like I'm 10

This lesson is about making web pages feel fast and keep working without internet. Core Web Vitals are Google's measures of loading, responsiveness and visual stability. A performance budget is a limit you set, like a pocket-money budget, so the page does not slowly get heavier. Offline support uses a service worker to serve saved files and queue actions.

Think of packing a school bag. If the rule is "no more than 3 kilos", you check every day and nothing heavy sneaks in (the budget). When you are on a trip with no shop nearby, you eat from your packed lunch (the cache), and you write the notes you want to post in a notebook to send when you are back (the offline outbox).

Tiny example: you tap "like" three times on a train with no signal. The app saves the three actions in a list; when the signal returns, it sends them in order, and the server ignores any it has already seen.

Words to know:
- **LCP**: how long until the largest piece of content is visible (good: 2.5 s or less).
- **INP**: how fast the page reacts to a tap or click (good: 200 ms or less).
- **CLS**: how much the layout jumps around while loading (good: 0.1 or less).
- **Performance budget**: a limit on size or timing that CI checks.
- **Service worker**: a background script that can intercept network requests.
- **PWA**: progressive web app, a site that can install and work offline.
- **IndexedDB**: a browser database for storing data locally.

## Core Web Vitals (2024+)

| Metric | Good (p75 of page loads) | Drivers |
|---|---|---|
| LCP (Largest Contentful Paint) | ≤ 2.5 s | TTFB, render-blocking CSS/JS, hero image priority |
| INP (Interaction to Next Paint, replaced FID in March 2024) | ≤ 200 ms | long tasks, heavy handlers, hydration |
| CLS (Cumulative Layout Shift) | ≤ 0.1 | images without dimensions, late-injected content, fonts |

Measure with field data (RUM, CrUX, `web-vitals` library) and lab data (Lighthouse) for regression detection.

## Performance budgets

Budgets are limits per route: JS ≤ 170 KB compressed for the critical path on mid-range mobile (a common reference, popularised by Alex Russell's analysis), LCP ≤ 2.5 s on a throttled profile, total requests, third-party weight. Enforce in CI: `size-limit` or bundler budgets on bundle size, Lighthouse CI assertions on metrics.

```json
// lighthouserc.json (Lighthouse CI)
{ "ci": { "assert": { "assertions": {
  "largest-contentful-paint": ["error", { "maxNumericValue": 2500 }],
  "total-byte-weight": ["warn", { "maxNumericValue": 350000 }],
  "cumulative-layout-shift": ["error", { "maxNumericValue": 0.1 }]
} } } }
```

```js run
// Budget check over a build manifest (sizes in KB gzip).
const budget = { js: 170, css: 50, images: 300, thirdParty: 60 };
const build = { js: [92, 41, 38], css: [22, 9], images: [120, 95, 70], thirdParty: [45, 28] };
let ok = true;
for (const [k, limit] of Object.entries(budget)) {
  const total = build[k].reduce((a, b) => a + b, 0);
  const pass = total <= limit; ok &&= pass;
  console.log(`${k.padEnd(10)} ${String(total).padStart(4)} / ${limit} KB ${pass ? "ok" : "OVER"}`);
}
console.log(ok ? "budget passed" : "budget failed -> block merge");
```

Techniques: code splitting per route, `next/dynamic` / `React.lazy`, tree shaking, modern targets (no unnecessary polyfills), image formats (AVIF/WebP) with `srcset` and `fetchpriority="high"` for the LCP image, font `display: swap` + preload, `content-visibility`, list virtualization, moving work off the main thread (web workers), yielding in long tasks (`scheduler.yield()` where supported).

## Offline and PWA

A **service worker** is a script between page and network that intercepts fetches. Strategies (Workbox names):

| Strategy | Use for |
|---|---|
| Cache first | hashed static assets, fonts |
| Network first (with timeout) | HTML, API data that should be fresh |
| Stale-while-revalidate | avatars, non-critical API data |
| Network only | payments, auth |
| Cache only | precached app shell |

Offline writes go to a durable **outbox in IndexedDB**, replayed when online (Background Sync API where supported; otherwise on `online` events/app start), with idempotency keys so replays are safe, and a conflict policy for edits made offline. A web app manifest plus HTTPS and a service worker make it installable.

```js
// sw.js (sketch)
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/static/")) {
    event.respondWith(caches.match(event.request).then(r => r || fetch(event.request)));
  }
});
```

## Exercise: an offline outbox

Implement `submit(op)` that sends immediately when online, otherwise queues; `goOnline()` flushes the queue in order. The server dedupes by `key`. Print the server log and the queue length after the sequence.

```js exercise id=sd-offline-outbox
const server = { seen: new Set(), log: [] };
function send(op) { if (server.seen.has(op.key)) return; server.seen.add(op.key); server.log.push(op.text); }
let online = true; const queue = [];
function submit(op) {
  // TODO
  send(op);
}
function goOnline() {
  online = true;
  // TODO flush
}
submit({ key: "a", text: "like p1" });
online = false;
submit({ key: "b", text: "comment p1" });
submit({ key: "c", text: "like p2" });
queue.push({ key: "b", text: "comment p1" }); // duplicate from a retry
goOnline();
console.log(server.log, "queue", queue.length);
```

```text expect id=sd-offline-outbox
[
  "like p1",
  "comment p1",
  "like p2"
] queue 0
```

```js solution id=sd-offline-outbox
const server = { seen: new Set(), log: [] };
function send(op) { if (server.seen.has(op.key)) return; server.seen.add(op.key); server.log.push(op.text); }
let online = true; const queue = [];
function submit(op) {
  if (online) send(op); else queue.push(op);
}
function goOnline() {
  online = true;
  while (queue.length) send(queue.shift());
}
submit({ key: "a", text: "like p1" });
online = false;
submit({ key: "b", text: "comment p1" });
submit({ key: "c", text: "like p2" });
queue.push({ key: "b", text: "comment p1" });
goOnline();
console.log(server.log, "queue", queue.length);
```

## Interview check

**Q: What replaced FID and why?**
> INP (March 2024). FID measured only the input delay of the first interaction; INP measures the full latency to next paint across all interactions, catching slow handlers and rendering.

**Q: How do you stop performance regressions in a large team?**
> Budgets per route enforced in CI (bundle size, Lighthouse CI), RUM dashboards with alerts on p75 Web Vitals, ownership per team/MFE, and review of new dependencies.

**Q: Which service worker strategy for the HTML document?**
> Usually network first with a short timeout and fallback to cached shell/offline page, so users get fresh deploys but still load offline. For an app shell model, precache the shell and fetch data separately.

**Q: How do you handle edits made offline?**
> Queue operations (not full states) in IndexedDB with idempotency keys, replay in order when online, and resolve conflicts with server versions (reject and merge UI, LWW for low-stakes fields, or CRDTs for collaborative content).

**Q: What hurts LCP most often?**
> Slow TTFB, render-blocking resources, and a lazily loaded or low-priority hero image. Fix with CDN/SSR caching, inlining critical CSS, preloading and `fetchpriority="high"` for the LCP image, and correct sizes.
