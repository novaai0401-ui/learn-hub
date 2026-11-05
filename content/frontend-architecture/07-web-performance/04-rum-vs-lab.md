---
title: RUM vs lab data
description: What lab tools (Lighthouse, WebPageTest) and field data (CrUX, your own RUM) each tell you, collecting Web Vitals with attribution, percentiles and segmentation, and using both in a performance programme.
minutes: 14
objectives:
  - Explain why lab and field results differ and which to use for what
  - Collect Web Vitals in production with attribution and send them reliably
  - Compute p75 per segment and spot regressions hidden by aggregates
---

## Explain it like I'm 10

There are two ways to measure speed. Lab tests run a page on a controlled machine. Real-user monitoring, or RUM, measures what actual visitors experience. You need both.

**Picture it:** testing a bike. In a lab, you ride on a treadmill with the same settings every time, so you can compare changes fairly. On the road, real riders face hills, wind and traffic. The lab tells you why; the road tells you what people really feel.

**Tiny example:** Lighthouse gives a page a great score on its test machine, but real Chrome users' data says LCP is poor, because real phones and networks are slower. After a release, the p75 for all visits even gets a little better, because most visits are on desktop. Splitting by device shows mobile users actually got much slower. That is why you always split the data.

**Words to know:**
- **Lab data**: measurements in a controlled environment.
- **Field data / RUM**: measurements from real users.
- **Lighthouse / WebPageTest**: popular lab tools.
- **CrUX**: Chrome User Experience Report, Google's public field data.
- **Attribution**: details on what caused a slow metric, like which element.
- **Percentile**: the value a given share of visits are at or below.
- **Segmentation**: splitting data by device, region, page and so on.

## Two kinds of data

| | Lab (synthetic) | Field (RUM) |
|---|---|---|
| Tools | Lighthouse, Chrome DevTools, WebPageTest, Lighthouse CI, Playwright traces | CrUX (Chrome UX Report), `web-vitals` library to your analytics, Sentry/Datadog/New Relic/SpeedCurve RUM |
| Conditions | one controlled device/network profile | the real mix of devices, networks, caches, locations, extensions |
| Repeatable | yes: good for CI and debugging | no: noisy, needs volume and percentiles |
| INP | cannot measure (no real interactions); TBT is a lab proxy | yes |
| Use for | regression gates, diagnosing causes, before release | truth, SLOs, prioritising, proving impact |

Why they disagree: real users have slower phones (and Lighthouse's simulated throttling is a model), warm caches on repeat visits, bfcache restores, logged-in states, consent banners, A/B test scripts, and they scroll and click before the page settles. **CrUX** is Chrome-only, origin- and URL-level, aggregated over a **rolling 28 days**, and is what Google Search uses for page experience signals. Your own RUM gives per-route, per-release, per-segment data within minutes.

## Collecting

```js
import { onLCP, onINP, onCLS, onTTFB } from "web-vitals/attribution";   // web-vitals v4/v5
function send(metric) {
  const body = JSON.stringify({
    name: metric.name, value: metric.value, rating: metric.rating, id: metric.id,
    navigationType: metric.navigationType,                 // navigate, reload, back-forward-cache, prerender
    route: currentRouteTemplate(),                         // "/product/:id", not the raw URL (cardinality, PII)
    release: __RELEASE__, mfe: currentMfeName(), deviceMemory: navigator.deviceMemory,
    attribution: metric.name === "INP" ? { target: metric.attribution.interactionTarget, type: metric.attribution.interactionType }
               : metric.name === "LCP" ? { element: metric.attribution.target, loadDelay: metric.attribution.resourceLoadDelay } : undefined,
  });
  navigator.sendBeacon?.("/rum", body) || fetch("/rum", { body, method: "POST", keepalive: true });
}
onLCP(send); onINP(send); onCLS(send); onTTFB(send);
```

- Metrics are finalised when the page is hidden; `web-vitals` reports on `visibilitychange`, and `sendBeacon` survives page unload.
- Sample high-traffic pages (for example 10 percent) but keep enough volume per route and release.
- In SPAs, Core Web Vitals are per **page load**; soft navigations are not separate LCPs (Chrome's soft-navigation measurement is still experimental). Track route-change timings yourself.

## Percentiles and segmentation

Averages hide the tail. Report **p75** (the CWV standard) and p95 for SLOs, per segment: device class, country/network, route, release, logged in or not, MFE.

```js run
// Nearest-rank percentile, and a regression hidden by the aggregate.
function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)];
}
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const sample = (n, base, spread) => Array.from({ length: n }, () => Math.round(base + rand() * spread));
const before = { desktop: sample(800, 900, 1400), mobile: sample(200, 1800, 2200) };
const after  = { desktop: sample(800, 850, 1300), mobile: sample(200, 2600, 2600) };   // mobile regressed
for (const [label, d] of [["before", before], ["after", after]]) {
  const all = [...d.desktop, ...d.mobile];
  console.log(`${label}: all p75 ${percentile(all, 75)} ms | desktop p75 ${percentile(d.desktop, 75)} | mobile p75 ${percentile(d.mobile, 75)}`);
}
```

The all-traffic p75 even improves (desktop dominates the traffic) while mobile users got much worse. This is why CWV are assessed per device class and why RUM dashboards must segment.

```js exercise id=p75
// Implement report(samples): samples are { route, device, lcp }. Return lines "<route> <device> p75=<v> <rating>"
// sorted by route then device, using nearest-rank p75 and LCP ratings (<=2500 good, <=4000 needs-improvement, else poor).
function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)];
}
function report(samples) {
  // TODO
  return [];
}
const samples = [
  { route: "/", device: "mobile", lcp: 2100 }, { route: "/", device: "mobile", lcp: 2600 },
  { route: "/", device: "mobile", lcp: 3100 }, { route: "/", device: "mobile", lcp: 1900 },
  { route: "/", device: "desktop", lcp: 1200 }, { route: "/", device: "desktop", lcp: 1500 },
  { route: "/p/:id", device: "mobile", lcp: 4200 }, { route: "/p/:id", device: "mobile", lcp: 5000 },
];
report(samples).forEach(l => console.log(l));
```

```text expect id=p75
/ desktop p75=1500 good
/ mobile p75=2600 needs-improvement
/p/:id mobile p75=5000 poor
```

```js solution id=p75
function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)];
}
function report(samples) {
  const groups = {};
  for (const s of samples) (groups[`${s.route} ${s.device}`] ??= []).push(s.lcp);
  return Object.keys(groups).sort().map(k => {
    const v = percentile(groups[k], 75);
    const rating = v <= 2500 ? "good" : v <= 4000 ? "needs-improvement" : "poor";
    return `${k} p75=${v} ${rating}`;
  });
}
const samples = [
  { route: "/", device: "mobile", lcp: 2100 }, { route: "/", device: "mobile", lcp: 2600 },
  { route: "/", device: "mobile", lcp: 3100 }, { route: "/", device: "mobile", lcp: 1900 },
  { route: "/", device: "desktop", lcp: 1200 }, { route: "/", device: "desktop", lcp: 1500 },
  { route: "/p/:id", device: "mobile", lcp: 4200 }, { route: "/p/:id", device: "mobile", lcp: 5000 },
];
report(samples).forEach(l => console.log(l));
```

## A performance programme

1. **Field first**: pick the routes and segments that matter (revenue, traffic), set p75 SLOs.
2. **Diagnose in the lab** with traces and attribution from RUM (which element, which script).
3. **Guard in CI**: budgets and Lighthouse CI to prevent regressions.
4. **Verify in the field** after release (release tag on every beacon), and show business impact (conversion vs LCP buckets) to keep funding.

## Interview check

**Q: Lighthouse gives 95 but CrUX says LCP is poor. Why?**
> Lighthouse runs one simulated profile on a cold load; CrUX is the p75 of real Chrome users over 28 days on real devices and networks, with consent banners, personalisation and third parties. Trust field data for the verdict and use lab tools to diagnose.

**Q: Why can't Lighthouse measure INP?**
> INP needs real user interactions throughout the visit. Lighthouse's navigation mode does not interact; TBT is a lab proxy correlated with INP, and timespan mode or scripted Playwright interactions can approximate it.

**Q: Why p75 and not the average?**
> Latency distributions are skewed with long tails; the mean is dominated by outliers and hides the typical poor experience. p75 is a standard that ensures most visits are good while being robust to noise; use p95 for SLOs on critical journeys.

**Q: What would you attach to every RUM beacon?**
> Metric name, value, rating, navigation type, route template, release version, MFE or team, device class or memory, connection type, and attribution (LCP element and sub-parts, INP target and type, LoAF scripts, CLS largest shift source), without PII.

**Q: How do Web Vitals work in an SPA?**
> LCP and the navigation timings apply to the hard page load; INP and CLS accumulate across the whole visit including client navigations. Measure route transitions separately with custom marks until soft-navigation metrics are standard.
