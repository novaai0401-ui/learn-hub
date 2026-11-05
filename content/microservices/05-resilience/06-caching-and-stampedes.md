---
title: Caching across services
description: Cache-aside, invalidation by event, stampedes, and caching as a dependency.
minutes: 12
objectives:
  - Choose a cache strategy and invalidation route
  - Prevent a stampede with request coalescing
  - Explain why a cache hides a capacity dependency
---

## Explain it like I'm 10

Caching keeps a copy of data close by so you do not ask the slow source every time. But caches must be refreshed when data changes, and when a popular item expires, many requests can hit the source at once. That rush is called a stampede.

Think of a school notice board with today's lunch menu. Pupils read the board instead of asking the cook. When the menu is taken down at noon and not replaced yet, 300 pupils run to the kitchen at once. Better: one pupil goes to ask, and everyone else waits for the new notice.

Tiny example: cache-aside: check the cache for product 7; if missing, read the database and store the result for 60 seconds. When the product changes, an event deletes the cache entry. Single flight means that if 100 requests miss at once, only one fetches from the database and the other 99 share its answer.

Words to know:
- **Cache**: a fast store of copies.
- **Cache-aside**: the app checks the cache, then loads and stores on a miss.
- **TTL**: time to live, how long an entry stays.
- **Invalidation**: removing or updating stale entries.
- **Cache stampede**: many requests hitting the source when an entry expires.
- **Single flight**: only one request fetches, others wait for it.
- **Caching as a dependency**: when the system cannot cope if the cache disappears.

## Strategies

* **Cache-aside:** read cache, on miss load and fill. The common default.
* **Read-through / write-through:** the cache layer does it. **Write-behind:** fast, may lose data.
* **Invalidate:** TTL as a safety net, plus an event when the owner changes data. Delete on event rather than update, or two racing updates can leave old data. Version keys avoid some races.
* **Stale-while-revalidate:** serve old data while one worker refreshes. **Stale-if-error:** a cheap fallback.

**Stampede:** a hot key expires and thousands of callers hit the database. Fixes: request coalescing (single-flight), a lock with stale serving, jittered TTLs, and early probabilistic refresh.

**Hidden dependency:** with a 95% hit rate, the database sees 5% of traffic. If the cache dies it sees 100%, which is 20×. So either size for that, or shed. After a cache restart, warm gradually.

```python run
hit = 0.95
rps = 10000
print(round(rps * (1 - hit)), rps, round(1 / (1 - hit)))
```

```python exercise id=flight
# Single-flight: requests for one key arrive while a load is in progress. Only the first loads.
# Events are (time, key). A load lasts 5 time units. Print the number of loads.
reqs = [(0, "k"), (1, "k"), (4, "k"), (6, "k"), (7, "j")]
print("TODO")
```
```text expect id=flight
3
```
```python solution id=flight
reqs = [(0, "k"), (1, "k"), (4, "k"), (6, "k"), (7, "j")]
busy = {}
loads = 0
for t, k in reqs:
    if t >= busy.get(k, -1):
        loads += 1
        busy[k] = t + 5
print(loads)
```

Hand check: k loads at 0, busy until 5; t=1 and t=4 join it; t=6 starts another load (in this model the value is not retained); j loads at 7. So 3.

## Single flight

**TypeScript (Node)**
```ts
const inflight = new Map<string, Promise<Stock>>();
function get(k: string) {
  if (!inflight.has(k)) inflight.set(k, load(k).finally(() => inflight.delete(k)));
  return inflight.get(k)!;
}
```
**Java (Spring Boot, Caffeine)**
```java
Cache<String, Stock> cache = Caffeine.newBuilder().expireAfterWrite(Duration.ofSeconds(30)).build();
Stock s = cache.get(sku, this::load); // one computation per key, others wait
```
**Python (FastAPI)**
```python
inflight: dict[str, asyncio.Task] = {}
async def get(k):
    t = inflight.get(k) or inflight.setdefault(k, asyncio.create_task(load(k)))
    t.add_done_callback(lambda _: inflight.pop(k, None))
    return await t
```
**Go**
```go
var g singleflight.Group // golang.org/x/sync/singleflight
v, err, _ := g.Do(key, func() (any, error) { return load(ctx, key) })
```

## Interview check

**Q: Delete or update the cache on change?**
> Delete. Concurrent updates can be applied out of order, whereas a delete forces a fresh read.

**Q: How do you invalidate across services?**
> The owner publishes a change event and each cache holder deletes. Keep a TTL for missed events.

**Q: Cache a downstream response in the caller?**
> Yes for resilience, but it is a read copy: agree on staleness and do not cache personal data in shared keys.

**Q: What is cache penetration?**
> Requests for keys that do not exist miss every time. Cache the negative result briefly, or use a Bloom filter.

**Q: Redis fails. What happens?**
> Without planning, the database takes full load. Add a local cache, a breaker around Redis, and shedding.
