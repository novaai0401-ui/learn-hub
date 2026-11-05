---
title: Concurrency patterns in handlers
description: Fan-out with asyncio.gather and TaskGroup, timeouts, bounded concurrency with semaphores, partial failure, a shared httpx.AsyncClient, and cancellation on client disconnect.
minutes: 16
objectives:
  - Fan out to several downstream calls concurrently with bounded parallelism
  - Apply timeouts and handle partial failure deliberately
  - Reuse one AsyncClient and explain why per-request clients hurt
---

## Explain it like I'm 10

Async code can do several waiting jobs at the same time, like calling three other services at once. This lesson covers how to start them together, set time limits, cap how many run at once, handle some failing, and stop when the client leaves.

Think of sending three friends to three shops at the same time instead of one after another. You give each a time limit, you do not send more friends than the car holds, and if one shop is shut, you still use what the others bought.

Tiny example: three calls taking 1, 2 and 3 seconds finish in about 3 seconds with gather, not 6. A semaphore of 2 lets only 2 run at once. A timeout of 2 seconds cancels the slow one and returns a fallback. One shared httpx client reuses connections instead of opening new ones every request.

**Words to know**
- **Concurrency**: making progress on several tasks during the same time.
- **asyncio.gather / TaskGroup**: run several coroutines at once and wait for all.
- **Timeout**: the longest you will wait.
- **Semaphore**: a counter limiting how many tasks run at once.
- **Partial failure**: some tasks fail while others succeed.
- **httpx.AsyncClient**: an async HTTP client with connection pooling.
- **Cancellation**: stopping a task, for example when the client disconnects.

## Fan-out with `gather`

A product page aggregating three services should take max(latencies), not their sum. The downstream
services here are simulated with `httpx.MockTransport`, which takes an async handler: a real httpx
client with fake responses and no network.

```python run
import asyncio, httpx
from fastapi import FastAPI

DELAYS = {"/price": 0.03, "/stock": 0.02, "/reviews": 0.01}
order = []

async def downstream(request: httpx.Request) -> httpx.Response:
    await asyncio.sleep(DELAYS[request.url.path])
    order.append(request.url.path)
    return httpx.Response(200, json={"path": request.url.path, "ok": True})

upstream = httpx.AsyncClient(transport=httpx.MockTransport(downstream), base_url="http://svc")
app = FastAPI()

@app.get("/product/{pid}")
async def product(pid: int):
    price, stock, reviews = await asyncio.gather(
        upstream.get("/price"), upstream.get("/stock"), upstream.get("/reviews"))
    return {"pid": pid, "parts": [r.json()["path"] for r in (price, stock, reviews)]}

async def main():
    async with client(app) as c:
        print((await c.get("/product/1")).json())
    print("completion order:", order)
    await upstream.aclose()

asyncio.run(main())
```

`gather` returns results in **argument order** regardless of completion order. By default the first
exception propagates, while the other awaitables **keep running**, so their results are lost and they may
still be holding connections. Use `return_exceptions=True` to collect failures, or `asyncio.TaskGroup`
(Python 3.11+), which **cancels siblings** on the first failure and raises an `ExceptionGroup`.

## Timeouts and partial failure

Decide per dependency: is it **required** (fail the request with 502 or 504) or **optional** (degrade,
omitting reviews, say)? Always bound the wait.

```python run
import asyncio
from fastapi import FastAPI, HTTPException

async def price():   await asyncio.sleep(0.01); return 9.99
async def reviews(): await asyncio.sleep(1.0);  return ["slow"]           # too slow
async def stock():   await asyncio.sleep(0.01); raise ConnectionError("stock down")

app = FastAPI()

@app.get("/page")
async def page():
    try:
        p = await asyncio.wait_for(price(), timeout=0.2)                   # required
    except asyncio.TimeoutError:
        raise HTTPException(504, "price service timeout")
    rv, st = await asyncio.gather(asyncio.wait_for(reviews(), 0.05), stock(), return_exceptions=True)
    return {
        "price": p,
        "reviews": rv if not isinstance(rv, BaseException) else None,
        "stock": st if not isinstance(st, BaseException) else None,
        "degraded": sorted(n for n, v in [("reviews", rv), ("stock", st)] if isinstance(v, BaseException)),
    }

async def main():
    async with client(app) as c:
        print((await c.get("/page")).json())

asyncio.run(main())
```

On Python 3.11+, `async with asyncio.timeout(0.2):` is the structured alternative to `wait_for`.
`asyncio.TimeoutError` is an alias of the builtin `TimeoutError` since 3.11. In production, also set
**client-level** timeouts (`httpx.Timeout(connect=1, read=2)`). The default httpx timeout is 5 s, and an
unbounded client can hang a worker on a dead upstream.

## Bounded concurrency

Fanning out to 1,000 ids with `gather` opens 1,000 connections at once and gets you rate limited.
Cap it with a semaphore, or rely on the client's pool limits
(`httpx.Limits(max_connections=20)`).

```python run
import asyncio

async def fetch(i, sem, stats):
    async with sem:
        stats["now"] += 1
        stats["peak"] = max(stats["peak"], stats["now"])
        await asyncio.sleep(0.01)
        stats["now"] -= 1
        return i * i

async def main():
    sem, stats = asyncio.Semaphore(5), {"now": 0, "peak": 0}
    results = await asyncio.gather(*(fetch(i, sem, stats) for i in range(20)))
    print(sum(results), "peak concurrency:", stats["peak"])

asyncio.run(main())
```

## One client for the app, not one per request

`httpx.AsyncClient()` owns a **connection pool**. Creating one per request throws away keep-alive and
TLS sessions, adding a TCP and TLS handshake to every call, and leaks sockets if you forget to close it.
Create it once in the **lifespan** (next lesson), store it on `app.state`, and inject it with a dependency.
The same applies to DB engines and Redis pools.

## Client disconnects and cancellation

When a client disconnects mid-request, Uvicorn notifies the app (`http.disconnect`), but **FastAPI does
not cancel your handler automatically** in regular endpoints. For expensive streaming or long polling,
check `await request.is_disconnected()` in your loop. In `StreamingResponse`, Starlette stops iterating
when the client goes away.

## Exercise: bounded fan-out with partial failure

Implement `GET /batch?ids=1&ids=2...`. Fetch each id with `lookup(i)` concurrently, with **at most 3 in
flight** (a semaphore). Ids that raise go into `"failed"` (sorted), the rest go into `"ok"` as
`{id: value}`. Also return the observed `"peak"` concurrency.

```python exercise id=batch
import asyncio
from typing import Annotated
from fastapi import FastAPI, Query

app = FastAPI()
state = {"now": 0, "peak": 0}

async def lookup(i: int) -> int:
    state["now"] += 1
    state["peak"] = max(state["peak"], state["now"])
    try:
        await asyncio.sleep(0.01)
        if i % 4 == 0:
            raise KeyError(i)
        return i * 10
    finally:
        state["now"] -= 1

@app.get("/batch")
async def batch(ids: Annotated[list[int], Query()]):
    # TODO: semaphore(3), gather with return_exceptions, split ok/failed
    return {"ok": {}, "failed": [], "peak": state["peak"]}

async def main():
    async with client(app) as c:
        r = await c.get("/batch", params={"ids": list(range(1, 10))})
        print(r.json())

asyncio.run(main())
```

```text expect id=batch
{'ok': {'1': 10, '2': 20, '3': 30, '5': 50, '6': 60, '7': 70, '9': 90}, 'failed': [4, 8], 'peak': 3}
```

```python solution id=batch
import asyncio
from typing import Annotated
from fastapi import FastAPI, Query

app = FastAPI()
state = {"now": 0, "peak": 0}

async def lookup(i: int) -> int:
    state["now"] += 1
    state["peak"] = max(state["peak"], state["now"])
    try:
        await asyncio.sleep(0.01)
        if i % 4 == 0:
            raise KeyError(i)
        return i * 10
    finally:
        state["now"] -= 1

@app.get("/batch")
async def batch(ids: Annotated[list[int], Query()]):
    sem = asyncio.Semaphore(3)
    async def guarded(i):
        async with sem:
            return await lookup(i)
    results = await asyncio.gather(*(guarded(i) for i in ids), return_exceptions=True)
    ok = {i: v for i, v in zip(ids, results) if not isinstance(v, BaseException)}
    failed = sorted(i for i, v in zip(ids, results) if isinstance(v, BaseException))
    return {"ok": ok, "failed": failed, "peak": state["peak"]}

async def main():
    async with client(app) as c:
        r = await c.get("/batch", params={"ids": list(range(1, 10))})
        print(r.json())

asyncio.run(main())
```

Note that JSON object keys are always strings, so `{1: 10}` comes back as `{'1': 10}`.

## Interview check

**Q: `asyncio.gather` vs `TaskGroup`?**
> `gather` returns results in order. On the first exception it propagates that error but does not cancel the other tasks, unless you cancel the gather itself. `return_exceptions=True` collects errors as values. `TaskGroup` (3.11+) is structured concurrency: on the first failure it cancels the siblings, waits for them, and raises an `ExceptionGroup`. Prefer it for all-or-nothing work, and gather with `return_exceptions` for best-effort aggregation.

**Q: How do you stop a slow downstream from hanging your API?**
> Client timeouts (httpx `Timeout` per phase), an overall deadline per request (`asyncio.timeout`), bounded pools (`Limits`), and circuit breakers or retries with backoff and jitter for transient errors. Required parts return 502 or 504, and optional parts degrade.

**Q: Why should `httpx.AsyncClient` be a singleton?**
> It holds the connection pool. A per-request client pays a TCP and TLS handshake every time, loses HTTP keep-alive, and risks leaking sockets. Create it in the lifespan, close it on shutdown, and inject it with a dependency. Tests override that dependency with a `MockTransport` client.

**Q: You fan out to 500 ids and the downstream starts returning 429. Fix?**
> Bound concurrency with a semaphore or pool limits, batch the ids if the downstream has a bulk endpoint, respect `Retry-After` with backoff, and cache results. Unbounded `gather` is a self-inflicted DDoS.

**Q: Does FastAPI cancel the handler when the client disconnects?**
> Not for regular endpoints: the handler keeps running to completion. Streaming responses stop when the send fails. For long work, check `request.is_disconnected()` periodically, or move the work to a background job the client polls.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
