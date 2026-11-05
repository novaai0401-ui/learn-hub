---
title: async def vs def and the thread pool
description: How FastAPI runs async and sync endpoints and dependencies, the 40-thread AnyIO limiter, why one blocking call in async def stalls every request, and how to fix it.
minutes: 16
objectives:
  - Explain exactly where async and sync endpoints execute
  - Diagnose an event loop blocked by sync I/O or CPU work
  - Choose between async def, def, to_thread and a process pool
---

## Explain it like I'm 10

FastAPI runs async def endpoints on a single event loop and plain def endpoints in a pool of helper threads. The key rule: never do slow blocking work inside async def, or every request waits.

Think of one very fast chef (the event loop) who juggles many orders by starting the oven and moving on. If the chef stops to stare at one pot for 5 minutes, nobody else gets served. Plain def endpoints are handed to a team of about 40 helpers so the chef stays free.

Tiny example: an async def endpoint calls time.sleep(2). Ten requests now take 20 seconds in total, one after another. Using await asyncio.sleep(2), they all finish in about 2 seconds. Or make it plain def, and the helpers handle it.

**Words to know**
- **async def**: a coroutine function that can pause with await.
- **await**: pause here until the result is ready, letting other work run.
- **Event loop**: the scheduler that runs async tasks.
- **Blocking call**: code that holds the thread while waiting, like time.sleep or a sync database call.
- **Thread pool**: a group of worker threads for sync code.
- **AnyIO limiter**: caps the thread pool, at 40 by default.
- **run_in_threadpool**: moves a blocking call off the loop.

## The rule FastAPI follows

| You write | FastAPI runs it | Blocking call inside? |
|---|---|---|
| `async def` endpoint or dependency | directly **on the event loop** | stalls **every** request on that worker |
| `def` endpoint or dependency | `anyio.to_thread.run_sync` in a **thread pool** | blocks one pool thread only |
| a class dependency | its `__init__` in the thread pool (a class is not a coroutine function) | as for `def` |
| `def` yield dependency | setup and teardown in the thread pool | as for `def` |
| sync exception handler or background task | thread pool | as for `def` |

The pool is AnyIO's default **CapacityLimiter of 40 tokens**, shared by every `def` endpoint and
dependency in the process. The 41st concurrent sync call waits. You can raise it in the lifespan:

```python
import anyio
@asynccontextmanager
async def lifespan(app):
    anyio.to_thread.current_default_thread_limiter().total_tokens = 100
    yield
```

## Watching the loop stall

Two "requests" run concurrently. The good handler awaits (`asyncio.sleep` stands in for an async DB
call), and the bad one calls a blocking function (standing in for `requests.get` or a sync driver).
We record the order of events instead of timings, so the output is deterministic.

```python run
import asyncio, time
from fastapi import FastAPI

app = FastAPI()
events = []

def blocking_io():
    time.sleep(0.05)          # requests.get(...), psycopg2, open(...).read() on NFS, bcrypt...

@app.get("/good/{name}")
async def good(name: str):
    events.append(f"{name} start")
    await asyncio.sleep(0.05)  # yields to the loop
    events.append(f"{name} end")
    return {}

@app.get("/bad/{name}")
async def bad(name: str):
    events.append(f"{name} start")
    blocking_io()              # never yields: nothing else runs meanwhile
    events.append(f"{name} end")
    return {}

async def main():
    async with client(app) as c:
        for kind in ["good", "bad"]:
            events.clear()
            await asyncio.gather(c.get(f"/{kind}/A"), c.get(f"/{kind}/B"))
            print(kind, events)

asyncio.run(main())
```

With `good`, B starts while A is waiting: the requests overlap. With `bad`, A runs to completion
before B starts. In production this shows up as a p99 latency spike across **all** endpoints, health
checks failing under load, and low CPU, because the worker is waiting on I/O while holding the loop.

## Fixes, in order of preference

1. **Use an async library**: httpx `AsyncClient`, asyncpg or psycopg 3 async, SQLAlchemy `AsyncSession`, redis.asyncio, aiofiles/anyio for files.
2. **Declare the endpoint `def`** if the whole handler is sync. FastAPI moves it to the thread pool for you.
3. **Offload one call** from an otherwise async handler: `await anyio.to_thread.run_sync(fn, arg)`, `await asyncio.to_thread(fn, arg)` or `await run_in_threadpool(fn, arg)` from `fastapi.concurrency`.
4. **CPU-bound** work (image processing, big JSON, model inference, password hashing at scale): threads do not help because of the GIL (on a free-threaded 3.13t build that is changing, but library support is still thin). Use a `ProcessPoolExecutor` (`loop.run_in_executor(pool, fn)`), a task queue, or a separate service. Lesson 04 of this module covers process pools, sizing and micro-batching in depth.

```python
from fastapi.concurrency import run_in_threadpool

@app.get("/report")
async def report(db: AsyncDB):
    rows = await db.fetch_all(q)                                  # async I/O on the loop
    pdf = await run_in_threadpool(render_pdf_sync, rows)          # sync lib offloaded
    return Response(pdf, media_type="application/pdf")
```

> Cells in this track cannot use threads (browser Pyodide has none), so `run_in_threadpool` appears only
> in static fences. Its semantics are the same as `def` endpoints.

## Making blocking visible

* Run asyncio debug mode (`PYTHONASYNCIODEBUG=1` or `loop.set_debug(True)`). It logs callbacks slower than `loop.slow_callback_duration` (100 ms by default).
* A tiny "loop lag" monitor: a task that sleeps 0.5 s and records how late it wakes. Export it as a metric.
* Profile with py-spy (`py-spy dump --pid` shows what the loop thread is stuck in).

```python run
import asyncio, time

async def lag_probe(samples, interval=0.01, n=3):
    loop = asyncio.get_running_loop()
    for _ in range(n):
        t0 = loop.time()
        await asyncio.sleep(interval)
        samples.append(loop.time() - t0 - interval)

async def main():
    samples = []
    probe = asyncio.create_task(lag_probe(samples))
    await asyncio.sleep(0)            # let the probe start its first sleep
    t0 = time.perf_counter()
    while time.perf_counter() - t0 < 0.1:   # CPU-bound busy work steals the loop for 100 ms
        pass
    await probe
    print("first sample delayed by >= 50ms:", samples[0] >= 0.05)

asyncio.run(main())
```

## Exercise: fix the blocking handler

`/convert` calls `slow_lookup`, which is sync and blocking. The required change: make the endpoint
**not** block the loop while keeping its `async def` signature, using the async variant
`slow_lookup_async` that the library also provides. The check runs two requests concurrently and expects
them to interleave.

```python exercise id=unblock
import asyncio, time
from fastapi import FastAPI

app = FastAPI()
events = []

def slow_lookup(code: str) -> float:
    time.sleep(0.03)
    return {"EUR": 1.1, "GBP": 1.3}[code]

async def slow_lookup_async(code: str) -> float:
    await asyncio.sleep(0.03)
    return {"EUR": 1.1, "GBP": 1.3}[code]

@app.get("/convert/{code}")
async def convert(code: str, amount: float = 1):
    events.append(f"{code} start")
    rate = slow_lookup(code)          # TODO: stop blocking the loop
    events.append(f"{code} end")
    return {"usd": round(amount * rate, 2)}

async def main():
    async with client(app) as c:
        r1, r2 = await asyncio.gather(c.get("/convert/EUR?amount=10"), c.get("/convert/GBP?amount=10"))
        print(r1.json(), r2.json())
        print(events)

asyncio.run(main())
```

```text expect id=unblock
{'usd': 11.0} {'usd': 13.0}
['EUR start', 'GBP start', 'EUR end', 'GBP end']
```

```python solution id=unblock
import asyncio, time
from fastapi import FastAPI

app = FastAPI()
events = []

def slow_lookup(code: str) -> float:
    time.sleep(0.03)
    return {"EUR": 1.1, "GBP": 1.3}[code]

async def slow_lookup_async(code: str) -> float:
    await asyncio.sleep(0.03)
    return {"EUR": 1.1, "GBP": 1.3}[code]

@app.get("/convert/{code}")
async def convert(code: str, amount: float = 1):
    events.append(f"{code} start")
    rate = await slow_lookup_async(code)
    events.append(f"{code} end")
    return {"usd": round(amount * rate, 2)}

async def main():
    async with client(app) as c:
        r1, r2 = await asyncio.gather(c.get("/convert/EUR?amount=10"), c.get("/convert/GBP?amount=10"))
        print(r1.json(), r2.json())
        print(events)

asyncio.run(main())
```

## Interview check

**Q: Where does a `def` endpoint run, and where does an `async def` one run?**
> `async def` runs on the event loop thread. `def` runs in AnyIO's worker thread pool (default limiter of 40 tokens shared across the process), and the loop awaits the result. The same applies to dependencies, class constructors, sync exception handlers and sync background tasks.

**Q: Latency spikes on all endpoints under load, but CPU is low. What do you suspect?**
> A blocking call inside `async def`, such as `requests`, a sync DB driver, `time.sleep` or file I/O on slow storage. Every request on that worker waits behind it. Confirm with asyncio debug mode, a loop-lag metric or `py-spy dump`, then switch to an async client or make the handler `def`.

**Q: Is `def` always the safe default then?**
> It is safe but not free. Each call costs a thread hop, and concurrency is capped by the 40-token limiter, so under load sync endpoints queue for threads. A fully async stack (async driver, async HTTP client) scales further on one worker. Mixing is fine as long as nothing blocks inside `async def`.

**Q: How do you run CPU-heavy work in a FastAPI service?**
> Not on the loop and not in threads (the GIL serialises it). Use a process pool via `run_in_executor`, a task queue (Celery, RQ, ARQ) for anything slow, or a dedicated service. Also scale out with multiple worker processes per pod or more pods.

**Q: What is `run_in_threadpool` and when do you use it?**
> `fastapi.concurrency.run_in_threadpool` (Starlette's helper over `anyio.to_thread.run_sync`) runs a sync function in the pool and awaits it. Use it in an async handler for the one sync call that has no async alternative, such as a PDF library or a legacy SDK.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
