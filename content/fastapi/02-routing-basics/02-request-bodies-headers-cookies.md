---
title: Request bodies, headers and cookies
description: Pydantic bodies, multiple bodies and Body(embed=True), mixing body with path and query, and reading headers and cookies.
minutes: 12
objectives:
  - Accept and validate JSON bodies with Pydantic models
  - Combine body, path and query parameters, and embed single bodies
  - Read headers and cookies with Header and Cookie
---

## Explain it like I'm 10

When a client sends data, like a new book, it travels in the request body, usually as JSON. FastAPI reads it into a Pydantic model and checks it. Headers and cookies carry extra information too.

Think of posting a parcel. The address is the path, the contents of the box are the body, labels on the outside are headers, and a loyalty card you show every time is a cookie.

Tiny example: POST /books with {"title": "Holes", "pages": 240} becomes a Book object. If "pages" is "lots", FastAPI replies with a 422 error. With Body(embed=True), the client must send {"book": {...}} instead. A header like X-Request-Id: abc becomes a function argument.

**Words to know**
- **Request body**: the data sent inside a request.
- **JSON**: a text format for data with keys and values.
- **Pydantic model**: a class describing the expected shape of data.
- **embed**: wrap a single body under a named key.
- **Header**: a named piece of information sent with a request.
- **Cookie**: a small value the browser stores and sends back each time.
- **Form data**: data sent by HTML forms, needing an extra package.

## A model parameter is the body

```python run
from typing import Annotated
from fastapi import FastAPI, Body, Header, Cookie
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str
    price: float
    tags: list[str] = []

@app.put("/shops/{shop_id}/items/{item_id}")
async def update(shop_id: int, item_id: int, item: Item, notify: bool = False):
    return {"shop": shop_id, "item": item_id, "notify": notify, "body": item.model_dump()}

async def main():
    async with client(app) as c:
        r = await c.put("/shops/1/items/9?notify=true", json={"name": "Lamp", "price": "19.5"})
        print(r.status_code, r.json())
        r = await c.put("/shops/1/items/9", content=b"{not json", headers={"content-type": "application/json"})
        print(r.status_code, r.json()["detail"][0]["type"])

asyncio.run(main())
```

How FastAPI tells them apart: the path names `shop_id` and `item_id`, `notify` is a scalar so it is a
query parameter, and `Item` is a model so it is the body.

## Several bodies, and `embed`

With **two** model parameters, FastAPI expects a JSON object keyed by parameter name. With a single
model, the body is the model itself, unless you set `Body(embed=True)`.

```python run
from typing import Annotated
from fastapi import FastAPI, Body
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str

class User(BaseModel):
    username: str

@app.post("/orders")
async def order(item: Item, user: User, priority: Annotated[int, Body(ge=1, le=5)]):
    return {"item": item.name, "user": user.username, "priority": priority}

@app.post("/wrapped")
async def wrapped(item: Annotated[Item, Body(embed=True)]):
    return {"got": item.name}

async def main():
    async with client(app) as c:
        r = await c.post("/orders", json={"item": {"name": "Lamp"}, "user": {"username": "ada"}, "priority": 2})
        print(r.status_code, r.json())
        print((await c.post("/wrapped", json={"item": {"name": "Desk"}})).json())
        r = await c.post("/wrapped", json={"name": "Desk"})
        print(r.status_code, r.json()["detail"][0]["loc"])

asyncio.run(main())
```

`Body()` on a scalar (`priority`) is how you put a plain value in the body instead of the query.

## Headers and cookies

`Header()` converts underscores to hyphens (`user_agent` reads `User-Agent`), and header names are
case-insensitive. Cookies are read with `Cookie()`.

```python run
from typing import Annotated
from fastapi import FastAPI, Header, Cookie

app = FastAPI()

@app.get("/whoami")
async def whoami(
    x_request_id: Annotated[str | None, Header()] = None,
    accept_language: Annotated[str, Header()] = "en",
    session: Annotated[str | None, Cookie()] = None,
    x_tag: Annotated[list[str], Header()] = [],
):
    return {"rid": x_request_id, "lang": accept_language, "session": session, "tags": x_tag}

async def main():
    async with client(app) as c:
        r = await c.get("/whoami", headers=[("X-Request-ID", "r-1"), ("Accept-Language", "de"),
                                             ("X-Tag", "a"), ("X-Tag", "b"), ("Cookie", "session=abc")])
        print(r.json())

asyncio.run(main())
```

## Form data and files (static)

`Form()` and `File()`/`UploadFile` need the `python-multipart` package. A model parameter is JSON
only. You cannot mix a JSON body and form fields in one request, because the content type is either
`application/json` or `multipart/form-data`.

```python
from fastapi import Form, UploadFile, File

@app.post("/login")
async def login(username: Annotated[str, Form()], password: Annotated[str, Form()]): ...

@app.post("/avatar")
async def avatar(file: UploadFile):          # streamed to a SpooledTemporaryFile
    data = await file.read()
```

Uploads are covered properly in module 10.

## Exercise: transfer with idempotency key

Build `POST /accounts/{account_id}/transfers`.
* The body is a `Transfer` with `to: str` and `amount: float` (greater than 0, via `Field(gt=0)`).
* `Idempotency-Key` is a **required** header.
* Return `{"from": account_id, "to", "amount", "key"}`.

```python exercise id=transfer
from typing import Annotated
from fastapi import FastAPI, Header
from pydantic import BaseModel, Field

app = FastAPI()

# TODO: model Transfer and the endpoint

async def main():
    async with client(app) as c:
        r = await c.post("/accounts/A1/transfers", json={"to": "B2", "amount": 10}, headers={"Idempotency-Key": "k-1"})
        print(r.status_code, r.json())
        r = await c.post("/accounts/A1/transfers", json={"to": "B2", "amount": 0}, headers={"Idempotency-Key": "k-2"})
        print(r.status_code, [(e["type"], e["loc"]) for e in r.json()["detail"]] if r.status_code == 422 else r.json())
        r = await c.post("/accounts/A1/transfers", json={"to": "B2", "amount": 5})
        print(r.status_code, [(e["type"], e["loc"]) for e in r.json()["detail"]] if r.status_code == 422 else r.json())

asyncio.run(main())
```

```text expect id=transfer
200 {'from': 'A1', 'to': 'B2', 'amount': 10.0, 'key': 'k-1'}
422 [('greater_than', ['body', 'amount'])]
422 [('missing', ['header', 'idempotency-key'])]
```

```python solution id=transfer
from typing import Annotated
from fastapi import FastAPI, Header
from pydantic import BaseModel, Field

app = FastAPI()

class Transfer(BaseModel):
    to: str
    amount: float = Field(gt=0)

@app.post("/accounts/{account_id}/transfers")
async def transfer(account_id: str, t: Transfer, idempotency_key: Annotated[str, Header()]):
    return {"from": account_id, "to": t.to, "amount": t.amount, "key": idempotency_key}

async def main():
    async with client(app) as c:
        r = await c.post("/accounts/A1/transfers", json={"to": "B2", "amount": 10}, headers={"Idempotency-Key": "k-1"})
        print(r.status_code, r.json())
        r = await c.post("/accounts/A1/transfers", json={"to": "B2", "amount": 0}, headers={"Idempotency-Key": "k-2"})
        print(r.status_code, [(e["type"], e["loc"]) for e in r.json()["detail"]] if r.status_code == 422 else r.json())
        r = await c.post("/accounts/A1/transfers", json={"to": "B2", "amount": 5})
        print(r.status_code, [(e["type"], e["loc"]) for e in r.json()["detail"]] if r.status_code == 422 else r.json())

asyncio.run(main())
```

## Interview check

**Q: How does FastAPI decide that a parameter comes from the body?**
> Pydantic models, dataclasses and other complex types (and anything wrapped in `Body()`) are read from the body. Scalars default to query unless they are in the path. With more than one body parameter, the JSON is an object keyed by parameter name.

**Q: What does `Body(embed=True)` do?**
> It makes a single body model expect `{"item": {...}}` instead of the bare object. This is useful for consistent envelopes or when you expect more fields to be added next to it later.

**Q: Why does a GET with a JSON body work in FastAPI but is a bad idea?**
> FastAPI will parse it, but HTTP semantics give a GET body no meaning. Proxies, caches and some clients drop it, and the generated OpenAPI is awkward. Use query parameters, or a POST to a `/search` resource for complex filters.

**Q: How is `x_request_id` mapped to a header?**
> `Header()` converts underscores to hyphens and matching is case-insensitive, so it reads `X-Request-ID`. Pass `convert_underscores=False` to disable this, which is rarely wanted because proxies often drop headers containing underscores.

**Q: Can you accept JSON and a file in the same request?**
> Not as a JSON body. A multipart request carries form fields and files, so send the JSON as a form field string and parse it with a model (`Model.model_validate_json(field)`), or use separate requests (upload first, then reference the file).

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
