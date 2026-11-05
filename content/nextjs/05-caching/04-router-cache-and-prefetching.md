---
title: The client router cache and prefetching
description: What next/link prefetches for static and dynamic routes, staleTimes, back/forward reuse, partial prefetching and how to invalidate the client cache.
minutes: 15
objectives:
  - Predict what a Link prefetches with prefetch auto, true and false
  - Apply staleTimes defaults (dynamic 0 s, static 5 min) to a navigation timeline
  - Choose the right way to refresh client-cached segments after a mutation
---

## Explain it like I'm 10

When you browse a Next.js site, the browser keeps a cache of pages you have visited or are likely to visit. Links can prefetch pages in advance so clicking feels instant. Settings decide how long these cached pages are reused, and there are ways to clear them when data changes.

Think of a librarian who sees you looking at a shelf and fetches the next book before you ask. If you go back to a book you just read, she hands you the same copy.

Example: a <Link> to /about is visible on screen, so its page is prefetched. Clicking it shows it immediately. Pressing back reuses the page you came from without refetching.

**Words to know**
- **Router Cache**: the client-side cache of route payloads.
- **Prefetching**: loading a route before the user clicks.
- **next/link prefetch**: the prop controlling whether and how much to prefetch.
- **staleTimes**: settings for how long cached entries are reused.
- **router.refresh**: refetches the current route from the server.
- **Partial prefetching**: fetching only the shared, static part of a dynamic route.

## What lives in the client cache

The App Router keeps an in-memory cache (docs call it the **Client Cache**, previously the Router Cache) of RSC
payloads **per route segment**: layouts, loading states and pages. It is filled by prefetches and by navigations,
lives for the browser session, and is cleared by a full reload. It is separate from all server caches.

## `<Link prefetch>` values (16)

| Value | Static route | Dynamic route |
|---|---|---|
| `"auto"` / `null` (**default**) | full route and its data prefetched | **partial**: the route down to the nearest `loading.js` boundary (layouts plus the loading UI), so navigation is instant and the page streams in |
| `true` | full route | **full route**, data included |
| `false` | never prefetched, not in viewport and not on hover | never |

- Prefetching happens when a `<Link>` **enters the viewport** (and again on hover if the data expired), in **production only**. `next dev` does not prefetch, which is why navigation feels slower in dev.
- `router.prefetch(href)` prefetches imperatively (e.g. before a likely navigation).
- With **Partial Prefetching** (`partialPrefetching: true`, on in new 16.x apps alongside Cache Components), `auto` prefetches the route's **App Shell** (its static and cached content) instead of the full page, and segments are deduplicated so shared layouts are fetched once.
- Prefetch requests carry `next-router-prefetch` headers. Exclude them from expensive proxy logic, such as CSP nonce generation, with a `missing` condition in the matcher.
- A page with thousands of visible links can trigger thousands of prefetches. Set `prefetch={false}` on long lists, or prefetch on hover yourself.

## How long entries are reused: `staleTimes`

| Entry | Default reuse | Config |
|---|---|---|
| page segment of a **dynamic** route, not fully prefetched | **0 s** (refetched on every navigation) since 15; it was 30 s in 14 | `experimental.staleTimes.dynamic` |
| **static** route, or prefetched with `prefetch={true}` / `router.prefetch` | **5 minutes** | `experimental.staleTimes.static` |
| loading boundaries | reusable for the `static` period | |
| shared layouts | not refetched on navigation (partial rendering), whatever the stale time | |
| back/forward | always restored from the cache so scroll position and layout are kept | |

With Cache Components, the `stale` field of `cacheLife` decides how long the client may reuse cached output (5 minutes for
the presets, 30 s for `seconds`).

## Invalidating the client cache

| Action | Effect on the client cache |
|---|---|
| `revalidatePath` / `revalidateTag` / `updateTag` **inside a Server Action** | the action response carries the fresh RSC payload; the client cache is purged for affected routes |
| `refresh()` in a Server Action (16) | re-renders the current page from the server without touching server caches |
| `router.refresh()` (client) | refetches the current route from the server and clears the client cache for it; server caches still apply |
| `revalidateTag` in a **route handler** (webhook) | server caches only. Other users' browsers keep their client cache until it goes stale or they reload |
| cookies set or deleted in a Server Action | client cache invalidated (the cookie might change what renders) |

## Simulation: a navigation timeline

```typescript run
type Kind = "static" | "dynamic";
const STALE = { static: 300, dynamic: 0 };
const cache = new Map<string, number>();              // segment -> time stored
function prefetch(t: number, route: string, kind: Kind, mode: "auto" | true | false) {
  if (mode === false) return `t=${t} ${route}: no prefetch`;
  if (kind === "dynamic" && mode === "auto") { cache.set(route + "#loading", t); return `t=${t} ${route}: prefetched layout + loading.js only`; }
  cache.set(route, t);
  return `t=${t} ${route}: prefetched full route`;
}
function navigate(t: number, route: string, kind: Kind, fullyPrefetched: boolean) {
  const stored = cache.get(route);
  const window = fullyPrefetched ? STALE.static : STALE[kind];
  if (stored !== undefined && t - stored < window) return `t=${t} ${route}: from client cache, no request`;
  const loading = cache.has(route + "#loading") ? " (loading UI shown instantly)" : "";
  cache.set(route, t);
  return `t=${t} ${route}: fetch RSC from server${loading}`;
}
console.log(prefetch(0, "/about", "static", "auto"));
console.log(prefetch(0, "/dashboard", "dynamic", "auto"));
console.log(navigate(10, "/about", "static", false));
console.log(navigate(20, "/dashboard", "dynamic", false));
console.log(navigate(25, "/dashboard", "dynamic", false));
console.log(navigate(400, "/about", "static", false));
```

Simplification: the real cache stores segments individually, so shared layouts are reused even when the page segment is refetched.

## Exercise: will this navigation hit the server?

`hits(nav)` receives `{ kind, prefetch, ageSeconds, cached }` and returns `"cache"` when the segment can be reused
or `"server"`. Rules: nothing cached means server; a dynamic route prefetched with `"auto"` caches only the
loading state, so the page is server; otherwise the window is 300 s for static routes or `prefetch: true`, and 0 s
for dynamic routes.

```typescript exercise id=router-cache-hit
type Nav = { kind: "static" | "dynamic"; prefetch: "auto" | true | false; ageSeconds: number; cached: boolean };
function hits(n: Nav): string {
  // TODO
  return "server";
}
const navs: Nav[] = [
  { kind: "static", prefetch: "auto", ageSeconds: 100, cached: true },
  { kind: "static", prefetch: "auto", ageSeconds: 301, cached: true },
  { kind: "dynamic", prefetch: "auto", ageSeconds: 5, cached: true },
  { kind: "dynamic", prefetch: true, ageSeconds: 120, cached: true },
  { kind: "dynamic", prefetch: false, ageSeconds: 0, cached: false },
];
console.log(navs.map(hits).join(" "));
```

```text expect id=router-cache-hit
cache server server cache server
```

```typescript solution id=router-cache-hit
type Nav = { kind: "static" | "dynamic"; prefetch: "auto" | true | false; ageSeconds: number; cached: boolean };
function hits(n: Nav): string {
  if (!n.cached) return "server";
  if (n.kind === "dynamic" && n.prefetch === "auto") return "server";
  const window = n.kind === "static" || n.prefetch === true ? 300 : 0;
  return n.ageSeconds < window ? "cache" : "server";
}
const navs: Nav[] = [
  { kind: "static", prefetch: "auto", ageSeconds: 100, cached: true },
  { kind: "static", prefetch: "auto", ageSeconds: 301, cached: true },
  { kind: "dynamic", prefetch: "auto", ageSeconds: 5, cached: true },
  { kind: "dynamic", prefetch: true, ageSeconds: 120, cached: true },
  { kind: "dynamic", prefetch: false, ageSeconds: 0, cached: false },
];
console.log(navs.map(hits).join(" "));
```

## Interview check

**Q: What does `<Link>` prefetch by default for a dynamic route?**
> Only the part of the route down to the nearest `loading.js`: shared layouts and the loading UI. Navigation shows the loading state instantly and the page streams. Static routes are prefetched in full. With `prefetch={true}` dynamic routes are prefetched in full too.

**Q: What changed in the client router cache in 15?**
> `staleTimes.dynamic` went from 30 s to 0, so page segments of dynamic routes are refetched on every navigation. Static and fully prefetched entries still last 5 minutes, layouts are still reused, and back/forward still restores from cache.

**Q: A user saves a form and sees the old value after navigating. Fix?**
> Do the mutation in a Server Action and call `updateTag`/`revalidatePath` there, so the response refreshes the client cache. If the mutation happened elsewhere (a client fetch to an API), call `router.refresh()` afterwards.

**Q: Why does navigation feel slow in `next dev` but fast in production?**
> Prefetching only runs in production builds, and dev compiles routes on demand. Measure navigation performance with `next build && next start`.

**Q: A product list page with 2,000 links hammers the server. Why, and what do you do?**
> Every link entering the viewport triggers a prefetch. Use `prefetch={false}` on dense lists (or prefetch on hover with `router.prefetch`), make the target routes static or cached so prefetches are cheap, and exclude prefetch requests from expensive proxy logic.
