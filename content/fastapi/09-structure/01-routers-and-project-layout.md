---
title: APIRouter and project layout
description: Splitting an app with APIRouter (prefix, tags, dependencies, responses), nesting routers, domain-oriented vs layer-oriented layouts, avoiding circular imports, and mounting sub-applications.
minutes: 15
objectives:
  - Compose an app from routers with shared prefixes, tags and dependencies
  - Choose and justify a project layout for a growing service
  - Know the difference between include_router and mount
---

## Explain it like I'm 10

As an app grows, you split endpoints into routers, each for one area, like users or orders. You also choose how to organise folders so the code stays easy to find and avoids import tangles.

Think of a big school. Instead of one giant room, there are departments: maths, science, art. Each has its own corridor (a prefix like /maths) and its own rules. The school map joins them together.

Tiny example: users_router has prefix /users and tag "users". The main app calls include_router(users_router), so a route "/{id}" becomes /users/{id}. A router can add a dependency, like "must be logged in", to all its routes. mount attaches a whole separate app, such as static files, at /static.

**Words to know**
- **APIRouter**: a group of routes that can be included in an app.
- **Prefix**: a path start added to all routes in a router.
- **Tags**: labels that group routes in the docs.
- **include_router**: adds a router's routes to the app.
- **mount**: attaches a separate ASGI app under a path.
- **Domain-oriented layout**: folders by feature, like users and orders.
- **Layer-oriented layout**: folders by type, like routers, models and services.
- **Circular import**: two modules importing each other, causing errors.

## Routers

```python run
from typing import Annotated
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException

async def require_admin(x_role: Annotated[str, Header()] = "user"):
    if x_role != "admin":
        raise HTTPException(403, "admin only")

users = APIRouter(prefix="/users", tags=["users"])
admin = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)],
                  responses={403: {"description": "Not an admin"}})

@users.get("/{uid}")
async def get_user(uid: int):
    return {"uid": uid}

@admin.post("/reindex")
async def reindex():
    return {"started": True}

api_v1 = APIRouter(prefix="/api/v1")
api_v1.include_router(users)
api_v1.include_router(admin)

app = FastAPI()
app.include_router(api_v1)

async def main():
    async with client(app) as c:
        print((await c.get("/api/v1/users/7")).json())
        print((await c.post("/api/v1/admin/reindex")).status_code,
              (await c.post("/api/v1/admin/reindex", headers={"X-Role": "admin"})).json())
        spec = (await c.get("/openapi.json")).json()
        for path, ops in sorted(spec["paths"].items()):
            for method, op in ops.items():
                print(method.upper(), path, op["tags"], sorted(op["responses"]))

asyncio.run(main())
```

* **Version-dependent:** up to FastAPI 0.136, `include_router` **copied** the routes into the parent at
  include time, so routes added to a router *after* it was included were silently missing (a classic bug
  with conditional registration). **0.137.0** (June 2026) changed this: the router objects are preserved as
  a tree, routes added later are picked up, and `router.routes` is no longer a flat list of `APIRoute`s, so
  code that walks or patches `app.routes` (custom OpenAPI tweaks, route listing scripts) can break. The
  browser runtime (0.115.6) still copies. Register routes before including and you are safe on both.
* Prefixes, tags, dependencies and responses **accumulate** through nesting.
* `include_router(router, prefix=..., dependencies=...)` can also add these at include time, which is
  handy when the same router is mounted under two versions.

## Layouts

**Layer-oriented** (the FastAPI tutorial's "bigger applications"):

```text
app/
  main.py          routers/  users.py  items.py
  models/          schemas/  crud/     dependencies.py
```

Fine for small services. As the service grows, one feature touches five folders.

**Domain-oriented** (zhanymkanov's FastAPI best-practices, popular for larger codebases):

```text
src/
  main.py                  # create_app(): routers, middleware, handlers, lifespan
  config.py                # global settings
  database.py              # engine, session dependency
  exceptions.py            # base domain errors and handlers
  auth/
    router.py  schemas.py  models.py  service.py  dependencies.py  config.py  exceptions.py
  orders/
    router.py  schemas.py  models.py  service.py  repository.py  dependencies.py
tests/
  auth/  orders/  conftest.py
```

Rules that keep it healthy:
* **Routers** are thin: parsing, status codes, `response_model`. They call **services**.
* Services never import from `router.py`, and modules import across domains through each other's
  `service` (or an explicit interface), not their models' internals. Import the module
  (`from src.auth import service as auth_service`) to dodge circular imports.
* An **app factory** (`create_app(settings)`) makes tests build a fresh app with test settings, and avoids
  import-time side effects such as engines and clients created at import.

## `include_router` vs `mount`

`app.mount("/legacy", other_asgi_app)` attaches a **separate ASGI app** (a sub-FastAPI, a Starlette
`StaticFiles`, a WSGI app through an adapter). It has its own middleware, exception handlers and
OpenAPI document (served at `/legacy/docs`), and the parent's dependencies don't apply. `include_router`
merges routes into one app with one schema.

```python run
from fastapi import FastAPI

main_app = FastAPI(title="main")
legacy = FastAPI(title="legacy")

@legacy.get("/ping")
async def legacy_ping():
    return {"from": "legacy"}

@main_app.get("/ping")
async def ping():
    return {"from": "main"}

main_app.mount("/legacy", legacy)

async def main():
    async with client(main_app) as c:
        print((await c.get("/ping")).json(), (await c.get("/legacy/ping")).json())
        print(list((await c.get("/openapi.json")).json()["paths"]), list((await c.get("/legacy/openapi.json")).json()["paths"]))

asyncio.run(main())
```

## Exercise: assemble an app factory

Write `create_app(enable_admin: bool)`, which returns a FastAPI app with:
* the `items` router under `/items` (tag `items`), with `GET /items/` returning `["a", "b"]`
* the `admin` router under `/admin`, with `GET /admin/health` returning `{"ok": True}`, **only** if `enable_admin`

Each call must return an independent app. Create the routers inside the factory or at module level, but
include them per app.

```python exercise id=factory
from fastapi import APIRouter, FastAPI

def create_app(enable_admin: bool) -> FastAPI:
    app = FastAPI()
    # TODO
    return app

async def main():
    for flag in [True, False]:
        app = create_app(flag)
        async with client(app) as c:
            print(flag, (await c.get("/items/")).json(), (await c.get("/admin/health")).status_code)

asyncio.run(main())
```

```text expect id=factory
True ['a', 'b'] 200
False ['a', 'b'] 404
```

```python solution id=factory
from fastapi import APIRouter, FastAPI

items = APIRouter(prefix="/items", tags=["items"])

@items.get("/")
async def list_items():
    return ["a", "b"]

admin = APIRouter(prefix="/admin", tags=["admin"])

@admin.get("/health")
async def health():
    return {"ok": True}

def create_app(enable_admin: bool) -> FastAPI:
    app = FastAPI()
    app.include_router(items)
    if enable_admin:
        app.include_router(admin)
    return app

async def main():
    for flag in [True, False]:
        app = create_app(flag)
        async with client(app) as c:
            print(flag, (await c.get("/items/")).json(), (await c.get("/admin/health")).status_code)

asyncio.run(main())
```

Including the same module-level router in two apps is safe on every version: before 0.137 the routes are copied, and from 0.137 the shared router is referenced read-only by each app.

## Interview check

**Q: How do you structure a large FastAPI project?**
> By domain (auth, orders, billing), each with router, schemas, models, service, repository and dependencies, plus shared config, database and exception modules and an app factory. Routers stay thin, services hold business logic, repositories handle data access, and cross-domain calls go through services.

**Q: What do `prefix`, `tags` and `dependencies` on an `APIRouter` do?**
> They are applied to every route in the router: a path prefix, OpenAPI tags for grouping, and dependencies (such as auth) that run for every route. They accumulate when routers are nested, and can be added again at `include_router` time.

**Q: `include_router` vs `mount`?**
> `include_router` merges routes into the same app: one middleware stack, one set of handlers, one OpenAPI document. `mount` attaches an independent ASGI app at a path prefix, with its own stack and docs. It is used for static files, legacy apps and separately versioned sub-APIs.

**Q: Why an app factory?**
> Tests and scripts can build an app with specific settings and no import-time side effects. Different deployments (API, admin, worker health endpoint) can assemble different routers, and it avoids global state leaking between tests.

**Q: A route added after `include_router` returns 404. Why?**
> On FastAPI 0.136 and earlier, `include_router` copied the router's routes at call time, so later additions were not seen by the app. Since 0.137.0 the router is preserved and later routes do work, but `app.routes` became a tree, which breaks code that iterates it. The portable rule: register all routes before including, normally at import time of the router module, and don't treat `router.routes` as a public flat list.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
