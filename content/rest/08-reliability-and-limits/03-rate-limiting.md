---
title: Rate limiting
description: Fixed window, sliding log, sliding window counter, token bucket and leaky bucket compared; 429 with Retry-After; the IETF RateLimit-Policy and RateLimit headers; distributed limits with Redis; and a FastAPI middleware with an injected clock.
minutes: 20
objectives:
  - Implement token bucket and sliding-window counter limiters
  - Return 429 with Retry-After and RateLimit headers
  - Design limits for a real API (keys, tiers, cost, distribution)
---

## Explain it like I'm 10

Rate limiting caps how many requests a client may make in a period of time. It protects the API from overload and keeps things fair between users. There are several counting methods, each with its own quirks.

Think of a sweet jar with tokens. Each child gets a cup that refills with one token every minute, up to five tokens. Each sweet costs one token. You can grab a few quickly if your cup is full, but you cannot eat 100 at once. When the cup is empty, you hear "come back later".

Tiny example: a limit of 5 requests per minute. The 6th request gets 429 Too Many Requests with Retry-After: 20. A simple "per calendar minute" counter lets someone send 5 at 0:59 and 5 more at 1:00, a burst of 10 in two seconds.

When many servers share a limit, they need a shared counter, such as Redis.

Words to know:
- **Rate limit**: a cap on requests per time period.
- **Fixed window**: count per fixed block of time.
- **Sliding window / sliding log**: count over the last rolling period.
- **Token bucket**: tokens refill steadily; each request spends one.
- **Leaky bucket**: requests drain out at a steady rate.
- **429 Too Many Requests**: the status for being over the limit.
- **RateLimit headers**: headers telling clients their limit and what is left.
- **Redis**: a fast shared data store often used for counters.

## Why and what

Rate limits protect availability (one client cannot starve others), cost, and security (credential
stuffing, scraping: OWASP API4 "unrestricted resource consumption"). Decide:
* **Who**: per API key / user / OAuth client / tenant; per IP only for anonymous traffic (NAT and IPv6
  make IPs a poor identity).
* **What**: requests, or **cost units** (a bulk call or a search costs more; GitHub's GraphQL API uses
  points).
* **Window and burst**: "100 per minute, bursts of 20".

| Algorithm | Idea | Pros | Cons |
|---|---|---|---|
| Fixed window | count per calendar minute | trivial, one counter | 2x burst at window edges |
| Sliding log | store every timestamp | exact | memory per request |
| Sliding window counter | weight the previous window's count | ~exact, two counters | approximation |
| Token bucket | tokens refill at rate r up to capacity b; a request takes one | allows bursts, smooth average | two values per key |
| Leaky bucket (queue) | requests drain at a fixed rate | smooth output | adds latency, queues |

## Token bucket with an injected clock

```python run
class TokenBucket:
    def __init__(self, rate, capacity):
        self.rate, self.capacity = rate, capacity
        self.tokens, self.updated = capacity, 0.0

    def allow(self, now, cost=1):
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.rate)
        self.updated = now
        if self.tokens >= cost:
            self.tokens -= cost
            return True, 0.0
        return False, (cost - self.tokens) / self.rate          # seconds until enough tokens

b = TokenBucket(rate=1.0, capacity=3)                           # 1 req/s, bursts of 3
for t in [0, 0, 0, 0, 0.5, 1.0, 2.5, 2.5, 2.5]:
    ok, wait = b.allow(t)
    print(f"t={t:<4} {'200' if ok else '429'} tokens={b.tokens:.2f} retry_after={wait:.2f}")
```

## Fixed window edge burst

```python run
def fixed_window(requests, limit, window):
    counts, out = {}, []
    for t in requests:
        w = int(t // window)
        counts[w] = counts.get(w, 0) + 1
        out.append(counts[w] <= limit)
    return out

reqs = [59.0 + i * 0.1 for i in range(10)] + [60.0 + i * 0.1 for i in range(10)]
allowed = fixed_window(reqs, limit=10, window=60)
print("limit 10/min, allowed within 2 seconds:", sum(allowed))      # 20: double the intended rate
```

## Telling clients

On rejection: **429 Too Many Requests** with `Retry-After` (seconds) and a Problem Details body. On every
response, tell clients their budget so well-behaved ones slow down before hitting the wall. The IETF draft
`draft-ietf-httpapi-ratelimit-headers` (revision 11, 2026, still a draft) defines two structured fields:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 12
RateLimit-Policy: "default";q=100;w=60
RateLimit: "default";r=0;t=12
Content-Type: application/problem+json

{"type": "https://example.com/probs/rate-limited", "title": "Too Many Requests", "status": 429}
```

`q` is the quota and `w` the window in seconds (both on `RateLimit-Policy`); `r` is the remaining quota and
`t` the "effective window", the seconds within which the client may use no more than `r` (in practice the
time until the quota resets). Optional parameters: `qu` (quota unit: `"requests"` by default,
`"content-bytes"`, `"concurrent-requests"`) and `pk` (a partition key, a byte sequence). Both fields are
Structured Field Lists, so several policies can be advertised at once:
`RateLimit-Policy: "burst";q=100;w=60, "daily";q=1000;w=86400`. When `Retry-After` is also present, it
takes precedence over `t` (draft section 7). Older
drafts and many APIs use `RateLimit-Limit` / `RateLimit-Remaining` / `RateLimit-Reset`, or GitHub's
`X-RateLimit-*`. Check the current draft before adopting the exact syntax.

## FastAPI middleware

```python run
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

class TokenBucket:
    def __init__(self, rate, capacity):
        self.rate, self.capacity, self.tokens, self.updated = rate, capacity, capacity, 0.0
    def allow(self, now):
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.rate)
        self.updated = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True, 0
        return False, (1 - self.tokens) / self.rate

app = FastAPI()
app.state.now = 0.0
BUCKETS = {}

@app.middleware("http")
async def rate_limit(request: Request, call_next):
    key = request.headers.get("x-api-key", "anon")
    bucket = BUCKETS.setdefault(key, TokenBucket(rate=0.5, capacity=2))      # 30/min, burst 2
    ok, wait = bucket.allow(app.state.now)
    policy = '"default";q=2;w=4'
    if not ok:
        secs = max(1, round(wait))
        return JSONResponse({"type": "about:blank", "title": "Too Many Requests", "status": 429},
                            status_code=429, media_type="application/problem+json",
                            headers={"Retry-After": str(secs), "RateLimit-Policy": policy,
                                     "RateLimit": f'"default";r=0;t={secs}'})
    response = await call_next(request)
    response.headers["RateLimit-Policy"] = policy
    response.headers["RateLimit"] = f'"default";r={int(bucket.tokens)};t=0'
    return response

@app.get("/things")
async def things():
    return {"ok": True}

async def main():
    async with client(app) as c:
        for t, key in [(0, "a"), (0, "a"), (0, "a"), (0, "b"), (2, "a")]:
            app.state.now = t
            r = await c.get("/things", headers={"x-api-key": key})
            print(t, key, r.status_code, r.headers.get("retry-after"), r.headers["ratelimit"])

asyncio.run(main())
```

## Distributed limits

Several API instances need a shared counter. The usual answer is **Redis** with an atomic Lua script
(token bucket or sliding window) keyed by client, or the gateway's built-in limiter (Kong, Envoy's global
rate limit service, AWS API Gateway usage plans, Cloudflare). Trade-offs: a central store adds a network
hop and a failure mode (fail open or closed?); local limits per instance (limit / N) are cheap but
uneven. Many systems combine both: generous local limits plus a global one.

```lua
-- Redis token bucket (sketch): KEYS[1]=bucket, ARGV = rate, capacity, now, cost
local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(b[1]) or tonumber(ARGV[2])
local ts = tonumber(b[2]) or tonumber(ARGV[3])
tokens = math.min(tonumber(ARGV[2]), tokens + (tonumber(ARGV[3]) - ts) * tonumber(ARGV[1]))
local ok = tokens >= tonumber(ARGV[4])
if ok then tokens = tokens - tonumber(ARGV[4]) end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', ARGV[3])
redis.call('EXPIRE', KEYS[1], 3600)
return ok and 1 or 0
```

## Exercise: sliding window counter

Implement `SlidingWindow(limit, window).allow(now)`: estimate = `prev_count * (1 - elapsed/window) +
curr_count`, where `elapsed` is the time since the current window started. Allow (and count) when
`estimate < limit`. When time moves into the next window, the current count becomes the previous one; if
it skips more than one window, the previous count is 0. The limiter starts with 8 requests already
counted in window `[0, 60)`.

```python exercise id=sliding
class SlidingWindow:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.start, self.prev, self.curr = 0, 0, 0

    def allow(self, now):
        # TODO
        return True

sw = SlidingWindow(limit=10, window=60)
sw.curr = 8                                     # 8 requests during [0, 60)
print([sw.allow(t) for t in [75, 75, 75, 75, 75, 105, 125]])
print(sw.start, sw.prev, sw.curr)
```

```text expect id=sliding
[True, True, True, True, False, True, True]
120 5 1
```

```python solution id=sliding
class SlidingWindow:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.start, self.prev, self.curr = 0, 0, 0

    def allow(self, now):
        window_start = now // self.window * self.window
        if window_start != self.start:
            self.prev = self.curr if window_start - self.start == self.window else 0
            self.curr, self.start = 0, window_start
        elapsed = now - self.start
        estimate = self.prev * (1 - elapsed / self.window) + self.curr
        if estimate < self.limit:
            self.curr += 1
            return True
        return False

sw = SlidingWindow(limit=10, window=60)
sw.curr = 8
print([sw.allow(t) for t in [75, 75, 75, 75, 75, 105, 125]])
print(sw.start, sw.prev, sw.curr)
```

By hand: at t=75 the previous window weighs 0.75, so 8 x 0.75 = 6; requests are allowed at estimates 6,
7, 8, 9 and refused at 10. At t=105 the weight is 0.25: 2 + 4 = 6, allowed. At t=125 a new window starts
with prev = 5.

## Exercise: a cost-based token bucket

Write `TokenBucket(rate, capacity).allow(now, cost=1)` returning `(ok, retry_after)`: refill
`(now - updated) * rate` tokens (never above `capacity`); if `cost > capacity` the request can **never**
succeed, so return `(False, None)` (tell the client to split the request, do not tell it to wait); if
enough tokens, deduct `cost` and return `(True, 0)`; otherwise `(False, seconds until cost tokens exist)`.

```python exercise id=bucket
class TokenBucket:
    def __init__(self, rate, capacity):
        self.rate, self.capacity = rate, capacity
        self.tokens, self.updated = capacity, 0.0

    def allow(self, now, cost=1):
        # TODO
        return (True, 0)

b = TokenBucket(rate=2, capacity=4)
for now, cost in [(0, 1), (0, 3), (0, 1), (0.5, 1), (1.0, 2), (3.0, 5), (3.0, 4)]:
    print(now, cost, *b.allow(now, cost))
```

```text expect id=bucket
0 1 True 0
0 3 True 0
0 1 False 0.5
0.5 1 True 0
1.0 2 False 0.5
3.0 5 False None
3.0 4 True 0
```

```python solution id=bucket
class TokenBucket:
    def __init__(self, rate, capacity):
        self.rate, self.capacity = rate, capacity
        self.tokens, self.updated = capacity, 0.0

    def allow(self, now, cost=1):
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.rate)
        self.updated = now
        if cost > self.capacity:
            return (False, None)
        if self.tokens >= cost:
            self.tokens -= cost
            return (True, 0)
        return (False, (cost - self.tokens) / self.rate)

b = TokenBucket(rate=2, capacity=4)
for now, cost in [(0, 1), (0, 3), (0, 1), (0.5, 1), (1.0, 2), (3.0, 5), (3.0, 4)]:
    print(now, cost, *b.allow(now, cost))
```

By hand: the burst of 4 is spent at t=0; at t=0.5 one token has refilled (0.5 s x 2/s); at t=1.0 one more,
but the request costs 2, so wait (2 - 1) / 2 = 0.5 s; by t=3.0 the bucket is full (4) and a cost-5 request
is rejected outright. Cost-based buckets are how GitHub's GraphQL points and "a search costs 10 units"
limits work.

## Exercise: format the RateLimit fields

Write `ratelimit_headers(policies)` where each policy is `(name, quota, window, remaining, reset)`. Return a
dict with `RateLimit-Policy` and `RateLimit` as Structured Field Lists in input order, using the draft-11
syntax (`"name";q=..;w=..` and `"name";r=..;t=..`, members joined with `", "`), and add `Retry-After`
(the largest `reset` among exhausted policies, as a string) when any policy has `remaining == 0`.

```python exercise id=rlheaders
def ratelimit_headers(policies):
    # TODO
    return {}

print(ratelimit_headers([("burst", 100, 60, 42, 17)]))
print(ratelimit_headers([("burst", 100, 60, 0, 17), ("daily", 1000, 86400, 0, 3600)]))
print(ratelimit_headers([("burst", 100, 60, 5, 2), ("daily", 1000, 86400, 0, 3600)]))
```

```text expect id=rlheaders
{'RateLimit-Policy': '"burst";q=100;w=60', 'RateLimit': '"burst";r=42;t=17'}
{'RateLimit-Policy': '"burst";q=100;w=60, "daily";q=1000;w=86400', 'RateLimit': '"burst";r=0;t=17, "daily";r=0;t=3600', 'Retry-After': '3600'}
{'RateLimit-Policy': '"burst";q=100;w=60, "daily";q=1000;w=86400', 'RateLimit': '"burst";r=5;t=2, "daily";r=0;t=3600', 'Retry-After': '3600'}
```

```python solution id=rlheaders
def ratelimit_headers(policies):
    headers = {
        "RateLimit-Policy": ", ".join(f'"{n}";q={q};w={w}' for n, q, w, _, _ in policies),
        "RateLimit": ", ".join(f'"{n}";r={r};t={t}' for n, _, _, r, t in policies),
    }
    exhausted = [t for _, _, _, r, t in policies if r == 0]
    if exhausted:
        headers["Retry-After"] = str(max(exhausted))
    return headers

print(ratelimit_headers([("burst", 100, 60, 42, 17)]))
print(ratelimit_headers([("burst", 100, 60, 0, 17), ("daily", 1000, 86400, 0, 3600)]))
print(ratelimit_headers([("burst", 100, 60, 5, 2), ("daily", 1000, 86400, 0, 3600)]))
```

The third case is the subtle one: the burst policy still has quota, but the daily one is exhausted, so the
request is refused and the client must wait for the daily reset, not the burst one.

## Interview check

**Q: Token bucket vs sliding window?**
> Token bucket: refill at rate r up to capacity b, so it allows controlled bursts and enforces an average rate with two values per key. Sliding window counter: approximates a true rolling window with two counters and avoids the fixed-window double burst. Both are cheap in Redis.

**Q: What do you return when a client is limited?**
> 429 with `Retry-After` and a Problem Details body; and on all responses the remaining quota (`RateLimit-Policy` / `RateLimit` per the IETF draft, or `X-RateLimit-*`), so clients can pace themselves.

**Q: How do you rate limit across 20 API instances?**
> A shared store (Redis with an atomic Lua script) or the gateway's global limiter, keyed by client identity; decide fail-open vs fail-closed when the store is down. Optionally local limits for cheap first-line protection.

**Q: What do you key limits on?**
> Authenticated identity (API key, OAuth client, user, tenant), with tiers per plan. IP only for unauthenticated endpoints such as login, combined with per-account limits for credential stuffing.

**Q: Design a rate limiter for a public API: what else matters?**
> Cost-based units for expensive endpoints, separate limits for writes and auth endpoints, burst allowances, clear docs and headers, a dashboard for customers, exemptions for internal traffic, monitoring of 429 rates, and protecting the limiter itself from becoming a single point of failure.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
