---
title: API versioning and settings
description: URL, header and media-type versioning, sharing services across versions, deprecation and Sunset headers, and injecting settings with lru_cache and overrides per environment.
minutes: 14
objectives:
  - Implement URL-path versioning that shares business logic
  - Announce deprecations with standard headers
  - Inject settings as a dependency and override them in tests
---

## Explain it like I'm 10

APIs change, but old clients must keep working, so you version your API. This lesson also shows how to load settings once and inject them, so each environment can use different values.

Think of a school timetable. When it changes, you print "Timetable v2" but keep v1 on the wall until everyone has the new one, with a note saying "v1 comes down on Friday". Settings are like a sheet that tells each school which bell times to use.

Tiny example: /v1/orders/1 and /v2/orders/1 share the same service but return different shapes: v1 gives a price as a decimal number, v2 gives a total with amount_cents and currency. v1 responses carry a Deprecation header and a Sunset date. get_settings is wrapped in lru_cache so it reads the environment once. In tests, an override returns settings with a test database.

**Words to know**
- **API versioning**: keeping several versions of an API.
- **URL versioning**: the version in the path, like /v1.
- **Header / media-type versioning**: the version in a header or the Accept type.
- **Deprecation**: marking something as going away.
- **Sunset header**: the date an API version stops.
- **Settings**: configuration values like database URLs.
- **lru_cache**: remembers a function's result so it runs once.
- **Override**: replacing a dependency, for example in tests.

## Strategies

| Strategy | Example | Pros | Cons |
|---|---|---|---|
| URL path | `/api/v1/orders` | explicit, cache- and gateway-friendly, easy routing in ingress | URLs change; tempts teams to copy whole codebases |
| Header | `X-API-Version: 2` | stable URLs | invisible in logs and links; needs `Vary` for caches |
| Media type | `Accept: application/vnd.acme.v2+json` | REST-purist | awkward for clients and tooling |
| No versions (evolve compatibly) | additive changes only | simplest | needs discipline and contract tests |

The senior answer: **avoid breaking changes**. Additive fields, new endpoints, and tolerant readers
(`extra="ignore"` on clients) go a long way. When you must break, use path versioning at the router level,
where **v1 and v2 share services** and differ only in schemas and adapters, and give v1 a published sunset date.

```python run
from fastapi import APIRouter, FastAPI, Response
from pydantic import BaseModel

# shared domain/service layer
ORDERS = {1: {"id": 1, "amount_cents": 1999, "currency": "EUR"}}
def get_order(oid: int) -> dict:
    return ORDERS[oid]

class OrderV1(BaseModel):            # v1 exposed a float price (a regret)
    id: int
    price: float

class Money(BaseModel):
    amount_cents: int
    currency: str

class OrderV2(BaseModel):
    id: int
    total: Money

v1 = APIRouter(prefix="/v1", tags=["v1"], deprecated=True)
v2 = APIRouter(prefix="/v2", tags=["v2"])

@v1.get("/orders/{oid}", response_model=OrderV1)
async def order_v1(oid: int, response: Response):
    response.headers["Deprecation"] = "true"
    response.headers["Sunset"] = "Wed, 30 Jun 2027 23:59:59 GMT"     # RFC 8594
    response.headers["Link"] = '</v2/orders/%d>; rel="successor-version"' % oid
    o = get_order(oid)
    return {"id": o["id"], "price": o["amount_cents"] / 100}

@v2.get("/orders/{oid}", response_model=OrderV2)
async def order_v2(oid: int):
    o = get_order(oid)
    return {"id": o["id"], "total": {"amount_cents": o["amount_cents"], "currency": o["currency"]}}

app = FastAPI()
app.include_router(v1)
app.include_router(v2)

async def main():
    async with client(app) as c:
        r = await c.get("/v1/orders/1"); print(r.json(), r.headers["deprecation"], r.headers["sunset"][:16])
        print((await c.get("/v2/orders/1")).json())
        spec = (await c.get("/openapi.json")).json()
        print(spec["paths"]["/v1/orders/{oid}"]["get"].get("deprecated"), spec["paths"]["/v2/orders/{oid}"]["get"].get("deprecated"))

asyncio.run(main())
```

`deprecated=True` marks the operations as deprecated in OpenAPI (Swagger strikes them through), and
the headers tell clients at runtime. Track the remaining v1 traffic per client in metrics before
removing it.

## Settings as a dependency

```python
# config.py
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="APP_", env_file=".env")
    env: Literal["dev", "staging", "prod"] = "dev"
    feature_new_checkout: bool = False

@lru_cache
def get_settings() -> Settings:
    return Settings()

SettingsDep = Annotated[Settings, Depends(get_settings)]

# tests
app.dependency_overrides[get_settings] = lambda: Settings(env="dev", feature_new_checkout=True)
```

`lru_cache` makes it a process singleton (parsed once). Remember `get_settings.cache_clear()` if a test
changes the environment. Code that runs at import time (engine creation, for example) cannot be
overridden through DI, which is one more reason for the app factory and lifespan.

```python run
from functools import lru_cache
from typing import Annotated, Literal
from fastapi import Depends, FastAPI
from pydantic import BaseModel

class Settings(BaseModel):
    env: Literal["dev", "staging", "prod"] = "prod"
    feature_new_checkout: bool = False

loads = []

@lru_cache
def load_settings() -> Settings:
    loads.append(1)
    return Settings()

async def get_settings() -> Settings:          # async wrapper: no thread hop
    return load_settings()

app = FastAPI()

@app.get("/checkout")
async def checkout(s: Annotated[Settings, Depends(get_settings)]):
    return {"flow": "new" if s.feature_new_checkout else "classic", "env": s.env}

async def main():
    async with client(app) as c:
        await c.get("/checkout")
        print((await c.get("/checkout")).json(), "settings parsed", len(loads), "time(s)")
        async def test_settings():
            return Settings(env="dev", feature_new_checkout=True)
        app.dependency_overrides[get_settings] = test_settings
        print((await c.get("/checkout")).json())
        app.dependency_overrides.clear()

asyncio.run(main())
```

## Exercise: header versioning dependency

Implement `api_version`, a dependency reading header `X-API-Version`. It defaults to `"2"`, and returns
400 `"unsupported version"` unless the value is `"1"` or `"2"`. When the value is `"1"`, it adds the response
header `Deprecation: true`. `GET /me` returns `{"name": "Ada"}` for v2 and `{"username": "Ada"}` for v1.

```python exercise id=hdrver
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException, Response

app = FastAPI()

async def api_version(response: Response, x_api_version: Annotated[str, Header()] = "2") -> str:
    # TODO
    return x_api_version

@app.get("/me")
async def me(v: Annotated[str, Depends(api_version)]):
    return {"name": "Ada"} if v == "2" else {"username": "Ada"}

async def main():
    async with client(app) as c:
        for h in [{}, {"X-API-Version": "1"}, {"X-API-Version": "9"}]:
            r = await c.get("/me", headers=h)
            print(r.status_code, r.json(), r.headers.get("deprecation"))

asyncio.run(main())
```

```text expect id=hdrver
200 {'name': 'Ada'} None
200 {'username': 'Ada'} true
400 {'detail': 'unsupported version'} None
```

```python solution id=hdrver
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException, Response

app = FastAPI()

async def api_version(response: Response, x_api_version: Annotated[str, Header()] = "2") -> str:
    if x_api_version not in {"1", "2"}:
        raise HTTPException(400, "unsupported version")
    if x_api_version == "1":
        response.headers["Deprecation"] = "true"
    return x_api_version

@app.get("/me")
async def me(v: Annotated[str, Depends(api_version)]):
    return {"name": "Ada"} if v == "2" else {"username": "Ada"}

async def main():
    async with client(app) as c:
        for h in [{}, {"X-API-Version": "1"}, {"X-API-Version": "9"}]:
            r = await c.get("/me", headers=h)
            print(r.status_code, r.json(), r.headers.get("deprecation"))

asyncio.run(main())
```

## Interview check

**Q: How do you version a FastAPI API?**
> Prefer compatible evolution (additive changes). When a breaking change is unavoidable, use path-based routers (`/v1`, `/v2`) that share the service layer and differ in schemas and adapters, with deprecation and Sunset headers, `deprecated=True` in OpenAPI, per-client usage metrics, and a removal date.

**Q: What counts as a breaking change?**
> Removing or renaming fields, changing types or formats (float to string money), making optional input required, changing enum values, changing error formats or status codes, or tightening validation. Adding optional input fields or new response fields is compatible only if clients tolerate unknown fields.

**Q: How do you inject settings and override them in tests?**
> A `get_settings()` provider wrapped in `lru_cache` returning a `BaseSettings` instance, injected with `Depends`. Tests set `app.dependency_overrides[get_settings]` or call `get_settings.cache_clear()` after patching the environment. Avoid reading settings at import time in modules that tests need to reconfigure.

**Q: How would you detect accidental breaking changes in CI?**
> Export `app.openapi()` in CI and diff it against the main branch with an OpenAPI diff tool (oasdiff, openapi-diff), failing on breaking changes. Run consumer contract tests (Pact), and regenerate the TypeScript client in the front-end pipeline so type errors surface.

**Q: Header versioning and caching: any gotcha?**
> Shared caches key on the URL, so you must send `Vary: X-API-Version` or a CDN may serve the v2 body to v1 clients. The version is also invisible in access logs unless you log the header, which is part of why path versioning is more common.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
