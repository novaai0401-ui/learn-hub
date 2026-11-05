---
title: Rate limiting
description: Token bucket vs fixed and sliding windows, a rate-limit dependency with 429 and Retry-After, why in-memory limits break with multiple workers, Redis-backed limits, slowapi, and limiting at the gateway.
minutes: 15
objectives:
  - Implement a token-bucket limiter as a FastAPI dependency
  - Return correct 429 responses and headers
  - Choose where limits live in a multi-worker, multi-pod deployment
---

## Explain it like I'm 10

Rate limiting stops one client from sending too many requests and overwhelming your API. There are a few ways to count, and counting only in one server's memory breaks when you run many copies.

Think of a sweet jar with a rule. A token bucket refills one sweet every second and holds at most 5, so you can grab a few quickly but then must wait. A fixed window allows 5 per clock minute. If there are four sweet jars in four rooms, each counting on its own, a child can take 5 from each.

Tiny example: limit 3 per second. Requests 1, 2, 3 pass. Request 4 gets 429 Too Many Requests with Retry-After: 1. With 4 worker processes, an in-memory limit lets through 12, so the count belongs in Redis, or at the gateway.

**Words to know**
- **Rate limit**: a cap on requests per time period.
- **Token bucket**: a counter that refills steadily and allows short bursts.
- **Fixed / sliding window**: counting per clock period, or over a moving period.
- **429**: the status code for too many requests.
- **Retry-After**: a header saying how long to wait.
- **Worker**: one server process; many may run at once.
- **slowapi**: a rate-limiting library for FastAPI.
- **Gateway**: a front proxy that can enforce limits for all services.

## Algorithms

| Algorithm | Idea | Trade-off |
|---|---|---|
| Fixed window | count per key per minute bucket | simple; allows 2x bursts at window edges |
| Sliding window log | store timestamps, count the last N seconds | exact; memory per request |
| Sliding window counter | weighted mix of current and previous window | good approximation, cheap |
| **Token bucket** | bucket of `capacity` tokens refilled at `rate`/s; a request takes 1 | allows controlled bursts; two numbers per key |
| Leaky bucket | queue drained at a fixed rate | smooths output; adds latency |

## A token-bucket dependency

The clock is injected so the demo is deterministic. In production it would be `time.monotonic`.

```python run
from typing import Annotated, Callable
from fastapi import FastAPI, Depends, HTTPException, Request, Response

class TokenBucket:
    def __init__(self, capacity: int, rate: float, clock: Callable[[], float]):
        self.capacity, self.rate, self.clock = capacity, rate, clock
        self.state: dict[str, tuple[float, float]] = {}     # key -> (tokens, last)

    def take(self, key: str) -> tuple[bool, float, int]:
        now = self.clock()
        tokens, last = self.state.get(key, (self.capacity, now))
        tokens = min(self.capacity, tokens + (now - last) * self.rate)
        if tokens >= 1:
            self.state[key] = (tokens - 1, now)
            return True, 0.0, int(tokens - 1)
        self.state[key] = (tokens, now)
        return False, (1 - tokens) / self.rate, 0

clock = {"t": 0.0}
bucket = TokenBucket(capacity=3, rate=1.0, clock=lambda: clock["t"])

async def rate_limit(request: Request, response: Response):
    key = request.headers.get("x-api-key") or request.client.host
    ok, retry_after, remaining = bucket.take(key)
    if not ok:
        raise HTTPException(429, "Too Many Requests", headers={"Retry-After": str(max(1, round(retry_after)))})
    response.headers["X-RateLimit-Remaining"] = str(remaining)

app = FastAPI()

@app.get("/search", dependencies=[Depends(rate_limit)])
async def search():
    return {"ok": True}

async def main():
    async with client(app) as c:
        out = []
        for t in [0, 0, 0, 0, 0.5, 1.0, 1.0, 5.0]:
            clock["t"] = t
            r = await c.get("/search", headers={"X-API-Key": "k1"})
            out.append((t, r.status_code, r.headers.get("x-ratelimit-remaining") or r.headers.get("retry-after")))
        print(out)
        r = await c.get("/search", headers={"X-API-Key": "k2"})
        print("other key:", r.status_code)

asyncio.run(main())
```

Setting headers on the injected `response: Response` merges them into the final response. That is how a
dependency adds `X-RateLimit-*` headers without touching the handler.

## Why this breaks in production

* **Per process:** with 4 Uvicorn workers and 3 pods, each process has its own dict, so a "10/min" limit is really about 120/min, and uneven.
* Memory grows with keys unless you evict them.
* `request.client.host` behind a proxy is the proxy's IP. Run Uvicorn with `--proxy-headers` and `--forwarded-allow-ips` (trusting only your ingress), or read the IP the ingress sets.

**Shared state in Redis.** An atomic Lua script (or `INCR` plus `EXPIRE` for a fixed window) keeps the
check-and-decrement race-free across all workers:

```python
LUA_FIXED_WINDOW = """
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n
"""
async def rate_limit(request: Request, redis: Annotated[Redis, Depends(get_redis)]):
    key = f"rl:{client_key(request)}:{int(time.time() // 60)}"
    if await redis.eval(LUA_FIXED_WINDOW, 1, key, 60) > LIMIT:
        raise HTTPException(429, headers={"Retry-After": "60"})
```

Libraries: **slowapi** (a port of flask-limiter, using decorators and a `limits` storage backend such as
Redis) and **fastapi-limiter** (Redis-based dependency). Decide what happens when Redis is down: fail open
(serve traffic) or fail closed (reject it). Usually you fail open, with an alert.

**Layering:** coarse per-IP limits belong at the edge (API gateway, NGINX `limit_req`, an OpenShift
Route annotation such as `haproxy.router.openshift.io/rate-limit-connections`, or a WAF). Per-user, per-plan
and per-endpoint business quotas belong in the app, where you know the user. Expensive endpoints (login,
search, exports) get their own tighter limits.

## Exercise: fixed window with reset header

Implement `FixedWindow(limit, window, clock)` with `hit(key) -> (allowed, remaining, reset_in)`. The
window starts at `floor(now / window) * window`, `reset_in` is seconds until the next window, and counts
reset in a new window.

```python exercise id=fixedwin
import math

class FixedWindow:
    def __init__(self, limit, window, clock):
        self.limit, self.window, self.clock = limit, window, clock
        self.counts = {}
    def hit(self, key):
        # TODO
        return True, self.limit, 0

t = {"now": 0}
fw = FixedWindow(limit=2, window=10, clock=lambda: t["now"])
for now in [1, 2, 3, 9, 10, 11, 12]:
    t["now"] = now
    print(now, fw.hit("u1"))
```

```text expect id=fixedwin
1 (True, 1, 9)
2 (True, 0, 8)
3 (False, 0, 7)
9 (False, 0, 1)
10 (True, 1, 10)
11 (True, 0, 9)
12 (False, 0, 8)
```

```python solution id=fixedwin
import math

class FixedWindow:
    def __init__(self, limit, window, clock):
        self.limit, self.window, self.clock = limit, window, clock
        self.counts = {}
    def hit(self, key):
        now = self.clock()
        start = math.floor(now / self.window) * self.window
        reset_in = start + self.window - now
        k = (key, start)                      # in Redis: f"rl:{key}:{start}" with EXPIRE window
        n = self.counts.get(k, 0)
        if n >= self.limit:
            return False, 0, reset_in
        self.counts[k] = n + 1
        return True, self.limit - n - 1, reset_in

t = {"now": 0}
fw = FixedWindow(limit=2, window=10, clock=lambda: t["now"])
for now in [1, 2, 3, 9, 10, 11, 12]:
    t["now"] = now
    print(now, fw.hit("u1"))
```

## Interview check

**Q: How would you rate-limit a FastAPI API running on several pods?**
> Coarse per-IP limits at the gateway or ingress, plus an app-level dependency backed by Redis with an atomic Lua script (token bucket or sliding window), keyed by user, API key or tenant. In-memory limits are per worker and per pod, so they are inaccurate and only useful as a last-resort local guard.

**Q: What should a 429 response include?**
> `Retry-After` (seconds or an HTTP date), and ideally `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (or the `X-RateLimit-*` equivalents) on all responses so clients can pace themselves. Clients should back off with jitter.

**Q: Token bucket vs fixed window?**
> A fixed window is simplest, but allows a double burst across a window boundary. A token bucket allows a configurable burst (capacity) with a steady refill rate, and needs only two values per key. A sliding window counter is a good middle ground.

**Q: Rate limiting is keyed by client IP but every user gets limited together. Why?**
> Behind a proxy, `request.client.host` is the proxy or ingress IP. Enable `--proxy-headers` with `--forwarded-allow-ips` set to the trusted proxy so Uvicorn uses `X-Forwarded-For`. Never trust that header from arbitrary clients, because they can spoof it.

**Q: Redis is down. Does the API still work?**
> That is a decision to make up front. Usually fail open (allow traffic, log, alert) for general limits, and fail closed for abuse-sensitive endpoints such as login or SMS sending. Wrap the Redis call with a short timeout so the limiter cannot become the outage.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
