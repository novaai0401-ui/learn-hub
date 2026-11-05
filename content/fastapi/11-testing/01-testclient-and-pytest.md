---
title: TestClient, pytest and async tests
description: TestClient with pytest fixtures and lifespan, async tests with httpx.AsyncClient and ASGITransport (pytest-anyio / pytest-asyncio), what to assert, and the test pyramid for an API.
minutes: 15
objectives:
  - Write sync TestClient tests and async httpx tests with pytest
  - Run the lifespan in tests and choose sync vs async test styles
  - Assert on contracts (status, schema, headers), not implementation
---

## Explain it like I'm 10

Testing an API means sending it requests and checking the answers. FastAPI's TestClient does that without a real server. pytest organises the tests, and async tests use httpx with a special transport.

Think of a flight simulator. Pilots practise real controls and real responses, but no plane leaves the ground. TestClient is the simulator for your API.

Tiny example: client.post("/items", json={"name": "Lamp", "price": 10}) returns 201, and a GET of the new id returns the same item. A fixture creates the client for each test, and using it as `with TestClient(app)` runs the app's lifespan. An async test uses AsyncClient with ASGITransport(app), which skips the lifespan unless you add LifespanManager. Good tests check the status code and the body, plus the headers that are part of the contract, like WWW-Authenticate.

**Words to know**
- **TestClient**: sends requests to your app in tests without a network.
- **pytest**: Python's popular test framework.
- **Fixture**: a reusable setup function pytest gives to tests.
- **httpx.AsyncClient**: an async HTTP client used for async tests.
- **ASGITransport**: lets httpx call an ASGI app directly.
- **pytest-anyio / pytest-asyncio**: plugins for running async tests.
- **Assert**: check that something is true.
- **Test pyramid**: many small fast tests, fewer big slow ones.

## TestClient (the default for most suites)

```python
# tests/test_items.py
import pytest
from fastapi.testclient import TestClient
from app.main import create_app

@pytest.fixture
def client():
    app = create_app(settings=test_settings())
    with TestClient(app) as c:          # the context manager runs lifespan startup and shutdown
        yield c

def test_create_and_get_item(client):
    r = client.post("/items", json={"name": "Lamp", "price": 10})
    assert r.status_code == 201
    item_id = r.json()["id"]
    r = client.get(f"/items/{item_id}")
    assert r.status_code == 200
    assert r.json() == {"id": item_id, "name": "Lamp", "price": 10.0}

@pytest.mark.parametrize("payload, field", [({"price": 1}, "name"), ({"name": "x", "price": -1}, "price")])
def test_validation(client, payload, field):
    r = client.post("/items", json=payload)
    assert r.status_code == 422
    assert r.json()["detail"][0]["loc"][-1] == field
```

`TestClient` runs the ASGI app in a portal thread with its own event loop (through anyio), so tests are
plain `def` functions. Things to know:
* Without `with TestClient(app)`, the **lifespan does not run**.
* `TestClient(app, raise_server_exceptions=True)` (the default) re-raises unhandled server exceptions in the test, so you see the traceback instead of a 500. Set it to False to assert on your 500 handler.
* Because it runs its own loop, you cannot share async resources (an asyncpg pool, an async Redis client) created in an `async` fixture with it. Then use the async style.

## Async tests

```python
import pytest, httpx
from asgi_lifespan import LifespanManager

@pytest.fixture
async def client(app):
    async with LifespanManager(app):                                  # ASGITransport skips lifespan
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
            yield c

@pytest.mark.anyio                                                    # or pytest-asyncio: @pytest.mark.asyncio
async def test_me(client):
    r = await client.get("/me", headers={"Authorization": "Bearer t"})
    assert r.status_code == 200
```

Use the async style when tests need to `await` things themselves (seeding with an async session,
checking a queue) or share an event loop with app resources.

## Runnable: an async test suite without pytest

The cells in this track use the same `httpx.AsyncClient` plus `ASGITransport` approach. Here is a
miniature runner that collects `test_*` coroutines, runs each against a fresh app, and reports results
the way pytest would.

```python run
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

def create_app() -> FastAPI:
    app = FastAPI()
    items: dict[int, dict] = {}

    class ItemIn(BaseModel):
        name: str
        price: float

    @app.post("/items", status_code=201)
    async def create(i: ItemIn):
        iid = len(items) + 1
        items[iid] = {"id": iid, **i.model_dump()}
        return items[iid]

    @app.get("/items/{iid}")
    async def get(iid: int):
        if iid not in items:
            raise HTTPException(404, "not found")
        return items[iid]
    return app

async def test_create_then_get(c):
    r = await c.post("/items", json={"name": "Lamp", "price": 10})
    assert r.status_code == 201, r.text
    r = await c.get(f"/items/{r.json()['id']}")
    assert r.json() == {"id": 1, "name": "Lamp", "price": 10.0}

async def test_missing_is_404(c):
    r = await c.get("/items/99")
    assert r.status_code == 404 and r.json() == {"detail": "not found"}

async def test_validation(c):
    r = await c.post("/items", json={"name": "x"})
    assert r.status_code == 422
    assert [e["loc"] for e in r.json()["detail"]] == [["body", "price"]]

async def test_isolated_state(c):              # fresh app per test: no leakage from test 1
    assert (await c.get("/items/1")).status_code == 404

async def test_wrong_on_purpose(c):
    r = await c.get("/items/1")
    assert r.status_code == 200, f"expected 200, got {r.status_code}"

async def run_tests(tests):
    passed = 0
    for t in tests:
        async with client(create_app()) as c:
            try:
                await t(c)
                passed += 1
                print("PASSED", t.__name__)
            except AssertionError as e:
                print("FAILED", t.__name__, "-", e)
    print(f"{passed} passed, {len(tests) - passed} failed")

asyncio.run(run_tests([v for k, v in list(globals().items()) if k.startswith("test_")]))
```

## What to assert

| Assert | Why |
|---|---|
| status code **and** body | a 200 with the wrong body is a bug |
| error `type` / `loc`, not `msg` | messages change between versions |
| headers that matter: `Location`, `WWW-Authenticate`, `Cache-Control`, CORS | they are part of the contract |
| side effects through the API or DB, not through mocks of internals | refactor-proof |
| OpenAPI snapshot or diff | catches accidental contract changes |

**Pyramid for an API service:** many fast unit tests of services and validators (no HTTP), a solid layer
of API tests through the client with dependency overrides or a real test DB, a few end-to-end tests
against a deployed environment, and contract tests (Schemathesis fuzzes from your OpenAPI, and Pact
covers consumer-driven contracts with the front-end).

## Exercise: test the auth contract

Write two tests for the provided app, then run them with the runner:
* `test_requires_token`: `GET /me` without a token is 401 **and** has the `WWW-Authenticate: Bearer` header
* `test_with_token`: with `Authorization: Bearer good`, the response is 200 with `{"user": "ada"}`

```python exercise id=authtests
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import OAuth2PasswordBearer

def create_app():
    app = FastAPI()
    scheme = OAuth2PasswordBearer(tokenUrl="token")
    async def user(token: Annotated[str, Depends(scheme)]):
        if token != "good":
            raise HTTPException(401, "bad token", headers={"WWW-Authenticate": "Bearer"})
        return "ada"
    @app.get("/me")
    async def me(u: Annotated[str, Depends(user)]):
        return {"user": u}
    return app

async def test_requires_token(c):
    assert False, "TODO"

async def test_with_token(c):
    assert False, "TODO"

async def run_tests(tests):
    for t in tests:
        async with client(create_app()) as c:
            try:
                await t(c); print("PASSED", t.__name__)
            except AssertionError as e:
                print("FAILED", t.__name__, e)

asyncio.run(run_tests([test_requires_token, test_with_token]))
```

```text expect id=authtests
PASSED test_requires_token
PASSED test_with_token
```

```python solution id=authtests
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import OAuth2PasswordBearer

def create_app():
    app = FastAPI()
    scheme = OAuth2PasswordBearer(tokenUrl="token")
    async def user(token: Annotated[str, Depends(scheme)]):
        if token != "good":
            raise HTTPException(401, "bad token", headers={"WWW-Authenticate": "Bearer"})
        return "ada"
    @app.get("/me")
    async def me(u: Annotated[str, Depends(user)]):
        return {"user": u}
    return app

async def test_requires_token(c):
    r = await c.get("/me")
    assert r.status_code == 401
    assert r.headers.get("www-authenticate") == "Bearer"

async def test_with_token(c):
    r = await c.get("/me", headers={"Authorization": "Bearer good"})
    assert r.status_code == 200
    assert r.json() == {"user": "ada"}

async def run_tests(tests):
    for t in tests:
        async with client(create_app()) as c:
            try:
                await t(c); print("PASSED", t.__name__)
            except AssertionError as e:
                print("FAILED", t.__name__, e)

asyncio.run(run_tests([test_requires_token, test_with_token]))
```

## Interview check

**Q: TestClient vs httpx.AsyncClient for tests?**
> `TestClient` gives you sync tests: simple, it runs the app in a background thread with its own loop, and it runs the lifespan as a context manager. `AsyncClient` with `ASGITransport` needs async tests (pytest-anyio or pytest-asyncio) and an explicit lifespan (asgi-lifespan), but shares the test's event loop, so async fixtures such as DB sessions and pools work with it.

**Q: Your test gets `AttributeError` on `app.state.db`. Why?**
> The lifespan did not run: `TestClient` was used without `with`, or `ASGITransport` (which never runs lifespan) was used without `LifespanManager`. Alternatively, override the dependency that reads the state.

**Q: Why does an unhandled error raise inside the test instead of returning 500?**
> `TestClient(raise_server_exceptions=True)` is the default, and so is `ASGITransport(raise_app_exceptions=True)`. They re-raise the server exception for a readable traceback. Turn it off to test your 500 handler.

**Q: How do you test that the API contract did not change?**
> Snapshot `app.openapi()` and diff it in CI (oasdiff for breaking changes), property-based fuzzing with Schemathesis against the schema, and consumer contract tests with the front-end. Also assert response shapes in API tests, not just status codes.

**Q: What makes API tests flaky, and how do you avoid it?**
> Shared state between tests (module-level dicts, leaked `dependency_overrides`, a shared DB without isolation), real time and randomness, network calls to real services, and test order dependence. Use a fresh app or override per test, transactional rollback or truncation per test, injected clocks, mock transports, and `pytest -p randomly` to surface order bugs.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
