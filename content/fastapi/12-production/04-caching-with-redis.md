---
title: Caching with Redis
description: Cache-aside with redis.asyncio from a FastAPI dependency, key design, TTLs with jitter, invalidation after commit and its races, negative caching, stampede protection, serialization with Pydantic, and what happens when Redis is down.
minutes: 18
objectives:
  - Implement cache-aside with correct invalidation in a FastAPI service
  - Design cache keys, TTLs and serialization that survive deploys and multi-tenancy
  - Explain stampedes, stale-fill races and Redis failure handling
---

## Explain it like I'm 10

A cache keeps quick copies of slow answers so you do not ask the database every time. Redis is a popular shared cache. This lesson covers how to use it from FastAPI safely, and what to do when it is out of date or down.

Think of a class whiteboard where the teacher writes today's lunch menu copied from the kitchen's book. Pupils read the board instead of walking to the kitchen. If the kitchen changes the menu, the board must be wiped. If the board falls down, pupils can still walk to the kitchen, just more slowly.

Tiny example: GET /products/1 looks for key shop:v1:product:1 in Redis. On a miss, it reads the database, stores it for 5 minutes (plus random extra in real code), and returns it. After a price change commits, the app deletes that key. A missing book is cached as "not found" briefly, so repeated lookups do not hammer the database. If Redis times out, the app falls back to the database.

**Words to know**
- **Cache-aside**: the app checks the cache, then loads and fills it on a miss.
- **redis.asyncio**: the async Redis client for Python.
- **Key design**: clear key names with a version and tenant.
- **TTL with jitter**: expiry time plus a random amount.
- **Invalidation**: removing stale entries after data changes.
- **Negative caching**: caching "not found" results.
- **Stampede**: many requests rebuilding the same entry at once.
- **Fallback**: what to do when the cache is unavailable.

## Where a shared cache fits

| Layer | Shared across workers and pods? | Good for |
|---|---|---|
| HTTP (`Cache-Control`, `ETag`, CDN) | yes, outside your service | public GETs, static-ish resources |
| In-process (`lru_cache`, `cachetools.TTLCache`) | **no**: one copy per worker | config, tiny hot lookups, things that may be briefly stale per process |
| **Redis** | yes | DB-heavy reads, cross-pod rate limits and locks, session data, expensive aggregates |

A cache is a **copy**. The database stays the source of truth, every entry has a TTL, and the code must
work (slower) with an empty or unavailable cache.

## The real client (static)

```python
import redis.asyncio as redis

@asynccontextmanager
async def lifespan(app):
    app.state.redis = redis.Redis.from_url(
        settings.redis_url,                       # rediss://... for TLS
        decode_responses=False,                   # store bytes: Pydantic JSON in, JSON out
        socket_timeout=0.2, socket_connect_timeout=0.2,   # a cache must never be slower than the DB
        max_connections=50,                       # connection pool per worker
        health_check_interval=30,
    )
    yield
    await app.state.redis.aclose()

async def get_redis(request: Request) -> redis.Redis:
    return request.app.state.redis

async def get_product(pid: int, r: Redis, session: AsyncSession) -> ProductOut:
    key = f"shop:v3:product:{pid}"
    try:
        raw = await r.get(key)
        if raw is not None:
            return ProductOut.model_validate_json(raw)          # parse in Rust, no json.loads
    except redis.RedisError:
        metrics.cache_errors.inc()                              # fail open: fall through to the DB
    product = await repo.get(session, pid)
    data = ProductOut.model_validate(product)
    try:
        await r.set(key, data.model_dump_json(), ex=300 + random.randint(0, 60))   # TTL + jitter
    except redis.RedisError:
        pass
    return data
```

## Key design

```text
<service>:<schema-version>:<tenant>:<entity>:<id>[:<variant>]
shop:v3:t-42:product:981:lang=de
```

* **Version prefix** (`v3`): bump it when the cached shape changes. Old pods keep reading `v2` during a
  rolling deploy, new pods read `v3`, and nobody parses the other's format.
* **Tenant / user** in the key for anything that is not global. A cache key without the tenant is a
  cross-tenant data leak waiting to happen.
* **Variant** for anything that changes the payload: language, currency, permissions, query filters
  (hash the normalised filter dict).
* In Redis Cluster, `{hash tags}` (`shop:{t-42}:...`) keep related keys in one slot for multi-key ops.

## Invalidation: delete after commit, not update

On a write, **delete** the key after the DB transaction commits; the next read refills it. Updating the
cache in place (write-through) races with concurrent writers and can store a value whose transaction
then rolled back. Deleting *before* the commit lets a concurrent reader refill the old value.

Even "delete after commit" has a classic race:

```text
reader:  cache miss ─► SELECT (old row) ............................... SET key = old  ← stale until TTL
writer:                  UPDATE ─► COMMIT ─► DEL key
```

The reader fetched before the commit and wrote after the delete. Mitigations: short TTLs (staleness is
bounded), a **delayed second delete** (delete again a second later), or versioned values (store the row
version and refuse to overwrite a newer one). For data that must never be stale (balances,
permissions), do not cache it, or cache with explicit version checks.

## Runnable: cache-aside with invalidation and negative caching

The cells cannot reach a Redis server, so `FakeRedis` below implements the handful of commands used
(`GET`, `SET` with `EX`/`NX`, `DEL`) over a dict with an injectable clock. The FastAPI part is the same
code you would write against `redis.asyncio`.

```python run
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel

class FakeRedis:
    def __init__(self, clock):
        self.data, self.clock, self.commands = {}, clock, []
    async def get(self, key):
        self.commands.append("GET")
        value, expires = self.data.get(key, (None, None))
        if expires is not None and expires <= self.clock():
            del self.data[key]
            return None
        return value
    async def set(self, key, value, ex=None, nx=False):
        self.commands.append("SET")
        if nx and await self.get(key) is not None:
            return None
        self.data[key] = (value, self.clock() + ex if ex else None)
        return True
    async def delete(self, *keys):
        self.commands.append("DEL")
        return sum(self.data.pop(k, None) is not None for k in keys)

now = {"t": 0}
cache = FakeRedis(lambda: now["t"])
DB = {1: {"id": 1, "name": "Lamp", "price": 20}}
db_reads = []
MISSING = b"__none__"                             # negative-cache marker

class Product(BaseModel):
    id: int
    name: str
    price: int

async def get_cache() -> FakeRedis:
    return cache

app = FastAPI()

@app.get("/products/{pid}")
async def read(pid: int, r: Annotated[FakeRedis, Depends(get_cache)]) -> Product:
    key = f"shop:v1:product:{pid}"
    raw = await r.get(key)
    if raw == MISSING:
        raise HTTPException(404, "not found (cached)")
    if raw is not None:
        return Product.model_validate_json(raw)
    db_reads.append(pid)
    row = DB.get(pid)
    if row is None:
        await r.set(key, MISSING, ex=30)          # short TTL: absent ids should not hammer the DB
        raise HTTPException(404, "not found")
    product = Product.model_validate(row)
    await r.set(key, product.model_dump_json(), ex=300)
    return product

@app.put("/products/{pid}/price")
async def reprice(pid: int, price: int, r: Annotated[FakeRedis, Depends(get_cache)]):
    DB[pid]["price"] = price                      # "commit"
    await r.delete(f"shop:v1:product:{pid}")      # then invalidate
    return {"ok": True}

async def main():
    async with client(app) as c:
        a = (await c.get("/products/1")).json()            # miss -> DB
        b = (await c.get("/products/1")).json()            # hit
        await c.put("/products/1/price", params={"price": 25})
        d = (await c.get("/products/1")).json()            # miss after invalidation
        e = [(await c.get("/products/9")).json()["detail"] for _ in range(2)]   # negative caching
        now["t"] = 301
        await c.get("/products/1")                          # TTL expired -> DB again
    print(a["price"], b["price"], d["price"])
    print(e)
    print("db reads:", db_reads)

asyncio.run(main())
```

Read the output: the second read of product 1 never touched the DB, the price change was visible
immediately because the write deleted the key, the unknown id 9 hit the DB once and then was answered
from the negative cache, and the TTL bounded how long any entry could live.

## Stampedes (thundering herd)

When a hot key expires, every concurrent request misses at the same moment and recomputes it, which can
take the database down exactly when traffic peaks. Defences, usually combined:

* **TTL jitter** so keys written together do not expire together.
* **Single-flight per process** (one in-flight computation per key, others await it; see the previous
  lesson's exercise).
* **A Redis lock across pods**: `SET lock:key <token> NX PX 5000`; the winner recomputes, the losers
  wait briefly and re-read, or serve the stale value. Release with a compare-and-delete Lua script so
  you never delete another holder's lock.
* **Stale-while-revalidate**: store a soft expiry inside the value and a longer hard TTL on the key;
  after the soft expiry one caller refreshes in the background while others keep serving the stale copy.
* **Probabilistic early refresh** (XFetch): each reader refreshes slightly before expiry with a
  probability that rises as expiry approaches.

## When Redis is slow or down

* Short socket timeouts (hundreds of ms), and **fail open**: a cache error means "miss", logged and
  counted, never a 500.
* A circuit breaker stops hammering a dead Redis and stops every request paying the timeout.
* Watch the hit ratio, latency, evictions and memory. Set `maxmemory` and an eviction policy
  (`allkeys-lru` or `allkeys-lfu` for a pure cache); `noeviction` turns a full cache into write errors.
* Do not mix durable data (queues, rate-limit counters you rely on) and disposable cache entries in one
  Redis with an eviction policy that may drop the durable keys.

## Exercise: a reusable cache-aside helper

Write `cached(r, key, ttl, loader)`: return the cached value if present, otherwise `await loader()`,
store it with `ex=ttl` and return it. A loader result of `None` must be cached as the marker `"<none>"`
with a TTL of `ttl // 10` (negative caching) and returned as `None`. Values are strings. The run prints
the result of each call, how often each loader ran, and the stored TTLs.

```python exercise id=cacheaside
class FakeRedis:
    def __init__(self):
        self.data = {}
    async def get(self, key):
        return self.data.get(key, (None, None))[0]
    async def set(self, key, value, ex=None):
        self.data[key] = (value, ex)

NONE = "<none>"

async def cached(r, key, ttl, loader):
    # TODO: hit, miss + store, negative caching with ttl // 10
    return await loader()

runs = {"user": 0, "ghost": 0}

async def load_user():
    runs["user"] += 1
    return "ada"

async def load_ghost():
    runs["ghost"] += 1
    return None

async def main():
    r = FakeRedis()
    out = []
    for _ in range(3):
        out.append(await cached(r, "u:1", 600, load_user))
        out.append(await cached(r, "u:404", 600, load_ghost))
    print(out)
    print(runs)
    print(sorted((k, ttl) for k, (_, ttl) in r.data.items()))

asyncio.run(main())
```

```text expect id=cacheaside
['ada', None, 'ada', None, 'ada', None]
{'user': 1, 'ghost': 1}
[('u:1', 600), ('u:404', 60)]
```

```python solution id=cacheaside
class FakeRedis:
    def __init__(self):
        self.data = {}
    async def get(self, key):
        return self.data.get(key, (None, None))[0]
    async def set(self, key, value, ex=None):
        self.data[key] = (value, ex)

NONE = "<none>"

async def cached(r, key, ttl, loader):
    raw = await r.get(key)
    if raw == NONE:
        return None
    if raw is not None:
        return raw
    value = await loader()
    if value is None:
        await r.set(key, NONE, ex=max(1, ttl // 10))
        return None
    await r.set(key, value, ex=ttl)
    return value

runs = {"user": 0, "ghost": 0}

async def load_user():
    runs["user"] += 1
    return "ada"

async def load_ghost():
    runs["ghost"] += 1
    return None

async def main():
    r = FakeRedis()
    out = []
    for _ in range(3):
        out.append(await cached(r, "u:1", 600, load_user))
        out.append(await cached(r, "u:404", 600, load_ghost))
    print(out)
    print(runs)
    print(sorted((k, ttl) for k, (_, ttl) in r.data.items()))

asyncio.run(main())
```

## Exercise: tenant-safe cache keys

Write `cache_key(service, version, tenant, entity, ident, **variant)`. It joins the parts with `:`, and
appends the variant as `k=v` pairs **sorted by key** and joined with `,` (so `lang=de,cur=EUR` and
`cur=EUR,lang=de` produce the same key). A missing tenant must raise `ValueError("tenant required")`
unless `tenant="global"` is passed explicitly.

```python exercise id=cachekey
def cache_key(service, version, tenant, entity, ident, **variant):
    # TODO
    return ""

print(cache_key("shop", "v3", "t-42", "product", 981, lang="de", cur="EUR"))
print(cache_key("shop", "v3", "t-42", "product", 981, cur="EUR", lang="de"))
print(cache_key("shop", "v3", "global", "country", "NO"))
try:
    cache_key("shop", "v3", None, "product", 1)
except ValueError as e:
    print("error:", e)
```

```text expect id=cachekey
shop:v3:t-42:product:981:cur=EUR,lang=de
shop:v3:t-42:product:981:cur=EUR,lang=de
shop:v3:global:country:NO
error: tenant required
```

```python solution id=cachekey
def cache_key(service, version, tenant, entity, ident, **variant):
    if not tenant:
        raise ValueError("tenant required")
    key = f"{service}:{version}:{tenant}:{entity}:{ident}"
    if variant:
        key += ":" + ",".join(f"{k}={variant[k]}" for k in sorted(variant))
    return key

print(cache_key("shop", "v3", "t-42", "product", 981, lang="de", cur="EUR"))
print(cache_key("shop", "v3", "t-42", "product", 981, cur="EUR", lang="de"))
print(cache_key("shop", "v3", "global", "country", "NO"))
try:
    cache_key("shop", "v3", None, "product", 1)
except ValueError as e:
    print("error:", e)
```

## Interview check

**Q: How do you add Redis caching to a FastAPI endpoint?**
> Create one `redis.asyncio` client (with its pool and short timeouts) in the lifespan and inject it with a dependency. Use cache-aside: read the key, on a miss load from the DB, serialize with Pydantic (`model_dump_json` / `model_validate_json`), and `SET` with a TTL plus jitter. Keys carry a schema version, the tenant or user, and any variant. Cache errors are treated as misses.

**Q: How do you invalidate on writes, and what can still go wrong?**
> Delete the key after the transaction commits, rather than updating it. A reader that loaded the old row before the commit can still write it back after the delete, so stale data survives until the TTL; mitigate with short TTLs, a delayed second delete, or version checks. Do not cache data that must never be stale.

**Q: What is a cache stampede and how do you prevent it?**
> Many requests miss the same hot key at once and all hit the database. Prevent it with TTL jitter, single-flight per process, a Redis `SET NX PX` lock across pods with the losers serving stale data or waiting, stale-while-revalidate, or probabilistic early refresh.

**Q: Redis goes down. What happens to your API?**
> It should keep working, slower: short socket timeouts, cache errors counted and treated as misses (fail open), and a circuit breaker so requests stop paying the timeout. The DB must be sized to survive a cold cache, or you need load shedding. Rate limiting or locks that rely on Redis need an explicit fail-open or fail-closed decision.

**Q: Why put a version and the tenant in every cache key?**
> The version lets old and new pods coexist during a rolling deploy without reading each other's formats, and bumping it invalidates everything at once. The tenant (or user) prevents one customer's cached data from being served to another, which is a data breach, not just a bug.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
