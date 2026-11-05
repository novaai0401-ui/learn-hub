---
title: Bulkhead and rate limiting
description: Isolating resources, token bucket, sliding window, and load shedding.
minutes: 13
objectives:
  - Implement a concurrency bulkhead
  - Implement a token bucket
  - Explain client limits vs load shedding
---

## Explain it like I'm 10

A bulkhead separates resources so that one slow dependency cannot use up everything. Rate limiting caps how many requests are accepted. Load shedding rejects some work on purpose when the system is overloaded, to keep the rest healthy.

Think of a ship divided into watertight sections. If one section floods, the walls stop the whole ship sinking. A bouncer at a club lets in only so many people per minute. And when the club is truly full, turning some people away keeps it safe for those inside.

Tiny example: a service has 100 worker threads. Give 20 to the slow Reports dependency and 80 to everything else. If Reports hangs, only those 20 get stuck. A token bucket allows 50 requests per second with bursts of 100. When the queue is too long, new low-priority requests get 503 straight away.

Words to know:
- **Bulkhead**: isolated pools of resources per dependency.
- **Thread pool / connection pool**: a fixed set of workers or connections.
- **Rate limiting**: capping requests per time period.
- **Token bucket**: a limiter where tokens refill steadily.
- **Sliding window**: counting over the last rolling time period.
- **Load shedding**: rejecting work to protect the system.

## Bulkhead

Like ship compartments: one flooded section must not sink the rest. Give each dependency its own concurrency limit, so slow `reports` calls cannot take every thread from `checkout`. Kinds: semaphore, separate thread pool, separate deployments per tier.

Little's law sizes it: `L = λW`. 100 rps at 0.2 s needs 20 concurrent slots.

## Rate limiting

Protects from abuse and overload. **Token bucket** allows bursts up to capacity at a steady refill. Others: leaky bucket (smooths), fixed window (edge bursts), sliding window. Across instances, keep counters in Redis with an atomic Lua script. Respond 429 with `Retry-After`.

**Load shedding** is the server dropping low-priority work when itself overloaded, unlike per-client quotas.

```python run
class Bucket:
    def __init__(self, cap, rate):
        self.cap, self.rate, self.tokens, self.t = cap, rate, cap, 0
    def allow(self, now):
        self.tokens = min(self.cap, self.tokens + (now - self.t) * self.rate)
        self.t = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False

b = Bucket(2, 1)
print([b.allow(t) for t in (0, 0, 0, 1, 3, 3, 3)])
```

Trace: two burst tokens used, third refused, t=1 refills one, t=3 refills two for two calls.

The same bucket in plain JavaScript:

```js run
let tokens = 1, last = 0;
const allow = (now) => {
  tokens = Math.min(1, tokens + (now - last) * 0.5); last = now;
  if (tokens >= 1) { tokens -= 1; return true; }
  return false;
};
console.log([0, 1, 2].map(allow).join(" "));
```

```python exercise id=bulk
# Bulkhead of size 2: acquire/release events. "a" = acquire, "r" = release. Print accepted or rejected for each "a".
events = ["a", "a", "a", "r", "a"]
print("TODO")
```
```text expect id=bulk
accepted
accepted
rejected
accepted
```
```python solution id=bulk
events = ["a", "a", "a", "r", "a"]
used = 0
for e in events:
    if e == "r":
        used -= 1
    elif used < 2:
        used += 1
        print("accepted")
    else:
        print("rejected")
```

## Production

**TypeScript (Node)**
```ts
import pLimit from "p-limit";
const reports = pLimit(10);
await reports(() => fetchReport(id));
```
**Java (Resilience4j, Spring Boot)**
```java
@Bulkhead(name = "reports") @RateLimiter(name = "reports")
public Report get(String id) { return client.get(id); }
```
**Python (FastAPI)**
```python
sem = asyncio.Semaphore(10)
async def report(id):
    async with sem:
        return await http.get(f"/reports/{id}")
```
**Go**
```go
limiter := rate.NewLimiter(100, 20) // golang.org/x/time/rate
sem := make(chan struct{}, 10)
if !limiter.Allow() { w.WriteHeader(429); return }
sem <- struct{}{}; defer func() { <-sem }()
```

## Interview check

**Q: Semaphore or thread pool bulkhead?**
> Semaphore is light but cannot abandon blocked calls. A pool isolates and can time out, at a cost in threads.

**Q: Token vs leaky bucket?**
> Token permits bursts up to capacity, leaky outputs at a fixed rate.

**Q: Why not fixed windows?**
> Double the limit can pass across a boundary.

**Q: Where do you enforce limits?**
> Coarse at the gateway per client, finer at the service per operation.

**Q: How do you share limits across 50 instances?**
> Atomic Redis script, or approximate local limits with periodic sync to spare Redis on every request.
