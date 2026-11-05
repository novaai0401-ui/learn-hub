---
title: CDNs and edge caching
description: Pull vs push CDNs, cache keys, Cache-Control semantics, invalidation, origin shielding and edge compute.
minutes: 13
objectives:
  - Explain how a pull CDN serves, misses and revalidates
  - Write correct Cache-Control headers for static assets, HTML and APIs
  - Use versioned URLs, surrogate keys and origin shield to protect the origin
---

## Explain it like I'm 10

A CDN is a network of servers spread around the world that keeps copies of your files close to users. A visitor in Tokyo gets the picture from a nearby server instead of one across the ocean, so pages load faster and your main server does less work.

Think of a bakery chain. The main bakery (the origin) bakes the bread, and little corner shops in every town keep loaves on the shelf. If a shop runs out, it asks the main bakery for more. A label on each loaf says how long it stays fresh before the shop must check again.

Tiny example: a file named app.3f9a.js can sit on shelves for a year, because a new version gets a new name. The home page is checked every time, but the shop just asks "has it changed?" and usually hears "no".

Words to know:
- **CDN**: content delivery network, a worldwide set of caching servers.
- **Origin**: your own server that holds the real content.
- **PoP**: point of presence, one CDN location.
- **Cache-Control**: the header that says who may store a response and for how long.
- **Cache key**: the label used to decide if two requests want the same stored copy.
- **Invalidation (purge)**: telling the CDN to throw away a stored copy.
- **Origin shield**: one middle CDN layer that collects misses so the origin is asked once.
- **Edge compute**: small programs that run on CDN servers.

## How a CDN works

```text
user -> nearest PoP (anycast / GeoDNS)
          | hit  -> return cached object
          | miss -> origin shield (regional mid-tier) -> origin
```

- **Pull CDN:** fetches from origin on first miss and caches per `Cache-Control`. The default for web.
- **Push CDN:** you upload content ahead of time (large media, software downloads).
- **Origin shield:** one mid-tier PoP collapses misses from all edges, so the origin sees one request per object instead of one per PoP.

## Cache-Control you must know

| Asset | Header | Why |
|---|---|---|
| Hashed static files `app.3f9a.js` | `public, max-age=31536000, immutable` | the URL changes when content changes |
| HTML shell | `no-cache` (or `max-age=0, must-revalidate`) | always revalidate with ETag; cheap 304 |
| Public API list | `public, s-maxage=60, stale-while-revalidate=30` | CDN caches 60 s, serves stale while refreshing |
| Personalised data | `private, no-store` or `private, max-age=0` | must never be cached by shared caches |

`no-cache` means "store but revalidate", `no-store` means "never store". `s-maxage` applies to shared caches only. `Vary: Accept-Encoding` adds the header to the cache key; `Vary: Cookie` effectively disables CDN caching.

**Cache key:** host + path + selected query params + `Vary` headers. Strip tracking params (`utm_*`) or every campaign link is a miss.

**Invalidation:** prefer versioned URLs (no purge needed). For HTML/API use surrogate keys / cache tags (purge everything tagged `product:42`), or short TTL + `stale-while-revalidate`.

```js run
// Simulate an edge cache with max-age and stale-while-revalidate (time in seconds).
function edge(maxAge, swr) {
  let entry = null, originHits = 0;
  return function get(now) {
    if (entry) {
      const age = now - entry.at;
      if (age < maxAge) return "HIT";
      if (age < maxAge + swr) { entry = { at: now }; originHits++; return "STALE (bg refresh)"; }
    }
    entry = { at: now }; originHits++; return "MISS";
  };
}
const get = edge(60, 30);
for (const t of [0, 10, 59, 70, 80, 200]) console.log(`t=${t}`, get(t));
```

> Simplified: the background refresh completes instantly. Real CDNs also coalesce concurrent misses ("request collapsing") so a popular object does not stampede the origin.

## Edge compute

Edge functions (Cloudflare Workers, Lambda@Edge, Vercel/Next.js middleware) run at PoPs: auth checks, A/B bucketing, redirects, geolocation, personalising cached HTML. Limits: short CPU time, limited APIs, data far away unless replicated.

## Exercise: build a cache key

Normalise a URL into a cache key: lowercase host, keep only allow-listed query params sorted by name, and append the `Accept-Encoding` value because of `Vary`. Print keys for the requests; the first two must collide.

```js exercise id=sd-cache-key
const allow = ["page", "lang"];
function cacheKey(url, headers) {
  // TODO return "host/path?a=1&b=2|enc"
  return url;
}
console.log(cacheKey("https://Shop.example.com/list?utm_source=x&page=2&lang=en", { "accept-encoding": "br" }));
console.log(cacheKey("https://shop.example.com/list?lang=en&page=2", { "accept-encoding": "br" }));
console.log(cacheKey("https://shop.example.com/list?page=2", { "accept-encoding": "gzip" }));
```

```text expect id=sd-cache-key
shop.example.com/list?lang=en&page=2|br
shop.example.com/list?lang=en&page=2|br
shop.example.com/list?page=2|gzip
```

```js solution id=sd-cache-key
const allow = ["page", "lang"];
function cacheKey(url, headers) {
  const u = new URL(url);
  const params = [...u.searchParams.entries()]
    .filter(([k]) => allow.includes(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join("&");
  return `${u.host.toLowerCase()}${u.pathname}?${params}|${headers["accept-encoding"] || ""}`;
}
console.log(cacheKey("https://Shop.example.com/list?utm_source=x&page=2&lang=en", { "accept-encoding": "br" }));
console.log(cacheKey("https://shop.example.com/list?lang=en&page=2", { "accept-encoding": "br" }));
console.log(cacheKey("https://shop.example.com/list?page=2", { "accept-encoding": "gzip" }));
```

## Interview check

**Q: How do you deploy a new front-end build without stale assets?**
> Content-hashed filenames with a one-year immutable cache, and an HTML entry served with `no-cache` so it revalidates and points to the new hashes. Keep old assets available for a while for clients still running the old HTML.

**Q: `no-cache` vs `no-store`?**
> `no-cache` allows storing but requires revalidation before use (ETag → 304). `no-store` forbids storing at all, for sensitive data.

**Q: What does an origin shield buy you?**
> Misses from hundreds of edge PoPs collapse into one regional tier, cutting origin load and improving hit ratio for long-tail content.

**Q: How would you cache a personalised page?**
> Cache the shared shell at the CDN and fetch personalised fragments client-side or via edge composition; or vary on a small bucket (country, A/B group), never on the session cookie.

**Q: What is `stale-while-revalidate` good for?**
> Users get a fast cached response while the CDN refreshes in the background, hiding origin latency; bounded staleness is the cost.
