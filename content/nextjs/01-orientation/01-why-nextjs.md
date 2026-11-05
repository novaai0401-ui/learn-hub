---
title: Why Next.js
description: What Next.js adds on top of React, what problem each piece solves, and how this track is organised.
minutes: 12
objectives:
  - Explain what React alone does not give you and what Next.js adds
  - Name the prerequisites and the version this track targets
  - Describe the track layout from routing to deployment
---

## Explain it like I'm 10

React helps you build the pieces of a screen, but a real website also needs pages with web addresses, a way to prepare pages on a server so they load fast, data loading, and a way to ship it all. Next.js is a framework that bundles those jobs together on top of React.

Think of React as a box of excellent LEGO bricks. Next.js is the full LEGO city kit: bricks plus the road plan, the instructions, and the box that keeps it all organised.

Example: you make a folder app/about with a file page.tsx. Next.js automatically serves it at yoursite.com/about, prepares its HTML on the server, and sends it fast.

**Words to know**
- **Framework**: a full structure that decides how your app is organised and run.
- **Library**: a tool you call; React is a UI library.
- **Routing**: mapping web addresses to pages.
- **Server rendering**: preparing a page's HTML on a server before sending it.
- **Bundling**: preparing and packaging code for browsers.

## React is a UI library, Next.js is an application framework

React renders components. It does not decide how URLs map to code, where data is fetched,
whether HTML is produced on a server, how bundles are split, or how the app is deployed. A plain
Vite + React SPA ships an empty `<div id="root">` and a JavaScript bundle; the browser does all the work.

Next.js answers those questions with conventions:

| Concern | Plain React SPA | Next.js (App Router) |
|---|---|---|
| Routing | react-router, configured in code | Folders in `app/` are routes |
| First paint | Empty HTML, then JS renders | Server-rendered or prerendered HTML |
| Data fetching | `useEffect` + client fetch waterfalls | `async` Server Components on the server |
| SEO | Crawlers must run JS | Real HTML and a Metadata API |
| Bundling | Vite / webpack config you own | Turbopack (default in 16), per-route code splitting |
| Backend | Separate API service | Route handlers and Server Actions in the same app |
| Caching | Your problem | Built-in layers (and in 16, `use cache`) |

The trade-off: Next.js needs a **server** (Node.js) for anything beyond a static export, and you must
understand where code runs. Most interview failures are about that second point.

## Versions this track targets

This project itself runs `next@16.4.3` with React 19.2. Facts are tagged with the version they apply to:

- **13.4**: App Router stable.
- **15**: async request APIs (`await params`, `await cookies()`), `fetch` and `GET` route handlers no longer cached by default, React 19.
- **16**: Turbopack default for dev and build, `middleware` renamed to `proxy`, Cache Components (`cacheComponents: true`, `use cache`, `cacheLife`, `cacheTag`) replace the experimental PPR flag, sync request APIs removed, Node 20.9+ required.

## A mental model in one cell

Every request is answered by a pipeline. The cell models the decision "who renders what, where"
for a few typical pages. It is a teaching simplification; later modules make each step precise.

```typescript run
type Page = { path: string; usesCookies: boolean; interactive: boolean; changesEvery: "never" | "hourly" | "request" };

function plan(p: Page) {
  const html = p.usesCookies || p.changesEvery === "request" ? "rendered per request (dynamic)"
    : p.changesEvery === "hourly" ? "prerendered, regenerated in background (ISR)"
    : "prerendered at build (static)";
  const js = p.interactive ? "hydrates client islands" : "no client JS beyond the router";
  return `${p.path}: HTML ${html}; ${js}`;
}

const pages: Page[] = [
  { path: "/about", usesCookies: false, interactive: false, changesEvery: "never" },
  { path: "/blog/[slug]", usesCookies: false, interactive: false, changesEvery: "hourly" },
  { path: "/dashboard", usesCookies: true, interactive: true, changesEvery: "request" },
];
for (const p of pages) console.log(plan(p));
```

## How the track is organised

```text
01 Orientation        why, Pages vs App Router, request lifecycle
02 Routing            app/ conventions, dynamic segments, groups, parallel, intercepting
03 Server/Client      the "use client" boundary, serialization, composition
04 Rendering          CSR SSR SSG ISR, streaming, PPR, static vs dynamic triggers
05 Caching            4 classic layers, 15/16 changes, use cache, revalidation
06 Server side        Server Actions, route handlers, proxy, Edge vs Node
07 Performance        image/font/script, metadata, Web Vitals, hydration errors
08 Auth/config/i18n   Auth.js, proxy checks, NEXT_PUBLIC_, locales
09 Build and deploy   standalone, Docker, K8s/OpenShift, cache handler, multi-zones, testing
10 Interview prep     rapid fire, "SSR vs SSG vs ISR for page X", debugging, design
```

Prerequisites: React (components, hooks, Suspense), TypeScript, HTTP caching headers, and a little Node.
Runnable cells are TypeScript **simulations** of Next.js mechanisms (no real Next server runs in the browser);
each one says where it simplifies.

## Exercise: classify the pages

Complete `kind(p)` so it returns `"static"` when the page uses no request data and never changes,
`"isr"` when it changes on a schedule, and `"dynamic"` when it reads cookies or must be fresh per request.

```typescript exercise id=why-kind
type P = { path: string; usesCookies: boolean; changesEvery: "never" | "hourly" | "request" };
function kind(p: P): string {
  // TODO
  return "static";
}
const ps: P[] = [
  { path: "/", usesCookies: false, changesEvery: "never" },
  { path: "/news", usesCookies: false, changesEvery: "hourly" },
  { path: "/cart", usesCookies: true, changesEvery: "hourly" },
  { path: "/stocks", usesCookies: false, changesEvery: "request" },
];
for (const p of ps) console.log(p.path, kind(p));
```

```text expect id=why-kind
/ static
/news isr
/cart dynamic
/stocks dynamic
```

```typescript solution id=why-kind
type P = { path: string; usesCookies: boolean; changesEvery: "never" | "hourly" | "request" };
function kind(p: P): string {
  if (p.usesCookies || p.changesEvery === "request") return "dynamic";
  if (p.changesEvery === "hourly") return "isr";
  return "static";
}
const ps: P[] = [
  { path: "/", usesCookies: false, changesEvery: "never" },
  { path: "/news", usesCookies: false, changesEvery: "hourly" },
  { path: "/cart", usesCookies: true, changesEvery: "hourly" },
  { path: "/stocks", usesCookies: false, changesEvery: "request" },
];
for (const p of ps) console.log(p.path, kind(p));
```

## Interview check

**Q: What does Next.js give you that a Vite React SPA does not?**
> File-system routing with nested layouts, server rendering and prerendering (SSR/SSG/ISR/streaming), React Server Components so data fetching and heavy libraries stay on the server, a backend in the same app (route handlers, Server Actions), built-in caching, image/font/script optimisation and a Metadata API for SEO.

**Q: When would you NOT pick Next.js?**
> A fully authenticated internal tool with no SEO needs, no server budget and a team that wants a pure static SPA behind a CDN; or when the backend is already a separate service and server rendering adds operational cost (Node pods) without user benefit. A static export (`output: 'export'`) or Vite may be simpler.

**Q: What is the biggest conceptual shift in the App Router?**
> Components are Server Components by default. You must reason about where each piece of code runs, what crosses the network as props, and which layer caches it.

**Q: Name three breaking changes in Next.js 15.**
> `params`, `searchParams`, `cookies()`, `headers()` and `draftMode()` became async; `fetch` requests and `GET` route handlers are no longer cached by default; the client router cache no longer reuses page segments by default (staleTime 0 for dynamic pages). React 19 became the minimum for the App Router.

**Q: Name three changes in Next.js 16.**
> Turbopack is the default bundler for `next dev` and `next build`; `middleware.ts` is deprecated in favour of `proxy.ts` (Node runtime only); Cache Components (`cacheComponents: true` with `use cache`, `cacheLife`, `cacheTag`) replace `experimental.ppr` / `dynamicIO`; synchronous request API access is removed; `revalidateTag` takes a second cacheLife argument.
