---
title: Lifespan events and app state
description: The lifespan async context manager, why on_event is deprecated, app.state vs lifespan state, sharing pools and clients via dependencies, and lifespan in tests.
minutes: 14
objectives:
  - Manage startup and shutdown resources with lifespan
  - Expose shared resources through dependencies
  - Run lifespan in tests, and understand per-worker semantics
---

## Explain it like I'm 10

Some things should be created once when the app starts and closed when it stops, like a database pool. The lifespan function does exactly that.

Think of a school day. In the morning, the caretaker unlocks the doors and switches on the heating. All day, classes use the building. In the evening, the caretaker switches everything off and locks up. Lifespan is the caretaker's routine.

Tiny example: lifespan creates one httpx client at startup and stores it, yields while the app runs, then closes the client at shutdown. Endpoints get the client through a dependency. Old code used @app.on_event("startup"), which is now deprecated. Tests that use TestClient as a context manager also run the lifespan.

**Words to know**
- **Lifespan**: an async context manager for startup and shutdown work.
- **Startup / shutdown**: when the app begins and ends.
- **on_event**: the older, deprecated way to register startup and shutdown hooks.
- **app.state**: a place to store shared objects on the app.
- **Lifespan state**: a dictionary yielded by lifespan and available on each request.
- **Connection pool**: reusable connections created once.
- **Deprecated**: still works but should be replaced.

## Lifespan replaces `on_event`

`@app.on_event("startup")` and `("shutdown")` are **deprecated** (since FastAPI 0.93 / Starlette 0.26,
in favour of lifespan). The `lifespan` parameter takes an async context manager: code before `yield`
runs once at startup, and code after it runs at shutdown. You cannot mix the two styles, because if
`lifespan` is set, `on_event` handlers are ignored.

```python run
from contextlib import asynccontextmanager
from typing import Annotated
import httpx
from fastapi import FastAPI, Depends, Request

log = []

async def fake_upstream(req: httpx.Request):
    return httpx.Response(200, json={"rate": 1.1})

@asynccontextmanager
async def lifespan(app: FastAPI):
    log.append("startup: open http client + warm cache")
    app.state.http = httpx.AsyncClient(transport=httpx.MockTransport(fake_upstream), base_url="http://fx")
    app.state.cache = {"EUR": 1.1}
    yield
    await app.state.http.aclose()
    log.append("shutdown: closed client")

app = FastAPI(lifespan=lifespan)

async def get_http(request: Request) -> httpx.AsyncClient:
    return request.app.state.http

@app.get("/rate")
async def rate(http: Annotated[httpx.AsyncClient, Depends(get_http)]):
    r = await http.get("/eur")
    return r.json()

async def main():
    # ASGITransport does NOT send lifespan events, so enter the lifespan explicitly
    async with app.router.lifespan_context(app):
        async with client(app) as c:
            print((await c.get("/rate")).json())
    print(log)

asyncio.run(main())
```

## Lifespan state (the typed alternative)

If the lifespan yields a **dict**, Starlette copies it shallowly into every request's `request.state`.
That keeps resources out of the global app object and is the style the Starlette docs prefer:

```python
@asynccontextmanager
async def lifespan(app) -> AsyncIterator[dict]:
    async with httpx.AsyncClient() as http, create_async_engine(DSN).begin() as conn:
        yield {"http": http}

async def get_http(request: Request) -> httpx.AsyncClient:
    return request.state.http
```

```python run
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request

@asynccontextmanager
async def lifespan(app):
    yield {"pool": "pool-1", "settings": {"env": "test"}}

app = FastAPI(lifespan=lifespan)

@app.get("/info")
async def info(request: Request):
    return {"pool": request.state.pool, "env": request.state.settings["env"]}

async def main():
    # Lifespan state needs a server that supports the ASGI "state" extension. We emulate one:
    async with app.router.lifespan_context(app) as state:
        async def with_state(scope, receive, send):
            scope["state"] = dict(state)
            await app(scope, receive, send)
        async with client(with_state) as c:
            print((await c.get("/info")).json())

asyncio.run(main())
```

Uvicorn and Hypercorn send the `state` key automatically. In tests, `TestClient` used as a context
manager does it for you, as does the `asgi-lifespan` package's `LifespanManager` for async clients.

## What goes in the lifespan

| Resource | Why at startup |
|---|---|
| DB engine / connection pool (SQLAlchemy `create_async_engine`, asyncpg pool) | expensive to create, meant to be shared |
| `httpx.AsyncClient`, Redis pool, Kafka producer | connection reuse |
| ML models, large lookup tables | load once, not per request |
| Settings validation, migrations check | fail fast before Kubernetes marks the pod ready |

Shutdown is where you **close** them: drain the producer, dispose the engine. Kubernetes sends SIGTERM,
Uvicorn stops accepting connections, finishes in-flight requests (bounded by
`--timeout-graceful-shutdown`) and then runs the lifespan shutdown.

**Per worker:** with `uvicorn --workers 4` or Gunicorn, every worker process runs its own lifespan. Four
workers means four pools, so size `pool_size * workers * pods` against the database's
`max_connections`. Do not run migrations in the lifespan of a multi-worker app, or four processes will
race. Use an init container or a pipeline step instead.

## Exercise: a model registry

Write a lifespan that loads `MODELS = {"sentiment": ..., "spam": ...}` into `app.state.models` and
records `"loaded 2 models"` at startup and `"unloaded"` at shutdown. `GET /predict/{name}` returns
`{"model": name, "version": ...}`, or 404 `"unknown model"`. Drive it with the lifespan context.

```python exercise id=registry
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request

events = []
MODELS = {"sentiment": {"version": "1.4"}, "spam": {"version": "0.9"}}

# TODO: lifespan, app with lifespan, GET /predict/{name}
app = FastAPI()

async def main():
    async with app.router.lifespan_context(app):
        async with client(app) as c:
            for n in ["spam", "nope"]:
                r = await c.get(f"/predict/{n}")
                print(r.status_code, r.json())
    print(events)

asyncio.run(main())
```

```text expect id=registry
200 {'model': 'spam', 'version': '0.9'}
404 {'detail': 'unknown model'}
['loaded 2 models', 'unloaded']
```

```python solution id=registry
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request

events = []
MODELS = {"sentiment": {"version": "1.4"}, "spam": {"version": "0.9"}}

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.models = dict(MODELS)
    events.append(f"loaded {len(app.state.models)} models")
    yield
    app.state.models.clear()
    events.append("unloaded")

app = FastAPI(lifespan=lifespan)

@app.get("/predict/{name}")
async def predict(name: str, request: Request):
    models = request.app.state.models
    if name not in models:
        raise HTTPException(404, "unknown model")
    return {"model": name, "version": models[name]["version"]}

async def main():
    async with app.router.lifespan_context(app):
        async with client(app) as c:
            for n in ["spam", "nope"]:
                r = await c.get(f"/predict/{n}")
                print(r.status_code, r.json())
    print(events)

asyncio.run(main())
```

## Interview check

**Q: How do you initialise a DB pool in FastAPI?**
> In the `lifespan` async context manager: create the engine or pool before `yield`, store it on `app.state` (or yield it as lifespan state), and dispose it after `yield`. Endpoints get sessions through a dependency that reads it. Never create pools per request or at import time, because import-time pools break forking servers and tests.

**Q: Why is `on_event` deprecated?**
> Separate startup and shutdown functions could not share local state cleanly and did not compose. A context manager pairs setup with teardown, supports `async with` for resources, and makes shutdown run even if part of startup failed after a resource was acquired. Lifespan has been the recommended way since FastAPI 0.93.

**Q: Your test's endpoint fails with `AttributeError: 'State' object has no attribute 'db'`. Why?**
> The lifespan did not run. `TestClient` only runs it when used as a context manager (`with TestClient(app) as c:`), and `httpx.ASGITransport` never runs it. Use `asgi-lifespan`'s `LifespanManager` or enter `app.router.lifespan_context(app)` yourself, or override the dependency.

**Q: With 4 Uvicorn workers, how many times does the lifespan run?**
> Four, once per worker process. Each has its own pools and caches, which matters for DB connection limits and in-memory caches (they are not shared). Lifespan is not the place for one-off cluster tasks such as migrations.

**Q: What happens on shutdown in Kubernetes?**
> The pod gets SIGTERM, which starts Uvicorn's graceful shutdown: it stops accepting connections, waits for in-flight requests (bounded by `--timeout-graceful-shutdown`), then runs lifespan shutdown. If that takes longer than `terminationGracePeriodSeconds` (30 s by default), it gets SIGKILL. A `preStop` sleep gives endpoints time to deregister first.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
