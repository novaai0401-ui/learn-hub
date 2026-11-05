---
title: Class dependencies and overrides
description: Classes and callable instances as dependencies, the Depends() shortcut, a service-layer pattern, and app.dependency_overrides for tests and feature switches.
minutes: 14
objectives:
  - Use classes and callable instances as dependencies
  - Wire a repository and service layer through DI
  - Swap implementations with dependency_overrides and clean up afterwards
---

## Explain it like I'm 10

Any callable can be a dependency, including a class. FastAPI builds the class for you with its own dependencies. And in tests, you can swap a real dependency for a fake one.

Think of a stage play. The script says "the actor playing the doctor". On the night, a real actor plays it. At rehearsal, a stand-in reads the lines. The play does not change; only who fills the role does.

Tiny example: OrderService needs a repository. An endpoint asks for OrderService through Depends, and FastAPI makes the repository, then the service. In a test, app.dependency_overrides[get_repo] = stub_repo makes every endpoint use a StubRepo instead, with no real data store. Clear the overrides afterwards.

**Words to know**
- **Callable**: anything you can call like a function, including classes.
- **Class dependency**: a class FastAPI instantiates as a dependency.
- **Depends()**: a shortcut that uses the type annotation as the dependency.
- **Service layer**: classes holding business logic between endpoints and data.
- **dependency_overrides**: a dictionary that replaces dependencies, often in tests.
- **Fake**: a simple stand-in implementation.

## Classes are callables

`Depends(SomeClass)` calls the class, so its `__init__` parameters become request parameters. With
`Annotated[SomeClass, Depends()]` the type is reused as the dependency.

```python
class Paging:
    def __init__(self, page: Annotated[int, Query(ge=1)] = 1, size: Annotated[int, Query(ge=1, le=50)] = 10):
        self.offset, self.limit = (page - 1) * size, size

@app.get("/items")
def items(p: Annotated[Paging, Depends()]): ...
```

**How FastAPI decides sync vs async for a dependency:** it checks whether the callable (or, for an
instance, its `__call__`) is a coroutine function. A **class is never a coroutine function**, so
`Depends(Paging)` runs `Paging.__init__` in the thread pool, exactly like a `def` dependency. That is
correct, but costs a thread hop per request and competes for the 40 default threads. In hot paths, or
when everything else is async, use an `async def` provider that builds the object. A callable
**instance** with `async def __call__` stays on the event loop.

The browser runtime has no threads, so the runnable cells use that async-provider style:

```python run
from typing import Annotated
from fastapi import FastAPI, Depends, Query

app = FastAPI()

class Paging:
    def __init__(self, page: int, size: int):
        self.offset = (page - 1) * size
        self.limit = size

async def get_paging(page: Annotated[int, Query(ge=1)] = 1,
                     size: Annotated[int, Query(ge=1, le=50)] = 10) -> Paging:
    return Paging(page, size)

class SizeGuard:                      # callable instance: configured once, called per request
    def __init__(self, limit: int):
        self.limit = limit
    async def __call__(self, size: int = 10) -> bool:
        return size <= self.limit

small_only = SizeGuard(limit=20)

@app.get("/items")
async def items(p: Annotated[Paging, Depends(get_paging)], allowed: Annotated[bool, Depends(small_only)]):
    return {"offset": p.offset, "limit": p.limit, "allowed": allowed}

async def main():
    async with client(app) as c:
        print((await c.get("/items?page=3&size=5")).json())
        print((await c.get("/items?size=30")).json())

asyncio.run(main())
```

## A layered service through DI

```text
endpoint ──Depends──► OrderService ──Depends──► OrderRepo ──Depends──► session
   (HTTP only)          (business rules)         (queries)          (yield, per request)
```

Endpoints stay thin and HTTP-aware. Services hold rules and raise domain errors. Repositories do the
I/O. Each layer is a dependency, so each can be replaced in a test.

```python run
from typing import Annotated, Protocol
from fastapi import FastAPI, Depends, HTTPException

class Repo(Protocol):
    async def get(self, oid: int) -> dict | None: ...

class MemoryRepo:
    data = {1: {"id": 1, "status": "paid"}}
    async def get(self, oid: int):
        return self.data.get(oid)

async def get_repo() -> Repo:
    return MemoryRepo()

class OrderService:
    def __init__(self, repo: Repo):
        self.repo = repo
    async def status(self, oid: int) -> str:
        order = await self.repo.get(oid)
        if order is None:
            raise HTTPException(404, "order not found")
        return order["status"]

async def get_service(repo: Annotated[Repo, Depends(get_repo)]) -> OrderService:
    return OrderService(repo)

app = FastAPI()

@app.get("/orders/{oid}/status")
async def status(oid: int, svc: Annotated[OrderService, Depends(get_service)]):
    return {"status": await svc.status(oid)}

class StubRepo:
    async def get(self, oid: int):
        return {"id": oid, "status": "stubbed"}

async def main():
    async with client(app) as c:
        print((await c.get("/orders/1/status")).json(), (await c.get("/orders/2/status")).status_code)
        async def stub_repo():
            return StubRepo()
        app.dependency_overrides[get_repo] = stub_repo
        try:
            print("override:", (await c.get("/orders/2/status")).json())
        finally:
            app.dependency_overrides.clear()
        print("restored:", (await c.get("/orders/2/status")).status_code)

asyncio.run(main())
```

## How `dependency_overrides` works

* It is a plain dict on the app: `{original_callable: replacement_callable}`. The key must be the exact
  callable object used in `Depends(...)`. Overriding a lambda that was created inline cannot work,
  because you have no reference to it.
* The replacement's **own signature** is resolved, so it can take different parameters (or none).
* It applies to every occurrence in the graph, including sub-dependencies and router-level ones.
* Overrides persist on the app object, so always clear them in a `finally` or a fixture teardown. Leaks
  between tests are a classic flaky-test source.
* With the `Depends()` shortcut on a class, the key is the class: `app.dependency_overrides[OrderService] = FakeService`.
* A sync replacement (a lambda, say) runs in the thread pool. In a real test that is fine.

```python
# conftest.py
@pytest.fixture
def client():
    app.dependency_overrides[get_session] = override_session
    app.dependency_overrides[get_current_user] = lambda: User(id=1, role="admin")
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
```

## Exercise: override the clock

`GET /greeting` depends on `get_hour()`, which normally reads the real clock. Complete `Greeter.word()`
so it returns `"morning"` (before 12), `"afternoon"` (before 18) or `"evening"`. Then, in `main`, use
`dependency_overrides` with an **async** replacement to test hours 9, 15 and 21, and clear the overrides
in a `finally`.

```python exercise id=clock
from typing import Annotated
from fastapi import FastAPI, Depends

async def get_hour() -> int:
    import datetime
    return datetime.datetime.now().hour

class Greeter:
    def __init__(self, hour: int):
        self.hour = hour
    def word(self) -> str:
        return "TODO"

async def get_greeter(hour: Annotated[int, Depends(get_hour)]) -> Greeter:
    return Greeter(hour)

app = FastAPI()

@app.get("/greeting")
async def greeting(g: Annotated[Greeter, Depends(get_greeter)]):
    return {"greeting": g.word()}

async def main():
    async with client(app) as c:
        for h in [9, 15, 21]:
            # TODO: override get_hour so it returns h
            print(h, (await c.get("/greeting")).json()["greeting"] == "TODO" and "TODO")
    # TODO: clear overrides (in a finally)
    print(app.dependency_overrides == {})

asyncio.run(main())
```

```text expect id=clock
9 morning
15 afternoon
21 evening
True
```

```python solution id=clock
from typing import Annotated
from fastapi import FastAPI, Depends

async def get_hour() -> int:
    import datetime
    return datetime.datetime.now().hour

class Greeter:
    def __init__(self, hour: int):
        self.hour = hour
    def word(self) -> str:
        if self.hour < 12:
            return "morning"
        return "afternoon" if self.hour < 18 else "evening"

async def get_greeter(hour: Annotated[int, Depends(get_hour)]) -> Greeter:
    return Greeter(hour)

app = FastAPI()

@app.get("/greeting")
async def greeting(g: Annotated[Greeter, Depends(get_greeter)]):
    return {"greeting": g.word()}

def fixed_hour(h: int):
    async def override() -> int:      # closure, so FastAPI sees no extra parameters
        return h
    return override

async def main():
    async with client(app) as c:
        try:
            for h in [9, 15, 21]:
                app.dependency_overrides[get_hour] = fixed_hour(h)
                print(h, (await c.get("/greeting")).json()["greeting"])
        finally:
            app.dependency_overrides.clear()
    print(app.dependency_overrides == {})

asyncio.run(main())
```

> Why a closure and not `lambda h=h: h`? An override is resolved like any dependency, so a parameter
> with a default would become a query parameter `?h=`, and a lambda is sync (thread pool).

## Interview check

**Q: How do you replace a dependency in tests?**
> `app.dependency_overrides[original] = replacement`, where the key is the exact callable used in `Depends`. The replacement's signature is resolved as usual. Clear the dict after each test, typically in a fixture's teardown.

**Q: Why might an override "not work"?**
> The key is not the same object. Common causes: a different import path that creates a second function object, a dependency built by a factory (each call returns a new callable), an inline lambda, or overriding a sub-dependency when the endpoint depends on a cached wrapper. Override the object that actually appears in `Depends`.

**Q: Class dependency vs function dependency?**
> They are equivalent for DI, with one runtime difference: a class is not a coroutine function, so FastAPI constructs it in the thread pool. Classes are convenient for grouping parameters (paging, filters) and for services with constructor injection. Callable instances (`__call__`) are good for configured guards built once, such as a rate limiter with a limit or a scope checker.

**Q: How would you layer a FastAPI app?**
> Routers (HTTP: parsing, status codes) call services (business rules, transactions), which call repositories (queries). Each layer is injected with `Depends`, so tests can override any layer. Domain errors are mapped to HTTP in exception handlers instead of raising `HTTPException` deep inside services.

**Q: Can you use `dependency_overrides` outside tests?**
> Technically yes, for feature switches or local development stubs, but it is global mutable state on the app. Prefer configuration-driven providers (a dependency that reads settings and returns the right implementation).

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
