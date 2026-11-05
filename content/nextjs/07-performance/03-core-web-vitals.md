---
title: Core Web Vitals and performance
description: LCP, INP and CLS, the Next.js lever for each, bundle analysis and measuring in production.
minutes: 15
objectives:
  - State the thresholds for LCP, INP and CLS and what moves each
  - Map Next.js features to the vital they improve
  - Reduce client JavaScript with boundary placement and lazy loading
---

## Explain it like I'm 10

Core Web Vitals are three measurements of how a page feels to real users: how fast the main content appears, how quickly the page responds when you tap, and how much things jump around while loading. They are judged on the slower end of real visits. Next.js has levers for each, and sending less JavaScript helps all of them.

Think of a school report with three grades: arriving on time, answering questions quickly, and sitting still. The grade is based on how you did on most days, not your best day.

Example: sort 100 visits from fastest to slowest; the 75th one is the p75 score, so 75 of them were that fast or faster. If that LCP is 2.5 seconds or less, it is rated good.

**Words to know**
- **LCP (Largest Contentful Paint)**: when the biggest content element appears.
- **INP (Interaction to Next Paint)**: how fast the page responds to interactions.
- **CLS (Cumulative Layout Shift)**: how much the layout moves unexpectedly.
- **75th percentile (p75)**: the value 75 percent of visits are at or below.
- **Real-user monitoring**: measuring from actual visitors' browsers.
- **Bundle analysis**: inspecting what JavaScript is shipped.

## The three vitals (75th percentile of real users)

| Metric | Good | Measures | Typical Next.js levers |
|---|---|---|---|
| **LCP** Largest Contentful Paint | <= 2.5 s | when main content appears | static/ISR/PPR shell, hero image `fetchPriority`, `next/font`, avoid client fetching of above-the-fold data, CDN |
| **INP** Interaction to Next Paint (replaced FID in March 2024) | <= 200 ms | worst-ish interaction latency | less client JS (Server Components), `useTransition`, split heavy components with `next/dynamic`, `lazyOnload` third parties, React Compiler (stable support in 16) |
| **CLS** Cumulative Layout Shift | <= 0.1 | unexpected movement | `next/image` dimensions, `next/font` fallback metrics, same-size skeletons, reserve ad slots |

Plus TTFB (server time, caching) and FCP as diagnostics.

## Measuring

- Lab: Lighthouse, Chrome DevTools Performance panel (INP debugging with interactions).
- Field: `useReportWebVitals` from `next/web-vitals` (Client Component) sending to your analytics, Vercel Speed Insights, CrUX.
- Build: `next analyze` (the Turbopack bundle analyzer; added as `next experimental-analyze` in 16.1, `next analyze` in the 16.4 docs) or `@next/bundle-analyzer` for webpack builds. `next build` no longer prints per-route JS sizes (removed in 16.0). See the bundle-analysis section below.
- Server: `instrumentation.ts` + OpenTelemetry for TTFB breakdown.

## Reducing client JS

1. Push `"use client"` to leaves (module 03).
2. `next/dynamic(() => import("./Chart"), { ssr: false, loading: () => <Skeleton/> })` for heavy, below-the-fold client components.
3. Import specific modules; `optimizePackageImports` in `next.config` for barrel-heavy libraries (icons, lodash-es).
4. Move formatting/markdown/date libraries to Server Components.
5. Keep third-party scripts out of the critical path.

## Simulation: p75 and rating

```typescript run
function p75(xs: number[]) { const s = [...xs].sort((a, b) => a - b); return s[Math.ceil(0.75 * s.length) - 1]; }
const TH = { LCP: [2500, 4000], INP: [200, 500], CLS: [0.1, 0.25] } as const;
function rate(metric: keyof typeof TH, v: number) {
  const [good, poor] = TH[metric];
  return v <= good ? "good" : v <= poor ? "needs improvement" : "poor";
}
const field = { LCP: [1800, 2100, 2600, 3900, 2300, 2000, 2450, 5200], INP: [80, 120, 240, 90, 600, 150, 110, 180], CLS: [0, 0.02, 0.3, 0.05, 0, 0.12, 0.01, 0] };
for (const m of Object.keys(field) as (keyof typeof TH)[]) { const v = p75(field[m]); console.log(m, v, rate(m, v)); }
```

## Exercise: biggest win

Given an audit, return which fix to do first: the metric with the worst rating
(`poor` > `needs improvement` > `good`), ties broken by order LCP, INP, CLS, mapped to its first lever:
LCP -> `"prioritise hero image"`, INP -> `"cut client JS"`, CLS -> `"reserve space"`. If all good, `"ship it"`.

```typescript exercise id=cwv-priority
const TH: Record<string, [number, number]> = { LCP: [2500, 4000], INP: [200, 500], CLS: [0.1, 0.25] };
function firstFix(a: { LCP: number; INP: number; CLS: number }): string {
  // TODO
  return "ship it";
}
console.log(firstFix({ LCP: 3000, INP: 600, CLS: 0.05 }));
console.log(firstFix({ LCP: 3000, INP: 150, CLS: 0.2 }));
console.log(firstFix({ LCP: 2000, INP: 150, CLS: 0.3 }));
console.log(firstFix({ LCP: 2000, INP: 150, CLS: 0.05 }));
```

```text expect id=cwv-priority
cut client JS
prioritise hero image
reserve space
ship it
```

```typescript solution id=cwv-priority
const TH: Record<string, [number, number]> = { LCP: [2500, 4000], INP: [200, 500], CLS: [0.1, 0.25] };
function firstFix(a: { LCP: number; INP: number; CLS: number }): string {
  const fix: Record<string, string> = { LCP: "prioritise hero image", INP: "cut client JS", CLS: "reserve space" };
  const sev = (m: "LCP" | "INP" | "CLS") => (a[m] <= TH[m][0] ? 0 : a[m] <= TH[m][1] ? 1 : 2);
  let best: "LCP" | "INP" | "CLS" | null = null;
  for (const m of ["LCP", "INP", "CLS"] as const) if (sev(m) > 0 && (best === null || sev(m) > sev(best))) best = m;
  return best ? fix[best] : "ship it";
}
console.log(firstFix({ LCP: 3000, INP: 600, CLS: 0.05 }));
console.log(firstFix({ LCP: 3000, INP: 150, CLS: 0.2 }));
console.log(firstFix({ LCP: 2000, INP: 150, CLS: 0.3 }));
console.log(firstFix({ LCP: 2000, INP: 150, CLS: 0.05 }));
```

## Interview check

**Q: Give the thresholds for the Core Web Vitals.**
> LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1, measured at the 75th percentile of page loads. INP replaced FID as a Core Web Vital in March 2024.

**Q: A product page has a 4 s LCP. Walk through your investigation.**
> Check TTFB (dynamic render? cache misses? slow DB), whether the LCP element is in the first HTML flush or behind Suspense/client fetching, whether the hero image is lazy, oversized (no `sizes`) or late-discovered, render-blocking CSS/fonts, and third-party scripts. Fix with ISR/PPR shell, `fetchPriority`, correct sizes, `next/font`.

**Q: How do Server Components help INP?**
> Less JavaScript to download, parse and hydrate, so the main thread is free sooner and interactions are handled faster.

**Q: How do you collect field vitals in Next.js?**
> `useReportWebVitals` in a Client Component (or `web-vitals` library) posting to analytics, or a platform product like Speed Insights; segment by route and device.

**Q: When is `next/dynamic` with `ssr: false` appropriate?**
> For heavy client-only widgets (maps, charts, editors) below the fold or behind interaction, where SSR output has no value and the code would bloat the initial bundle. It must be called from a Client Component.
