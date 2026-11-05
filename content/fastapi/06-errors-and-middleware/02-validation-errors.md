---
title: Validation error formatting
description: The shape of FastAPI's 422 body, RequestValidationError vs ResponseValidationError, reformatting errors for front-ends or as RFC 9457 problem details, and keeping OpenAPI in sync.
minutes: 14
objectives:
  - Read and explain the default 422 error structure
  - Write a RequestValidationError handler producing a front-end-friendly format
  - Distinguish request and response validation failures
---

## Explain it like I'm 10

When incoming data does not match your model, FastAPI replies with a 422 and a list of exactly what was wrong. You can reshape that reply. If your own response does not match its model, that is a different error, and it is your bug.

Think of a teacher marking a form. Each mistake gets a note: "box 3: must be a number". If the teacher's own report card has a mistake, that is the teacher's problem, not the pupil's.

Tiny example: sending {"pages": "lots"} returns a 422 with loc ["body", "pages"] and a message saying a valid integer is required. A custom handler reshapes this into {"errors": {"pages": "must be a number"}} for a front-end. If your endpoint returns a user without a required email, FastAPI raises ResponseValidationError, giving a 500.

**Words to know**
- **422 Unprocessable Content**: the status for invalid input.
- **loc / msg / type**: where the error is, a message, and an error code.
- **RequestValidationError**: raised when request data is invalid.
- **ResponseValidationError**: raised when your response does not match its model.
- **RFC 9457 problem details**: a standard JSON shape for errors.
- **OpenAPI**: the API description, which should show the real error format.

## The default 422

```python run
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()

class Signup(BaseModel):
    email: str
    age: int = Field(ge=18)

@app.post("/signup")
async def signup(s: Signup, ref: int | None = None):
    return s

async def main():
    async with client(app) as c:
        r = await c.post("/signup?ref=abc", json={"age": 12})
        print(r.status_code)
        for e in r.json()["detail"]:
            print(e["loc"], e["type"], "| input:", e.get("input"), "| has msg:", bool(e["msg"]))

asyncio.run(main())
```

Each entry has `type` (stable, machine-readable), `loc` (source plus path), `msg` (English text), `input`
(the offending value) and, depending on the version, `ctx` and a `url` to Pydantic's docs. **Key UIs and
tests on `type` and `loc`**, never on `msg`, which changes between Pydantic versions.

`input` echoes what the client sent. For password fields that means the password appears in the error
body, and possibly in your logs. Strip it in a custom handler for sensitive endpoints.

## A custom format

Common asks: return 400 instead of 422, a flat `{field: [messages]}` map for form libraries, or RFC 9457
`application/problem+json`.

```python run
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

app = FastAPI()

@app.exception_handler(RequestValidationError)
async def problem_details(request: Request, exc: RequestValidationError):
    fields = {}
    for e in exc.errors():
        source, *path = e["loc"]
        key = ".".join(str(p) for p in path) or source
        fields.setdefault(key, []).append(e["type"])
    return JSONResponse(
        status_code=400,
        media_type="application/problem+json",
        content={"type": "https://errors.example.com/validation", "title": "Invalid request",
                 "status": 400, "instance": request.url.path, "errors": fields},
    )

class Address(BaseModel):
    zip: str = Field(pattern=r"^\d{5}$")

class Order(BaseModel):
    qty: int = Field(gt=0)
    address: Address

@app.post("/orders")
async def create(o: Order):
    return o

async def main():
    async with client(app) as c:
        r = await c.post("/orders", json={"qty": 0, "address": {"zip": "12"}})
        print(r.status_code, r.headers["content-type"])
        print(r.json())

asyncio.run(main())
```

If you change the status or shape, also update the OpenAPI document. By default every operation
documents a `422` with `HTTPValidationError`. Add `responses={400: {"model": Problem}}` on the router or
app, or post-process `app.openapi()`, so that generated TypeScript clients match reality.

## Response validation is your bug

If the handler returns something that does not fit its response model, FastAPI raises
`ResponseValidationError` and the client gets a **500**. The client sent nothing wrong.

```python run
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class Out(BaseModel):
    id: int
    name: str

@app.get("/broken")
async def broken() -> Out:
    return {"id": "not-an-int"}        # missing name, bad id

async def main():
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        r = await c.get("/broken")
        print(r.status_code, r.text)

asyncio.run(main())
```

Alert on these errors. They usually mean a schema drifted, for example a DB column became nullable and
the model was not updated.

## Validation errors outside requests

A `pydantic.ValidationError` raised inside your handler, say when parsing a downstream response, is
**not** a `RequestValidationError`. It becomes a 500 unless you handle it. That is correct: the client did
nothing wrong. Map it to 502 if it came from an upstream service.

## Exercise: field-map errors

Write a `RequestValidationError` handler that returns 422 with
`{"errors": {"<dotted path without source>": "<type>"}}`, keeping only the **first** error per field. (Note what Pydantic reports for a list that is too long: the length check fails first, so the bad item inside it is not reported.)
For errors whose path is empty (a missing or invalid body as a whole), use the source name (`body`).

```python exercise id=fieldmap
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

app = FastAPI()

# TODO: handler

class Item(BaseModel):
    name: str = Field(min_length=2)
    tags: list[str] = Field(max_length=2)

@app.post("/items")
async def create(item: Item, page: int = 1):
    return item

async def main():
    async with client(app) as c:
        r = await c.post("/items?page=x", json={"name": "a", "tags": ["a", 1, "c"]})
        print(r.status_code, r.json().get("errors", "TODO"))
        r = await c.post("/items")
        print(r.status_code, r.json().get("errors", "TODO"))

asyncio.run(main())
```

```text expect id=fieldmap
422 {'page': 'int_parsing', 'name': 'string_too_short', 'tags': 'too_long'}
422 {'body': 'missing'}
```

```python solution id=fieldmap
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

app = FastAPI()

@app.exception_handler(RequestValidationError)
async def field_map(request: Request, exc: RequestValidationError):
    out = {}
    for e in exc.errors():
        source, *path = e["loc"]
        key = ".".join(str(p) for p in path) or source
        out.setdefault(key, e["type"])
    return JSONResponse({"errors": out}, status_code=422)

class Item(BaseModel):
    name: str = Field(min_length=2)
    tags: list[str] = Field(max_length=2)

@app.post("/items")
async def create(item: Item, page: int = 1):
    return item

async def main():
    async with client(app) as c:
        r = await c.post("/items?page=x", json={"name": "a", "tags": ["a", 1, "c"]})
        print(r.status_code, r.json().get("errors", "TODO"))
        r = await c.post("/items")
        print(r.status_code, r.json().get("errors", "TODO"))

asyncio.run(main())
```

## Interview check

**Q: What is in a FastAPI 422 response?**
> `{"detail": [...]}`, one entry per error with `type`, `loc` (for example `["body", "address", "zip"]`), `msg`, `input` and sometimes `ctx` and `url`. All errors are collected, not just the first, because Pydantic validates everything it can.

**Q: How do you return 400 instead of 422?**
> Register an exception handler for `fastapi.exceptions.RequestValidationError` and return your own `JSONResponse` with status 400. Then fix the OpenAPI document (add a 400 response model, remove or replace the 422) so that client generators and contract tests stay correct.

**Q: Difference between `RequestValidationError` and `ResponseValidationError`?**
> The first is the client's fault: input failed validation, and the client gets a 422. The second is the server's fault: the return value did not match the response model, which becomes a 500. Alert on it as a bug.

**Q: Why should front-ends key on `type` and not `msg`?**
> `msg` is human-readable English that Pydantic may reword between versions, and it is not localised. `type` (`missing`, `string_too_short`, `greater_than`) is a stable code that front-ends can translate, along with `ctx` values such as `{"ge": 18}`.

**Q: Any security concern with the default error body?**
> It echoes `input`, which may include passwords or tokens that a client sent in the wrong field, and those can end up in logs and APM. Redact `input` in a custom handler for sensitive routes, or drop it globally.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
