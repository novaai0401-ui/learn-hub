---
title: Nested models, discriminated unions and settings
description: Nested and recursive models, smart vs discriminated unions, Literal tags and callable discriminators, generic envelopes, and pydantic-settings for configuration.
minutes: 16
objectives:
  - Model nested and polymorphic payloads with discriminated unions
  - Explain smart-mode union resolution and why discriminators are better
  - Load typed configuration with pydantic-settings
---

## Explain it like I'm 10

Models can contain other models, and even themselves, like a folder inside a folder. A field can accept one of several shapes, called a union. And pydantic-settings reads your app's configuration from environment variables.

Think of a toy box that holds smaller boxes. A union is a box that accepts either a car or a doll; a tag on the toy saying "car" or "doll" tells you which, so you do not have to guess. Settings are like a note on the fridge that tells the app things such as which database to use.

Tiny example: a Pet union of Cat and Dog with a field kind: Literal["cat"] or Literal["dog"]. {"kind": "dog", "barks": true} becomes a Dog instantly because of the tag. An error deep inside a nested list says exactly where, like addresses, 1, zip (the second address is missing its zip).

**Words to know**
- **Nested model**: a model used as a field in another model.
- **Recursive model**: a model that contains itself, like a tree.
- **Union**: a field that can be one of several types.
- **Smart mode**: Pydantic tries each type and picks the best match.
- **Discriminated union**: a tag field tells Pydantic which type to use.
- **Literal**: a type that allows only exact values.
- **Generic model**: a reusable wrapper, like a page of any item type.
- **pydantic-settings**: loads settings from environment variables and files.

## Nested models and error locations

```python run
from pydantic import BaseModel, ValidationError

class Address(BaseModel):
    city: str
    zip: str

class Customer(BaseModel):
    name: str
    addresses: list[Address]

class Category(BaseModel):          # recursive model
    name: str
    children: list["Category"] = []

try:
    Customer(name="Ada", addresses=[{"city": "Oslo", "zip": "0150"}, {"city": "Rome"}])
except ValidationError as e:
    print([(x["loc"], x["type"]) for x in e.errors()])

tree = Category.model_validate({"name": "root", "children": [{"name": "a", "children": [{"name": "a1"}]}]})
print(tree.children[0].children[0].name)
```

`loc` is a path (`addresses`, index 1, `zip`). That is exactly what a front-end form library needs to
put the message on the right input.

## Unions: smart mode vs discriminated

Pydantic v2 validates a plain `A | B` in **smart mode**. It first tries each member in strict mode and
picks an exact match. Otherwise it tries lax mode and prefers the member that validates the most fields.
That is usually right, but errors for a bad payload list **every** member's failures, and it costs a try
per member.

A **discriminated (tagged) union** reads one field (`type`) and goes straight to the matching model:
O(1) dispatch, a clear error, and an OpenAPI `discriminator` that TypeScript generators turn into a
proper tagged union.

```python run
from typing import Annotated, Literal, Union
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

class Card(BaseModel):
    type: Literal["card"]
    number: str
    cvc: str

class Bank(BaseModel):
    type: Literal["bank"]
    iban: str

class Wallet(BaseModel):
    type: Literal["wallet"]
    provider: Literal["apple", "google"]

Payment = Annotated[Union[Card, Bank, Wallet], Field(discriminator="type")]
ta = TypeAdapter(Payment)

print(type(ta.validate_python({"type": "bank", "iban": "NO93"})).__name__)
for bad in [{"type": "bank"}, {"type": "cash"}]:
    try:
        ta.validate_python(bad)
    except ValidationError as e:
        print([(x["loc"], x["type"]) for x in e.errors()])

plain = TypeAdapter(Union[Card, Bank, Wallet])
try:
    plain.validate_python({"type": "bank"})
except ValidationError as e:
    # one error per member (Card: missing number, cvc and a tag mismatch...), noisy for clients
    print("plain union reports errors for every member:", e.error_count() > 3)
```

The location includes the tag (`'bank'`), so you know which variant failed. When the tag is not a simple
field (for example legacy payloads), use a **callable discriminator**:
`Discriminator(lambda v: ...)` together with `Tag("name")` on each member.

## In a FastAPI endpoint

```python run
from typing import Annotated, Literal, Union
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()

class Email(BaseModel):
    kind: Literal["email"]
    to: str

class Sms(BaseModel):
    kind: Literal["sms"]
    phone: str

Notification = Annotated[Union[Email, Sms], Field(discriminator="kind")]

@app.post("/notify")
async def notify(n: Notification):
    return {"channel": n.kind, "target": getattr(n, "to", None) or n.phone}

async def main():
    async with client(app) as c:
        print((await c.post("/notify", json={"kind": "sms", "phone": "+47"})).json())
        r = await c.post("/notify", json={"kind": "fax"})
        print(r.status_code, r.json()["detail"][0]["type"])
        schema = (await c.get("/openapi.json")).json()
        body = schema["paths"]["/notify"]["post"]["requestBody"]["content"]["application/json"]["schema"]
        print("oneOf" in body, body["discriminator"]["propertyName"])

asyncio.run(main())
```

## Generic envelopes

```python run
from typing import Generic, TypeVar
from pydantic import BaseModel

T = TypeVar("T")

class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    next_cursor: str | None = None

class User(BaseModel):
    id: int

p = Page[User].model_validate({"items": [{"id": 1}, {"id": "2"}], "total": 2})
print(p.items[1].id, Page[User].__name__)
```

`response_model=Page[User]` documents a concrete `Page[User]` schema in OpenAPI.

## Settings with pydantic-settings (static)

`BaseSettings` moved to the separate **pydantic-settings** package in v2. It reads, in priority
order: init arguments, environment variables, `.env` files, then the secrets directory, and validates
everything with the same rules as a model.

```python
# settings.py
from functools import lru_cache
from pydantic import Field, PostgresDsn, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="APP_",
                                      env_nested_delimiter="__", extra="ignore")
    env: str = "dev"
    database_url: PostgresDsn
    jwt_secret: SecretStr                         # repr shows '**********'
    cors_origins: list[str] = []                  # APP_CORS_ORIGINS='["https://a.io"]' (JSON)
    pool_size: int = Field(10, ge=1)

@lru_cache
def get_settings() -> Settings:                   # one instance; overridable in tests
    return Settings()
```

```bash
APP_DATABASE_URL=postgresql+asyncpg://app:pw@db:5432/app \
APP_JWT_SECRET=change-me uvicorn app.main:app
```

On Kubernetes, map ConfigMaps to env vars and mount Secrets as files (`secrets_dir="/run/secrets"`).
The app **fails fast at startup** if a required setting is missing, which is exactly what you want in a
crash-looping pod rather than a 500 on the first request. `SecretStr` keeps secrets out of logs and
tracebacks, and you call `.get_secret_value()` explicitly.

The idea behind it is runnable with plain Pydantic:

```python run
from pydantic import BaseModel, SecretStr, ValidationError

class Settings(BaseModel):
    env: str = "dev"
    jwt_secret: SecretStr
    pool_size: int = 10

def load(environ: dict, prefix="APP_") -> Settings:
    data = {k[len(prefix):].lower(): v for k, v in environ.items() if k.startswith(prefix)}
    return Settings(**data)

s = load({"APP_JWT_SECRET": "s3cr3t", "APP_POOL_SIZE": "20", "HOME": "/root"})
print(s.pool_size, s.jwt_secret, s.jwt_secret.get_secret_value())
try:
    load({"APP_POOL_SIZE": "x"})
except ValidationError as e:
    print(sorted((x["loc"][0], x["type"]) for x in e.errors()))
```

## Exercise: a shapes API

Model `Circle(kind="circle", r: float > 0)` and `Rect(kind="rect", w: float > 0, h: float > 0)` as a
discriminated union on `kind`. Write `area(payload: dict)`, which validates through a `TypeAdapter` and
returns the area rounded to 2 decimals. On a `ValidationError`, return the `(loc, type)` pairs.

```python exercise id=shapes
import math
from typing import Annotated, Literal, Union
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

# TODO: Circle, Rect, Shape, adapter

def area(payload: dict):
    return None

print(area({"kind": "circle", "r": 1}))
print(area({"kind": "rect", "w": 2, "h": "3.5"}))
print(area({"kind": "rect", "w": 2}))
print(area({"kind": "hexagon"}))
```

```text expect id=shapes
3.14
7.0
[(('rect', 'h'), 'missing')]
[((), 'union_tag_invalid')]
```

```python solution id=shapes
import math
from typing import Annotated, Literal, Union
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

class Circle(BaseModel):
    kind: Literal["circle"]
    r: float = Field(gt=0)

class Rect(BaseModel):
    kind: Literal["rect"]
    w: float = Field(gt=0)
    h: float = Field(gt=0)

Shape = Annotated[Union[Circle, Rect], Field(discriminator="kind")]
adapter = TypeAdapter(Shape)

def area(payload: dict):
    try:
        s = adapter.validate_python(payload)
    except ValidationError as e:
        return [(x["loc"], x["type"]) for x in e.errors()]
    return round(math.pi * s.r ** 2 if isinstance(s, Circle) else s.w * s.h, 2)

print(area({"kind": "circle", "r": 1}))
print(area({"kind": "rect", "w": 2, "h": "3.5"}))
print(area({"kind": "rect", "w": 2}))
print(area({"kind": "hexagon"}))
```

## Interview check

**Q: Why use a discriminated union instead of a plain `Union`?**
> Dispatch is direct on the tag instead of trying every member, so it is faster and deterministic. Errors refer to only the selected variant, and the OpenAPI schema gets a `discriminator`, so client generators produce proper tagged unions. Plain unions in smart mode can pick an unexpected member when shapes overlap.

**Q: How does smart-mode union resolution work in v2?**
> It tries members for an exact (strict) match first. If none matches, it tries lax validation and picks the best match (the one with the most fields set), with ties going to the leftmost member. `union_mode="left_to_right"` gives v1-like first-success behaviour.

**Q: How do you load configuration in a FastAPI service?**
> A `pydantic-settings` `BaseSettings` subclass reading env vars, `.env` and secret files with a prefix. Instantiate it once (`lru_cache` on a `get_settings` function), inject it with `Depends(get_settings)`, and override that in tests. Required settings fail at startup.

**Q: How do you keep secrets out of logs?**
> Type them as `SecretStr` or `SecretBytes`, which print as asterisks in repr and in `model_dump` (unless you serialize them explicitly). Code must call `.get_secret_value()`. Also never log settings objects wholesale, and never return them from a debug endpoint.

**Q: What does the `loc` of a nested error look like, and why does it matter?**
> A tuple path such as `("addresses", 1, "zip")`, which in FastAPI is prefixed with the source (`body`). Front-ends map it to form fields, so keep field names stable, and in a custom error format keep `loc` as a path rather than flattening it into a message.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
