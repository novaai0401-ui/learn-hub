---
title: The request lifecycle
description: What happens between a browser request and an interactive page, using this project's own app directory as the example.
minutes: 13
objectives:
  - Trace a request through proxy, routing, RSC render, HTML and hydration
  - Distinguish the RSC payload from HTML
  - Explain what a soft navigation fetches
---

## Explain it like I'm 10

This lesson follows what happens from the moment a browser asks for a page until the page is usable. On the first visit the server sends complete HTML, then JavaScript makes it interactive. Moving between pages afterwards is lighter: the browser fetches only what changed.

Think of visiting a theme park. The first time, you queue at the gate, get a map and a wristband (full page load). After that, walking between rides inside the park is quick (soft navigation).

Example: opening a lesson page in this project, such as /learn/nextjs/01-orientation/03-request-lifecycle, loads HTML, CSS and JS. Clicking a link to the next lesson fetches only a small RSC payload for the part that changed, and the shared layout stays on screen.

**Words to know**
- **Request**: the browser asking the server for something.
- **Hard navigation**: a full page load from the server.
- **Soft navigation**: a client-side page change without reloading everything.
- **Hydration**: making server HTML interactive with JavaScript.
- **RSC payload**: the data describing Server Component output, fetched on soft navigation.

## First load (hard navigation)

```text
Browser GET /learn/nextjs/01-orientation/03-request-lifecycle
   |
   v
proxy.ts (16) / middleware.ts (<=15)    redirects, rewrites, header/cookie checks
   |
   v
Router matches app/learn/[track]/[module]/[lesson]/page.tsx
   |
   v
Static? -> serve prerendered HTML + RSC payload from cache (Full Route Cache)
Dynamic? -> render now:
   Server Components run (async, can hit DB) -> RSC payload (serialized tree)
   React DOM server turns RSC payload + Client Components into HTML (streamed)
   |
   v
Browser paints HTML (fast FCP/LCP), downloads JS for Client Components
   |
   v
Hydration: React attaches event handlers to existing DOM using the inlined RSC payload
```

The **RSC payload** is a compact serialization of the Server Component tree: rendered elements,
placeholders pointing to Client Component modules, and the props passed to them. HTML is for the
first paint; the payload is what React uses to reconcile.

## Soft navigation

Clicking a `<Link>` does not fetch HTML. The router requests the **RSC payload** for the segments that
changed (header `RSC: 1`), merges it into the current tree, and keeps shared layouts mounted.
`<Link>` prefetches visible links in production. In 16 the router deduplicates shared layouts
across prefetches and only fetches parts not already cached.

## This project as the example

```text
src/app/
  layout.tsx                        root layout (<html>, <body>)
  page.tsx                          /
  about/page.tsx                    /about
  learn/[track]/page.tsx            /learn/:track
  learn/[track]/[module]/[lesson]/page.tsx
                                    uses generateStaticParams + generateMetadata,
                                    awaits params (a Promise since Next 15)
  playground/[runtime]/page.tsx
  api/execute/route.ts              POST route handler (runs javac / Piston) -> always dynamic
```

The lesson page calls `generateStaticParams()` returning every track/module/lesson, so `next build`
prerenders every lesson to HTML. It does not use `cacheComponents` (check `next.config.ts`), so the
previous caching model applies.

## Simulation: what a request costs

```typescript run
type Req = { kind: "hard" | "soft"; changedSegments: string[]; staticRoute: boolean };

function work(r: Req): string[] {
  const steps: string[] = ["proxy"];
  if (r.kind === "hard") {
    steps.push(r.staticRoute ? "serve cached HTML" : "render RSC + HTML");
    steps.push("download client JS", "hydrate");
  } else {
    steps.push(r.staticRoute ? "serve cached RSC payload" : "render RSC for " + r.changedSegments.join(","));
    steps.push("merge into tree (layouts stay mounted)");
  }
  return steps;
}
console.log(work({ kind: "hard", changedSegments: [], staticRoute: true }).join(" > "));
console.log(work({ kind: "soft", changedSegments: ["[lesson]"], staticRoute: false }).join(" > "));
```

Simplification: real prefetching, partial prefetch and the router cache can skip the server entirely.

## Exercise: order the steps

Sort the shuffled steps of a dynamic first load into the correct order using the `ORDER` array.

```typescript exercise id=lifecycle-order
const ORDER = ["proxy", "match route", "run server components", "stream html", "load client js", "hydrate"];
const shuffled = ["hydrate", "stream html", "proxy", "load client js", "match route", "run server components"];
// TODO: sort shuffled by position in ORDER
const sorted = shuffled;
console.log(sorted.join(" > "));
```

```text expect id=lifecycle-order
proxy > match route > run server components > stream html > load client js > hydrate
```

```typescript solution id=lifecycle-order
const ORDER = ["proxy", "match route", "run server components", "stream html", "load client js", "hydrate"];
const shuffled = ["hydrate", "stream html", "proxy", "load client js", "match route", "run server components"];
const sorted = [...shuffled].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
console.log(sorted.join(" > "));
```

## Interview check

**Q: What is the RSC payload and how is it different from HTML?**
> A streamed serialization of the rendered Server Component tree with references to Client Component modules and their props. HTML gives the first paint; the payload lets React reconcile, hydrate and perform soft navigations without HTML.

**Q: What does a `<Link>` navigation fetch?**
> The RSC payload for the changed segments only (or nothing, if prefetched and fresh in the router cache). Shared layouts stay mounted and keep their state.

**Q: Where does proxy (middleware) run in the lifecycle?**
> Before routing and before any cache lookup for the page, on every matched request including prefetches, so it must be fast.

**Q: Do Server Components hydrate?**
> No. Their output is already in the DOM and the payload; only Client Components hydrate, which is why moving code to the server reduces JS and hydration cost.

**Q: Why is `api/execute/route.ts` in this project always dynamic?**
> It is a POST handler; only GET handlers can ever be prerendered, and it also spawns processes per request.
