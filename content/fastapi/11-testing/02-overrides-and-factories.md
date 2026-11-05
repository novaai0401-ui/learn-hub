---
title: Dependency overrides, fakes and factories
description: Overriding auth, DB and external clients with fixtures, fakes vs mocks, test data factories (factory_boy, polyfactory), and mocking outbound HTTP with httpx.MockTransport and respx.
minutes: 15
objectives:
  - Build override fixtures for auth, settings and external clients
  - Write test data factories with sensible defaults
  - Mock outbound HTTP at the transport level
---

## Explain it like I'm 10

Good tests replace slow or risky parts, like real login, real databases or calls to other services, with stand-ins. Factories quickly create test data with sensible defaults.

Think of a cooking class. Instead of buying fresh fish each lesson, the teacher uses a rubber fish to practise filleting moves (a fake). A factory is a cookie cutter that makes as many test cookies as you need, each one slightly different if you ask.

Tiny example: override get_current_user to always return one test user, so tests skip real tokens. user_factory(role="admin") makes a user with every other field filled in, and each new user gets a unique email. httpx.MockTransport returns {"rate": 0.5} for calls to the rates service, so converting 10 gives 5.0 with no real network.

**Words to know**
- **Override**: replacing a dependency in tests.
- **Fake**: a simple working stand-in.
- **Mock**: a programmable stand-in you can check calls on.
- **Factory**: code that builds test objects with defaults.
- **factory_boy / polyfactory**: Python factory libraries.
- **MockTransport / respx**: tools that fake outbound HTTP calls.
- **Outbound HTTP**: calls your app makes to other services.

## Override fixtures

```python
# conftest.py
@pytest.fixture
def as_user(app):
    def _as(user: User):
        app.dependency_overrides[get_current_user] = lambda: user
        return user
    yield _as
    app.dependency_overrides.pop(get_current_user, None)

@pytest.fixture
def payments(app):
    fake = FakePayments()
    app.dependency_overrides[get_payments_client] = lambda: fake
    yield fake
    app.dependency_overrides.pop(get_payments_client, None)

def test_checkout_charges_card(client, as_user, payments):
    as_user(UserFactory(role="customer"))
    r = client.post("/checkout", json={"cart_id": 1})
    assert r.status_code == 201
    assert payments.charges == [("cus_1", 1999)]
```

**Fakes over mocks.** A small in-memory `FakePayments` with real behaviour (it records charges and can be
told to fail) produces readable tests that survive refactors. `MagicMock` assertions on call signatures
couple tests to implementation details.

## Factories

`factory_boy` (with SQLAlchemy integration) or `polyfactory` (which generates Pydantic, dataclass and
SQLAlchemy instances from type hints) give every field a valid default, so a test states only what
matters:

```python
from polyfactory.factories.pydantic_factory import ModelFactory

class OrderInFactory(ModelFactory[OrderIn]):
    currency = "EUR"

order = OrderInFactory.build(quantity=3)            # everything else valid and random
```

The pattern, runnable with no library:

```python run
import itertools
from dataclasses import dataclass, field, replace

@dataclass(frozen=True)
class User:
    id: int
    email: str
    role: str = "customer"
    active: bool = True

_seq = itertools.count(1)

def user_factory(**overrides) -> User:
    n = next(_seq)                                      # sequences keep unique fields unique
    base = User(id=n, email=f"user{n}@example.test")
    return replace(base, **overrides)

admin = user_factory(role="admin")
print(user_factory(), admin, user_factory(active=False).active)
```

## Mocking outbound HTTP at the transport

Inject the `httpx.AsyncClient` with a dependency, then in tests give it a `MockTransport`. The code
under test runs its real request-building and response-handling logic. `respx` does the same with
route matching (`respx.get("https://api.x/rates").mock(return_value=httpx.Response(200, json=...))`).

```python run
from typing import Annotated
import httpx
from fastapi import Depends, FastAPI, HTTPException

app = FastAPI()

async def get_http() -> httpx.AsyncClient:              # prod: returns app.state.http from the lifespan
    raise RuntimeError("no network in tests")

@app.get("/convert")
async def convert(amount: float, to: str, http: Annotated[httpx.AsyncClient, Depends(get_http)]):
    try:
        r = await http.get("/rates", params={"to": to}, timeout=2)
        r.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(502, "rates service unavailable")
    return {"amount": round(amount * r.json()["rate"], 2), "to": to}

calls = []
def fake_rates(request: httpx.Request) -> httpx.Response:
    calls.append(str(request.url))
    if request.url.params["to"] == "XXX":
        return httpx.Response(503)
    return httpx.Response(200, json={"rate": 0.5})

async def main():
    fake = httpx.AsyncClient(transport=httpx.MockTransport(fake_rates), base_url="https://rates.test")
    async def override():
        return fake
    app.dependency_overrides[get_http] = override
    try:
        async with client(app) as c:
            print((await c.get("/convert", params={"amount": 10, "to": "GBP"})).json())
            r = await c.get("/convert", params={"amount": 10, "to": "XXX"}); print(r.status_code, r.json())
    finally:
        app.dependency_overrides.clear()
        await fake.aclose()
    print(calls)

asyncio.run(main())
```

## Exercise: a fake with failure injection

Write `FakeMailer` with `async send(to, subject)` that records `(to, subject)` in `sent`, unless `fail_next`
is True, in which case it raises `ConnectionError` once and resets the flag. Override `get_mailer`, then show
that `POST /invite` returns 202 normally and 503 `"mail unavailable"` when the mailer fails, with nothing
recorded for the failure.

```python exercise id=fakemail
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException

app = FastAPI()

async def get_mailer():
    raise RuntimeError("real SMTP not available in tests")

@app.post("/invite", status_code=202)
async def invite(email: str, mailer: Annotated[object, Depends(get_mailer)]):
    try:
        await mailer.send(email, "You're invited")
    except ConnectionError:
        raise HTTPException(503, "mail unavailable")
    return {"invited": email}

class FakeMailer:
    def __init__(self):
        self.sent = []
        self.fail_next = False
    async def send(self, to, subject):
        pass  # TODO

async def main():
    fake = FakeMailer()
    # TODO: override get_mailer with an async provider returning fake
    async with client(app) as c:
        r = await c.post("/invite", params={"email": "a@x.io"}); print(r.status_code, r.json())
        fake.fail_next = True
        r = await c.post("/invite", params={"email": "b@x.io"}); print(r.status_code, r.json())
        r = await c.post("/invite", params={"email": "c@x.io"}); print(r.status_code, r.json())
    app.dependency_overrides.clear()
    print(fake.sent)

try:
    asyncio.run(main())
except RuntimeError as e:
    print("not overridden:", e)
```

```text expect id=fakemail
202 {'invited': 'a@x.io'}
503 {'detail': 'mail unavailable'}
202 {'invited': 'c@x.io'}
[('a@x.io', "You're invited"), ('c@x.io', "You're invited")]
```

```python solution id=fakemail
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException

app = FastAPI()

async def get_mailer():
    raise RuntimeError("real SMTP not available in tests")

@app.post("/invite", status_code=202)
async def invite(email: str, mailer: Annotated[object, Depends(get_mailer)]):
    try:
        await mailer.send(email, "You're invited")
    except ConnectionError:
        raise HTTPException(503, "mail unavailable")
    return {"invited": email}

class FakeMailer:
    def __init__(self):
        self.sent = []
        self.fail_next = False
    async def send(self, to, subject):
        if self.fail_next:
            self.fail_next = False
            raise ConnectionError("smtp down")
        self.sent.append((to, subject))

async def main():
    fake = FakeMailer()
    async def provide():
        return fake
    app.dependency_overrides[get_mailer] = provide
    async with client(app) as c:
        r = await c.post("/invite", params={"email": "a@x.io"}); print(r.status_code, r.json())
        fake.fail_next = True
        r = await c.post("/invite", params={"email": "b@x.io"}); print(r.status_code, r.json())
        r = await c.post("/invite", params={"email": "c@x.io"}); print(r.status_code, r.json())
    app.dependency_overrides.clear()
    print(fake.sent)

try:
    asyncio.run(main())
except RuntimeError as e:
    print("not overridden:", e)
```

## Interview check

**Q: How do you test an endpoint that calls a third-party API?**
> Inject the HTTP client through a dependency, and in tests override it with an `httpx.AsyncClient(transport=MockTransport(handler))` or use `respx`, asserting on the requests made and simulating errors and timeouts. Never hit real services in unit or API tests. Use a separate contract or sandbox suite for that.

**Q: Fakes or mocks?**
> Prefer fakes: small working implementations (an in-memory repo, a recording mailer) with failure injection. They test behaviour and survive refactors. Mocks with call assertions are fine at true boundaries, but over-mocking internals makes tests mirror the code.

**Q: Why use factories instead of fixtures full of JSON?**
> Each test declares only the fields that matter, and everything else gets valid defaults and unique sequences. Changes to the model are absorbed in one place. polyfactory can derive defaults from Pydantic types automatically.

**Q: How do you make sure overrides do not leak between tests?**
> Set them in fixtures and remove them in teardown (`yield`, then `pop` or `clear`), or build a fresh app per test with an app factory. Leaked overrides cause order-dependent failures.

**Q: How do you test auth-protected endpoints without minting real tokens?**
> Override `get_current_user` with a provider that returns a user built by a factory. Keep one dedicated suite that exercises the real token validation (expired, wrong audience, missing scopes), so the override does not hide auth bugs.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
