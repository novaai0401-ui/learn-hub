---
title: Async session lifecycle and connection-pool exhaustion
description: When an AsyncSession actually holds a pooled connection, QueuePool sizing and pool_timeout, the causes of "QueuePool limit reached" in FastAPI, Little's law for pool sizing, and how to fail fast and observe the pool.
minutes: 18
objectives:
  - Explain exactly when a session checks a connection out of the pool and when it gives it back
  - Diagnose pool exhaustion from its symptoms and fix the usual causes
  - Size pools with Little's law and fail fast instead of queueing for 30 seconds
---

## Explain it like I'm 10

A database session only borrows a real connection when it actually runs a query, and keeps it until the transaction ends. If requests hold connections while waiting on something slow, the pool runs out and every request waits.

Think of 5 library desks. Students borrow a desk to read. If a student sits at a desk and then waits 10 minutes for a friend to phone back, the desk is wasted. Soon all 5 desks are taken by people waiting, and new students give up after the waiting limit.

Tiny example: the default pool is size 5, overflow 10, timeout 30 seconds, so 15 connections at most. Each request opens a transaction, then calls a slow service taking 3 seconds. At 10 requests a second, demand is about 30 connections, so requests wait 30 seconds and then fail with "QueuePool limit reached". The fix is to call the slow service before starting the transaction. Little's law: connections needed = requests per second times seconds each holds one.

**Words to know**
- **Connection checkout**: borrowing a connection from the pool.
- **QueuePool**: SQLAlchemy's default pool type.
- **pool_size / max_overflow**: normal number of connections, and extra allowed.
- **pool_timeout**: how long to wait for a free connection.
- **Pool exhaustion**: all connections in use.
- **Little's law**: items in a system = arrival rate times time spent.
- **Fail fast**: give up quickly instead of waiting long.

## When does a session hold a connection?

An `AsyncSession` does **not** own a connection for its whole life. With SQLAlchemy 2.0's default
"autobegin":

```text
async with SessionLocal() as s:        # no connection yet
    await s.get(User, 1)               # first statement: check out a connection, BEGIN
    ...                                # transaction open: the connection stays checked out
    await http.get(...)                # ← still checked out while you wait on someone else!
    await s.commit()                   # COMMIT, connection returned to the pool
    await s.get(Order, 2)              # autobegin again: check out a (possibly different) connection
# close(): rollback anything open, return the connection
```

So the cost that matters is **transaction duration**, not request duration. A request that runs one
5 ms query and then waits 2 s on a payment provider *before* committing holds a connection for 2 s.

## The pool knobs (SQLAlchemy `QueuePool` / `AsyncAdaptedQueuePool`)

| Parameter | Default | Meaning |
|---|---|---|
| `pool_size` | 5 | connections kept open |
| `max_overflow` | 10 | extra connections allowed under load, closed when returned |
| `pool_timeout` | 30 | seconds a checkout **waits** for a free connection before raising |
| `pool_recycle` | -1 (off) | replace connections older than N seconds (idle-killing proxies, failovers) |
| `pool_pre_ping` | False | test a connection on checkout (a cheap round trip) to survive DB restarts |

When all `pool_size + max_overflow` connections are checked out, the next checkout waits up to
`pool_timeout` and then raises `sqlalchemy.exc.TimeoutError: QueuePool limit of size 5 overflow 10
reached, connection timed out, timeout 30.00`. In a FastAPI service that looks like this: latency on
every DB endpoint climbs to exactly ~30 s, then a burst of 500s, while the database itself is idle.

## Why FastAPI services run out

| Cause | Mechanism | Fix |
|---|---|---|
| Slow I/O inside a transaction | external HTTP call, `await` on a queue, or a big file upload between the first query and `commit()` | do the slow call before the first query or after the commit; keep transactions short |
| Leaked sessions | a session created without `async with` / `finally: close()`, or created at module level | the yield dependency pattern only; never `SessionLocal()` in a handler |
| Streaming with the request session | a `StreamingResponse` that reads from the session keeps it open for the whole download (since 0.118 the dependency exits after the response) | stream from a dedicated short-lived session in batches, or export to object storage |
| More concurrent DB users than connections | 40 sync threads (or unbounded `async` concurrency) behind a 15-connection pool | bound concurrency (a semaphore, the limiter), or raise the pool within the DB budget |
| `asyncio.gather` on one `AsyncSession` | not allowed: an `AsyncSession` is not safe for concurrent use and raises | one session per concurrent task, or run the queries sequentially |
| Long queries / N+1 | each request holds its connection longer | indexes, eager loading, `statement_timeout` |
| Background tasks reusing the request session | the connection is held until the task ends | open a new session in the task |

Database-side guards make leaks visible and bounded: Postgres `idle_in_transaction_session_timeout`
(kills sessions that sit in an open transaction) and `statement_timeout`.

## Runnable: the pool, the slow upstream, and the fix

A tiny pool with the same contract as `QueuePool` (size, checkout timeout) shows the effect. Six
concurrent checkouts hit a two-connection pool. The `bad` handler calls a slow upstream **while holding
its connection**; the `good` handler finishes its query, gives the connection back, then calls the
upstream.

```python run
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException

class PoolTimeout(Exception):
    pass

class Pool:
    def __init__(self, size: int, timeout: float):
        self.free = asyncio.Semaphore(size)
        self.timeout = timeout
        self.checked_out = self.peak = 0

    @asynccontextmanager
    async def connection(self):
        try:
            await asyncio.wait_for(self.free.acquire(), self.timeout)
        except TimeoutError:
            raise PoolTimeout("QueuePool limit reached, connection timed out")
        self.checked_out += 1
        self.peak = max(self.peak, self.checked_out)
        try:
            yield "conn"
        finally:
            self.checked_out -= 1
            self.free.release()

pool = Pool(size=2, timeout=0.2)
app = FastAPI()

async def query():          await asyncio.sleep(0.01)    # 10 ms of SQL
async def payment_provider(): await asyncio.sleep(0.3)    # 300 ms upstream call

@app.exception_handler(PoolTimeout)
async def pool_timeout(request, exc):
    from fastapi.responses import JSONResponse
    return JSONResponse({"detail": "database busy"}, status_code=503, headers={"Retry-After": "1"})

@app.post("/bad/checkout")
async def bad():
    async with pool.connection():
        await query()
        await payment_provider()              # transaction still open: connection held 310 ms
    return {"ok": True}

@app.post("/good/checkout")
async def good():
    async with pool.connection():
        await query()                         # connection held ~10 ms
    await payment_provider()                  # no connection held while waiting
    async with pool.connection():
        await query()                         # record the result in a second short transaction
    return {"ok": True}

async def main():
    async with client(app) as c:
        for kind in ["bad", "good"]:
            pool.peak = 0
            rs = await asyncio.gather(*(c.post(f"/{kind}/checkout") for _ in range(6)))
            print(kind, sorted(r.status_code for r in rs), "peak in use:", pool.peak)

asyncio.run(main())
```

With `bad`, two requests take the connections for 310 ms each, and the other four time out after
200 ms: 503s. With `good`, every request gets a connection within a few milliseconds, because each
holds one for only about 10 ms. Same pool, same traffic; only the transaction boundary moved.

> The real fix in SQLAlchemy is the same shape: `await session.commit()` (or never start the
> transaction) before the slow call, then a second short transaction for the result. If the two writes
> must be atomic with the external call, that is a saga/outbox problem, not a reason to hold a lock
> across the network.

## Sizing with Little's law

Connections in use ≈ **throughput × time each request holds a connection**. 400 requests/s across the
fleet that each hold a connection for 25 ms need about 10 connections on average; add headroom for
bursts (×2 to ×3). Then divide across processes, and check the **total** against the database:

```text
per process:   pool_size + max_overflow
fleet total:   (pool_size + max_overflow) × uvicorn workers per pod × max pods (HPA maxReplicas!)
must fit:      fleet total + migrations + admin tools  <  max_connections (Postgres default 100)
```

If it does not fit, put **PgBouncer** (transaction pooling) in front, shrink per-process pools, or run
fewer, bigger processes. A bigger pool is rarely the fix for exhaustion caused by long transactions:
it just moves the queue into the database.

## Fail fast and observe

* Lower `pool_timeout` to 2 to 5 s and map `sqlalchemy.exc.TimeoutError` to **503 with `Retry-After`**.
  A request that waited 30 s for a connection is useless to the client anyway.
* Export pool metrics: `engine.pool.checkedout()`, `engine.pool.size()`, `engine.pool.overflow()`
  (for async engines, on `engine.sync_engine.pool`), plus checkout wait time. Alert when checked-out
  connections stay near the limit.
* Log long transactions: a `before_cursor_execute` / `after_commit` timer, or Postgres
  `log_min_duration_statement` and `pg_stat_activity` (`state = 'idle in transaction'`).

## Exercise: move the transaction boundary

`/orders` reserves stock, then charges the card through a slow provider, then marks the order paid.
Rewrite the handler so that **no pooled connection is held while `charge()` runs**: one short
transaction for the reservation, the charge outside any transaction, and a second short transaction
to mark it paid. The check fires 5 concurrent orders at a pool of 2 with a short checkout timeout.

```python exercise id=txboundary
import contextvars
from contextlib import asynccontextmanager
from fastapi import FastAPI

class PoolTimeout(Exception):
    pass

class Pool:
    def __init__(self, size: int, timeout: float):
        self.free = asyncio.Semaphore(size)
        self.timeout = timeout
        self.held_during_charge = 0

    @asynccontextmanager
    async def connection(self):
        try:
            await asyncio.wait_for(self.free.acquire(), self.timeout)
        except TimeoutError:
            raise PoolTimeout()
        try:
            yield
        finally:
            self.free.release()

pool = Pool(size=2, timeout=0.15)
in_tx = contextvars.ContextVar("in_tx", default=False)    # per request (per task), not global
log = []

@asynccontextmanager
async def transaction(label: str):
    async with pool.connection():
        token = in_tx.set(True)
        try:
            await asyncio.sleep(0.005)
            yield
            log.append(label)
        finally:
            in_tx.reset(token)

async def charge(order_id: int):
    if in_tx.get():
        pool.held_during_charge += 1        # someone is holding a connection while waiting on the provider
    await asyncio.sleep(0.25)

app = FastAPI()

@app.exception_handler(PoolTimeout)
async def busy(request, exc):
    from fastapi.responses import JSONResponse
    return JSONResponse({"detail": "database busy"}, status_code=503)

@app.post("/orders/{oid}")
async def place(oid: int):
    # TODO: restructure so charge() runs outside any transaction
    async with transaction("reserve"):
        await charge(oid)
    async with transaction("paid"):
        pass
    return {"order": oid, "status": "paid"}

async def main():
    async with client(app) as c:
        rs = await asyncio.gather(*(c.post(f"/orders/{i}") for i in range(5)))
    print(sorted(r.status_code for r in rs))
    print("held during charge:", pool.held_during_charge)
    print(log.count("reserve"), log.count("paid"))

asyncio.run(main())
```

```text expect id=txboundary
[200, 200, 200, 200, 200]
held during charge: 0
5 5
```

```python solution id=txboundary
import contextvars
from contextlib import asynccontextmanager
from fastapi import FastAPI

class PoolTimeout(Exception):
    pass

class Pool:
    def __init__(self, size: int, timeout: float):
        self.free = asyncio.Semaphore(size)
        self.timeout = timeout
        self.held_during_charge = 0

    @asynccontextmanager
    async def connection(self):
        try:
            await asyncio.wait_for(self.free.acquire(), self.timeout)
        except TimeoutError:
            raise PoolTimeout()
        try:
            yield
        finally:
            self.free.release()

pool = Pool(size=2, timeout=0.15)
in_tx = contextvars.ContextVar("in_tx", default=False)    # per request (per task), not global
log = []

@asynccontextmanager
async def transaction(label: str):
    async with pool.connection():
        token = in_tx.set(True)
        try:
            await asyncio.sleep(0.005)
            yield
            log.append(label)
        finally:
            in_tx.reset(token)

async def charge(order_id: int):
    if in_tx.get():
        pool.held_during_charge += 1
    await asyncio.sleep(0.25)

app = FastAPI()

@app.exception_handler(PoolTimeout)
async def busy(request, exc):
    from fastapi.responses import JSONResponse
    return JSONResponse({"detail": "database busy"}, status_code=503)

@app.post("/orders/{oid}")
async def place(oid: int):
    async with transaction("reserve"):
        pass                                  # INSERT reservation ... (short)
    await charge(oid)                         # slow provider call, no connection held
    async with transaction("paid"):
        pass                                  # UPDATE orders SET status = 'paid' ... (short)
    return {"order": oid, "status": "paid"}

async def main():
    async with client(app) as c:
        rs = await asyncio.gather(*(c.post(f"/orders/{i}") for i in range(5)))
    print(sorted(r.status_code for r in rs))
    print("held during charge:", pool.held_during_charge)
    print(log.count("reserve"), log.count("paid"))

asyncio.run(main())
```

Splitting the transaction means a crash between the steps leaves a reserved-but-unpaid order. That is
expected: a reconciliation job (or the provider's webhook, keyed by an idempotency key) finishes or
releases it. Holding a DB transaction open across a network call does not make it atomic anyway.

## Exercise: a connection budget

Write `pool_plan(rps, hold_ms, headroom, workers_per_pod, max_pods, db_max, reserved)`. It returns the
per-process `pool_size` as `ceil(rps * hold_ms / 1000 * headroom / (workers_per_pod * max_pods))`
(at least 1), the fleet total `pool_size * workers_per_pod * max_pods`, and whether that fits in
`db_max - reserved`.

```python exercise id=poolplan
import math

def pool_plan(rps, hold_ms, headroom, workers_per_pod, max_pods, db_max, reserved):
    # TODO
    return {"pool_size": 0, "fleet_total": 0, "fits": False}

print(pool_plan(rps=400, hold_ms=25, headroom=3, workers_per_pod=2, max_pods=6, db_max=100, reserved=10))
print(pool_plan(rps=2000, hold_ms=40, headroom=2, workers_per_pod=4, max_pods=20, db_max=200, reserved=20))
print(pool_plan(rps=5, hold_ms=10, headroom=2, workers_per_pod=1, max_pods=2, db_max=100, reserved=10))
```

```text expect id=poolplan
{'pool_size': 3, 'fleet_total': 36, 'fits': True}
{'pool_size': 2, 'fleet_total': 160, 'fits': True}
{'pool_size': 1, 'fleet_total': 2, 'fits': True}
```

```python solution id=poolplan
import math

def pool_plan(rps, hold_ms, headroom, workers_per_pod, max_pods, db_max, reserved):
    processes = workers_per_pod * max_pods
    needed = rps * hold_ms / 1000 * headroom
    size = max(1, math.ceil(needed / processes))
    total = size * processes
    return {"pool_size": size, "fleet_total": total, "fits": total <= db_max - reserved}

print(pool_plan(rps=400, hold_ms=25, headroom=3, workers_per_pod=2, max_pods=6, db_max=100, reserved=10))
print(pool_plan(rps=2000, hold_ms=40, headroom=2, workers_per_pod=4, max_pods=20, db_max=200, reserved=20))
print(pool_plan(rps=5, hold_ms=10, headroom=2, workers_per_pod=1, max_pods=2, db_max=100, reserved=10))
```

## Interview check

**Q: Your FastAPI service returns 500s after exactly 30 seconds under load, but the database CPU is low. What is happening?**
> Pool exhaustion: every connection is checked out, new checkouts wait `pool_timeout` (30 s by default) and then raise `QueuePool limit ... reached`. The DB is idle because connections are held by transactions that are waiting on something else, typically a slow external call inside the transaction, leaked sessions, or streaming with the request session. Check `pool.checkedout()` and `pg_stat_activity` for `idle in transaction`.

**Q: When does an AsyncSession hold a pooled connection?**
> From the first statement (autobegin starts a transaction and checks a connection out) until `commit()`, `rollback()` or `close()`. Between transactions it holds none. So connection usage is driven by transaction length, which is why you keep external calls out of transactions.

**Q: Would you just raise `pool_size`?**
> Only after checking the math and the cause. Total connections are pool size plus overflow times workers times pods (at HPA max), and that must fit Postgres `max_connections`. If transactions are long, a bigger pool moves the queue into the database and can make it worse. Fix hold time first, then size with Little's law, and add PgBouncer if the fleet needs more client connections than the DB can hold.

**Q: How do you make pool exhaustion fail fast and visible?**
> Lower `pool_timeout` to a few seconds and map the timeout to a 503 with `Retry-After`, export checked-out, overflow and wait-time metrics with alerts, set `idle_in_transaction_session_timeout` and `statement_timeout` in Postgres, and log slow transactions.

**Q: Can two coroutines share one AsyncSession with `asyncio.gather`?**
> No. `AsyncSession` is not safe for concurrent use; concurrent operations on it raise an error (or corrupt state). Give each concurrent task its own session from the sessionmaker, or run the queries sequentially in one session.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
