---
title: The RADIO framework and rendering strategies
description: Running a front-end design round with RADIO, and choosing CSR, SSR, SSG, ISR, streaming SSR and React Server Components per page.
minutes: 17
objectives:
  - Structure a front-end design round with Requirements, Architecture, Data model, Interface, Optimizations
  - Compare CSR, SSR, SSG, ISR and streaming SSR on TTFB, LCP, freshness and cost
  - Choose a rendering strategy per route in Next.js
---

## Explain it like I'm 10

Front-end system design rounds ask you to design a web app or a component. RADIO is a five-step checklist for running that conversation. Rendering strategies are the choices for where and when a page's HTML gets made: in the browser, on the server per visit, or ahead of time.

Think of a restaurant. CSR is handing the customer ingredients and a recipe: cheap for the kitchen, but they wait while it cooks. SSR is cooking each dish fresh when ordered. SSG is pre-made sandwiches on a shelf: instant, but only as fresh as when they were made. ISR is the shelf being restocked every few minutes. Hydration is the moment a dish that looks ready actually becomes edible: the page is visible before buttons work.

Tiny example: a blog post that changes once a week suits SSG or ISR; a personal dashboard needs SSR; a marketing page can be fully static.

Words to know:
- **RADIO**: Requirements, Architecture, Data model, Interface (API), Optimisations.
- **CSR**: client-side rendering, the browser builds the page with JavaScript.
- **SSR**: server-side rendering, the server builds HTML on each request.
- **SSG**: static site generation, HTML built at deploy time.
- **ISR**: incremental static regeneration, static pages rebuilt after a set time.
- **Hydration**: attaching interactivity to server-made HTML in the browser.
- **TTFB / LCP**: time to the first byte / time until the main content appears.
- **Server Components**: React components that run only on the server.

## RADIO (GreatFrontEnd's framework)

```text
R  Requirements   functional + non-functional (devices, offline, a11y, i18n, perf targets)
A  Architecture   components and their responsibilities: view, controller, client store, server/API
D  Data model     client state shape, server entities, what is cached and where
I  Interface      API between components and with the server (props, events, endpoints, pagination)
O  Optimizations  performance, a11y, UX states, security, i18n, deep dives
```

Two question types: **components** (autocomplete, carousel, modal, data table: API design, a11y, state) and **applications** (news feed, chat, e-commerce, collaborative editor: architecture, data flow, rendering, caching).

## Rendering strategies

| Strategy | HTML produced | TTFB | LCP | Freshness | Cost / complexity |
|---|---|---|---|---|---|
| CSR (SPA) | empty shell, JS renders | fast (static) | slow: wait for JS + data | live | cheap hosting; poor SEO without care |
| SSR | per request on server | slower (server work) | fast | per request | server compute per request |
| SSG | at build time | fastest (CDN) | fast | stale until rebuild | build time grows with pages |
| ISR | static, regenerated after `revalidate` s or on demand | fastest | fast | bounded staleness | needs platform support |
| Streaming SSR | shell first, Suspense boundaries stream in | fast | fast for shell | per request | needs streaming-capable infra |

**Hydration** attaches event handlers to server HTML by re-running components on the client; until it finishes the page is visible but not interactive (hurts INP). Mitigations: less client JS, React Server Components (components that never ship JS), selective/progressive hydration via Suspense, islands architecture (Astro).

## In Next.js (App Router, 13.4+ stable; 15 current major in 2025)

- Server Components by default; `"use client"` marks client components.
- Static by default where possible; dynamic APIs (`cookies()`, `headers()`, `searchParams`) opt a route into dynamic rendering.
- `export const revalidate = 60` for time-based ISR; `revalidatePath` / `revalidateTag` for on-demand.
- `loading.tsx` and `<Suspense>` stream content; `fetch` caching defaults changed in Next.js 15 (no longer cached by default).

```tsx
// app/products/[id]/page.tsx: ISR every 5 minutes, streamed reviews
export const revalidate = 300;
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getProduct(id);            // cached for 300s
  return (
    <>
      <ProductHero product={product} />
      <Suspense fallback={<ReviewsSkeleton />}>
        <Reviews id={id} />                          {/* streams when ready */}
      </Suspense>
    </>
  );
}
```

```js run
// Rough timeline model (ms) for one page load on a mid-range phone. Simplified, single resource each.
const net = { rtt: 100, cdnTtfb: 50 };
const cost = { serverRender: 150, apiCall: 200, jsDownload: 400, jsExec: 300, hydrate: 200 };
const strategies = {
  CSR: { ttfb: net.cdnTtfb, lcp: net.cdnTtfb + cost.jsDownload + cost.jsExec + cost.apiCall },
  SSR: { ttfb: net.rtt + cost.apiCall + cost.serverRender, lcp: net.rtt + cost.apiCall + cost.serverRender + 50 },
  SSG: { ttfb: net.cdnTtfb, lcp: net.cdnTtfb + 50 },
  "Streaming SSR": { ttfb: net.rtt + 20, lcp: net.rtt + cost.apiCall + cost.serverRender },
};
for (const [k, v] of Object.entries(strategies)) {
  const tti = Math.max(v.lcp, v.ttfb + cost.jsDownload + cost.jsExec + (k === "CSR" ? 0 : cost.hydrate));
  console.log(k.padEnd(14), `TTFB ${v.ttfb}  LCP ${v.lcp}  interactive ~${tti}`);
}
```

> Simplified: real loads overlap downloads, and LCP depends on the largest element (often an image). The point is the shape: SSG/ISR win TTFB and LCP for shared content; SSR/streaming for per-user or very fresh content; CSR after login for app-like screens.

## Exercise: choose per route

Rules: if the page is personalised → `SSR` (streaming); else if content changes more often than every 60 s → `SSR`; else if it changes at all after build → `ISR`; else `SSG`. App-like screens behind login with heavy interaction → `CSR`. Print the choice for each route.

```js exercise id=sd-render-choice
const routes = [
  { path: "/", personalised: false, changesEverySec: 3600, appLike: false },
  { path: "/blog/[slug]", personalised: false, changesEverySec: Infinity, appLike: false },
  { path: "/account", personalised: true, changesEverySec: 0, appLike: false },
  { path: "/stocks/[ticker]", personalised: false, changesEverySec: 5, appLike: false },
  { path: "/editor", personalised: true, changesEverySec: 0, appLike: true },
];
function choose(r) {
  // TODO
  return "?";
}
for (const r of routes) console.log(r.path, choose(r));
```

```text expect id=sd-render-choice
/ ISR
/blog/[slug] SSG
/account SSR
/stocks/[ticker] SSR
/editor CSR
```

```js solution id=sd-render-choice
const routes = [
  { path: "/", personalised: false, changesEverySec: 3600, appLike: false },
  { path: "/blog/[slug]", personalised: false, changesEverySec: Infinity, appLike: false },
  { path: "/account", personalised: true, changesEverySec: 0, appLike: false },
  { path: "/stocks/[ticker]", personalised: false, changesEverySec: 5, appLike: false },
  { path: "/editor", personalised: true, changesEverySec: 0, appLike: true },
];
function choose(r) {
  if (r.appLike) return "CSR";
  if (r.personalised) return "SSR";
  if (r.changesEverySec < 60) return "SSR";
  if (Number.isFinite(r.changesEverySec)) return "ISR";
  return "SSG";
}
for (const r of routes) console.log(r.path, choose(r));
```

## Interview check

**Q: SSR vs SSG vs ISR for a product page with 2M SKUs?**
> ISR: building 2M pages at deploy is impractical, SSR for every request is costly. Generate popular pages at build or on first request, cache at the CDN, revalidate on a timer or on-demand when inventory/price changes; keep price/stock client-fetched if it must be live.

**Q: What is the cost of hydration?**
> The browser downloads and executes component code to rebuild the tree and attach handlers; until done the page looks ready but is not interactive. It costs JS bytes, CPU and INP. Server Components and islands reduce what needs hydrating.

**Q: What does streaming SSR improve?**
> TTFB and first paint: the shell flushes immediately and slow data sections stream in as Suspense boundaries resolve, instead of waiting for the slowest query.

**Q: What are React Server Components?**
> Components that render only on the server (can access data directly) and ship no JS to the client; their output is serialised into the RSC payload and composed with client components. They cut bundle size and data waterfalls.

**Q: Walk me through RADIO for a news feed.**
> R: infinite scroll, post/like, media, offline read, p75 LCP < 2.5 s. A: server-rendered first page, client feed store, virtualized list. D: normalized posts/users, cursor. I: `GET /feed?cursor`, optimistic like mutation. O: virtualization, image lazy-loading, prefetch next page, a11y (feed role, focus), stale-while-revalidate.
