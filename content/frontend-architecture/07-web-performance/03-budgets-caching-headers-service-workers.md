---
title: Bundle budgets, caching headers and service workers
description: Enforcing performance budgets in CI, HTTP caching semantics (Cache-Control, validators, immutable, stale-while-revalidate, CDN directives), a cache-decision simulator, and service worker caching strategies with their update pitfalls.
minutes: 18
objectives:
  - Define and enforce bundle and metric budgets in CI
  - Choose Cache-Control headers for HTML, hashed assets and APIs, and predict browser cache behaviour
  - Implement cache-first, network-first and stale-while-revalidate service worker strategies
  - Avoid service worker update and versioning traps
---

## Explain it like I'm 10

Three tools to keep a site fast. Budgets stop pages from slowly getting bigger. Caching headers tell browsers and CDNs how long to keep files. Service workers are scripts that can serve files even when offline.

**Picture it:** a school bag weight limit checked at the gate (budget). Labels on lunchbox food: "eat within a year, never changes" for a sealed snack, versus "check with the cook first" for today's soup (caching headers). A service worker is a helper standing at the classroom door who can hand you a stored copy if the kitchen is closed.

**Tiny example:** a CI check fails if the main bundle goes over 170 KB compressed. A hashed file `app.a1b2.js` is sent with `Cache-Control: max-age=31536000, immutable`. The HTML page gets `no-cache`, meaning "always check with the server", so new releases are found quickly.

**Words to know:**
- **Performance budget**: a limit on size or timing enforced automatically.
- **Cache-Control**: the header controlling caching.
- **max-age**: seconds a response stays fresh.
- **immutable**: the file will never change.
- **ETag / validator**: a version tag used to ask "has this changed?".
- **stale-while-revalidate**: use the old copy while fetching a new one.
- **Service worker**: a background script intercepting network requests.

## Budgets

A budget is a limit the build is not allowed to exceed, checked on every PR:

- **Quantity budgets**: initial JS (compressed) per route, total CSS, image bytes, number of requests, third-party bytes.
- **Timing budgets** (lab, Lighthouse CI): LCP, TBT on a throttled profile.
- **Field SLOs** (RUM): p75 LCP/INP/CLS per route, alerting on regressions after deploys.

Tools: `size-limit` or `bundlesize` (JS bytes), webpack `performance.maxEntrypointSize`/`maxAssetSize` with `hints: "error"`, Lighthouse CI assertions, bundle analyzer diffs posted as PR comments (e.g. via a CI step comparing stats.json to main).

```js run
// A CI budget check over a build's stats (gzipped bytes per route's initial JS).
const budgets = { "/": 170_000, "/search": 200_000, "/checkout": 150_000, "*": 180_000 };
const main = { "/": 158_000, "/search": 190_400, "/checkout": 120_000, "/account": 140_000 };
const pr   = { "/": 161_500, "/search": 214_900, "/checkout": 121_000, "/account": 199_000 };
let failed = 0;
for (const route of Object.keys(pr)) {
  const limit = budgets[route] ?? budgets["*"];
  const delta = pr[route] - (main[route] ?? 0);
  const status = pr[route] > limit ? "FAIL" : delta > 10_000 ? "WARN +10kB" : "ok";
  if (status === "FAIL") failed++;
  console.log(`${route.padEnd(10)} ${(pr[route] / 1000).toFixed(1).padStart(6)} kB  budget ${(limit / 1000).toFixed(0)} kB  delta ${delta >= 0 ? "+" : ""}${(delta / 1000).toFixed(1)} kB  ${status}`);
}
console.log(failed ? `exit 1 (${failed} over budget)` : "exit 0");
```

Budgets only work with an owner and a process: who can raise one, and what the team does when it fails (remove, lazy-load, or justify and raise in a reviewed PR).

## HTTP caching

| Resource | Header | Why |
|---|---|---|
| Hashed assets `main.3f9a1c.js` | `Cache-Control: public, max-age=31536000, immutable` | the URL changes when content changes; `immutable` skips revalidation on reload |
| HTML documents | `Cache-Control: no-cache` (+ `ETag`) | always revalidate so users get the latest asset URLs; 304 if unchanged |
| Personalised HTML/API | `Cache-Control: private, no-cache` or `no-store` for sensitive data | not stored by shared caches |
| Semi-static API | `Cache-Control: public, max-age=60, stale-while-revalidate=600` | fast responses, background refresh |
| CDN-only TTL | `CDN-Cache-Control: max-age=300` or `s-maxage=300` | shared cache keeps it longer than browsers |

Semantics to get right: `no-cache` means "store, but revalidate before use"; `no-store` means "do not store". `max-age` counts from the response's generation (minus `Age`). Validators: `ETag` + `If-None-Match`, `Last-Modified` + `If-Modified-Since`, answered by `304 Not Modified` without a body.

```js run
// Browser cache decision for a stored response at time `now` (seconds).
function decide(entry, now, { reload = false } = {}) {
  const cc = Object.fromEntries(entry.cacheControl.split(",").map(s => s.trim().split("=")).map(([k, v]) => [k, v === undefined ? true : Number(v)]));
  if (cc["no-store"]) return "network (not stored)";
  const age = now - entry.storedAt + (entry.age ?? 0);
  const fresh = cc["max-age"] !== undefined && age < cc["max-age"];
  if (cc["no-cache"]) return entry.etag ? "revalidate (If-None-Match) -> 304 or 200" : "network";
  if (fresh && reload && !cc.immutable) return "revalidate (user reload)";
  if (fresh) return "cache hit (no request)";
  if (cc["stale-while-revalidate"] !== undefined && age < cc["max-age"] + cc["stale-while-revalidate"]) return "serve stale + background revalidate";
  return entry.etag ? "revalidate (stale) -> 304 or 200" : "network";
}
const asset = { cacheControl: "public, max-age=31536000, immutable", storedAt: 0 };
const html = { cacheControl: "no-cache", storedAt: 0, etag: '"v42"' };
const api = { cacheControl: "public, max-age=60, stale-while-revalidate=600", storedAt: 0, etag: '"a1"' };
console.log("asset after a day:       ", decide(asset, 86400));
console.log("asset on reload:         ", decide(asset, 10, { reload: true }));
console.log("html after 5 s:          ", decide(html, 5));
console.log("api at 30 s:             ", decide(api, 30));
console.log("api at 300 s:            ", decide(api, 300));
console.log("api at 1000 s:           ", decide(api, 1000));
```

```js exercise id=headers
// Implement headersFor(path): return the Cache-Control header for a deployed SPA.
// - paths matching /\.[0-9a-f]{8,}\.(js|css|woff2|avif|webp|png|svg)$/  -> "public, max-age=31536000, immutable"
// - "/" or any path ending in ".html"                                   -> "no-cache"
// - "/sw.js"                                                            -> "no-cache"   (check before the rest)
// - paths starting with "/api/me"                                       -> "private, no-store"
// - other "/api/" paths                                                 -> "public, max-age=60, stale-while-revalidate=300"
// - anything else                                                       -> "public, max-age=3600"
function headersFor(path) {
  // TODO
  return "";
}
["/static/main.3f9a1c2b.js", "/", "/sw.js", "/api/me/profile", "/api/products", "/favicon.ico", "/about.html"]
  .forEach(p => console.log(`${p} -> ${headersFor(p)}`));
```

```text expect id=headers
/static/main.3f9a1c2b.js -> public, max-age=31536000, immutable
/ -> no-cache
/sw.js -> no-cache
/api/me/profile -> private, no-store
/api/products -> public, max-age=60, stale-while-revalidate=300
/favicon.ico -> public, max-age=3600
/about.html -> no-cache
```

```js solution id=headers
function headersFor(path) {
  if (path === "/sw.js") return "no-cache";
  if (/\.[0-9a-f]{8,}\.(js|css|woff2|avif|webp|png|svg)$/.test(path)) return "public, max-age=31536000, immutable";
  if (path === "/" || path.endsWith(".html")) return "no-cache";
  if (path.startsWith("/api/me")) return "private, no-store";
  if (path.startsWith("/api/")) return "public, max-age=60, stale-while-revalidate=300";
  return "public, max-age=3600";
}
["/static/main.3f9a1c2b.js", "/", "/sw.js", "/api/me/profile", "/api/products", "/favicon.ico", "/about.html"]
  .forEach(p => console.log(`${p} -> ${headersFor(p)}`));
```

## Service workers

A service worker is a script that sits between the page and the network for its scope, intercepting `fetch` events. It enables offline, precaching, custom caching strategies, push and background sync. Workbox provides the strategies:

```js
// sw.js (Workbox 7)
import { precacheAndRoute } from "workbox-precaching";
import { registerRoute } from "workbox-routing";
import { StaleWhileRevalidate, NetworkFirst, CacheFirst } from "workbox-strategies";
precacheAndRoute(self.__WB_MANIFEST);                          // hashed build assets, injected at build
registerRoute(({ request }) => request.mode === "navigate", new NetworkFirst({ cacheName: "pages", networkTimeoutSeconds: 3 }));
registerRoute(({ url }) => url.pathname.startsWith("/api/catalog"), new StaleWhileRevalidate({ cacheName: "catalog" }));
registerRoute(({ request }) => request.destination === "image", new CacheFirst({ cacheName: "images" }));
```

```js run
// Strategies over a fake network and cache, to see which response the page gets.
function makeEnv(online, serverVersion) {
  const cache = new Map([["/api/catalog", "catalog v1 (cached)"]]);
  const network = async url => { if (!online) throw new Error("offline"); return `${url.split("/").pop()} v${serverVersion} (network)`; };
  return { cache, network };
}
const strategies = {
  cacheFirst: async (url, { cache, network }) => cache.get(url) ?? (async () => { const r = await network(url); cache.set(url, r); return r; })(),
  networkFirst: async (url, { cache, network }) => { try { const r = await network(url); cache.set(url, r); return r; } catch { return cache.get(url) ?? "offline page"; } },
  staleWhileRevalidate: async (url, env) => {
    const cached = env.cache.get(url);
    const refresh = env.network(url).then(r => { env.cache.set(url, r); return r; }).catch(() => null);
    if (cached) { await refresh; return cached; }     // serve cached now; cache updated for next time
    return (await refresh) ?? "offline page";
  },
};
for (const online of [true, false]) {
  for (const [name, s] of Object.entries(strategies)) {
    const env = makeEnv(online, 2);
    const first = await s("/api/catalog", env);
    const next = env.cache.get("/api/catalog");
    console.log(`${online ? "online " : "offline"} ${name.padEnd(20)} page gets: ${first.padEnd(22)} cache now: ${next}`);
  }
}
```

Traps that cause real incidents:

- **The SW file itself must not be cached long.** Serve `sw.js` with `no-cache`; browsers also bypass the HTTP cache for SW update checks by default (`updateViaCache: "imports"`), and check at least every 24 hours.
- **Update lifecycle**: a new SW installs, then **waits** until all tabs using the old one close. Users can run old code for days. Use a "new version available, reload" prompt with `skipWaiting()` + `clients.claim()` on confirm, rather than unconditionally skipping (which can mix old pages with new cached assets).
- **Kill switch**: ship a no-op SW that unregisters itself (`self.registration.unregister()`) at the same URL if you need to remove a broken one; you cannot remove it from the server side otherwise.
- **Caching HTML cache-first** pins users to an old app shell forever. Navigations should be network-first (or SWR with a version check).
- **Opaque responses** (cross-origin without CORS) have unknown size and are padded heavily in quota accounting.

## Interview check

**Q: What headers do you set for HTML and for hashed assets?**
> Hashed assets: `public, max-age=31536000, immutable`, because content changes produce new URLs. HTML: `no-cache` with an ETag, so the browser always revalidates and picks up new asset URLs, usually answered with a cheap 304.

**Q: `no-cache` vs `no-store`?**
> `no-cache` allows storing but requires revalidation before each use. `no-store` forbids storing at all; use it for sensitive personalised responses.

**Q: How does `stale-while-revalidate` behave?**
> After `max-age` expires, within the SWR window the cache serves the stale response immediately and revalidates in the background, so the next request is fresh. Beyond the window it must revalidate before use.

**Q: Users are stuck on an old version after deploys. You use a service worker. Why?**
> The new worker is waiting for all tabs controlled by the old one to close, or HTML is served cache-first from the SW, or `sw.js` was cached by a CDN. Serve `sw.js` with `no-cache`, use network-first for navigations, prompt users to reload and call `skipWaiting` on confirmation, and keep a kill-switch worker ready.

**Q: How do you enforce a performance budget?**
> Define per-route limits for initial JS, CSS, images and third parties, check them in CI on every PR (size-limit, webpack performance hints, Lighthouse CI), post diffs to the PR, and back them with RUM SLOs and an ownership process for exceptions.
