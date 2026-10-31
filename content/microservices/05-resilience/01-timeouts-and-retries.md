---
title: Timeouts and retries
description: Deadlines, exponential backoff with jitter, retry budgets and retry storms.
minutes: 14
objectives:
  - Set timeouts from a deadline budget
  - Implement backoff with full jitter
  - Explain retry amplification
---

## Timeouts

No call without a timeout: the default is often infinite, and blocked threads are how one slow dependency kills a service. Set from the downstream's p99 plus margin. Propagate a **deadline**: if the user has 1 s left, downstream gets what remains (gRPC does this natively).

## Retries

Retry only transient failures (503, connection reset, 429 honouring `Retry-After`), never 400. Only retry idempotent operations, or make them idempotent with a key. Use exponential backoff with **jitter**, so that clients do not sync into waves (AWS's "full jitter": `random(0, min(cap, base*2^n))`).

**Amplification:** retries at each layer multiply. Three layers with 3 attempts each give 27 calls on the bottom service, just when it is failing. Retry in one layer only, and use a **retry budget**, for example retries capped at 10% of requests.

```python run
import random
random.seed(0)
def delays(n, base=100, cap=2000):
    return [round(random.uniform(0, min(cap, base * 2 ** i))) for i in range(n)]
print([min(2000, 100 * 2 ** i) for i in range(6)])
print(len(delays(6)))
print(3 ** 3)
```

The Java idiom, runnable:

```java run
public class Main {
  static int calls = 0;
  static String flaky() { calls++; if (calls < 3) throw new RuntimeException("503"); return "ok"; }
  public static void main(String[] a) {
    for (int i = 0; i < 5; i++) {
      try { System.out.println(flaky() + " after " + calls); return; }
      catch (RuntimeException e) { System.out.println("retry in " + (100L << i) + "ms"); }
    }
  }
}
```

```python exercise id=retry
# Retry fn up to 4 attempts in total, on ConnectionError only. No sleeping: record each
# backoff (100, 200, 400) in a list. ValueError must propagate immediately. Print result and waits.
results = [ConnectionError(), ConnectionError(), "ok"]
def fn():
    r = results.pop(0)
    if isinstance(r, Exception):
        raise r
    return r
def retry(f):
    return None, []
print(retry(fn))
```
```text expect id=retry
('ok', [100, 200])
```
```python solution id=retry
results = [ConnectionError(), ConnectionError(), "ok"]
def fn():
    r = results.pop(0)
    if isinstance(r, Exception):
        raise r
    return r
def retry(f):
    waits = []
    for i in range(4):
        try:
            return f(), waits
        except ConnectionError:
            if i == 3:
                raise
            waits.append(100 * 2 ** i)
print(retry(fn))
```

## Production

**TypeScript (Node)**
```ts
const r = await fetch(url, { signal: AbortSignal.timeout(800) });
```
**Java (Resilience4j, Spring Boot)**
```java
@Retry(name = "stock") @TimeLimiter(name = "stock")
public CompletableFuture<Stock> get(String sku) { return CompletableFuture.supplyAsync(() -> client.get(sku)); }
```
```yaml
resilience4j.retry.instances.stock:
  max-attempts: 3
  wait-duration: 100ms
  enable-exponential-backoff: true
  enable-randomized-wait: true
```
**Python (FastAPI, tenacity)**
```python
@retry(stop=stop_after_attempt(3), wait=wait_random_exponential(multiplier=0.1, max=2),
       retry=retry_if_exception_type(httpx.TransportError))
async def get(sku): return await http.get(f"/stock/{sku}", timeout=0.8)
```
**Go**
```go
ctx, cancel := context.WithTimeout(ctx, 800*time.Millisecond)
defer cancel()
for i := 0; i < 3; i++ {
    if err = call(ctx); err == nil { break }
    time.Sleep(time.Duration(rand.Int64N(int64(100 * time.Millisecond << i))))
}
```

## Interview check

**Q: Why jitter?**
> Without it all clients retry in lockstep and hit the recovering service in synchronised waves.

**Q: Which errors are retryable?**
> Transient: timeouts, 502/503/504, 429 with backoff. Not validation or auth errors.

**Q: A POST timed out. Retry?**
> Only with an idempotency key, as the first attempt may have succeeded.

**Q: How do you stop a retry storm?**
> Retry at one layer, budgets, jitter, circuit breakers, and load shedding.

**Q: How should nested timeouts relate?**
> Outer must exceed inner times attempts, or better, propagate one deadline.
