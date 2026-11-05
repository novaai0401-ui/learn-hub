---
title: The four caching layers
description: Request memoization, the Data Cache, the Full Route Cache and the client Router Cache, and a decision function that says which one answers.
minutes: 17
objectives:
  - Name each caching layer, where it lives and how long it lasts
  - Trace a request through the layers and predict hits and misses
  - Know which API invalidates which layer
---

## Explain it like I'm 10

Next.js can remember results in four places so it does not redo work. During one request, identical fetches are shared. A data cache keeps fetch results between requests. A full route cache keeps prerendered pages. And the browser keeps visited pages in a router cache. Knowing which layer answered tells you why data is fresh or stale.

Think of finding a recipe. First, is it already on the table (this request)? Then, in the kitchen drawer (data cache)? Is the finished dish in the fridge (route cache)? Or did you leave a copy in your bag (browser cache)?

Example: two components both fetch /api/user during one render; only one real request is made. Defaults changed between versions, so the lesson lists them.

**Words to know**
- **Request memoization**: deduping identical fetches within one render.
- **Data Cache**: stored fetch results across requests and deploys.
- **Full Route Cache**: stored HTML and payload for static routes.
- **Router Cache**: the browser's cache of visited route payloads.
- **Cache hit / miss**: found in the cache / not found.

This lesson describes the **previous model** (App Router without `cacheComponents`), which is what most
codebases on 14/15 run and what this project runs on 16. The next lesson maps it to `use cache`.

## The layers

| Layer | Where | What | Lifetime | Opt out / invalidate |
|---|---|---|---|---|
| **Request memoization** | server, per request (React) | return values of identical `fetch` GET calls (same URL + options), and functions wrapped in `React.cache()` | one render pass | n/a; `AbortController` signal opts a fetch out |
| **Data Cache** | server, persistent (disk/handler), shared across requests and deploys | `fetch` responses with `force-cache` or `next.revalidate`; `unstable_cache` results | until revalidated | `revalidate`, `revalidateTag`, `revalidatePath`; `no-store` skips it |
| **Full Route Cache** | server, persistent per deploy | rendered **HTML + RSC payload** of static routes | until revalidated or redeploy | dynamic APIs, `revalidatePath`, invalidating data it used |
| **Router Cache** | browser memory | RSC payloads of visited/prefetched segments | session; staleTimes | `router.refresh()`, `revalidatePath/Tag` in a Server Action, reload |

Relationships to say out loud in an interview:

- Invalidating the Data Cache **also invalidates** the Full Route Cache entries that used that data (the route is re-rendered on next request).
- Invalidating the Full Route Cache does **not** clear the Data Cache (a re-render can still hit cached fetches).
- The Router Cache is in the user's browser: a server-side revalidation is only seen by that user after a Server Action response, `router.refresh()`, a stale-time expiry or a hard reload.

## Defaults by version

| | 14 | 15 | 16 (no cacheComponents) |
|---|---|---|---|
| `fetch` default | `force-cache` (cached) | not cached ("auto no cache") | not cached |
| `GET` route handler | static by default | dynamic by default | dynamic by default |
| Router Cache, dynamic pages | 30 s reused | `staleTimes.dynamic = 0` (always refetch page segment) | 0 |
| Router Cache, static/prefetched with `prefetch={true}` | 5 min | 5 min | 5 min |

Layouts and loading states remain reused on back/forward navigation in 15+; only page segments refetch.

## Simulation: which layer answers?

```typescript run
type Ctx = {
  location: "client-nav" | "server";
  routerCacheFresh?: boolean;      // segment in browser cache and within staleTime
  routeIsStatic?: boolean;         // no dynamic APIs
  routeCached?: boolean;           // Full Route Cache has an entry and it is not stale
  fetchOpts?: "force-cache" | "revalidate" | "no-store" | "default";
  dataCached?: boolean;
  alreadyFetchedThisRequest?: boolean;
};
function answer(c: Ctx): string {
  if (c.location === "client-nav" && c.routerCacheFresh) return "Router Cache (no server request)";
  if (c.routeIsStatic && c.routeCached) return "Full Route Cache (prerendered HTML/RSC)";
  if (c.alreadyFetchedThisRequest) return "Request memoization";
  const cacheable = c.fetchOpts === "force-cache" || c.fetchOpts === "revalidate";
  if (cacheable && c.dataCached) return "Data Cache";
  return cacheable ? "origin (then stored in Data Cache)" : "origin (not stored)";
}
const cases: [string, Ctx][] = [
  ["back button to fresh page", { location: "client-nav", routerCacheFresh: true }],
  ["static /about", { location: "server", routeIsStatic: true, routeCached: true }],
  ["dynamic page, 2nd identical fetch", { location: "server", alreadyFetchedThisRequest: true, fetchOpts: "default" }],
  ["dynamic page, revalidate fetch warm", { location: "server", fetchOpts: "revalidate", dataCached: true }],
  ["dynamic page, no-store", { location: "server", fetchOpts: "no-store" }],
];
for (const [n, c] of cases) console.log(n.padEnd(36), "->", answer(c));
```

Simplification: real lookups also consider ISR staleness (serve stale + regenerate), tags, and that a
static route renders its fetches at build time.

## Exercise: what does this invalidate?

Return the layers each action affects, in the order `Data Cache`, `Full Route Cache`, `Router Cache`.

```typescript exercise id=invalidate-layers
function affects(action: string): string[] {
  // TODO: revalidateTag (from a Server Action), revalidatePath (from a route handler), router.refresh, redeploy
  return [];
}
for (const a of ["revalidateTag in Server Action", "revalidatePath in route handler", "router.refresh", "redeploy"]) console.log(a, "=>", affects(a).join(" + ") || "nothing");
```

```text expect id=invalidate-layers
revalidateTag in Server Action => Data Cache + Full Route Cache + Router Cache
revalidatePath in route handler => Data Cache + Full Route Cache
router.refresh => Router Cache
redeploy => Full Route Cache
```

```typescript solution id=invalidate-layers
function affects(action: string): string[] {
  switch (action) {
    case "revalidateTag in Server Action": return ["Data Cache", "Full Route Cache", "Router Cache"];
    case "revalidatePath in route handler": return ["Data Cache", "Full Route Cache"];
    case "router.refresh": return ["Router Cache"];
    case "redeploy": return ["Full Route Cache"];   // Data Cache persists across deploys in the previous model
    default: return [];
  }
}
for (const a of ["revalidateTag in Server Action", "revalidatePath in route handler", "router.refresh", "redeploy"]) console.log(a, "=>", affects(a).join(" + ") || "nothing");
```

## Interview check

**Q: Name the four caching layers and where each lives.**
> Request memoization (per request, server, React), Data Cache (server, persistent across requests and deployments), Full Route Cache (server, rendered HTML/RSC of static routes, per deploy), Router Cache (browser memory, RSC payloads of visited/prefetched segments).

**Q: Does request memoization apply to POST requests or axios?**
> No. It applies to `fetch` GET calls with identical URL and options during one render. For other functions (DB, axios), wrap them in `React.cache()`.

**Q: A user updates their profile and still sees the old name after navigation. Which cache?**
> Most likely the Router Cache or a cached fetch. Mutate in a Server Action and call `updateTag`/`revalidatePath` there so the response refreshes the router, or call `router.refresh()` after a client-side mutation.

**Q: Does `router.refresh()` clear the Data Cache?**
> No. It refetches the current route's RSC from the server and clears the Router Cache for it; server caches still apply.

**Q: What is cleared on redeploy?**
> The Full Route Cache (new build) and Router Cache on the next hard load. In the previous model the Data Cache persists across deployments; `use cache` entries do not, because the build id is part of the key.
