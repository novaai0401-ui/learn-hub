---
title: Timeouts and retries
description: Deadlines, exponential backoff with jitter, retry budgets and retry storms.
minutes: 14
objectives:
  - Set timeouts from a deadline budget
  - Implement backoff with full jitter
  - Explain retry amplification
---

## Explain it like I'm 10

Calls between services can be slow or fail. A timeout stops you waiting forever. A retry tries again. But careless retries can multiply traffic and turn a small problem into an outage, called a retry storm.

Think of a stack of people passing a message up a ladder. If each person, when unsure, shouts the message three times, the person at the top hears it 3 times 3 times 3, which is 27 times. Backoff and a retry budget keep the shouting sensible.

Tiny example: a 500 ms deadline for the whole request. Between tries, wait a random time up to 100 ms, then up to 200, then up to 400: that is backoff with jitter. With three layers each retrying 3 times, one user request can become 27 calls to the bottom service. A retry budget like "at most 10 percent extra" prevents that.

Words to know:
- **Timeout**: the longest time you will wait.
- **Deadline**: an absolute finish time passed down the chain.
- **Retry**: trying a failed call again.
- **Exponential backoff**: waiting longer after each failure.
- **Jitter**: random variation in wait times.
- **Retry budget**: a cap on extra traffic from retries.
- **Retry storm**: retries multiplying load during an outage.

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
