---
title: "Case study: URL shortener and distributed rate limiter"
description: Two classic designs end to end - ID generation, redirects and caching for a shortener; placement, algorithm and storage for a rate limiter.
minutes: 18
objectives:
  - Design a URL shortener with collision-free IDs, fast redirects and analytics
  - Compare ID generation schemes (hash, counter ranges, Snowflake)
  - Design a multi-tenant distributed rate limiter
---

## Explain it like I'm 10

This case study designs two classic systems. A URL shortener turns a long web address into a short code that redirects back. A distributed rate limiter caps how many requests each customer can make, even across many servers.

Think of a coat check. You hand over a long coat (the URL) and get a small numbered ticket (the short code). Later, showing the ticket gets your coat back (the redirect). To hand out tickets fast without fighting over one counter, each attendant takes a stack of 1,000 numbered tickets in advance. The rate limiter is the bouncer making sure nobody uses the coat check 200 times a minute.

Tiny example: with 62 possible characters (a to z, A to Z, 0 to 9), 7 characters give about 3.5 trillion different codes, plenty for 100 million new links a month for years.

Words to know:
- **Short code**: the small id at the end of a short link.
- **Redirect (301/302)**: an HTTP answer that sends the browser to another URL; 301 is cached, 302 is not.
- **Base62**: writing numbers with 62 letters and digits.
- **ID generation**: the method for creating unique ids.
- **Snowflake ID**: a 64-bit id built from time, machine number and a counter.
- **Rate limiter**: caps requests per key per time period.
- **Lua script (in Redis)**: a small program Redis runs as one uninterrupted step.
- **Fail open**: allowing requests when the limiter itself is down.

## URL shortener

**Requirements.** Create short link (optional custom alias, expiry), redirect, basic click analytics. 100M new links/month, 100:1 reads, p99 redirect < 50 ms, links never collide, 99.99% redirect availability.

**Estimates** (module 01): ~40 writes/s, ~4k reads/s avg, ~8k peak; 18 TB over 10 years with RF 3; 7 base62 chars cover 3.5 trillion codes.

**API.**

```text
POST /v1/links {url, alias?, expiresAt?}  Idempotency-Key  -> 201 {code, shortUrl}
GET  /{code}  -> 301/302 Location: <url>
```

301 is cached by browsers (fewer hits, lost analytics); 302/307 keeps every click visible. Most shorteners use 301 or 302 depending on whether analytics matter.

**Data model.** `links(code PK, url, owner_id, created_at, expires_at)`. Key-value access by code: DynamoDB/Cassandra or sharded Postgres both work.

**ID generation options.**

| Scheme | Pros | Cons |
|---|---|---|
| Hash(url) truncated to 7 chars | same URL → same code | collisions need retry; predictable |
| Global counter → base62 | no collisions | central counter bottleneck; enumerable |
| Counter **ranges** per app node (ZooKeeper/DB hands out blocks of 1M) | no coordination per request | gaps when a node dies (fine) |
| Snowflake-style 64-bit (time + machine + sequence) | decentralised, sortable | longer codes (~11 chars base62) |

**High level.**

```text
client -> CDN/edge (cache popular codes) -> redirect service -> Redis (code -> url) -> links DB
                                            \-> click event -> Kafka -> analytics (batch/stream)
create: API -> ID allocator (range) -> DB write -> (warm cache)
```

**Deep dives.** Hot links (edge caching with short TTL), abuse (malware scanning, rate limits on create), custom alias uniqueness (conditional insert), expiry (TTL in store + lazy check on read), analytics off the redirect path (async events).

```js run
// Base62 encoding of IDs handed out from per-node ranges.
const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
function base62(n) { let s = ""; do { s = alphabet[n % 62] + s; n = Math.floor(n / 62); } while (n > 0); return s; }
function allocator() { let next = 0; return size => { const start = next; next += size; return { start, end: start + size }; }; }
const alloc = allocator();
function node(name) { let range = alloc(1000), cur = range.start; return () => { if (cur >= range.end) { range = alloc(1000); cur = range.start; } return name + ":" + base62(cur++); }; }
const a = node("A"), b = node("B");
console.log(a(), a(), b(), a());
console.log("id 3.5e12 ->", base62(3.5e12), "(7 chars)");
```

## Distributed rate limiter

**Requirements.** Per API key and per IP limits, tiered plans (100/min free, 10k/min paid), low overhead (< 1 ms added), accurate within a few percent, works across 50 gateway replicas, headers for clients.

**Design.**

```text
client -> gateway replica (limiter filter) -> service
                |  Lua script: refill+take (token bucket) per key, atomic
                v
            Redis Cluster (keys sharded by api key; TTL on idle buckets)
rules config (plan -> limits) cached in-process, pushed on change
```

- Algorithm: token bucket (bursts) or sliding window counter; module 03.
- Atomicity: one Lua script per check (`EVALSHA`), keys `rl:{apiKey}`.
- Latency: co-locate Redis per region; pipeline; or local buckets that sync every 100 ms for very high QPS keys (approximate).
- Failure: Redis down → fail open with local fallback limits (protect the backend with concurrency limits anyway).
- Multi-region: per-region limits (limit/regions) or accept slight over-admission.
- Response: `429` + `Retry-After` + `RateLimit-*` headers.

## Exercise: Snowflake IDs

Build a 64-bit Snowflake-style ID with BigInt: 41 bits ms since a custom epoch, 10 bits machine id, 12 bits sequence. Print the ids for three calls in the same ms on machine 7 and one call in the next ms, then decode the machine and sequence of the third id.

```js exercise id=sd-snowflake
const EPOCH = 1_700_000_000_000n;
let lastMs = -1n, seq = 0n;
function nextId(nowMs, machine) {
  // TODO: reset seq when ms changes, else increment; id = (ms-EPOCH)<<22 | machine<<12 | seq
  return 0n;
}
const now = 1_700_000_123_456n;
const ids = [nextId(now, 7n), nextId(now, 7n), nextId(now, 7n), nextId(now + 1n, 7n)];
console.log(ids.map(String).join(" "));
const id = ids[2];
console.log("machine", String((id >> 12n) & 1023n), "seq", String(id & 4095n));
```

```text expect id=sd-snowflake
517812023296 517812023297 517812023298 517816217600
machine 7 seq 2
```

```js solution id=sd-snowflake
const EPOCH = 1_700_000_000_000n;
let lastMs = -1n, seq = 0n;
function nextId(nowMs, machine) {
  if (nowMs === lastMs) seq = (seq + 1n) & 4095n; else { seq = 0n; lastMs = nowMs; }
  return ((nowMs - EPOCH) << 22n) | (machine << 12n) | seq;
}
const now = 1_700_000_123_456n;
const ids = [nextId(now, 7n), nextId(now, 7n), nextId(now, 7n), nextId(now + 1n, 7n)];
console.log(ids.map(String).join(" "));
const id = ids[2];
console.log("machine", String((id >> 12n) & 1023n), "seq", String(id & 4095n));
```

## Interview check

**Q: 301 or 302 for redirects?**
> 301 is permanent and cached by browsers and proxies, reducing load but hiding repeat clicks from analytics and making changes hard. 302/307 keeps every click hitting you. Choose by whether analytics and editability matter.

**Q: How do you generate short codes without collisions at scale?**
> Allocate counter ranges to nodes (no per-request coordination, no collisions) and base62-encode; or Snowflake-style IDs. Hashing needs collision checks. Add a random offset or shuffle if codes must not be guessable.

**Q: How do you keep redirects fast?**
> Cache code → URL in Redis and at the CDN edge for hot links, keep the redirect service stateless and replicated, and move analytics to an async event stream.

**Q: Rate limiter: fail open or fail closed if Redis is down?**
> Usually fail open for general API traffic (availability), with local fallback limits and backend concurrency limits; fail closed for security-sensitive endpoints such as login or OTP.

**Q: How do you rate limit across regions?**
> Either split the quota per region (simple, slightly unfair), replicate counters asynchronously (over-admission bounded by lag), or route a tenant to a home region for limiting.
