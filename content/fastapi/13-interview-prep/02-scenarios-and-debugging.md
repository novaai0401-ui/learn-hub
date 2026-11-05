---
title: Scenario and debugging questions
description: Production incidents and code-review scenarios interviewers use for senior FastAPI roles, with a structured way to answer and a bug hunt you fix in real code.
minutes: 22
objectives:
  - Work through incident scenarios from symptom to root cause to fix
  - Spot the classic FastAPI bugs in code review
  - Explain fixes in terms of mechanism and prevention
---

## Explain it like I'm 10

Senior interviews often describe a real problem, like "the API got slow" or "users see each other's data", and ask how you would investigate. This lesson gives a calm way to answer, and a bug hunt in real code.

Think of a detective. Do not guess the culprit at once. Gather clues (logs, metrics), list suspects (blocking calls, pool limits, shared state), test each one, then fix and make sure it cannot happen again.

Tiny example: "Under load, every request takes 2 seconds." Clue: one endpoint is async def and calls a blocking library. Fix: make it def or use an async client. "User B saw User A's cart." Clue: a module-level variable stored the current user and was shared across requests. Fix: keep per-request data in dependencies or contextvars.

**Words to know**
- **Scenario question**: an interview question describing a realistic incident.
- **Symptom / root cause**: what you see, and why it happens.
- **Blocking call**: code that holds the event loop.
- **Shared state**: data stored where all requests can see it.
- **Pool exhaustion**: all database connections in use.
- **Code review**: reading code to find problems before they ship.
- **Postmortem**: a write-up after an incident, focused on prevention.

## How to answer a scenario

1. **Clarify** the symptom: which endpoints, since when, which metrics, after which deploy.
2. **Hypothesise** from mechanisms you know (the event loop, pools, the DI lifecycle, workers).
3. **Verify** with evidence: metrics, traces, py-spy, logs, a reproduction.
4. **Fix**, then **prevent**: a test, an alert, a lint rule, documentation.

## Scenarios

**1. "p99 latency jumps from 80 ms to 4 s across all endpoints at peak, CPU at 30%."**
Hypotheses: a blocking call in `async def` (a sync SDK, `requests`, `boto3`, a sync DB driver), DB pool
exhaustion (waiting on `pool_timeout`), or thread-pool saturation from `def` endpoints (40 tokens).
Evidence: an event-loop lag metric, `py-spy dump` showing the loop thread inside a `socket.recv`, the
SQLAlchemy pool's checked-out count, AnyIO limiter stats. Fix: switch to an async client or a `def`
endpoint, size pools correctly, and add a loop-lag alert.

**2. "After moving to async SQLAlchemy, some endpoints return 500 with `MissingGreenlet`."**
A lazy relationship is accessed during response serialization, or attributes expired after commit. Fix:
`selectinload` / `joinedload` in the query, `expire_on_commit=False`, `lazy="raise"` to catch it in
tests.

**3. "Users intermittently see each other's data."**
Shared mutable state across requests: a module-level "current user" variable, a cached dependency that
used `lru_cache` on a function taking the request, a `ContextVar` set without reset, or a response cache
keyed without the user or tenant. Missing object-level authorization (BOLA) is another cause. Fix:
request-scoped values only through DI, cache keys that include identity, and tests with two users.

**4. "Background emails are sometimes never sent."**
`BackgroundTasks` are lost on pod restarts (deploys, OOM, HPA scale-in), and exceptions are only logged.
On 0.106 to 0.117 the request's DB session was closed by the time the task ran. Fix: a durable queue with
retries for anything that matters, idempotent tasks, and a session opened inside the task.

**5. "Too many connections" on Postgres after a traffic spike.**
The HPA scaled pods. Total equals pods times workers times (pool_size plus max_overflow). Fix:
PgBouncer, smaller pools, HPA `maxReplicas` bound by the DB budget, and an alert on connection usage.

**6. "The SPA shows CORS errors on some failed requests."**
Unhandled exceptions produce a 500 from `ServerErrorMiddleware`, outside the CORS middleware, so the
response has no CORS headers. Or the ingress adds duplicate CORS headers. Fix: handle domain errors
explicitly, configure CORS in one layer, and read the server logs.

**7. "Requests work locally but every client IP in logs is 10.x and rate limiting throttles everyone."**
No `--proxy-headers` and `--forwarded-allow-ips`, so `request.client.host` is the ingress. Fix those, and
key rate limits by user or API key where possible.

**8. "A rolling deploy causes a burst of 502s."**
Pods get SIGTERM before endpoints are removed (no `preStop` sleep), the shell-form CMD swallows SIGTERM,
or the graceful timeout exceeds the grace period. A readiness probe that ignores draining makes it worse.

**9. "Memory grows steadily until OOMKill."**
Unbounded in-process caches (`lru_cache` without `maxsize` on a high-cardinality argument), a
per-request `httpx.AsyncClient` never closed, Prometheus labels with raw paths, or large request bodies
read with `await request.body()`. Tools: `tracemalloc` snapshots, memray, and Gunicorn `--max-requests` as
a mitigation, not a fix.

**10. "Tests pass alone, fail in the full suite."**
Leaked `dependency_overrides`, module-level state in the app, the lifespan not run in some tests, a shared
DB without isolation, or an `lru_cache`'d settings object holding the previous test's environment.

## Runnable: diagnosing a shared-state leak

```python run
from typing import Annotated
from fastapi import Depends, FastAPI, Header

app = FastAPI()
_current = {"user": None}                          # BUG: module-level request state

async def set_user(x_user: Annotated[str, Header()]):
    _current["user"] = x_user

async def slow_profile():
    await asyncio.sleep(0.01)                       # an await = another request can run here
    return {"profile_of": _current["user"]}

@app.get("/profile", dependencies=[Depends(set_user)])
async def profile():
    return await slow_profile()

async def main():
    async with client(app) as c:
        ra, rb = await asyncio.gather(c.get("/profile", headers={"X-User": "alice"}),
                                      c.get("/profile", headers={"X-User": "bob"}))
        print("alice sees", ra.json(), "| bob sees", rb.json())

asyncio.run(main())
```

Under concurrency Alice sees Bob's profile. The fix is to return the user from the dependency and pass
it explicitly. If it must be ambient, use a `ContextVar`, which is per task, and each request runs in its
own task.

## Exercise: the code-review bug hunt

This service has **three** bugs:
1. `get_user` swallows the exception in a yield dependency without re-raising, so the 404 becomes a 500.
2. The response leaks `password_hash`.
3. `/users` (list) has no upper bound on `limit`.

Fix them so the checks print what is expected: 404 for a missing user, no hash in output, and 422 for
`limit=1000`.

```python exercise id=bughunt
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel

USERS = {1: {"id": 1, "name": "ada", "password_hash": "$argon2id$..."}}
app = FastAPI()
log = []

async def get_db():
    log.append("open")
    try:
        yield USERS
    except Exception:
        log.append("rollback")          # BUG 1: no re-raise
    finally:
        log.append("close")

class UserOut(BaseModel):
    id: int
    name: str

@app.get("/users/{uid}")                # BUG 2: no response model
async def get_user(uid: int, db: Annotated[dict, Depends(get_db)]):
    if uid not in db:
        raise HTTPException(404, "user not found")
    return db[uid]

@app.get("/users")
async def list_users(db: Annotated[dict, Depends(get_db)], limit: int = 10):   # BUG 3: unbounded
    return list(db.values())[:limit]

async def main():
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        r = await c.get("/users/99"); print("missing:", r.status_code)
        r = await c.get("/users/1"); print("one:", r.status_code, r.json())
        r = await c.get("/users?limit=1000"); print("limit:", r.status_code)

asyncio.run(main())
```

```text expect id=bughunt
missing: 404
one: 200 {'id': 1, 'name': 'ada'}
limit: 422
```

```python solution id=bughunt
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel

USERS = {1: {"id": 1, "name": "ada", "password_hash": "$argon2id$..."}}
app = FastAPI()
log = []

async def get_db():
    log.append("open")
    try:
        yield USERS
    except Exception:
        log.append("rollback")
        raise
    finally:
        log.append("close")

class UserOut(BaseModel):
    id: int
    name: str

@app.get("/users/{uid}", response_model=UserOut)
async def get_user(uid: int, db: Annotated[dict, Depends(get_db)]):
    if uid not in db:
        raise HTTPException(404, "user not found")
    return db[uid]

@app.get("/users", response_model=list[UserOut])
async def list_users(db: Annotated[dict, Depends(get_db)], limit: Annotated[int, Query(ge=1, le=100)] = 10):
    return list(db.values())[:limit]

async def main():
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        r = await c.get("/users/99"); print("missing:", r.status_code)
        r = await c.get("/users/1"); print("one:", r.status_code, r.json())
        r = await c.get("/users?limit=1000"); print("limit:", r.status_code)

asyncio.run(main())
```

## Interview check

**Q: Walk me through debugging "all endpoints slow, CPU low".**
> Suspect event-loop blocking or pool waits. Check loop-lag and pool metrics and traces (where the time is spent), then `py-spy dump` the worker to see what the loop thread is executing. Typical root causes are sync I/O in `async def`, DB pool exhaustion or a saturated thread pool. Fix the call, then add an alert on loop lag and pool wait time.

**Q: How do you find a memory leak in a FastAPI worker?**
> Reproduce under load, compare `tracemalloc` snapshots or use memray, and check usual suspects: unbounded caches, per-request clients never closed, high-cardinality metric labels, retained references in global lists or contextvars, and large bodies loaded in memory. Use `--max-requests` recycling only as a stop-gap.

**Q: A teammate wants to add `@lru_cache` to `get_current_user`. Response?**
> No. It would cache across requests keyed by arguments (the token string), never expire revoked tokens, and grow without bound. Per-request caching already happens in DI. For cross-request caching use a TTL cache keyed by token id with a short TTL, or don't cache.

**Q: How would you prevent BOLA regressions across a large API?**
> Centralise scoping in repositories (every query takes the tenant or owner), make unscoped queries an explicit separate method, add a test fixture that runs requests as two users and asserts isolation on every resource endpoint, and run DAST or Schemathesis with two identities in CI.

**Q: Error rates spike only during deploys. What do you check?**
> Readiness probes (do pods receive traffic before warm-up or after SIGTERM?), the `preStop` delay, the exec-form CMD, Uvicorn's graceful timeout against `terminationGracePeriodSeconds`, migration compatibility between versions running side by side, and `maxUnavailable` and PDB settings.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
