---
title: Rapid-fire questions
description: Forty short senior-level FastAPI questions with crisp answers, plus predict-the-output drills that run real FastAPI.
minutes: 20
objectives:
  - Answer the most common FastAPI questions in one or two sentences
  - Predict FastAPI behaviour without running code
  - Spot version-dependent answers and say so
---

## Explain it like I'm 10

This lesson is a quick-fire quiz of short FastAPI questions with crisp answers, plus "predict the output" drills where you guess what real FastAPI code does and then run it.

Think of times-tables practice. You do not need a long story for 7 times 8; you need a fast, correct answer, and you check yourself straight away.

Tiny example: "What status does FastAPI return for a bad query parameter?" 422. "Does a dependency used twice in one request run twice?" No, once, unless use_cache is False. "Which middleware runs first on the way in?" The last one added. Predict: an endpoint returns a model with an extra field not in response_model; the field is filtered out.

**Words to know**
- **Rapid fire**: many short questions in a row.
- **Predict the output**: guessing what code will do before running it.
- **Dependency caching**: a dependency runs once per request by default.
- **Response model filtering**: removing fields not in the response model.
- **Lifespan**: startup and shutdown logic for the app.
- **Middleware order**: the last added is the outermost.
- **422**: the status for invalid request data.

Cover the answers, then say yours out loud. A senior answer names the mechanism and the trade-off.

## Core

| # | Question | Answer |
|---|---|---|
| 1 | What is FastAPI built on? | Starlette (ASGI, routing, middleware) plus Pydantic (validation and serialization). FastAPI adds DI, signature parsing and OpenAPI |
| 2 | ASGI vs WSGI? | ASGI: an async callable per connection, `(scope, receive, send)`, with streaming, WebSockets and lifespan. WSGI: a sync call per request |
| 3 | Where does a `def` endpoint run? | In AnyIO's thread pool (40 tokens by default). `async def` runs on the event loop |
| 4 | Effect of `time.sleep(1)` in `async def`? | It blocks the loop: every request on that worker stalls for a second |
| 5 | Path vs query vs body detection? | The name in the path is a path parameter, a scalar is a query parameter, a model is the body. `Query()`/`Body()`/`Header()` override |
| 6 | Default validation status? | 422 with `detail: [{type, loc, msg, input}]` |
| 7 | What does `response_model` do? | Validates, filters and documents the output, and drops undeclared fields |
| 8 | Return a `JSONResponse`: is it validated? | No. Response objects bypass the response model |
| 9 | Annotated style benefits? | Real defaults, reusable aliases, functions still callable directly |
| 10 | `Optional[int]` without a default in Pydantic v2? | Required, but nullable |

## DI and lifecycle

| # | Question | Answer |
|---|---|---|
| 11 | Same dependency used twice in a request? | Called once and cached per request. `use_cache=False` opts out |
| 12 | Teardown order of yield dependencies? | LIFO, on an AsyncExitStack |
| 13 | Must a yield dependency re-raise? | Yes (since 0.110), otherwise the original error is lost and you get a 500 |
| 14 | When does yield exit code run? | Version-dependent: before the response in 0.106 to 0.117, after it in 0.118+; `Depends(scope="function")` in 0.121+ |
| 15 | How to override a dependency in tests? | `app.dependency_overrides[orig] = fake`, keyed by the exact callable, and cleared after the test |
| 16 | Class as dependency, sync or async? | Sync: `__init__` runs in the thread pool |
| 17 | Startup resources? | The `lifespan` async context manager. `on_event` is deprecated |
| 18 | Does `ASGITransport` run lifespan? | No. Use asgi-lifespan or `with TestClient(app)` |
| 19 | Lifespan with 4 workers runs how often? | 4 times, once per process |
| 20 | Singleton dependency? | Lifespan state / `app.state`, or an `lru_cache`'d provider |

## Errors, middleware, security

| # | Question | Answer |
|---|---|---|
| 21 | Handle router 404s in a custom format? | Register the handler on Starlette's `HTTPException` |
| 22 | Customise 422? | A `RequestValidationError` handler, plus OpenAPI updates |
| 23 | `ResponseValidationError` means? | Your output did not match the model, so the client gets a 500 (a server bug) |
| 24 | Middleware order? | Last added is outermost |
| 25 | Why avoid `@app.middleware("http")` on hot paths? | BaseHTTPMiddleware overhead. Pure ASGI is faster and streams correctly |
| 26 | CORS `*` with credentials? | Invalid per spec. Starlette reflects the origin, which is dangerous. List origins |
| 27 | What does `OAuth2PasswordBearer` do? | Extracts the bearer token and declares the scheme. No validation |
| 28 | Password hashing choice? | Argon2id (pwdlib / argon2-cffi). passlib is unmaintained |
| 29 | JWT library? | PyJWT (or joserfc). python-jose is effectively unmaintained |
| 30 | `jwt.decode` must always get? | `algorithms=[...]`, plus audience and issuer checks |

## Data, ops

| # | Question | Answer |
|---|---|---|
| 31 | `expire_on_commit=False` why? | Avoids lazy refresh after commit (`MissingGreenlet` in async) |
| 32 | N+1 fix? | `selectinload` for collections, `joinedload` for to-one |
| 33 | Pagination for feeds? | Keyset/cursor with a unique tie-breaker |
| 34 | BackgroundTasks guarantees? | None: in-process, after the response, lost on crash |
| 35 | WebSocket broadcast across pods? | A pub/sub backplane (Redis, NATS) |
| 36 | Workers per core (async)? | About 1. Scale pods on Kubernetes |
| 37 | Why exec-form `CMD`? | PID 1 receives SIGTERM, so graceful shutdown works |
| 38 | DB in liveness probe? | Never. Readiness at most |
| 39 | Metrics label for path? | The route template, not the raw path |
| 40 | Big list endpoint is slow, first check? | Queries and pagination, then serialization path |

## Predict the output

Read each app, write down what you expect, then run it.

```python run
from typing import Annotated
from fastapi import Depends, FastAPI, Query
from pydantic import BaseModel

app = FastAPI()

class Out(BaseModel):
    name: str

@app.get("/a")
async def a() -> Out:
    return {"name": "x", "secret": "s"}            # Q1: is secret returned?

@app.get("/b")
async def b(flag: bool = False):
    return {"flag": flag}                           # Q2: ?flag=yes ?

@app.get("/c")
async def c(ids: list[int] = Query([])):
    return {"ids": ids}                             # Q3: ?ids=1&ids=2 ?

n = {"calls": 0}
async def dep():
    n["calls"] += 1
    return n["calls"]

@app.get("/d")
async def d(x: Annotated[int, Depends(dep)], y: Annotated[int, Depends(dep)]):
    return {"x": x, "y": y}                         # Q4: same value?

@app.get("/e/{v}")
async def e(v: int):
    return {"v": v}                                 # Q5: /e/1.0 ?

async def main():
    async with client(app) as cl:
        print("Q1", (await cl.get("/a")).json())
        print("Q2", (await cl.get("/b?flag=yes")).json())
        print("Q3", (await cl.get("/c?ids=1&ids=2")).json())
        print("Q4", (await cl.get("/d")).json())
        r = await cl.get("/e/1.0")
        print("Q5", r.status_code, r.json()["detail"][0]["type"] if r.status_code == 422 else r.json())

asyncio.run(main())
```

Q4: the dependency is cached per request, so both get `1`. Q5 is subtle: path values are strings, and
Pydantic's lax mode accepts the string `"1.0"` for an `int` because it has no fractional part. `/e/1.5`
is a 422 `int_parsing`. Add a loop that also requests `/e/1.5` to confirm.

## Exercise: predict before you run

Fill `predictions` with what each request returns as `(status, body)`, without running the app first.
The check prints whether you were right. The solution shows the actual values.

```python exercise id=predict
from fastapi import FastAPI, HTTPException

app = FastAPI()

@app.get("/items/{i}")
async def item(i: int):
    if i > 10:
        raise HTTPException(404, "nope")
    return {"i": i}

@app.get("/items/special")
async def special():
    return {"special": True}

predictions = {
    "/items/3": None,          # TODO: e.g. (200, {"i": 3})
    "/items/11": None,
    "/items/special": None,    # think about route order
}

async def main():
    async with client(app) as c:
        for url, guess in predictions.items():
            r = await c.get(url)
            actual = (r.status_code, r.json() if r.status_code != 422 else r.json()["detail"][0]["type"])
            print(url, "correct" if guess == actual else f"wrong, actual {actual}")

asyncio.run(main())
```

```text expect id=predict
/items/3 correct
/items/11 correct
/items/special correct
```

```python solution id=predict
from fastapi import FastAPI, HTTPException

app = FastAPI()

@app.get("/items/{i}")
async def item(i: int):
    if i > 10:
        raise HTTPException(404, "nope")
    return {"i": i}

@app.get("/items/special")
async def special():
    return {"special": True}

predictions = {
    "/items/3": (200, {"i": 3}),
    "/items/11": (404, {"detail": "nope"}),
    "/items/special": (422, "int_parsing"),   # /items/{i} matches first, then "special" fails int parsing
}

async def main():
    async with client(app) as c:
        for url, guess in predictions.items():
            r = await c.get(url)
            actual = (r.status_code, r.json() if r.status_code != 422 else r.json()["detail"][0]["type"])
            print(url, "correct" if guess == actual else f"wrong, actual {actual}")

asyncio.run(main())
```

## Interview check

**Q: In one sentence, why is FastAPI fast?**
> It is async on ASGI (Uvicorn, with uvloop and httptools), so one process interleaves many I/O-bound requests, and Pydantic v2's Rust core makes validation and serialization cheap. It is only fast if you don't block the loop.

**Q: Name three things that changed in FastAPI since 0.100 that affect existing code.**
> Pydantic v2 support (0.100) and dropping v1 (0.126 to 0.128); yield-dependency exit timing (0.106, then 0.118, and `scope=` in 0.121); `HTTPBearer`/API-key missing credentials changing from 403 to 401 (0.122); Pydantic-native response serialization (0.130) with `ORJSONResponse` deprecated (0.131); strict JSON `Content-Type` checking on by default (0.132: a JSON body sent without `application/json` is rejected unless `strict_content_type=False`); JSON Lines streaming (0.134) and SSE helpers (0.135); `include_router` no longer copying routes, so `app.routes` became a tree (0.137); native OpenTelemetry (0.142, exporter auto-setup opt-in since 0.143); and JSON `null` distinguished from an omitted body value (0.151).

**Q: What is the single most common production bug in FastAPI services?**
> Blocking I/O inside `async def` (sync HTTP clients, sync DB drivers, CPU work), which serialises all traffic on a worker. Close seconds: N+1 queries through response models, and unbounded connection pools across pods.

**Q: How does FastAPI generate OpenAPI, and why does a front-end team care?**
> From routes, type hints, Pydantic models, dependencies and security schemes, as an OpenAPI 3.1 document. Front-ends generate typed clients from it, so operation ids, model names and documented errors are part of the developer experience, and changes should be diffed in CI.

**Q: When would you not choose FastAPI?**
> When you need Django's batteries (admin, auth, ORM, migrations) for a CRUD back office, when the team lacks async discipline for a CPU-bound workload, or when an existing ecosystem (Spring or Node) dominates the platform and a Python service adds operational cost.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
