---
title: FastAPI vs Litestar vs Django Ninja, and GraphQL with Strawberry
description: How FastAPI compares with Litestar and Django Ninja on DI, serialization, structure and ecosystem, when to pick each, and how GraphQL (Strawberry) fits on top of FastAPI with DataLoaders and query limits.
minutes: 16
objectives:
  - Compare FastAPI, Litestar and Django Ninja and defend a choice
  - Explain where GraphQL helps and what it costs, using Strawberry on FastAPI
  - Implement the DataLoader batching idea and a REST alternative (sparse fieldsets)
---

## Explain it like I'm 10

FastAPI is not the only typed Python API framework. Litestar and Django Ninja are similar choices with different strengths. This lesson also shows GraphQL, a different style of API, running on top of FastAPI.

Think of buying a bicycle. Three good bikes look alike but differ in gears and brakes, so you pick for your trips. GraphQL is like a restaurant where, instead of ordering from fixed set meals, you list exactly what you want on your plate.

Tiny example: a GraphQL query asks for books with only their title and their author's name. Without care, fetching the author for 5 books makes 5 separate lookups. A DataLoader collects those requests (only 3 different authors) and makes 1 batched lookup. Query limits stop someone asking for a giant, deeply nested plate.

**Words to know**
- **Litestar**: a typed ASGI framework similar to FastAPI.
- **Django Ninja**: a FastAPI-style API layer for Django.
- **Dependency injection (DI)**: handing a function what it needs from outside.
- **GraphQL**: an API style where the client chooses the fields it wants.
- **Strawberry**: a Python GraphQL library that works with FastAPI.
- **DataLoader**: batches many small lookups into one.
- **Query limits**: caps on depth or cost of a GraphQL query.

## The three typed-API frameworks

All three let you write a handler with type-hinted parameters and get validation plus an OpenAPI
document. The differences are in what surrounds the handler.

| | FastAPI | Litestar | Django Ninja |
|---|---|---|---|
| Runs on | ASGI, built on **Starlette** | ASGI, its own toolkit (the project began as *Starlite*, originally on Starlette, renamed Litestar for 2.0 in 2023) | **Django** (WSGI or ASGI), as a view layer |
| Models | Pydantic v2 | **msgspec** by default for (de)serialization; also Pydantic, attrs, dataclasses, TypedDict | Pydantic v2 (`ninja.Schema`, `ModelSchema` from Django models) |
| DI | `Depends()` in signatures, resolved per request, cached per request | `dependencies={"name": Provide(fn)}` declared on app, router, controller or handler layers, injected by **parameter name** | none of its own beyond Django; auth via `auth=` callables, request context via `request` |
| Structure | functions + `APIRouter` | functions or class-based **Controllers**, layered config (app → router → controller → handler) | `NinjaAPI` + `Router`, mounted in `urls.py` |
| Output shaping | response models (`response_model`, return type) | **DTOs** (`DTOConfig(exclude=...)`, partial DTOs for PATCH) | `response=Schema`, `ModelSchema` |
| Sync handlers | run in the thread pool automatically | you must declare `sync_to_thread=True/False` (a warning otherwise), which makes the cost explicit | sync by default; async views supported |
| Batteries | small core; you add ORM, auth, caching | more built in: SQLAlchemy plugin and repositories (advanced-alchemy), stores, response caching, rate-limit and CSRF middleware, channels, multiple doc UIs | everything Django has: ORM and migrations, admin, auth, sessions |
| Ecosystem and hiring | largest by far | smaller, very active | rides Django's |

**How to pick, in an interview answer:**

* **FastAPI** is the default for a new async API or microservice: the largest community and ecosystem,
  and what most candidates and libraries assume. Its weaknesses are the ones you know from this track:
  you assemble the stack yourself, and large apps need discipline about structure.
* **Litestar** when you want more structure and batteries in an async service (controllers, layered
  DI and config, DTOs, built-in caching and stores) or msgspec's serialization speed, and the team is
  comfortable with a smaller community.
* **Django Ninja** when the service already lives in Django, or the domain needs Django's admin, ORM
  and auth: you get FastAPI-style typed endpoints without leaving the Django stack. Async views work,
  but Django's async ORM API (`aget`, `acreate`, `async for`) still largely runs the database work in a
  thread under the hood, so do not expect asyncpg-style concurrency.

The same endpoint in each (static: only FastAPI runs in this track):

```python
# FastAPI
@app.get("/users/{uid}", response_model=UserOut)
async def get_user(uid: int, repo: Annotated[UserRepo, Depends(get_repo)]): ...

# Litestar
@get("/users/{uid:int}", dependencies={"repo": Provide(get_repo)}, return_dto=UserOutDTO)
async def get_user(uid: int, repo: UserRepo) -> User: ...
app = Litestar(route_handlers=[get_user])

# Django Ninja
api = NinjaAPI()
@api.get("/users/{uid}", response=UserOut)
def get_user(request, uid: int):
    return get_object_or_404(User, id=uid)          # Django ORM, admin, auth all available
# urls.py: path("api/", api.urls)
```

## GraphQL on FastAPI with Strawberry

GraphQL replaces many REST endpoints with one typed schema; clients ask for exactly the fields they
need. Strawberry is the code-first, type-hint-based library that mounts as a FastAPI router (static):

```python
import strawberry
from strawberry.fastapi import GraphQLRouter
from strawberry.dataloader import DataLoader
from strawberry.extensions import QueryDepthLimiter

@strawberry.type
class Author:
    id: int
    name: str

@strawberry.type
class Book:
    id: int
    title: str
    author_id: strawberry.Private[int]
    @strawberry.field
    async def author(self, info) -> Author:
        return await info.context["author_loader"].load(self.author_id)   # batched, not N+1

@strawberry.type
class Query:
    @strawberry.field
    async def books(self, info, first: int = 20) -> list[Book]: ...

async def get_context(session: Annotated[AsyncSession, Depends(get_session)]):
    # FastAPI DI works here; a NEW DataLoader per request, so its cache never leaks across users
    return {"session": session, "author_loader": DataLoader(load_fn=lambda ids: load_authors(session, ids))}

schema = strawberry.Schema(query=Query, extensions=[QueryDepthLimiter(max_depth=6)])
app.include_router(GraphQLRouter(schema, context_getter=get_context), prefix="/graphql")
```

**What GraphQL costs you** (the follow-up questions):

* **N+1 by design:** resolvers run per field per object. DataLoaders (batch all keys requested in the
  same tick, cache per request) are mandatory, not an optimisation.
* **Query cost control:** a client can ask for deeply nested or huge queries. Limit depth and
  complexity, cap list sizes, and prefer **persisted queries** (an allow-list of query hashes) for
  first-party clients.
* **HTTP caching mostly disappears:** queries are POSTs to one URL, so CDN and `ETag` caching need
  persisted GET queries or a GraphQL-aware cache.
* **Errors:** partial results come back with HTTP 200 and an `errors` array, so monitoring must look
  inside the body, not just at status codes.
* **Authorization per field and per object**, not per endpoint.

Pick GraphQL when many clients need very different shapes of the same graph (a public API, a BFF for
many screens); stay with REST plus good endpoint design when the clients are few and known.

## Runnable: what a DataLoader does

The core trick: `load(key)` does not query immediately. It records the key and returns a future; once
the current batch of coroutines has registered its keys, one batch function call resolves them all.

```python run
class DataLoader:
    def __init__(self, batch_fn):
        self.batch_fn, self.cache, self.pending = batch_fn, {}, {}
    def load(self, key):
        if key in self.cache:                      # per-request cache: same key, same future
            return self.cache[key]
        fut = asyncio.get_running_loop().create_future()
        self.cache[key] = fut
        if not self.pending:
            asyncio.get_running_loop().call_soon(lambda: asyncio.ensure_future(self._dispatch()))
        self.pending[key] = fut
        return fut
    async def _dispatch(self):
        batch, self.pending = self.pending, {}
        results = await self.batch_fn(list(batch))
        for key, value in zip(batch, results):
            batch[key].set_result(value)

AUTHORS = {1: "Ada", 2: "Grace", 3: "Edsger"}
BOOKS = [("Notes", 1), ("COBOL", 2), ("Analytical Engine", 1), ("GOTO", 3), ("Compilers", 2)]
queries = []

async def load_authors(ids):
    queries.append(f"SELECT ... WHERE id IN {tuple(sorted(ids))}")
    return [AUTHORS[i] for i in ids]

async def resolve_books():
    loader = DataLoader(load_authors)              # one loader per request
    async def resolve(title, author_id):
        return {"title": title, "author": await loader.load(author_id)}
    return await asyncio.gather(*(resolve(t, a) for t, a in BOOKS))

async def main():
    books = await resolve_books()
    print([f"{b['title']} by {b['author']}" for b in books])
    print(queries)

asyncio.run(main())
```

Five books, three distinct authors, **one** query. Without the loader each `author` resolver would run
its own `SELECT`: the GraphQL version of N+1.

## Exercise: sparse fieldsets, the REST answer to over-fetching

Not every API needs GraphQL. A `?fields=` parameter lets clients trim responses. Implement
`GET /users/{uid}?fields=id,name`: without `fields` return the whole user; with it return only those
keys, in the order requested; any unknown field name returns **400** with
`{"detail": "unknown fields: <sorted, comma-separated>"}`.

```python exercise id=sparse
from fastapi import FastAPI, HTTPException

USERS = {1: {"id": 1, "name": "Ada", "email": "ada@x.io", "plan": "pro"}}
app = FastAPI()

@app.get("/users/{uid}")
async def get_user(uid: int, fields: str | None = None):
    user = USERS[uid]
    # TODO: parse fields, 400 on unknown names, otherwise filter in requested order
    return user

async def main():
    async with client(app) as c:
        for q in ["", "?fields=name,id", "?fields=id,secret,zzz"]:
            r = await c.get(f"/users/1{q}")
            print(r.status_code, r.json())

asyncio.run(main())
```

```text expect id=sparse
200 {'id': 1, 'name': 'Ada', 'email': 'ada@x.io', 'plan': 'pro'}
200 {'name': 'Ada', 'id': 1}
400 {'detail': 'unknown fields: secret,zzz'}
```

```python solution id=sparse
from fastapi import FastAPI, HTTPException

USERS = {1: {"id": 1, "name": "Ada", "email": "ada@x.io", "plan": "pro"}}
app = FastAPI()

@app.get("/users/{uid}")
async def get_user(uid: int, fields: str | None = None):
    user = USERS[uid]
    if not fields:
        return user
    wanted = [f.strip() for f in fields.split(",") if f.strip()]
    unknown = sorted(set(wanted) - set(user))
    if unknown:
        raise HTTPException(400, f"unknown fields: {','.join(unknown)}")
    return {f: user[f] for f in wanted}

async def main():
    async with client(app) as c:
        for q in ["", "?fields=name,id", "?fields=id,secret,zzz"]:
            r = await c.get(f"/users/1{q}")
            print(r.status_code, r.json())

asyncio.run(main())
```

With a `response_model` you would filter with `model_dump(include=set(wanted))` instead, and document
`fields` as an enum list so generated clients know the valid names.

## Exercise: count the queries

Using the `DataLoader` from the runnable cell (repeated here), resolve the same `BOOKS` twice: once
with a **single shared loader** for the whole request, and once with a **new loader per book** (the
mistake). Print how many batch queries each approach ran.

```python exercise id=loaders
class DataLoader:
    def __init__(self, batch_fn):
        self.batch_fn, self.cache, self.pending = batch_fn, {}, {}
    def load(self, key):
        if key in self.cache:
            return self.cache[key]
        fut = asyncio.get_running_loop().create_future()
        self.cache[key] = fut
        if not self.pending:
            asyncio.get_running_loop().call_soon(lambda: asyncio.ensure_future(self._dispatch()))
        self.pending[key] = fut
        return fut
    async def _dispatch(self):
        batch, self.pending = self.pending, {}
        results = await self.batch_fn(list(batch))
        for key, value in zip(batch, results):
            batch[key].set_result(value)

AUTHORS = {1: "Ada", 2: "Grace", 3: "Edsger"}
BOOKS = [("Notes", 1), ("COBOL", 2), ("Analytical Engine", 1), ("GOTO", 3), ("Compilers", 2)]
queries = []

async def load_authors(ids):
    queries.append(tuple(sorted(ids)))
    return [AUTHORS[i] for i in ids]

async def shared_loader():
    # TODO: one DataLoader for all books, gather the loads
    return []

async def loader_per_book():
    # TODO: a new DataLoader inside each book's resolver, gather the loads
    return []

async def main():
    queries.clear(); names = await shared_loader();   print("shared:", len(queries), names)
    queries.clear(); names = await loader_per_book(); print("per book:", len(queries), names)

asyncio.run(main())
```

```text expect id=loaders
shared: 1 ['Ada', 'Grace', 'Ada', 'Edsger', 'Grace']
per book: 5 ['Ada', 'Grace', 'Ada', 'Edsger', 'Grace']
```

```python solution id=loaders
class DataLoader:
    def __init__(self, batch_fn):
        self.batch_fn, self.cache, self.pending = batch_fn, {}, {}
    def load(self, key):
        if key in self.cache:
            return self.cache[key]
        fut = asyncio.get_running_loop().create_future()
        self.cache[key] = fut
        if not self.pending:
            asyncio.get_running_loop().call_soon(lambda: asyncio.ensure_future(self._dispatch()))
        self.pending[key] = fut
        return fut
    async def _dispatch(self):
        batch, self.pending = self.pending, {}
        results = await self.batch_fn(list(batch))
        for key, value in zip(batch, results):
            batch[key].set_result(value)

AUTHORS = {1: "Ada", 2: "Grace", 3: "Edsger"}
BOOKS = [("Notes", 1), ("COBOL", 2), ("Analytical Engine", 1), ("GOTO", 3), ("Compilers", 2)]
queries = []

async def load_authors(ids):
    queries.append(tuple(sorted(ids)))
    return [AUTHORS[i] for i in ids]

async def shared_loader():
    loader = DataLoader(load_authors)
    async def resolve(author_id):
        return await loader.load(author_id)
    return await asyncio.gather(*(resolve(a) for _, a in BOOKS))

async def loader_per_book():
    async def resolve(author_id):
        return await DataLoader(load_authors).load(author_id)
    return await asyncio.gather(*(resolve(a) for _, a in BOOKS))

async def main():
    queries.clear(); names = await shared_loader();   print("shared:", len(queries), names)
    queries.clear(); names = await loader_per_book(); print("per book:", len(queries), names)

asyncio.run(main())
```

The per-book version is the bug you find in real code: the loader was created inside the resolver (or
as a dependency with `use_cache=False`) so nothing is shared, and the N+1 is back.

## Interview check

**Q: FastAPI or Litestar for a new service?**
> FastAPI by default: the biggest ecosystem and hiring pool, and every library supports it. Litestar if you want more built in (controllers, layered DI and config, DTOs, stores, caching, SQLAlchemy repositories) and msgspec-speed serialization, and you accept a smaller community. Both are ASGI with typed handlers and OpenAPI, so the architecture discussion (async discipline, DB, auth) is the same.

**Q: When is Django Ninja the better answer?**
> When the service is, or should be, a Django project: you need the admin, the ORM with migrations, Django auth and permissions, or you are adding typed APIs to an existing Django monolith. Ninja gives FastAPI-like signatures and Pydantic schemas on top. The trade-off is Django's mostly-sync data layer.

**Q: How does Litestar's DI differ from FastAPI's?**
> Litestar declares providers by name in `dependencies={"repo": Provide(get_repo)}` at any layer (app, router, controller, handler) and injects by parameter name, so layers can override each other. FastAPI declares the dependency in each signature with `Depends(callable)` and keys its cache and overrides by the callable object.

**Q: What problems does GraphQL bring to a FastAPI backend?**
> N+1 queries by construction (solved with per-request DataLoaders), unbounded query cost (depth and complexity limits, list caps, persisted queries), weaker HTTP caching because everything is a POST to one URL, errors inside 200 responses that monitoring must parse, and per-field authorization. It pays off when many clients need different shapes of the same data.

**Q: Why must a DataLoader be created per request?**
> It caches results by key. A loader shared across requests would serve one user's data (or stale data) to another and grow without bound. Creating it in the request context (Strawberry's `context_getter`, a FastAPI dependency) gives batching within a request and isolation between requests.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
