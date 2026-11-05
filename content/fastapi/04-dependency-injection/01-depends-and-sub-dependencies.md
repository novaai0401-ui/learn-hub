---
title: Depends and sub-dependencies
description: How FastAPI's DI resolves a dependency graph per request, sub-dependencies, per-request caching and use_cache, path-operation and router-level dependencies, and Annotated aliases.
minutes: 15
objectives:
  - Declare dependencies and sub-dependencies with Annotated aliases
  - Explain per-request caching and when to disable it
  - Attach dependencies at decorator, router and app level
---

## Explain it like I'm 10

A dependency is something your endpoint needs, like a database session or the current user. You write a small function that provides it, and FastAPI calls that function for you on each request and passes in the result.

Think of a school trip. Before you leave, a helper checks you have a packed lunch and a permission slip. The lunch itself might need a lunchbox first. FastAPI works out that whole chain, runs each step once, and hands you everything ready.

Tiny example: current_admin depends on current_user, which reads the X-User header. Two different endpoint parameters both need get_db, but within one request FastAPI calls get_db only once and shares the result. A dependency that returns nothing can still check something, like "is the API key valid?", and stop the request.

**Words to know**
- **Dependency**: a value or check an endpoint needs.
- **Depends**: marks a parameter to be provided by a function.
- **Sub-dependency**: a dependency that has its own dependencies.
- **Dependency graph**: the tree of what depends on what.
- **Per-request caching**: each dependency runs once per request by default.
- **use_cache=False**: forces a fresh call each time it is used.
- **Dependency factory**: a function that returns a dependency, for example with settings baked in.

## What a dependency is

A dependency is **any callable**: a function, async function, class or callable instance. FastAPI
inspects its signature exactly like an endpoint's. It may itself take query, path, header or body
parameters, and other dependencies. Per request, FastAPI builds the graph, resolves it depth-first,
and passes the results in.

```python run
from typing import Annotated
from fastapi import FastAPI, Depends, Header, HTTPException, Query

app = FastAPI()

async def pagination(offset: Annotated[int, Query(ge=0)] = 0,
                     limit: Annotated[int, Query(ge=1, le=100)] = 10) -> dict:
    return {"offset": offset, "limit": limit}

async def current_user(x_user: Annotated[str | None, Header()] = None) -> str:
    if not x_user:
        raise HTTPException(401, "Not authenticated")
    return x_user

async def current_admin(user: Annotated[str, Depends(current_user)]) -> str:   # sub-dependency
    if user != "root":
        raise HTTPException(403, "Admins only")
    return user

Page = Annotated[dict, Depends(pagination)]        # reusable alias
Admin = Annotated[str, Depends(current_admin)]

@app.get("/items")
async def items(page: Page):
    return page

@app.get("/admin/stats")
async def stats(admin: Admin, page: Page):
    return {"admin": admin, **page}

async def main():
    async with client(app) as c:
        print((await c.get("/items?offset=20")).json())
        for h in [{}, {"X-User": "ada"}, {"X-User": "root"}]:
            r = await c.get("/admin/stats?limit=5", headers=h)
            print(r.status_code, r.json())
        schema = (await c.get("/openapi.json")).json()
        print(sorted(p["name"] for p in schema["paths"]["/admin/stats"]["get"]["parameters"]))

asyncio.run(main())
```

The dependency's own parameters (`offset`, `limit`, `x-user`) show up in the **OpenAPI** of every
endpoint that uses it. DI is part of the contract, not hidden plumbing.

## Per-request caching

If the same dependency appears several times in one request's graph, it runs **once** and the value is
shared. That is how `get_db` gives one session to the endpoint and to `current_user`. Opt out with
`Depends(dep, use_cache=False)`.

```python run
from typing import Annotated
from fastapi import FastAPI, Depends

app = FastAPI()
calls = []

async def get_db():
    calls.append("db")
    return object()

async def repo_a(db: Annotated[object, Depends(get_db)]): return db
async def repo_b(db: Annotated[object, Depends(get_db)]): return db
async def fresh(db: Annotated[object, Depends(get_db, use_cache=False)]): return db

@app.get("/shared")
async def shared(a: Annotated[object, Depends(repo_a)], b: Annotated[object, Depends(repo_b)]):
    return {"same": a is b}

@app.get("/fresh")
async def not_cached(a: Annotated[object, Depends(repo_a)], f: Annotated[object, Depends(fresh)]):
    return {"same": a is f}

async def main():
    async with client(app) as c:
        calls.clear(); print((await c.get("/shared")).json(), calls)
        calls.clear(); print((await c.get("/fresh")).json(), calls)
        calls.clear(); await c.get("/shared"); await c.get("/shared"); print("two requests:", calls)

asyncio.run(main())
```

The cache is **per request**, not global. For an app-wide singleton (settings, an HTTP client, a
connection pool), create it in the lifespan or wrap the provider in `functools.lru_cache`.

## Dependencies that return nothing

For checks with side effects only (auth guards, rate limits, audit logs), attach them where the value is
not needed:

```python
@app.get("/reports", dependencies=[Depends(require_scope("reports:read"))])
router = APIRouter(prefix="/admin", dependencies=[Depends(current_admin)])
app = FastAPI(dependencies=[Depends(verify_api_version)])   # every route
```

```python run
from typing import Annotated
from fastapi import FastAPI, APIRouter, Depends, Header, HTTPException

async def require_key(x_api_key: Annotated[str | None, Header()] = None):
    if x_api_key != "k1":
        raise HTTPException(401, "bad key")

router = APIRouter(prefix="/internal", dependencies=[Depends(require_key)])

@router.get("/ping")
async def ping():
    return {"pong": True}

app = FastAPI()
app.include_router(router)

@app.get("/public")
async def public():
    return {"ok": True}

async def main():
    async with client(app) as c:
        print((await c.get("/public")).status_code,
              (await c.get("/internal/ping")).status_code,
              (await c.get("/internal/ping", headers={"X-API-Key": "k1"})).json())

asyncio.run(main())
```

## Dependency factories

A dependency can be built by a function that captures configuration, which gives you a parameterised
guard:

```python run
from typing import Annotated
from fastapi import FastAPI, Depends, Header, HTTPException

def require_role(*roles: str):
    async def checker(x_role: Annotated[str, Header()] = "anon"):
        if x_role not in roles:
            raise HTTPException(403, f"needs one of {sorted(roles)}")
        return x_role
    return checker

app = FastAPI()

@app.delete("/posts/{pid}")
async def delete(pid: int, role: Annotated[str, Depends(require_role("editor", "admin"))]):
    return {"deleted": pid, "by": role}

async def main():
    async with client(app) as c:
        for role in ["anon", "editor"]:
            r = await c.delete("/posts/3", headers={"X-Role": role})
            print(r.status_code, r.json())

asyncio.run(main())
```

## Exercise: tenant resolution chain

Build a chain of dependencies:
1. `get_tenant` reads the required header `X-Tenant`, and raises 400 `"unknown tenant"` if it is not in `TENANTS`.
2. `get_plan` depends on `get_tenant` and returns `TENANTS[tenant]`.
3. `require_pro` depends on `get_plan` and raises 402 `"upgrade required"` unless the plan is `"pro"`.

`GET /reports` uses `require_pro` in `dependencies=[...]`, also takes `tenant` (the same cached
`get_tenant`), and returns `{"tenant": tenant}`.

```python exercise id=tenant
from typing import Annotated
from fastapi import FastAPI, Depends, Header, HTTPException

TENANTS = {"acme": "pro", "bobs": "free"}
app = FastAPI()

# TODO: get_tenant, get_plan, require_pro, GET /reports

async def main():
    async with client(app) as c:
        for t in ["acme", "bobs", "nope"]:
            r = await c.get("/reports", headers={"X-Tenant": t})
            print(r.status_code, r.json())

asyncio.run(main())
```

```text expect id=tenant
200 {'tenant': 'acme'}
402 {'detail': 'upgrade required'}
400 {'detail': 'unknown tenant'}
```

```python solution id=tenant
from typing import Annotated
from fastapi import FastAPI, Depends, Header, HTTPException

TENANTS = {"acme": "pro", "bobs": "free"}
app = FastAPI()

async def get_tenant(x_tenant: Annotated[str, Header()]) -> str:
    if x_tenant not in TENANTS:
        raise HTTPException(400, "unknown tenant")
    return x_tenant

async def get_plan(tenant: Annotated[str, Depends(get_tenant)]) -> str:
    return TENANTS[tenant]

async def require_pro(plan: Annotated[str, Depends(get_plan)]):
    if plan != "pro":
        raise HTTPException(402, "upgrade required")

@app.get("/reports", dependencies=[Depends(require_pro)])
async def reports(tenant: Annotated[str, Depends(get_tenant)]):
    return {"tenant": tenant}

async def main():
    async with client(app) as c:
        for t in ["acme", "bobs", "nope"]:
            r = await c.get("/reports", headers={"X-Tenant": t})
            print(r.status_code, r.json())

asyncio.run(main())
```

## Interview check

**Q: How does FastAPI's DI differ from Spring's?**
> Spring builds a container of mostly singleton beans at startup, wired by type. FastAPI resolves a graph of callables **per request**, keyed by the callable itself, with per-request caching and no container or scopes beyond the request. Singletons come from lifespan state or `lru_cache`. Its strengths are request-scoped values (user, session, tenant) and easy test overrides.

**Q: If two sub-dependencies both depend on `get_db`, how many sessions are created?**
> One. Dependency results are cached per request by callable (and security scopes), so both receive the same object. `use_cache=False` forces a fresh call.

**Q: Where do you put an auth check whose return value the handler does not need?**
> In `dependencies=[Depends(...)]` on the decorator, the `APIRouter` or the `FastAPI` app. It still runs, and still appears in OpenAPI (security schemes included), without an unused parameter.

**Q: Can dependencies read the request body?**
> Yes, a dependency can declare a body model or take `request: Request` and `await request.json()`. The body is cached on the request, so reading it twice is fine within FastAPI. Body-reading dependencies merge their fields into the endpoint's body schema.

**Q: Why are dependency factories (functions returning dependencies) useful?**
> They parameterise reusable guards, such as `require_role("admin")`, `rate_limit(10, per="minute")` or `require_scope("x")`, without duplicating code. Each call creates a new callable, so caching is per factory call. Create it once at module level if you need it shared.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
