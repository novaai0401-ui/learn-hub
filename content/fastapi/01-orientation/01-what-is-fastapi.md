---
title: What FastAPI is
description: FastAPI as Starlette plus Pydantic plus type hints, what it generates for you, and how this track runs code.
minutes: 12
objectives:
  - Explain the three layers FastAPI is built from
  - Describe what FastAPI derives from a function signature
  - Call an app in-process with httpx and ASGITransport
---

## Explain it like I'm 10

FastAPI is a Python tool for building web APIs: programs that other programs talk to over the internet. You write a normal Python function with type labels on its inputs, and FastAPI uses those labels to check incoming data, convert it, and write documentation for you.

Think of a school office form with labelled boxes: "age (a number)", "name (words)". The office clerk checks every form against the labels and politely sends back any form with "banana" in the age box. You only read forms that are already correct.

Tiny example: def get_book(book_id: int). A request for /books/7 gives you the number 7. A request for /books/seven is refused with an error message, and your function never runs. A docs page appears at /docs automatically.

**Words to know**
- **API**: a set of web addresses a program can call to get or send data.
- **Endpoint**: one address plus action, like GET /books/7.
- **Type hint**: a label in Python saying what type a value should be.
- **Pydantic**: the library FastAPI uses to check and convert data.
- **Starlette**: the lower-level web toolkit FastAPI is built on.
- **OpenAPI**: a standard description of an API, which powers the /docs page.

## The one-sentence answer

FastAPI is a thin layer that reads **Python type hints** on your endpoint functions and uses them to drive:

| Concern | Who does it |
|---|---|
| HTTP, routing, middleware, WebSockets, ASGI | **Starlette** (FastAPI subclasses `Starlette`) |
| Parsing, validation, serialization | **Pydantic v2** (Rust core, `pydantic-core`) |
| Wiring parameters, dependency injection, OpenAPI schema | **FastAPI** itself |
| Running the process, sockets, HTTP parsing | an ASGI **server** such as Uvicorn, Hypercorn or Granian |

"Fast" means two things. It is fast to write, because one signature gives you validation, docs and editor
support. It runs fast for I/O-bound work, because it is async on ASGI. CPU-bound throughput is still
Python's: if you hash passwords or resize images inside a request, async does not help.

## What one signature buys you

```python
@app.get("/items/{item_id}")
async def read_item(item_id: int, q: str | None = None) -> Item: ...
```

From that line FastAPI knows:

* `item_id` is a **path** parameter, because its name is in the path. It is coerced to `int`, and `"abc"` gives a 422.
* `q` is an optional **query** parameter, because it is a scalar not in the path, with a default.
* The return annotation `Item` is the **response model**. The output is validated and filtered through it.
* All of it goes into the generated **OpenAPI 3.1** schema at `/openapi.json`, which drives Swagger UI at `/docs` and ReDoc at `/redoc`.

> FastAPI has produced OpenAPI 3.1 since 0.99. Older code generators that only speak 3.0 can trip over this.

## How cells in this track run

Real FastAPI runs in every cell. In the browser it runs on Pyodide with `fastapi==0.115.6`. There is no
server and no network, so we never start Uvicorn in a cell. Instead `httpx.AsyncClient` gets an
`ASGITransport`, which calls the app object directly, in-process. A hidden setup cell in each lesson defines:

```python
def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```

Two rules follow from running in a browser:

1. Browsers give Pyodide **no threads**. FastAPI runs plain `def` endpoints in a thread pool, so the
   runnable cells use `async def` endpoints and dependencies. Real projects use both; module 05 explains when.
2. `TestClient`, which you will use in real pytest suites, starts a thread too, so it appears only in static fences.

```python run
from fastapi import FastAPI

app = FastAPI(title="Shop")

@app.get("/items/{item_id}")
async def read_item(item_id: int, q: str | None = None):
    return {"item_id": item_id, "q": q}

async def main():
    async with client(app) as c:
        r = await c.get("/items/42", params={"q": "red"})
        print(r.status_code, r.json())
        r = await c.get("/items/abc")
        print(r.status_code, r.json()["detail"][0]["type"], r.json()["detail"][0]["loc"])
        schema = (await c.get("/openapi.json")).json()
        print(schema["openapi"][:3], list(schema["paths"]))

asyncio.run(main())
```

The 422 body contains a `url` pointing at Pydantic's docs, and that URL changes between Pydantic
versions. That is why cells print `type` and `loc` instead of whole error bodies.

## FastAPI is a Starlette app

```python run
from fastapi import FastAPI
from starlette.applications import Starlette

app = FastAPI()
print(isinstance(app, Starlette))
print(callable(app))
print([r.path for r in app.routes])   # docs routes are registered for you
```

So everything you know about Starlette applies: `Request`, `Response`, middleware, `app.state`, mounting sub-apps.

## Exercise: your first endpoint

Add `GET /hello/{name}` that returns `{"greeting": "Hello, <name>!"}`. It takes an optional integer
query parameter `times`, default 1, and repeats the greeting that many times, joined by a space.

```python exercise id=hello
from fastapi import FastAPI

app = FastAPI()

# TODO: add GET /hello/{name} with optional ?times=int (default 1)

async def main():
    async with client(app) as c:
        for url in ["/hello/Ada", "/hello/Bo?times=2", "/hello/Cy?times=x"]:
            r = await c.get(url)
            body = r.json()
            detail = body.get("detail")
            print(r.status_code, body.get("greeting") or (detail[0]["type"] if isinstance(detail, list) else detail))

asyncio.run(main())
```

```text expect id=hello
200 Hello, Ada!
200 Hello, Bo! Hello, Bo!
422 int_parsing
```

```python solution id=hello
from fastapi import FastAPI

app = FastAPI()

@app.get("/hello/{name}")
async def hello(name: str, times: int = 1):
    return {"greeting": " ".join([f"Hello, {name}!"] * times)}

async def main():
    async with client(app) as c:
        for url in ["/hello/Ada", "/hello/Bo?times=2", "/hello/Cy?times=x"]:
            r = await c.get(url)
            body = r.json()
            detail = body.get("detail")
            print(r.status_code, body.get("greeting") or (detail[0]["type"] if isinstance(detail, list) else detail))

asyncio.run(main())
```

## Interview check

**Q: What is FastAPI built on?**
> Starlette for the ASGI web layer (routing, middleware, requests, WebSockets) and Pydantic for validation and serialization. FastAPI adds the signature-driven parameter parsing, the dependency injection system and OpenAPI generation. An ASGI server such as Uvicorn runs it.

**Q: Why is it called fast, and where is that claim misleading?**
> It is async on ASGI, so one process can interleave many I/O-bound requests, and Pydantic v2's Rust core makes validation cheap. CPU-bound work is still bound by the GIL and the event loop. Blocking calls inside `async def` will serialise every request.

**Q: How does FastAPI decide whether a parameter is path, query or body?**
> If the name appears in the path, it is a path parameter. Scalars (int, str, bool, enums and so on) not in the path are query parameters. Pydantic models and other complex types are the body. `Path()`, `Query()`, `Body()`, `Header()` and `Cookie()` make it explicit.

**Q: Where does the interactive documentation come from?**
> FastAPI builds an OpenAPI 3.1 document from routes, type hints, response models and metadata, and serves it at `/openapi.json`. Swagger UI at `/docs` and ReDoc at `/redoc` render it. You can disable or move them with `docs_url`, `redoc_url` and `openapi_url`.

**Q: How do you call an app in tests without a server?**
> Use `TestClient` (synchronous, built on httpx) in pytest, or `httpx.AsyncClient(transport=httpx.ASGITransport(app=app))` in async tests. Both call the ASGI app in-process. Note that `ASGITransport` does not run lifespan events, so you enter `app.router.lifespan_context(app)` or use a helper such as asgi-lifespan.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
