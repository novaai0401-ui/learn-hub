---
title: Path and query parameters
description: Typed path and query parameters, Path/Query constraints with Annotated, enums, lists, query parameter models and route ordering.
minutes: 14
objectives:
  - Declare typed, constrained path and query parameters with Annotated
  - Use enums and list query parameters
  - Avoid the route-ordering trap
---

## Explain it like I'm 10

A web address can carry information in two places: inside the path, like /books/7, and after a question mark, like ?page=2. FastAPI reads both, converts them to the right types, and can check rules like "must be at least 1".

Think of a letter's address. The house number is part of the path. A sticky note saying "leave by the back door" is like a query parameter: extra, often optional.

Tiny example: GET /books/7?limit=5 gives book_id 7 and limit 5, both as numbers. If limit must be at most 100 and someone sends 500, FastAPI replies with an error. Order matters: if /books/{id} is listed before /books/latest, the word "latest" is tried as an id and fails, so put fixed paths first.

**Words to know**
- **Path parameter**: a value inside the URL path, like {book_id}.
- **Query parameter**: a value after ?, like limit=5.
- **Annotated**: a Python way to attach extra rules to a type.
- **Path / Query**: FastAPI helpers to add constraints, like ge=1.
- **Enum**: a fixed list of allowed values.
- **Route order**: FastAPI tries routes in the order they were added.
- **Query parameter model**: a Pydantic model grouping many query parameters.

## Types drive parsing

Path and query values arrive as strings. FastAPI uses Pydantic to coerce them to the annotated type,
and a failure becomes a 422 with a precise `loc`.

| Annotation | `?x=` value | Result |
|---|---|---|
| `int` | `"5"` | `5` |
| `int` | `"5.5"` | 422 `int_parsing` |
| `bool` | `"true"`, `"1"`, `"yes"`, `"on"` | `True` |
| `float` | `"1e3"` | `1000.0` |
| `list[int]` | `?x=1&x=2` | `[1, 2]` (must be wrapped in `Query()`) |
| `str \| None = None` | missing | `None` |

## Constraints with `Annotated`

The modern style (FastAPI 0.95+) puts metadata in `Annotated`. The function default stays the real
default, so the function remains callable as plain Python.

```python run
from typing import Annotated
from enum import Enum
from fastapi import FastAPI, Path, Query

app = FastAPI()

class Sort(str, Enum):
    newest = "newest"
    price = "price"

@app.get("/shops/{shop_id}/items")
async def list_items(
    shop_id: Annotated[int, Path(ge=1, description="Shop id")],
    q: Annotated[str | None, Query(min_length=2, max_length=50)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    sort: Sort = Sort.newest,
    tag: Annotated[list[str], Query()] = [],
):
    return {"shop": shop_id, "q": q, "limit": limit, "sort": sort, "tag": tag}

async def main():
    async with client(app) as c:
        for url in ["/shops/7/items?q=lamp&tag=a&tag=b&sort=price",
                    "/shops/0/items", "/shops/7/items?limit=500", "/shops/7/items?sort=random"]:
            r = await c.get(url)
            body = r.json()
            print(r.status_code, body if r.status_code == 200 else [(e["type"], e["loc"]) for e in body["detail"]])

asyncio.run(main())
```

Note that a mutable default such as `= []` is safe here. FastAPI and Pydantic copy defaults per request,
unlike a plain Python function default.

## Route order: first match wins

Starlette matches routes in **registration order**. A static path declared after a parameterised one
is unreachable when the types are compatible.

```python run
from fastapi import FastAPI

bad = FastAPI()

@bad.get("/users/{user_id}")
async def get_user(user_id: str):
    return {"user": user_id}

@bad.get("/users/me")          # never reached: /users/{user_id} matches first
async def me():
    return {"user": "current"}

good = FastAPI()

@good.get("/users/me")
async def me2():
    return {"user": "current"}

@good.get("/users/{user_id}")
async def get_user2(user_id: str):
    return {"user": user_id}

async def main():
    for name, app in [("bad", bad), ("good", good)]:
        async with client(app) as c:
            print(name, (await c.get("/users/me")).json())

asyncio.run(main())
```

If `user_id` were `int`, `/users/me` would still match the path pattern, because matching happens on
the string, and then fail validation with a 422. You can constrain the pattern with a path convertor such
as `{user_id:int}`, or simply declare static routes first.

## Query parameter models (0.115+)

Since FastAPI 0.115.0 you can group query parameters into a Pydantic model:
`filters: Annotated[ItemFilters, Query()]`. With `model_config = {"extra": "forbid"}`, unknown query
parameters are rejected. The same works for `Header()` and `Cookie()` models.

```python run
from typing import Annotated, Literal
from fastapi import FastAPI, Query
from pydantic import BaseModel, Field

app = FastAPI()

class Filters(BaseModel):
    model_config = {"extra": "forbid"}
    limit: int = Field(10, ge=1, le=100)
    order: Literal["asc", "desc"] = "asc"

@app.get("/items")
async def items(f: Annotated[Filters, Query()]):
    return f

async def main():
    async with client(app) as c:
        print((await c.get("/items?limit=5&order=desc")).json())
        r = await c.get("/items?limt=5")
        print(r.status_code, r.json()["detail"][0]["type"], r.json()["detail"][0]["loc"])

asyncio.run(main())
```

## Exercise: a search endpoint

Build `GET /search` with:
* `q`: required, 3 to 20 characters
* `page`: int, at least 1, default 1
* `size`: int, from 1 to 50, default 10

Return `{"q", "offset", "size"}`, where `offset = (page - 1) * size`.

```python exercise id=search
from typing import Annotated
from fastapi import FastAPI, Query

app = FastAPI()

@app.get("/search")
async def search(q: str, page: int = 1, size: int = 10):
    # TODO: add the constraints and compute offset
    return {"q": q}

async def main():
    async with client(app) as c:
        for url in ["/search?q=lamp&page=3&size=20", "/search?q=ab", "/search?q=lamp&size=51", "/search"]:
            r = await c.get(url)
            b = r.json()
            print(r.status_code, b if r.status_code == 200 else (b["detail"][0]["type"], b["detail"][0]["loc"]))

asyncio.run(main())
```

```text expect id=search
200 {'q': 'lamp', 'offset': 40, 'size': 20}
422 ('string_too_short', ['query', 'q'])
422 ('less_than_equal', ['query', 'size'])
422 ('missing', ['query', 'q'])
```

```python solution id=search
from typing import Annotated
from fastapi import FastAPI, Query

app = FastAPI()

@app.get("/search")
async def search(
    q: Annotated[str, Query(min_length=3, max_length=20)],
    page: Annotated[int, Query(ge=1)] = 1,
    size: Annotated[int, Query(ge=1, le=50)] = 10,
):
    return {"q": q, "offset": (page - 1) * size, "size": size}

async def main():
    async with client(app) as c:
        for url in ["/search?q=lamp&page=3&size=20", "/search?q=ab", "/search?q=lamp&size=51", "/search"]:
            r = await c.get(url)
            b = r.json()
            print(r.status_code, b if r.status_code == 200 else (b["detail"][0]["type"], b["detail"][0]["loc"]))

asyncio.run(main())
```

## Interview check

**Q: Why prefer `Annotated[int, Query(ge=1)] = 1` over `limit: int = Query(1, ge=1)`?**
> With `Annotated` the default is a real Python default, so the function works when called directly (for example in unit tests or reused as a dependency). The metadata can be shared as a type alias, and it is the style the docs have recommended since 0.95. With the old style, calling the function directly passes a `Query` object as the value.

**Q: `/users/me` returns "user not found" and the logs show `get_user(user_id="me")`. Why?**
> Route order. `/users/{user_id}` was registered first and Starlette takes the first match. Register static routes before parameterised ones, or constrain the parameter with a convertor.

**Q: How do you accept `?tag=a&tag=b`?**
> Annotate with `Annotated[list[str], Query()]`. Without `Query()`, a list-typed parameter is interpreted as a request body.

**Q: How do you reject unknown query parameters?**
> Use a query parameter model (FastAPI 0.115+) with `model_config = {"extra": "forbid"}`. Before that you had to inspect `request.query_params` yourself.

**Q: Is a path parameter ever optional?**
> No. Path parameters are always required because they are part of the URL. For an optional segment you declare two routes, for example `/files` and `/files/{name}`, or use a `{path:path}` convertor for slashes.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
