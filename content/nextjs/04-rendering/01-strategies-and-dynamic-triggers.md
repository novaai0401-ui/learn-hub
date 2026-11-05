---
title: CSR, SSR, SSG and what makes a route dynamic
description: The rendering strategies in App Router terms and the exact triggers that switch a route from static to dynamic.
minutes: 15
objectives:
  - Define CSR, SSR, SSG and ISR and where each one runs
  - List the request-time APIs and configs that make a route dynamic
  - Classify a route as static or dynamic from its code
---

## Explain it like I'm 10

A page can be prepared at different times. Client-side rendering builds it in the browser. Server-side rendering builds it on each request. Static generation builds it once at build time. Next.js decides static or dynamic for each route, and some code, like reading cookies, forces a route to be built on every request.

Think of a café. Static is sandwiches made before opening. Server-side is a toastie made when you order. Client-side is a DIY kit you assemble at your table. If you ask for "made with your name on it", it must be made to order.

Example: a /pricing page with no request data is static. Add a call to read cookies to show "Hi Ana" and it becomes dynamic.

**Words to know**
- **CSR**: client-side rendering.
- **SSR**: server-side rendering on each request.
- **SSG**: static site generation at build time.
- **Dynamic trigger**: something like cookies(), headers() or searchParams that needs request data.
- **Static route**: a route rendered once and reused.

## The strategies

| Strategy | HTML produced | Data freshness | App Router expression |
|---|---|---|---|
| **SSG** (static) | at `next build` | as of build | default when nothing dynamic is used |
| **ISR** | build, then regenerated in background | at most N s stale, or on demand | `revalidate`, `revalidatePath/Tag`, `cacheLife` |
| **SSR** (dynamic) | per request on the server | fresh | request-time APIs, `no-store`, `force-dynamic` |
| **CSR** | shell on server, data in browser | fresh, but after JS | Client Component + SWR/TanStack Query, or `ssr: false` |
| **Streaming** | per request, sent in chunks | fresh | Suspense / `loading.tsx` around slow parts |
| **PPR** (16, Cache Components) | static shell at build + dynamic holes streamed per request | mixed | `cacheComponents: true`, Suspense around runtime data |

In the App Router, static vs dynamic is decided **per route** (previous model) and **per component**
with Cache Components. You rarely say "SSR" explicitly; you use an API that requires the request.

## Dynamic triggers (previous model, Next 15/16 without `cacheComponents`)

A route is rendered dynamically when during prerender it:

- calls `cookies()`, `headers()`, `draftMode()` or `connection()` (from `next/server`, replaces `unstable_noStore`)
- reads the `searchParams` prop of a page
- `fetch(url, { cache: "no-store" })` or `{ next: { revalidate: 0 } }`
- has `export const dynamic = "force-dynamic"` or `export const revalidate = 0`
- has a dynamic segment whose param was not returned by `generateStaticParams` (rendered on demand, then cached unless dynamic APIs are used)

Not a trigger: a plain `fetch(url)` with no options. In **Next 15+** it is not cached in the data cache
("auto no cache"), but if nothing else is dynamic the route is still **prerendered at build** and that
result is frozen in the Full Route Cache. This surprises people who upgraded from 14 expecting "uncached = fresh".

Forcing the other way: `export const dynamic = "force-static"` makes `cookies()`/`headers()` return empty
values; `dynamic = "error"` fails the build if anything dynamic is used (great for guaranteeing a page stays static).

`next build` prints the result per route:

```text
Sample output (16: the per-route JS size columns were removed from `next build` in 16.0)
Route (app)
┌ ○ /
├ ○ /about
├ ● /learn/[track]/[module]/[lesson]
├   ├ /learn/nextjs/01-orientation/01-why-nextjs
├ ƒ /api/execute
└ ƒ /dashboard

○  (Static)   prerendered as static content
●  (SSG)      prerendered as static HTML (uses generateStaticParams)
ƒ  (Dynamic)  server-rendered on demand
```

With Cache Components, the build also shows `◐ (Partial Prerender)` routes.

## Simulation: static/dynamic classifier

```typescript run
type RouteCode = {
  calls: string[];                  // e.g. ["cookies", "fetch:no-store"]
  segmentConfig?: { dynamic?: "auto" | "force-dynamic" | "force-static" | "error"; revalidate?: number | false };
};
const TRIGGERS = ["cookies", "headers", "draftMode", "connection", "searchParams", "fetch:no-store", "fetch:revalidate0"];

function classify(r: RouteCode): string {
  const cfg = r.segmentConfig ?? {};
  const hits = r.calls.filter((c) => TRIGGERS.includes(c));
  if (cfg.dynamic === "force-dynamic" || cfg.revalidate === 0) return "dynamic (config)";
  if (cfg.dynamic === "force-static") return "static (request APIs return empty)";
  if (hits.length && cfg.dynamic === "error") return `BUILD ERROR: ${hits[0]} in dynamic="error" route`;
  if (hits.length) return `dynamic (${hits.join(", ")})`;
  if (typeof cfg.revalidate === "number") return `static, ISR every ${cfg.revalidate}s`;
  return "static";
}
console.log(classify({ calls: ["fetch"] }));
console.log(classify({ calls: ["fetch", "cookies"] }));
console.log(classify({ calls: ["fetch"], segmentConfig: { revalidate: 60 } }));
console.log(classify({ calls: ["headers"], segmentConfig: { dynamic: "error" } }));
console.log(classify({ calls: ["headers"], segmentConfig: { dynamic: "force-static" } }));
```

Simplification: Next.js detects triggers at runtime during the prerender attempt, not by scanning code;
a trigger inside a branch that does not run at build will not be detected.

## Exercise: lowest revalidate wins

In the previous model, a route's effective revalidate is the **lowest** of the segment configs and
the `next.revalidate` of its fetches (layout and page combined). `false` means "forever". `0` means dynamic.
Implement `effective(values)` returning `"dynamic"`, `"static forever"` or `"ISR <n>s"`.

```typescript exercise id=effective-revalidate
function effective(values: (number | false)[]): string {
  // TODO
  return "?";
}
console.log(effective([false, 3600, 60]));
console.log(effective([false, false]));
console.log(effective([300, 0]));
console.log(effective([]));
```

```text expect id=effective-revalidate
ISR 60s
static forever
dynamic
static forever
```

```typescript solution id=effective-revalidate
function effective(values: (number | false)[]): string {
  const nums = values.filter((v): v is number => v !== false);
  if (!nums.length) return "static forever";
  const min = Math.min(...nums);
  return min === 0 ? "dynamic" : `ISR ${min}s`;
}
console.log(effective([false, 3600, 60]));
console.log(effective([false, false]));
console.log(effective([300, 0]));
console.log(effective([]));
```

## Interview check

**Q: What makes an App Router route dynamic?**
> Using a request-time API during render: `cookies()`, `headers()`, `draftMode()`, `connection()`, the `searchParams` prop, an uncached fetch (`no-store` / revalidate 0), or `dynamic = "force-dynamic"` / `revalidate = 0`.

**Q: In Next 15 fetch is uncached by default. So is a page that only fetches dynamic?**
> No. With no request-time API the route is still prerendered at build; the fetch runs once at build and the HTML is cached in the Full Route Cache. Use `connection()`, `no-store`, or a revalidate value to change that.

**Q: How do you guarantee a marketing page never becomes dynamic by accident?**
> `export const dynamic = "error"` (previous model) so the build fails if a dynamic API sneaks in; with Cache Components the build errors on uncached data outside Suspense by design.

**Q: Where is CSR still the right call?**
> Highly interactive, per-user, frequently changing widgets after load (live dashboards, infinite scroll, editors) where SEO is irrelevant, typically with SWR/TanStack Query inside a Client Component under a server-rendered shell.

**Q: What do the ○ ● ƒ symbols in `next build` mean?**
> Static, SSG via generateStaticParams, and dynamic (server-rendered per request). With Cache Components a partial-prerender symbol appears for routes with a static shell and dynamic holes.
