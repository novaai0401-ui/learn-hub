---
title: Retries, backoff and jitter
description: Which failures are retryable, exponential backoff, full jitter vs no jitter (a thundering-herd simulation), Retry-After, retry budgets, timeouts and deadlines, and what clients and SDKs should do by default.
minutes: 15
objectives:
  - Decide whether a failed request may be retried
  - Compute backoff delays with caps, jitter and Retry-After
  - Prevent retry storms with budgets and deadlines
---

## Explain it like I'm 10

When a request fails because of a short hiccup, trying again often works. But retrying too quickly, or everyone retrying at the same moment, can make things worse. Backoff and jitter spread retries out sensibly.

Think of a busy ice cream van. If 100 children all rush back every 5 seconds, the queue never clears. If each child waits a bit longer each time, and adds a random few seconds, the crowd thins out and everyone gets served.

Tiny example: wait 1 second, then 2, then 4, then 8, but pick a random time between 0 and that number. If the server sends Retry-After: 30, wait 30 seconds. Retry only safe or idempotent requests, and only for errors like 503 or timeouts, not 400.

A retry budget caps how many retries happen overall, so retries cannot multiply traffic during an outage.

Words to know:
- **Retryable failure**: an error likely to go away, like a timeout or 503.
- **Exponential backoff**: doubling the wait after each failure.
- **Jitter**: random variation added to waits.
- **Thundering herd**: many clients retrying at the same instant.
- **Retry-After**: a header saying how long to wait.
- **Retry budget**: a limit on the share of requests that may be retries.
- **Deadline**: the latest time an answer is still useful.
- **Circuit breaker**: stops calls to a failing service for a while.

## What to retry

| Failure | Retry? |
|---|---|
| Connection refused / reset, DNS failure, timeout before any response | yes, if the method is idempotent or keyed |
| 408 Request Timeout, 429 Too Many Requests | yes, honour `Retry-After` |
| 500, 502, 503, 504 | yes (idempotent or keyed), with backoff |
| 400, 401, 403, 404, 409, 412, 422 | **no**: the same request will fail the same way (refresh the token on 401 once, then stop) |
| POST without an idempotency key | **no** automatic retry |

## Backoff and jitter

`delay = min(cap, base * 2**attempt)` spreads retries over time. Without **jitter**, every client that
failed at the same moment retries at the same moments too, and the synchronized waves keep the server
down. AWS's analysis recommends **full jitter**: `delay = random.uniform(0, min(cap, base * 2**attempt))`.

```python run
import random

def schedule(clients, attempts, jitter, rng, base=1.0, cap=32.0):
    times = []
    for _ in range(clients):
        t = 0.0
        for a in range(attempts):
            d = min(cap, base * 2 ** a)
            t += rng.uniform(0, d) if jitter else d
            times.append(t)
    return times

def peak(times, bucket=0.1):                  # busiest 100 ms slot the server sees
    buckets = {}
    for t in times:
        k = int(t / bucket)
        buckets[k] = buckets.get(k, 0) + 1
    return max(buckets.values())

rng = random.Random(0)
for jitter in (False, True):
    times = schedule(clients=1000, attempts=5, jitter=jitter, rng=rng)
    print(f"jitter={jitter!s:5}  peak retries in any 100 ms: {peak(times)}")
```

No jitter: all 1000 clients hit in the same instant at t=1, 3, 7, 15 and 31, so the peak is 1000. Full
jitter spreads them out and the busiest 100 ms slot drops to under 200 (about a sixth). The bucket size
matters: measured per *second*, the jittered first retries (all drawn from `[0, 1)`) still land in one
bucket, which is why the comparison uses a window shorter than the first backoff.

## Retry-After and budgets

* `Retry-After: 30` (seconds) or an HTTP-date on 429 and 503 (and 3xx). It overrides your backoff when
  larger.
* **Retry budget**: allow retries only up to, say, 10% of recent requests (gRPC and Envoy implement
  this). At every layer (client, gateway, service, DB driver) three retries multiply: 3 x 3 x 3 = 27
  attempts at the bottom during an outage.
* **Deadlines**: give the whole operation a deadline (e.g. 10 s) and stop retrying when the next attempt
  could not finish in time. Propagate the remaining deadline downstream (gRPC does this natively).
* **Circuit breakers** stop calling a dependency that is failing and fail fast for a cool-down (below).

## Circuit breakers

Retries help with *transient* faults; a breaker protects against *sustained* ones, where every call
would just time out and hold a connection. Three states (Nygard's *Release It!*, implemented by
resilience4j, Polly, Envoy outlier detection):

| State | Behaviour | Transition |
|---|---|---|
| **closed** | calls pass; failures are counted | `threshold` consecutive failures (or a failure rate over a window) -> open |
| **open** | calls fail immediately (`503` / fallback), no load on the dependency | after `cooldown` seconds -> half-open |
| **half-open** | a limited number of trial calls pass | trial succeeds -> closed; trial fails -> open again |

```java
// resilience4j (Spring Boot)
@CircuitBreaker(name = "pricing", fallbackMethod = "cachedPrice")
public Price price(String sku) { return pricingClient.get(sku); }
// resilience4j.circuitbreaker.instances.pricing: failureRateThreshold=50, waitDurationInOpenState=10s,
//   slidingWindowSize=20, permittedNumberOfCallsInHalfOpenState=3
```

What to say in an interview: count only failures that indicate the dependency is unhealthy (timeouts,
5xx, connection errors, not 4xx); scope one breaker per dependency (or per host), not one global one;
return a fast, honest error or a degraded fallback (cached value) while open; and export the state as a
metric so an open breaker pages someone.

```python run
class Breaker:
    def __init__(self, threshold=3, cooldown=10):
        self.threshold, self.cooldown = threshold, cooldown
        self.state, self.failures, self.opened_at = "closed", 0, None

    def call(self, fn, now):
        if self.state == "open":
            if now - self.opened_at < self.cooldown:
                return "fast-fail"
            self.state = "half-open"                  # let one trial call through
        try:
            result = fn()
        except Exception:
            self.failures += 1
            if self.state == "half-open" or self.failures >= self.threshold:
                self.state, self.opened_at = "open", now
            return "error"
        self.state, self.failures = "closed", 0
        return result

def down():  raise TimeoutError("pricing timed out")
def up():    return "ok"

b = Breaker()
for now, fn in [(0, down), (1, down), (2, down), (3, up), (9, up), (12, down), (13, up), (23, up)]:
    print(now, b.call(fn, now), b.state)
```

At t=3 the dependency is healthy again, but the breaker is open, so the call fails fast without touching
it; at t=12 the cool-down is over, the half-open trial fails and the breaker re-opens; at t=23 the next
trial succeeds and it closes.

Real clients: Python `urllib3.Retry(total=3, backoff_factor=0.5, status_forcelist=[429, 500, 502, 503, 504],
allowed_methods={"GET","PUT","DELETE"}, respect_retry_after_header=True)`; `tenacity` for code; the AWS
and Stripe SDKs retry idempotent and keyed requests by default.

```python
from tenacity import retry, stop_after_attempt, wait_random_exponential, retry_if_exception_type
@retry(wait=wait_random_exponential(multiplier=0.5, max=20), stop=stop_after_attempt(5),
       retry=retry_if_exception_type((httpx.TransportError, RetryableStatus)))
def get_order(oid): ...
```

## Exercise: a retry policy

Write `next_delay(method, status, attempt, headers, has_key, base=0.5, cap=8)` returning `None` (do not
retry) or the delay in seconds **without jitter**: retry only for statuses in `{408, 429, 500, 502, 503,
504}` or `status is None` (network error), only if the method is idempotent or `has_key`, and at most 4
attempts (`attempt` is 0-based: attempts 0..3 may be followed by a retry, attempt 4 may not). Delay is
`min(cap, base * 2**attempt)`, but if a numeric `retry-after` header is larger, use it.

```python exercise id=policy
def next_delay(method, status, attempt, headers, has_key, base=0.5, cap=8):
    # TODO
    return None

cases = [("GET", 503, 0, {}, False), ("GET", 503, 3, {}, False), ("GET", 503, 4, {}, False),
         ("POST", 503, 0, {}, False), ("POST", None, 1, {}, True), ("GET", 404, 0, {}, False),
         ("PUT", 429, 1, {"retry-after": "5"}, False), ("GET", 429, 5 - 2, {"retry-after": "1"}, False),
         ("DELETE", 502, 10 - 7, {}, False)]
print([next_delay(*c) for c in cases])
```

```text expect id=policy
[0.5, 4.0, None, None, 1.0, None, 5, 4.0, 4.0]
```

```python solution id=policy
RETRYABLE = {408, 429, 500, 502, 503, 504}
IDEMPOTENT = {"GET", "HEAD", "OPTIONS", "PUT", "DELETE"}

def next_delay(method, status, attempt, headers, has_key, base=0.5, cap=8):
    if status is not None and status not in RETRYABLE:
        return None
    if method not in IDEMPOTENT and not has_key:
        return None
    if attempt >= 4:
        return None
    delay = min(cap, base * 2 ** attempt)
    ra = headers.get("retry-after")
    if ra is not None and ra.isdigit() and int(ra) > delay:
        return int(ra)
    return delay

cases = [("GET", 503, 0, {}, False), ("GET", 503, 3, {}, False), ("GET", 503, 4, {}, False),
         ("POST", 503, 0, {}, False), ("POST", None, 1, {}, True), ("GET", 404, 0, {}, False),
         ("PUT", 429, 1, {"retry-after": "5"}, False), ("GET", 429, 5 - 2, {"retry-after": "1"}, False),
         ("DELETE", 502, 10 - 7, {}, False)]
print([next_delay(*c) for c in cases])
```

## Exercise: retries inside a deadline

The caller gives the whole operation a `deadline` (seconds from t=0). Every attempt takes
`attempt_time` seconds and fails; after attempt `a` (0-based) the client waits `min(cap, base * 2**a)`
(no jitter, to keep it checkable). Write `attempt_starts(deadline, attempt_time, base=1, cap=4)` returning
the start times of every attempt that can **finish** by the deadline (`start + attempt_time <= deadline`).
Stop at the first attempt that could not finish: starting it would only waste downstream capacity.

```python exercise id=deadline
def attempt_starts(deadline, attempt_time, base=1, cap=4):
    # TODO
    return []

print(attempt_starts(10, 1))
print(attempt_starts(30, 1))
print(attempt_starts(0.5, 1))
print(attempt_starts(12, 2, base=2, cap=8))
```

```text expect id=deadline
[0, 2, 5]
[0, 2, 5, 10, 15, 20, 25]
[]
[0, 4, 10]
```

```python solution id=deadline
def attempt_starts(deadline, attempt_time, base=1, cap=4):
    starts, t, a = [], 0, 0
    while t + attempt_time <= deadline:
        starts.append(t)
        t += attempt_time + min(cap, base * 2 ** a)
        a += 1
    return starts

print(attempt_starts(10, 1))
print(attempt_starts(30, 1))
print(attempt_starts(0.5, 1))
print(attempt_starts(12, 2, base=2, cap=8))
```

By hand for the last case: attempt 0 runs 0 to 2, waits 2, attempt 1 runs 4 to 6, waits 4, attempt 2 runs
10 to 12 (finishes exactly at the deadline), waits 8; attempt 3 would start at 20. In production you also
pass the *remaining* deadline downstream (`grpc-timeout`, or a `Request-Timeout`-style header you define)
so the callee stops working on a request nobody is waiting for.

## Interview check

**Q: Which HTTP errors should a client retry?**
> Network errors and timeouts, 408, 429 and 5xx (500/502/503/504), only for idempotent methods or requests carrying an idempotency key, with backoff and a cap. Never 4xx validation/auth errors, which will fail identically.

**Q: Why add jitter to exponential backoff?**
> Clients that failed together retry together; without jitter their retries arrive in synchronized waves that re-overload the server. Full jitter (random between 0 and the exponential bound) spreads them out.

**Q: What is a retry storm and how do you prevent it?**
> Retries multiplied across layers amplify load during an outage (3 retries at 3 layers = 27x). Retry at one layer only, use retry budgets (a percentage of traffic), circuit breakers, deadlines, and honour `Retry-After`.

**Q: How should a server use `Retry-After`?**
> Send it on 429 (time until quota resets) and 503 (expected recovery), in seconds or as an HTTP-date. Clients should wait at least that long.

**Q: Timeouts: what should a client set?**
> A connect timeout (short, ~1 to 3 s), a read timeout sized to the endpoint's p99, and an overall deadline across retries. No timeout at all means one stuck dependency exhausts your connection pool.
