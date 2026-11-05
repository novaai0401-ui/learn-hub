---
title: Errors with RFC 9457 Problem Details
description: The application/problem+json format, its members and extensions, type URIs vs codes, what to never put in an error, and a FastAPI implementation that maps every error to one shape.
minutes: 16
objectives:
  - Produce RFC 9457 problem documents with the right members
  - Map domain errors, HTTP errors and crashes to one format in FastAPI
  - Design machine-readable error identifiers that clients can branch on
---

## Explain it like I'm 10

When something goes wrong, an API should explain it in a consistent shape, so client code can handle every error the same way. Problem Details is a standard JSON format for that.

Think of a school sick note. Every note has the same boxes: what kind of problem, a short title, what happened, which pupil. Teachers learn to read the boxes quickly. If every parent wrote a free-style letter, teachers would have to puzzle each one out.

Tiny example: {"type":"https://api.example.com/problems/out-of-stock","title":"Item out of stock","status":409,"detail":"Only 2 left","instance":"/orders/42"}. You can add extra fields, like "available": 2. You never include passwords, stack traces or internal server details.

Words to know:
- **Problem Details**: a standard JSON error format, media type application/problem+json.
- **type**: a URI that names the kind of problem.
- **title**: a short human summary of that kind of problem.
- **status**: the HTTP status code.
- **detail / instance**: what happened this time, and where.
- **Extension member**: an extra field you add for your own needs.
- **Stack trace**: internal code details that should never be shown to clients.

## Why a standard error format

Every API invents `{"error": ...}`, `{"message": ...}`, `{"errors": [...]}`. Clients then write one
parser per API. **RFC 9457** (July 2023, obsoletes RFC 7807) standardises a shape and a media type:

```http
HTTP/1.1 403 Forbidden
Content-Type: application/problem+json
Content-Language: en

{
  "type": "https://example.com/probs/out-of-credit",
  "title": "You do not have enough credit.",
  "status": 403,
  "detail": "Your current balance is 30, but that costs 50.",
  "instance": "/account/12345/msgs/abc",
  "balance": 30,
  "accounts": ["/account/12345", "/account/67890"]
}
```

| Member | Meaning |
|---|---|
| `type` | URI identifying the problem type; **the** thing clients branch on. Default `about:blank` |
| `title` | short human summary of the *type* (same for every occurrence) |
| `status` | the HTTP status, copied for convenience (the real one is the response status) |
| `detail` | human explanation of *this occurrence*; clients should not parse it |
| `instance` | URI identifying this occurrence (a support reference) |
| extensions | any extra members (`balance`, `errors`, `trace_id`). Clients must ignore unknown ones |

With `type: about:blank`, `title` should be the status phrase ("Not Found"). The `type` URI should
ideally resolve to documentation. RFC 9457 also creates an IANA registry of common problem types, and
recommends the `errors` extension pattern for multiple validation problems (next lesson).

**Never** put stack traces, SQL, internal hostnames, or "user exists" hints (on login) in errors.
Do put a correlation id (`trace_id`) so support can find the logs.

## FastAPI: one shape for everything

```python run
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from http import HTTPStatus

PROBLEM = "application/problem+json"
app = FastAPI()

class OutOfCredit(Exception):
    def __init__(self, balance, cost):
        self.balance, self.cost = balance, cost

def problem(status, type_="about:blank", title=None, detail=None, **ext):
    body = {"type": type_, "title": title or HTTPStatus(status).phrase, "status": status}
    if detail:
        body["detail"] = detail
    body.update(ext)
    return JSONResponse(body, status_code=status, media_type=PROBLEM)

@app.exception_handler(OutOfCredit)
async def out_of_credit(request: Request, exc: OutOfCredit):
    return problem(403, "https://example.com/probs/out-of-credit", "You do not have enough credit.",
                   f"Your current balance is {exc.balance}, but that costs {exc.cost}.",
                   instance=request.url.path, balance=exc.balance)

@app.exception_handler(StarletteHTTPException)
async def http_problem(request: Request, exc: StarletteHTTPException):
    detail = exc.detail if exc.detail != HTTPStatus(exc.status_code).phrase else None
    return problem(exc.status_code, detail=detail)

@app.exception_handler(Exception)
async def crash(request: Request, exc: Exception):
    return problem(500, detail="An unexpected error occurred.", trace_id="req-123")   # log exc server-side

@app.post("/msgs")
async def send(cost: int = 50):
    raise OutOfCredit(30, cost)

@app.get("/msgs/{mid}")
async def read(mid: str):
    if mid == "boom":
        raise RuntimeError("db password=hunter2 at 10.0.0.5")      # must not leak
    raise HTTPException(404, f"message {mid} not found")

async def main():
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        for method, path in [("POST", "/msgs"), ("GET", "/msgs/abc"), ("GET", "/nope"), ("GET", "/msgs/boom")]:
            r = await c.request(method, path)
            print(r.status_code, r.headers["content-type"], r.json())

asyncio.run(main())
```

## Type URIs vs error codes

Stripe uses `{"error": {"type": "card_error", "code": "card_declined", "decline_code": "insufficient_funds"}}`.
That is fine and pre-dates RFC 7807. What matters is the principle: a **stable, documented,
machine-readable identifier** per error kind, distinct from the human message. With Problem Details, the
`type` URI is that identifier; many APIs also add a short `code` extension for convenience.

Spring Boot 3 supports it natively (`spring.mvc.problemdetails.enabled=true`, `ProblemDetail` and
`ErrorResponseException`); ASP.NET Core has `AddProblemDetails()`.

```java
@ExceptionHandler(OutOfCreditException.class)
ProblemDetail handle(OutOfCreditException e) {
    ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, e.getMessage());
    pd.setType(URI.create("https://example.com/probs/out-of-credit"));
    pd.setProperty("balance", e.balance());
    return pd;
}
```

## Exercise: a problem builder

Write `problem(status, type_=None, detail=None, **ext)` returning a dict: `type` defaults to
`"about:blank"`; `title` is the HTTP phrase when the type is `about:blank`, otherwise the title from
`TITLES[type_]`; include `detail` only when given; then extensions in the order passed.

```python exercise id=problem
from http import HTTPStatus

TITLES = {"https://example.com/probs/rate-limited": "Rate limit exceeded",
          "https://example.com/probs/version-conflict": "The resource was modified"}

def problem(status, type_=None, detail=None, **ext):
    # TODO
    return {}

print(problem(404))
print(problem(429, "https://example.com/probs/rate-limited", "Try again in 30 seconds.", retry_after=30))
print(problem(409, "https://example.com/probs/version-conflict", current_etag='"v7"'))
```

```text expect id=problem
{'type': 'about:blank', 'title': 'Not Found', 'status': 404}
{'type': 'https://example.com/probs/rate-limited', 'title': 'Rate limit exceeded', 'status': 429, 'detail': 'Try again in 30 seconds.', 'retry_after': 30}
{'type': 'https://example.com/probs/version-conflict', 'title': 'The resource was modified', 'status': 409, 'current_etag': '"v7"'}
```

```python solution id=problem
from http import HTTPStatus

TITLES = {"https://example.com/probs/rate-limited": "Rate limit exceeded",
          "https://example.com/probs/version-conflict": "The resource was modified"}

def problem(status, type_=None, detail=None, **ext):
    type_ = type_ or "about:blank"
    title = HTTPStatus(status).phrase if type_ == "about:blank" else TITLES[type_]
    body = {"type": type_, "title": title, "status": status}
    if detail is not None:
        body["detail"] = detail
    body.update(ext)
    return body

print(problem(404))
print(problem(429, "https://example.com/probs/rate-limited", "Try again in 30 seconds.", retry_after=30))
print(problem(409, "https://example.com/probs/version-conflict", current_etag='"v7"'))
```

## Interview check

**Q: What is RFC 9457?**
> Problem Details for HTTP APIs (obsoletes RFC 7807): a JSON (or XML) error format with media type `application/problem+json` and members `type`, `title`, `status`, `detail`, `instance`, plus extension members. It also adds a registry of common problem types.

**Q: What should clients branch on: `title`, `detail`, or `type`?**
> `type` (and the HTTP status). `title` and `detail` are human-readable and may be localised or reworded; parsing them breaks under Hyrum's law.

**Q: What must never appear in an error response?**
> Stack traces, exception messages from libraries, SQL, internal hostnames or IPs, secrets, and information that helps enumeration (e.g. "password wrong" vs "user not found" on login). Log details server-side with a correlation id and return that id.

**Q: How do you handle errors consistently in a framework?**
> Domain code raises domain exceptions; one set of exception handlers at the edge maps them, framework HTTP errors (404/405) and unexpected exceptions to Problem Details. In FastAPI, register on Starlette's `HTTPException` so routing errors are included.

**Q: Your API already uses `{"error": {"code": ...}}`. Migrate?**
> Not as a breaking change. Keep the existing shape for the current version (it already has stable codes); adopt Problem Details for a new major version, or negotiate via `Accept: application/problem+json`.

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
