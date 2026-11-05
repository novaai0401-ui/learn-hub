---
title: Circuit breaker
description: Closed, open and half-open states, built from scratch in Python and TypeScript.
minutes: 14
objectives:
  - Explain all three states and transitions
  - Build a breaker with a clock you control
  - Choose fallbacks
---

## Explain it like I'm 10

A circuit breaker stops calling a service that keeps failing, so you fail fast instead of piling up slow calls. After a pause, it lets a few test calls through to see if the service has recovered.

Think of the fuse box in a house. If too much goes wrong on one circuit, the fuse trips and cuts power, protecting everything else. After a while, you try switching it back on gently. If it trips again, you wait and try again later.

Tiny example: after 5 failures, the breaker opens. For the next 10 seconds every call fails immediately with "service unavailable", often returning a fallback. Then it goes half-open and lets 1 call through. If it succeeds, the breaker closes; if not, it opens again.

Where the picture stops working: a house fuse waits for a person; a software breaker tests recovery by itself after a timer.

Words to know:
- **Circuit breaker**: a guard that stops calls to a failing dependency.
- **Closed**: normal; calls pass through.
- **Open**: calls fail immediately without being sent.
- **Half-open**: a few trial calls test recovery.
- **Failure threshold**: how many failures trip the breaker.
- **Fallback**: a default answer when the real call is not made.

## Why

A retry helps with a blip. When a dependency is really down, calling it wastes threads and hammers it. A breaker (Nygard, *Release It!*) fails fast.

```text
CLOSED --failures over threshold--> OPEN --wait elapsed--> HALF_OPEN
HALF_OPEN --probes succeed--> CLOSED     HALF_OPEN --probe fails--> OPEN
```

Real breakers use a sliding window with a minimum number of calls, and also count slow calls. Keep one breaker per dependency, per instance. Each instance decides alone, which is usually fine.

```python run
class Breaker:
    def __init__(self, threshold, wait):
        self.threshold, self.wait = threshold, wait
        self.fails, self.state, self.opened = 0, "CLOSED", 0
    def call(self, fn, now):
        if self.state == "OPEN":
            if now - self.opened < self.wait:
                return "fast-fail"
            self.state = "HALF_OPEN"
        try:
            r = fn()
        except Exception:
            self.fails += 1
            if self.state == "HALF_OPEN" or self.fails >= self.threshold:
                self.state, self.opened = "OPEN", now
            return "error"
        self.state, self.fails = "CLOSED", 0
        return r

def down(): raise IOError()
def up(): return "ok"
b = Breaker(2, 10)
for t, f in [(0, down), (1, down), (2, up), (12, down), (13, up), (23, up)]:
    print(t, b.call(f, t), b.state)
```

Trace: t=2 is rejected without calling. t=12 probes and fails, reopening. t=23 probes and closes.

Same state machine in TypeScript:

```ts run
class Breaker {
  private fails = 0; private opened = 0;
  state: "CLOSED" | "OPEN" = "CLOSED";
  constructor(private max: number, private wait: number) {}
  call(ok: boolean, now: number): string {
    if (this.state === "OPEN" && now - this.opened < this.wait) return "fast-fail";
    if (ok) { this.state = "CLOSED"; this.fails = 0; return "ok"; }
    if (++this.fails >= this.max || this.state === "OPEN") { this.state = "OPEN"; this.opened = now; }
    return "error";
  }
}
const b = new Breaker(1, 5);
console.log(b.call(false, 0));
console.log(b.call(true, 1));
console.log(b.call(true, 6));
```

```python exercise id=window
# Count-based window: keep the last 4 outcomes. Open when the window is full and failure rate >= 50%.
# Print the state after each outcome (1=success, 0=failure).
outcomes = [1, 1, 0, 1, 0]
print("TODO")
```
```text expect id=window
CLOSED
CLOSED
CLOSED
CLOSED
OPEN
```
```python solution id=window
from collections import deque
outcomes = [1, 1, 0, 1, 0]
w = deque(maxlen=4)
for o in outcomes:
    w.append(o)
    rate = w.count(0) / len(w)
    print("OPEN" if len(w) == 4 and rate >= 0.5 else "CLOSED")
```

Hand check: at the fourth call the window has one failure of four, 25%. At the fifth it is 1,0,1,0, 50%.

## Production

**TypeScript (opossum)**
```ts
const breaker = new CircuitBreaker(getStock, { timeout: 800, errorThresholdPercentage: 50, resetTimeout: 10000 });
breaker.fallback(() => ({ available: "unknown" }));
await breaker.fire(sku);
```
**Java (Resilience4j, Spring Boot)**
```java
@CircuitBreaker(name = "stock", fallbackMethod = "unknown")
public Stock get(String sku) { return client.get(sku); }
public Stock unknown(String sku, Throwable t) { return Stock.unknown(sku); }
```
```yaml
resilience4j.circuitbreaker.instances.stock:
  sliding-window-size: 20
  minimum-number-of-calls: 10
  failure-rate-threshold: 50
  wait-duration-in-open-state: 10s
  permitted-number-of-calls-in-half-open-state: 3
```
**Python (FastAPI, pybreaker)**
```python
breaker = pybreaker.CircuitBreaker(fail_max=5, reset_timeout=10)
def get_stock_sync(sku): ...          # a blocking client
# pybreaker has no asyncio support (its async mode is for Tornado), so in FastAPI run it off the loop:
stock = await run_in_threadpool(breaker.call, get_stock_sync, sku)  # open circuit raises CircuitBreakerError
```
**Go (sony/gobreaker)**
```go
// github.com/sony/gobreaker/v2 is generic. Defaults: Timeout 60s, trips after more than 5
// consecutive failures, MaxRequests 1 in half-open.
cb := gobreaker.NewCircuitBreaker[Stock](gobreaker.Settings{Name: "stock", Timeout: 10 * time.Second})
res, err := cb.Execute(func() (Stock, error) { return client.Get(ctx, sku) })
```

Resilience4j defaults are worth knowing because they surprise people: `slidingWindowSize` 100 and `minimumNumberOfCalls` 100 (a low-traffic service may never trip), `failureRateThreshold` 50, `slowCallRateThreshold` 100 with `slowCallDurationThreshold` 60 s (so slow calls effectively never trip it until you lower them), `waitDurationInOpenState` 60 s, `permittedNumberOfCallsInHalfOpenState` 10, and every exception counts as a failure unless you set `ignoreExceptions`. Without `automaticTransitionFromOpenToHalfOpenEnabled`, the move to half-open happens on the next call after the wait. The Spring Boot 3 starter is `resilience4j-spring-boot3`.

The default aspect order is `Retry(CircuitBreaker(RateLimiter(TimeLimiter(Bulkhead(fn)))))`, changeable through properties such as `resilience4j.retry.retryAspectOrder`.

## Interview check

**Q: Why half-open?**
> To test recovery with few probes, rather than a stampede.

**Q: Retry and breaker order?**
> Retry wraps breaker in Resilience4j's default aspect order: each retry goes through the breaker, so an open breaker stops further tries. Do not retry `CallNotPermittedException` immediately.

**Q: What is a good fallback?**
> Cached or default data, a queued request, a degraded feature. For a payment there may be none, so fail clearly.

**Q: What if the failures are 4xx?**
> Client errors should not trip it, as the dependency is healthy. Configure which exceptions count.

**Q: Breaker in the app or the mesh?**
> Mesh gives uniform outlier ejection without code. App-level allows domain fallbacks. Avoid stacking them unknowingly.
