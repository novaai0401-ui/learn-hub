---
title: Rate limiting algorithms
description: Token bucket, leaky bucket, fixed window, sliding log and sliding window counter, with runnable limiters and distributed considerations.
minutes: 16
objectives:
  - Implement token bucket and leaky bucket and explain burst behaviour
  - Explain the fixed-window boundary problem and the sliding-window fixes
  - Design a distributed limiter with Redis and correct client signalling
---

## Explain it like I'm 10

Rate limiting means capping how many requests someone can make in a period of time. It protects a service from overload, abuse and one noisy customer hogging everything.

The token bucket is like a jar of arcade tokens. Every second, two new tokens drop in, up to a full jar of ten. Each game costs a token. If you saved up, you can play a quick burst; if the jar is empty, you wait. A leaky bucket is a funnel: water goes in any way it likes but drips out at a steady rate.

Tiny example: the limit is 100 per minute, counted in fixed minutes. Someone sends 100 at 12:00:59 and 100 more at 12:01:00. Both minutes look fine, yet 200 got through in two seconds. Sliding windows fix that gap.

Words to know:
- **Rate limit**: a maximum number of requests allowed per time period.
- **Token bucket**: a limiter where requests spend tokens that refill at a steady rate.
- **Leaky bucket**: a limiter that queues requests and lets them out at a fixed pace.
- **Fixed window**: counting requests in set blocks like each whole minute.
- **Sliding window**: counting requests over the last N seconds from right now.
- **Burst**: many requests arriving in a short moment.
- **429**: the HTTP status code meaning "too many requests, slow down".

## The algorithms

| Algorithm | State per key | Bursts | Accuracy |
|---|---|---|---|
| Token bucket | tokens, last refill time | allows up to bucket size | exact for rate + burst |
| Leaky bucket (queue) | queue, drains at fixed rate | smooths into a constant output | exact; adds latency |
| Fixed window counter | count per window | up to 2x at window boundary | approximate |
| Sliding window log | timestamp per request | none | exact; memory O(limit) |
| Sliding window counter | two counters | small error | approximation, cheap |

## Token bucket

Bucket holds up to `capacity` tokens and refills at `rate` per second. A request takes one token or is rejected. Used by AWS API Gateway, Stripe, Envoy local rate limit.

```js run
function tokenBucket(capacity, ratePerSec) {
  let tokens = capacity, last = 0;
  return function allow(now) {               // now in seconds (virtual clock)
    tokens = Math.min(capacity, tokens + (now - last) * ratePerSec);
    last = now;
    if (tokens >= 1) { tokens -= 1; return true; }
    return false;
  };
}
const allow = tokenBucket(3, 1);              // burst 3, 1 req/s sustained
const times = [0, 0, 0, 0, 0.5, 1, 1.2, 3, 3, 3, 3];
console.log(times.map(t => `${t}:${allow(t) ? "ok" : "429"}`).join(" "));
```

## Leaky bucket

Requests enter a FIFO of bounded size and leave at a constant rate (NGINX `limit_req` is a leaky bucket; `burst=` is the queue size, `nodelay` serves queued ones immediately while still counting them).

```js run
// Leaky bucket as a meter: queue capacity 2, drains 1 request per second.
function leakyBucket(queueSize, leakPerSec) {
  let level = 0, last = 0;
  return function offer(now) {
    level = Math.max(0, level - (now - last) * leakPerSec);
    last = now;
    if (level + 1 <= queueSize + 1e-9) { level += 1; return `queued (wait ${(level - 1) / leakPerSec}s)`; }
    return "dropped";
  };
}
const offer = leakyBucket(2, 1);
for (const t of [0, 0, 0, 0.5, 2]) console.log(`t=${t}`, offer(t));
```

## Windows

Fixed window: `INCR key:{minute}` with `EXPIRE`. Problem: 100 requests at 12:00:59 and 100 at 12:01:00 pass a 100/min limit = 200 in two seconds.

Sliding window counter: estimate = `current + previous × (1 - elapsedFraction)`. Cloudflare reported this approximation is very accurate in practice for their traffic.

## Distributed limiting

```text
client -> gateway replicas (N) -> Redis (shared counters, Lua script for atomic check-and-decrement)
```

- Atomicity: do read-modify-write in one Lua script (`EVAL`) or use `INCR` + `EXPIRE`; never GET then SET from the app.
- Latency/availability: a Redis round trip per request. Options: local token buckets with limit/N per replica (approximate), or batching. Decide fail-open vs fail-closed when Redis is down (usually fail-open for user APIs, fail-closed for abuse-sensitive endpoints like login).
- Signal clients: `429 Too Many Requests` with `Retry-After`, and `RateLimit-*` headers (IETF draft; many APIs use `X-RateLimit-Limit/Remaining/Reset`).
- Key by API key/user, then IP as fallback; tier limits by plan.

## Exercise: sliding window counter

Limit 10 per 60 s window. Implement `allow(now)` using the sliding-window-counter estimate `prev × (1 - elapsed/60) + curr`, allowing when the estimate is `< limit`. Print accepted count in each burst.

```js exercise id=sd-sliding-window
const limit = 10, win = 60;
const counts = {};
function allow(now) {
  // TODO
  return true;
}
const burst = (t, n) => { let ok = 0; for (let i = 0; i < n; i++) if (allow(t)) ok++; return ok; };
console.log("t=50", burst(50, 12));
console.log("t=65", burst(65, 12));
console.log("t=110", burst(110, 12));
```

```text expect id=sd-sliding-window
t=50 10
t=65 1
t=110 8
```

```js solution id=sd-sliding-window
const limit = 10, win = 60;
const counts = {};
function allow(now) {
  const w = Math.floor(now / win);
  const elapsed = (now % win) / win;
  const estimate = (counts[w - 1] || 0) * (1 - elapsed) + (counts[w] || 0);
  if (estimate < limit) { counts[w] = (counts[w] || 0) + 1; return true; }
  return false;
}
const burst = (t, n) => { let ok = 0; for (let i = 0; i < n; i++) if (allow(t)) ok++; return ok; };
console.log("t=50", burst(50, 12));
console.log("t=65", burst(65, 12));
console.log("t=110", burst(110, 12));
```

## Exercise: token bucket with cost

Extend the token bucket so `allow(now, cost)` consumes `cost` tokens (e.g. expensive endpoints cost 5). Capacity 10, refill 2 tokens/s. Print results for the calls.

```js exercise id=sd-token-cost
function bucket(capacity, rate) {
  let tokens = capacity, last = 0;
  return (now, cost) => {
    // TODO
    return true;
  };
}
const allow = bucket(10, 2);
const calls = [[0, 5], [0, 5], [0, 1], [1, 1], [2, 5], [2, 1]];
console.log(calls.map(([t, c]) => `${t}/${c}:${allow(t, c) ? "ok" : "429"}`).join(" "));
```

```text expect id=sd-token-cost
0/5:ok 0/5:ok 0/1:429 1/1:ok 2/5:429 2/1:ok
```

```js solution id=sd-token-cost
function bucket(capacity, rate) {
  let tokens = capacity, last = 0;
  return (now, cost) => {
    tokens = Math.min(capacity, tokens + (now - last) * rate);
    last = now;
    if (tokens >= cost) { tokens -= cost; return true; }
    return false;
  };
}
const allow = bucket(10, 2);
const calls = [[0, 5], [0, 5], [0, 1], [1, 1], [2, 5], [2, 1]];
console.log(calls.map(([t, c]) => `${t}/${c}:${allow(t, c) ? "ok" : "429"}`).join(" "));
```

## Interview check

**Q: Token bucket vs leaky bucket?**
> Token bucket allows bursts up to capacity while enforcing an average rate, and rejects excess immediately. Leaky bucket smooths output to a constant rate by queueing (adding latency) and drops when the queue is full; good for protecting a fixed-capacity downstream.

**Q: What is the fixed window boundary problem?**
> Requests clustered at the end of one window and the start of the next can reach twice the limit in a short span. Sliding log (exact) or sliding window counter (approximate) fix it.

**Q: How do you rate limit across 50 gateway replicas?**
> Shared counters in Redis with atomic Lua scripts, keyed by client and window; or local limiters with limit/50 each when approximate is fine. Consider Redis latency, sharding by key and fail-open vs fail-closed.

**Q: How should a client react to 429?**
> Honour `Retry-After`, back off exponentially with jitter, and avoid synchronized retries. Servers should send the header and remaining-quota headers.

**Q: Where in the stack do you rate limit?**
> Layered: CDN/WAF for abuse and DDoS, gateway for per-key quotas, service-level concurrency limits (bulkheads) to protect resources, and per-tenant limits in shared backends.
