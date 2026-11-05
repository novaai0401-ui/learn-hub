---
title: HTTPException and exception handlers
description: Raising HTTPException with headers, FastAPI vs Starlette HTTPException, mapping domain errors to HTTP in handlers, catch-all 500 handlers and what reaches the client.
minutes: 14
objectives:
  - Raise HTTP errors with details and headers
  - Map domain exceptions to responses in one place
  - Handle unexpected errors without leaking internals
---

## Explain it like I'm 10

When something goes wrong, you want to send the client a clear error with the right status code. HTTPException does that. Exception handlers let you turn your own error types into HTTP replies in one place.

Think of a shop with a customer service desk. Instead of every shelf stacker explaining refunds differently, all problems go to the desk, which has a rule for each one: "out of stock" means "sorry, try next week".

Tiny example: raise HTTPException(404, "Item not found"). Your bank code raises InsufficientFunds or NotFound, which are domain errors, and one handler for their parent class DomainError turns each into the right status code (422 or 404) with the same error shape. An unexpected crash becomes a plain 500 with no internal details, while the full error is logged privately.

**Words to know**
- **HTTPException**: an error that FastAPI turns into an HTTP response.
- **Status code**: a number describing the result, like 404 or 500.
- **Exception handler**: a function that converts an error type into a response.
- **Domain error**: an error from your business rules, not from HTTP.
- **Starlette HTTPException**: the lower-level version FastAPI's builds on; handlers should register for it to catch both.
- **500**: an unexpected server error.

## `HTTPException`

```python run
from fastapi import FastAPI, HTTPException

app = FastAPI()

@app.get("/items/{i}")
async def item(i: int):
    if i == 0:
        raise HTTPException(status_code=404, detail="Item not found")
    if i == 1:
        raise HTTPException(401, detail="Not authenticated", headers={"WWW-Authenticate": "Bearer"})
    if i == 2:
        raise HTTPException(409, detail={"code": "VERSION_CONFLICT", "current": 7})   # any JSON-able detail
    return {"i": i}

async def main():
    async with client(app) as c:
        for i in range(4):
            r = await c.get(f"/items/{i}")
            print(r.status_code, r.json(), r.headers.get("www-authenticate"))
        r = await c.get("/missing")
        print(r.status_code, r.json())

asyncio.run(main())
```

* `fastapi.HTTPException` subclasses `starlette.exceptions.HTTPException` and accepts any JSON-able `detail`.
* Routing 404s and 405s are raised as **Starlette's** `HTTPException`. To customise **all** HTTP errors, register the handler for `starlette.exceptions.HTTPException`. A handler on FastAPI's subclass would miss them.
* You raise it (never return it). It unwinds through yield dependencies, which can roll back.

## Domain errors, mapped once

Services should not import FastAPI. Raise domain exceptions and translate them at the edge:

```python run
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

class DomainError(Exception):
    status = 400
    code = "DOMAIN_ERROR"
    def __init__(self, message: str):
        self.message = message

class NotFound(DomainError):
    status, code = 404, "NOT_FOUND"

class InsufficientFunds(DomainError):
    status, code = 422, "INSUFFICIENT_FUNDS"

def withdraw(balance: int, amount: int) -> int:        # pure service code
    if amount > balance:
        raise InsufficientFunds(f"balance {balance} < {amount}")
    return balance - amount

app = FastAPI()

@app.exception_handler(DomainError)                   # also catches subclasses
async def domain_handler(request: Request, exc: DomainError):
    return JSONResponse(status_code=exc.status,
                        content={"error": {"code": exc.code, "message": exc.message, "path": request.url.path}})

ACCOUNTS = {"a1": 100}

@app.post("/accounts/{aid}/withdraw")
async def do_withdraw(aid: str, amount: int):
    if aid not in ACCOUNTS:
        raise NotFound(f"account {aid}")
    ACCOUNTS[aid] = withdraw(ACCOUNTS[aid], amount)
    return {"balance": ACCOUNTS[aid]}

async def main():
    async with client(app) as c:
        for aid, amt in [("a1", 30), ("a1", 500), ("zz", 1)]:
            r = await c.post(f"/accounts/{aid}/withdraw", params={"amount": amt})
            print(r.status_code, r.json())

asyncio.run(main())
```

Handlers are looked up by the exception's **MRO**, so the most specific registered class wins. Make
handlers `async def`, because sync handlers run in the thread pool.

## Unexpected errors

An unhandled exception becomes a plain-text `500 Internal Server Error` from Starlette's
`ServerErrorMiddleware`, which then **re-raises** it so the server logs the traceback. A handler for
`Exception` lets you return a JSON body with a correlation id. It still runs in
`ServerErrorMiddleware`, outside your other middleware.

```python run
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

app = FastAPI()

@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    # log.exception("unhandled", extra={"request_id": ...}) in real code
    return JSONResponse(status_code=500, content={"error": {"code": "INTERNAL", "message": "Something went wrong"}})

@app.get("/boom")
async def boom():
    return {"ratio": 1 / 0}

async def main():
    # raise_app_exceptions=False: the transport would otherwise re-raise the server error into the test
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        r = await c.get("/boom")
        print(r.status_code, r.json())

asyncio.run(main())
```

Never return `str(exc)` or a traceback to clients. It leaks file paths, SQL and sometimes secrets.

## Exercise: one error envelope for everything

Make all errors look like `{"error": {"status": <int>, "message": <str>}}`:
* a handler for **Starlette's** `HTTPException`, so routing 404s and 405s are included, which uses `exc.detail` as the message
* a handler for `PermissionError` that returns 403 with message `"forbidden"`

```python exercise id=envelope
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

app = FastAPI()

# TODO: handlers

@app.get("/things/{t}")
async def thing(t: int):
    if t == 1:
        raise HTTPException(404, "thing not found")
    if t == 2:
        raise PermissionError("no")
    return {"t": t}

async def main():
    async with client(app) as c:
        for m, p in [("GET", "/things/1"), ("GET", "/things/2"), ("GET", "/nowhere"), ("POST", "/things/3"), ("GET", "/things/3")]:
            try:
                r = await c.request(m, p)
                print(r.status_code, r.json())
            except PermissionError:
                print("unhandled PermissionError")

asyncio.run(main())
```

```text expect id=envelope
404 {'error': {'status': 404, 'message': 'thing not found'}}
403 {'error': {'status': 403, 'message': 'forbidden'}}
404 {'error': {'status': 404, 'message': 'Not Found'}}
405 {'error': {'status': 405, 'message': 'Method Not Allowed'}}
200 {'t': 3}
```

```python solution id=envelope
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

app = FastAPI()

def envelope(status: int, message: str, headers=None) -> JSONResponse:
    return JSONResponse({"error": {"status": status, "message": message}}, status_code=status, headers=headers)

@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    return envelope(exc.status_code, str(exc.detail), getattr(exc, "headers", None))

@app.exception_handler(PermissionError)
async def forbidden(request: Request, exc: PermissionError):
    return envelope(403, "forbidden")

@app.get("/things/{t}")
async def thing(t: int):
    if t == 1:
        raise HTTPException(404, "thing not found")
    if t == 2:
        raise PermissionError("no")
    return {"t": t}

async def main():
    async with client(app) as c:
        for m, p in [("GET", "/things/1"), ("GET", "/things/2"), ("GET", "/nowhere"), ("POST", "/things/3"), ("GET", "/things/3")]:
            try:
                r = await c.request(m, p)
                print(r.status_code, r.json())
            except PermissionError:
                print("unhandled PermissionError")

asyncio.run(main())
```

Keep `headers` when re-wrapping: a 401 needs `WWW-Authenticate`, and a 405 response carries `Allow`.

## Interview check

**Q: Why register a handler on Starlette's `HTTPException` rather than FastAPI's?**
> FastAPI's is a subclass. Errors raised by Starlette itself (unmatched route 404, 405) are the base class, so a handler on the subclass never sees them. Handling the base class covers both.

**Q: Should services raise `HTTPException`?**
> Preferably not. It couples business logic to HTTP and makes the logic awkward to reuse in workers or CLIs. Raise domain exceptions (`NotFound`, `Conflict`) and map them to status codes in exception handlers, which also gives you one consistent error format.

**Q: What does the client see for an unhandled exception, and what does the server do?**
> By default a plain-text "Internal Server Error" with status 500. `ServerErrorMiddleware` sends it and then re-raises, so Uvicorn logs the traceback. With `debug=True` the client sees the traceback, which must never be enabled in production. A catch-all `Exception` handler can return a JSON envelope with a request id.

**Q: Do exception handlers run inside or outside your middleware?**
> Handlers for `HTTPException` and custom exceptions run in `ExceptionMiddleware`, which is inside user middleware, so your timing and logging middleware sees the resulting response. The `Exception`/500 handler runs in `ServerErrorMiddleware`, the outermost layer, so user middleware sees an exception rather than a response.

**Q: How do you return an error with `Retry-After` or `WWW-Authenticate`?**
> Pass `headers={...}` to `HTTPException`. If you write a custom handler that re-wraps HTTP exceptions, copy `exc.headers` across, or you will break auth challenges and 405 `Allow` headers.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
