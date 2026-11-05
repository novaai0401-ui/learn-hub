---
title: Cache-Control and CDNs
description: RFC 9111 freshness (max-age, s-maxage, Expires, heuristics, Age), the directives that matter (no-store, no-cache, private, public, must-revalidate, immutable, stale-while-revalidate), Vary, CDN keys, purging, and a freshness evaluator from scratch.
minutes: 18
objectives:
  - Compute freshness lifetime and decide fresh, stale or uncacheable
  - Pick Cache-Control for typical API responses
  - Operate a CDN in front of an API (keys, Vary, purge, surrogate headers)
---

## Explain it like I'm 10

Caching means keeping a copy of a response so the next request can be answered without asking the origin server again. The Cache-Control header tells browsers and CDNs how long a copy stays fresh and who may keep it.

Think of a fridge note on a carton of milk: "good until Friday". Before Friday you drink it without checking. After Friday you must check it is still fine before using it. Some cartons say "only for this family" (private), some say "do not store at all" (no-store).

Tiny example: Cache-Control: public, max-age=60 lets any cache reuse the answer for 60 seconds. private, no-cache means only the browser may store it and must check with the server before each use. A CDN close to users can serve the copy quickly, and can be told to throw copies away (purge) when data changes.

Words to know:
- **Cache**: a stored copy of a response.
- **Fresh / stale**: still usable without asking, versus needing a check.
- **max-age / s-maxage**: freshness time for any cache, and for shared caches.
- **no-store / no-cache**: never store, versus store but always check first.
- **private / public**: only the user's browser, versus any cache.
- **CDN**: a network of caching servers near users.
- **Purge**: removing cached copies on demand.
- **stale-while-revalidate**: serve the old copy while fetching a new one.

## The model (RFC 9111)

A cache stores a response and serves it while **fresh**: `age < freshness_lifetime`. When stale it must
**revalidate** (conditional request with the stored ETag, module 7/01) before reuse, except where
`stale-while-revalidate` / `stale-if-error` allow serving stale.

Freshness lifetime, first match wins:
1. `s-maxage=N` (shared caches only: CDNs, proxies)
2. `max-age=N`
3. `Expires` minus `Date`
4. heuristic: commonly 10% of (`Date` - `Last-Modified`) when the response is heuristically cacheable

`Age` is how long the response has been in caches already (a CDN adds it), so the browser's remaining
freshness is `max-age - Age`.

| Directive | Meaning |
|---|---|
| `no-store` | do not store anywhere (secrets, personal data) |
| `no-cache` | may store, but **must revalidate every time** before use (not "do not cache") |
| `private` | only the browser may store (per-user data) |
| `public` | shared caches may store, even with `Authorization` present |
| `max-age=N` / `s-maxage=N` | freshness for all / for shared caches |
| `must-revalidate` | once stale, never serve stale (even on errors) |
| `immutable` | will never change during freshness; skip revalidation on reload (fingerprinted URLs) |
| `stale-while-revalidate=N` | serve stale up to N s while refreshing in the background (RFC 5861) |
| `stale-if-error=N` | serve stale up to N s if the origin errors |

Responses to requests with `Authorization` are **not** stored by shared caches unless `public`,
`s-maxage` or `must-revalidate` allows it.

## Evaluator

```python run
def parse_cc(value):
    out = {}
    for part in filter(None, (p.strip() for p in value.split(","))):
        k, _, v = part.partition("=")
        out[k.lower()] = int(v) if v.isdigit() else True
    return out

def lifetime(cc, shared, date=None, expires=None, last_modified=None):
    if shared and "s-maxage" in cc:
        return cc["s-maxage"]
    if "max-age" in cc:
        return cc["max-age"]
    if expires is not None and date is not None:
        return max(0, expires - date)
    if last_modified is not None and date is not None:
        return (date - last_modified) // 10           # heuristic
    return 0

def show(label, cc_value, shared):
    cc = parse_cc(cc_value)
    print(f"{label:34} shared={shared!s:5} lifetime={lifetime(cc, shared)}")

show("public, max-age=60, s-maxage=600", "public, max-age=60, s-maxage=600", True)
show("public, max-age=60, s-maxage=600", "public, max-age=60, s-maxage=600", False)
print("heuristic, modified 10 days ago:", lifetime({}, True, date=864000, last_modified=0), "s (one day)")
```

## Recipes for APIs

| Response | Cache-Control |
|---|---|
| Per-user data (`/me`, orders) | `private, no-cache` + ETag (revalidate cheaply) or `no-store` if sensitive |
| Secrets, tokens, payment data | `no-store` |
| Public catalogue, rarely changes | `public, max-age=60, s-maxage=300, stale-while-revalidate=60` + ETag |
| Fingerprinted static asset `/app.3f9a.js` | `public, max-age=31536000, immutable` |
| Errors | usually `no-store` (or short); a cached 500 is a self-inflicted outage |

## CDNs in front of APIs

* **Cache key** = method + URL (+ headers named in `Vary`). Normalise query parameter order and strip
  tracking parameters, or each permutation is a miss.
* `Vary: Accept-Encoding` is normal. `Vary: Authorization` or `Cookie` makes per-user entries (rarely
  wanted on a shared cache): better to not cache per-user data at the CDN at all.
* **Surrogate controls**: `CDN-Cache-Control` (RFC 9213) or `Surrogate-Control` target the CDN only,
  letting you give the CDN a long TTL while browsers get `no-cache`.
* **Invalidation**: purge by URL, or by **surrogate keys / cache tags** (Fastly `Surrogate-Key`,
  Cloudflare `Cache-Tag`) so `product:42` purges every list and detail page containing it.
* Request collapsing (coalescing) protects the origin from stampedes on popular misses.
* Never let a CDN cache responses with `Set-Cookie`.

```http
HTTP/1.1 200 OK
Cache-Control: public, max-age=0, must-revalidate
CDN-Cache-Control: max-age=300, stale-while-revalidate=60
Surrogate-Key: product-42 category-lamps
ETag: "v7"
Vary: Accept-Encoding
```

## Behind the API: application caches

HTTP caching only helps for responses that are identical for many callers. Per-user or computed data is
usually cached **inside** the service, in Redis or memory, with the **cache-aside** pattern:

```python
async def get_product(pid):
    cached = await redis.get(f"product:{pid}")
    if cached:
        return json.loads(cached)                                  # hit
    row = await db.fetch_product(pid)                              # miss: load from the source of truth
    await redis.set(f"product:{pid}", json.dumps(row), ex=300 + random.randint(0, 30))   # TTL + jitter
    return row

async def update_product(pid, changes):
    await db.update_product(pid, changes)
    await redis.delete(f"product:{pid}")                           # invalidate AFTER the write commits
```

| Choice | Notes |
|---|---|
| cache-aside (above) | simplest; a miss costs one extra round trip; stale until TTL or delete |
| write-through | write the cache with the DB; never cold, but writes cost more and failures can diverge |
| invalidate vs update on write | **delete** the key: an update can race with a concurrent read-and-refill and leave old data |
| TTL jitter | keys created together expire together; jitter spreads the refill load |
| **stampede** (thundering herd) | a hot key expires and 1000 requests all miss and hit the DB: use a per-key lock or **single-flight** (one loader, others await it), or refresh early (probabilistic early expiration) |
| negative caching | cache "not found" briefly, or a scan of random IDs bypasses the cache entirely |

Two hard truths to say out loud: invalidation is the hard part ("delete after commit" still leaves a
small window, so keep TTLs as the backstop), and a cache is not a source of truth: the service must work
(slower) when Redis is empty or down.

```python run
import asyncio

DB_CALLS = 0

async def load_from_db(key):
    global DB_CALLS
    DB_CALLS += 1
    await asyncio.sleep(0)                       # yield, as real I/O would
    return f"value-of-{key}"

class SingleFlight:
    def __init__(self):
        self.cache, self.inflight = {}, {}

    async def get(self, key):
        if key in self.cache:
            return self.cache[key]
        if key not in self.inflight:             # first caller starts the load ...
            self.inflight[key] = asyncio.ensure_future(load_from_db(key))
        value = await self.inflight[key]         # ... everyone else awaits the same future
        self.cache[key] = value
        self.inflight.pop(key, None)
        return value

async def naive_get(cache, key):
    if key not in cache:
        cache[key] = await load_from_db(key)
    return cache[key]

async def main():
    global DB_CALLS
    plain = {}
    await asyncio.gather(*[naive_get(plain, "hot") for _ in range(100)])
    print("naive cache-aside, 100 concurrent misses -> DB calls:", DB_CALLS)
    DB_CALLS = 0
    sf = SingleFlight()
    values = await asyncio.gather(*[sf.get("hot") for _ in range(100)])
    print("single-flight,     100 concurrent misses -> DB calls:", DB_CALLS, "| all equal:", len(set(values)) == 1)

asyncio.run(main())
```

## Exercise: fresh, stale or uncacheable?

Implement `decide(cc_value, age, shared, date=None, expires=None, last_modified=None)` returning one of
`"uncacheable"` (`no-store`, or `private` in a shared cache), `"revalidate"` (`no-cache`), `"fresh"`,
`"stale-while-revalidate"` (within the SWR window after expiry) or `"stale"`. Use `parse_cc` and `lifetime`
(included).

```python exercise id=decide
def parse_cc(value):
    out = {}
    for part in filter(None, (p.strip() for p in value.split(","))):
        k, _, v = part.partition("=")
        out[k.lower()] = int(v) if v.isdigit() else True
    return out

def lifetime(cc, shared, date=None, expires=None, last_modified=None):
    if shared and "s-maxage" in cc:
        return cc["s-maxage"]
    if "max-age" in cc:
        return cc["max-age"]
    if expires is not None and date is not None:
        return max(0, expires - date)
    if last_modified is not None and date is not None:
        return (date - last_modified) // 10
    return 0

def decide(cc_value, age, shared, date=None, expires=None, last_modified=None):
    # TODO
    return "?"

print(decide("max-age=60", 30, False))
print(decide("max-age=60", 90, False))
print(decide("public, max-age=60, s-maxage=300", 120, True), decide("public, max-age=60, s-maxage=300", 120, False))
print(decide("private, max-age=600", 10, True), decide("private, max-age=600", 10, False))
print(decide("no-store", 0, False), decide("no-cache", 0, True))
print(decide("max-age=60, stale-while-revalidate=30", 75, True), decide("max-age=60, stale-while-revalidate=30", 95, True))
print(decide("", 500, True, date=10000, last_modified=0), decide("", 50, True, date=100, expires=130))
```

```text expect id=decide
fresh
stale
fresh stale
uncacheable fresh
uncacheable revalidate
stale-while-revalidate stale
fresh stale
```

```python solution id=decide
def parse_cc(value):
    out = {}
    for part in filter(None, (p.strip() for p in value.split(","))):
        k, _, v = part.partition("=")
        out[k.lower()] = int(v) if v.isdigit() else True
    return out

def lifetime(cc, shared, date=None, expires=None, last_modified=None):
    if shared and "s-maxage" in cc:
        return cc["s-maxage"]
    if "max-age" in cc:
        return cc["max-age"]
    if expires is not None and date is not None:
        return max(0, expires - date)
    if last_modified is not None and date is not None:
        return (date - last_modified) // 10
    return 0

def decide(cc_value, age, shared, date=None, expires=None, last_modified=None):
    cc = parse_cc(cc_value)
    if "no-store" in cc or (shared and "private" in cc):
        return "uncacheable"
    if "no-cache" in cc:
        return "revalidate"
    life = lifetime(cc, shared, date, expires, last_modified)
    if age < life:
        return "fresh"
    swr = cc.get("stale-while-revalidate", 0)
    if age < life + swr:
        return "stale-while-revalidate"
    return "stale"

print(decide("max-age=60", 30, False))
print(decide("max-age=60", 90, False))
print(decide("public, max-age=60, s-maxage=300", 120, True), decide("public, max-age=60, s-maxage=300", 120, False))
print(decide("private, max-age=600", 10, True), decide("private, max-age=600", 10, False))
print(decide("no-store", 0, False), decide("no-cache", 0, True))
print(decide("max-age=60, stale-while-revalidate=30", 75, True), decide("max-age=60, stale-while-revalidate=30", 95, True))
print(decide("", 500, True, date=10000, last_modified=0), decide("", 50, True, date=100, expires=130))
```

## Exercise: a CDN cache key

Write `cache_key(method, url, vary, headers)` the way an edge would: `None` for anything but `GET`/`HEAD`
(HEAD shares GET's key, so use `GET`), `None` when `vary` contains `*`; lower-case the host; drop query
parameters starting with `utm_` and `fbclid`; sort the remaining parameters (by name, then value); then
append each header named in `vary` (lower-cased name, sorted by name) as `name=value`, with a missing header
as an empty value. Join with `|`.

```python exercise id=cachekey
from urllib.parse import urlsplit, parse_qsl, urlencode

def cache_key(method, url, vary, headers):
    # TODO
    return None

h = {"accept-encoding": "br", "accept": "application/json"}
print(cache_key("GET", "https://API.example.com/products?b=2&a=1&utm_source=x", [], h))
print(cache_key("HEAD", "https://api.example.com/products?a=1&b=2", [], h))
print(cache_key("GET", "https://api.example.com/products?a=1&fbclid=z&b=2", ["Accept-Encoding"], h))
print(cache_key("GET", "https://api.example.com/report", ["Accept", "Accept-Language"], h))
print(cache_key("POST", "https://api.example.com/products", [], h), cache_key("GET", "https://api.example.com/x", ["*"], h))
```

```text expect id=cachekey
GET|api.example.com|/products?a=1&b=2
GET|api.example.com|/products?a=1&b=2
GET|api.example.com|/products?a=1&b=2|accept-encoding=br
GET|api.example.com|/report|accept=application/json|accept-language=
None None
```

```python solution id=cachekey
from urllib.parse import urlsplit, parse_qsl, urlencode

def cache_key(method, url, vary, headers):
    if method not in ("GET", "HEAD") or "*" in vary:
        return None
    parts = urlsplit(url)
    params = sorted((k, v) for k, v in parse_qsl(parts.query)
                    if not k.startswith("utm_") and k != "fbclid")
    path = parts.path + ("?" + urlencode(params) if params else "")
    key = ["GET", parts.hostname.lower(), path]
    for name in sorted(n.lower() for n in vary):
        key.append(f"{name}={headers.get(name, '')}")
    return "|".join(key)

h = {"accept-encoding": "br", "accept": "application/json"}
print(cache_key("GET", "https://API.example.com/products?b=2&a=1&utm_source=x", [], h))
print(cache_key("HEAD", "https://api.example.com/products?a=1&b=2", [], h))
print(cache_key("GET", "https://api.example.com/products?a=1&fbclid=z&b=2", ["Accept-Encoding"], h))
print(cache_key("GET", "https://api.example.com/report", ["Accept", "Accept-Language"], h))
print(cache_key("POST", "https://api.example.com/products", [], h), cache_key("GET", "https://api.example.com/x", ["*"], h))
```

Without normalisation `?b=2&a=1` and `?a=1&b=2` are two cache entries for one representation; with
`Vary: *` (RFC 9111) a stored response can never be reused at all. Sorting parameters is only safe when your
API treats them as unordered; say so in the style guide.

## Interview check

**Q: `no-cache` vs `no-store`?**
> `no-store`: never store the response. `no-cache`: storing is allowed but every reuse must be revalidated with the origin (a cheap 304 when unchanged). `no-cache` plus an ETag is ideal for per-user data that changes unpredictably.

**Q: `max-age` vs `s-maxage`?**
> `max-age` applies to all caches; `s-maxage` overrides it for shared caches (CDNs, proxies) only. Use it to give the CDN a longer TTL than browsers, combined with purging on change.

**Q: How do you cache an API at a CDN without leaking user data?**
> Only cache responses that are identical for all users (`public`/`s-maxage`), never responses that depend on `Authorization` or cookies (or mark them `private`). Normalise cache keys, keep `Vary` minimal, never cache `Set-Cookie`, and purge with surrogate keys on writes.

**Q: What does `stale-while-revalidate` buy you?**
> Latency: after expiry, caches serve the stale copy immediately for N seconds while refreshing in the background, so users never wait on the origin for popular resources. `stale-if-error` similarly masks origin outages.

**Q: How do you invalidate cached list pages when one product changes?**
> Tag responses with surrogate keys (`product-42`, `category-lamps`) and purge by tag on write; or keep TTLs short with SWR. Purging individual URLs does not scale to all the list/filter variants containing the item.
