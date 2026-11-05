---
title: Middleware and CORS
description: "@app.middleware vs pure ASGI middleware, ordering, request-id and timing middleware with contextvars, CORS preflight and credentials, and other built-in middleware."
minutes: 16
objectives:
  - Write timing and request-id middleware in both styles
  - Predict middleware order
  - Configure CORS correctly for a SPA front-end, including credentials
---

## Explain it like I'm 10

Middleware wraps every request and response, so you can add things like timing, request ids or security headers in one place. CORS settings decide whether web pages from other sites can call your API.

Think of a parcel going through a sorting office. Every parcel passes the same stations: weigh it, stamp it, scan it. The last station added is the outermost one, closest to the door. CORS is a list saying which other towns may send parcels to this office.

Tiny example: a timing middleware adds a header like server-timing: app;dur=12.0 to every response. A request id is stored in a contextvar so every log line in that request shows it. A page on app.example.com calling api.example.com triggers a preflight, and CORS middleware answers "allowed".

**Words to know**
- **Middleware**: code that runs around every request.
- **@app.middleware("http")**: the simple decorator form.
- **Pure ASGI middleware**: a lower-level, faster form that works with streaming.
- **Ordering**: the last middleware added runs first on the way in.
- **contextvars**: per-request storage that works with async.
- **CORS**: browser rules for calls between different origins.
- **Preflight**: an OPTIONS request asking permission before the real one.
- **Credentials**: cookies or auth headers; with them, the allowed origin cannot be "*".

## Two ways to write middleware

```python run
import contextvars
from fastapi import FastAPI, Request

request_id: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")
app = FastAPI()
counter = {"n": 0}

@app.middleware("http")                          # BaseHTTPMiddleware under the hood
async def add_request_id(request: Request, call_next):
    counter["n"] += 1
    rid = request.headers.get("x-request-id") or f"req-{counter['n']}"
    token = request_id.set(rid)
    try:
        response = await call_next(request)
    finally:
        request_id.reset(token)
    response.headers["X-Request-ID"] = rid
    return response

@app.get("/work")
async def work():
    return {"rid_seen_in_handler": request_id.get()}

async def main():
    async with client(app) as c:
        r = await c.get("/work")
        print(r.json(), r.headers["x-request-id"])
        r = await c.get("/work", headers={"X-Request-ID": "abc"})
        print(r.json(), r.headers["x-request-id"])

asyncio.run(main())
```

A `contextvars.ContextVar` gives every log line in the request access to the id without passing it
around. That is the basis of structured logging and tracing (module 12).

**`@app.middleware("http")` / `BaseHTTPMiddleware` caveats:**
* It wraps the body in memory streams and runs the app in a separate task: measurable overhead on hot paths.
* Historically it broke contextvars propagation **from** the endpoint back to the middleware, and had issues with `BackgroundTasks` and streaming. Most were fixed in Starlette 0.21+, but it remains slower.
* For performance-sensitive or streaming apps, write **pure ASGI middleware**.

```python run
import time
from fastapi import FastAPI

class TimingMiddleware:
    """Pure ASGI: wraps send to add a header. No Request objects, no extra tasks."""
    def __init__(self, app):
        self.app = app
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        start = time.perf_counter()
        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                ms = (time.perf_counter() - start) * 1000
                message.setdefault("headers", []).append((b"server-timing", f"app;dur={ms:.1f}".encode()))
            await send(message)
        await self.app(scope, receive, send_wrapper)

app = FastAPI()
app.add_middleware(TimingMiddleware)

@app.get("/")
async def root():
    return {"ok": True}

async def main():
    async with client(app) as c:
        r = await c.get("/")
        print(r.status_code, r.headers["server-timing"].startswith("app;dur="))

asyncio.run(main())
```

## Ordering: last added is outermost

```python run
from fastapi import FastAPI, Request

app = FastAPI()
trace = []

def make(name):
    async def mw(request: Request, call_next):
        trace.append(f"{name} in")
        resp = await call_next(request)
        trace.append(f"{name} out")
        return resp
    return mw

app.middleware("http")(make("A"))     # added first  -> innermost
app.middleware("http")(make("B"))     # added second -> outermost

@app.get("/")
async def root():
    trace.append("handler")
    return {}

async def main():
    async with client(app) as c:
        await c.get("/")
    print(trace)

asyncio.run(main())
```

The full stack, from outside in, is: `ServerErrorMiddleware` → your middleware (last added first) →
`ExceptionMiddleware` (HTTPException and custom handlers) → router. Hence **add CORS last**, so it is
the outermost of your middleware. Then responses that other middleware produces itself (an auth or
rate-limit middleware returning 401 or 429) still get CORS headers. Unhandled 500s are produced by
`ServerErrorMiddleware`, outside CORS, so they never carry CORS headers. The browser then reports a
misleading "CORS error" for what was really a server crash.

## CORS for a SPA

CORS is enforced by the **browser**: the server only declares what it allows. A non-simple request
(JSON content type, an `Authorization` header, PUT or DELETE) triggers an `OPTIONS` **preflight**.

```python run
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://app.example.com"],     # exact origins, no trailing slash
    allow_credentials=True,                        # cookies / Authorization
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-Request-ID"],               # readable by JS
    max_age=600,                                   # cache the preflight
)

@app.put("/items/1")
async def put():
    return {"ok": True}

async def main():
    async with client(app) as c:
        pre = await c.options("/items/1", headers={
            "Origin": "https://app.example.com",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization,content-type"})
        print("preflight", pre.status_code, pre.headers.get("access-control-allow-origin"),
              pre.headers.get("access-control-allow-credentials"), pre.headers.get("access-control-max-age"))
        bad = await c.options("/items/1", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "PUT"})
        print("evil preflight", bad.status_code, bad.headers.get("access-control-allow-origin"))
        r = await c.put("/items/1", headers={"Origin": "https://app.example.com"})
        print("actual", r.status_code, r.headers.get("access-control-allow-origin"), r.headers.get("access-control-expose-headers"))

asyncio.run(main())
```

Gotchas:
* `allow_origins=["*"]` with `allow_credentials=True` is invalid per the spec. Browsers reject a `*` origin on credentialed requests. Starlette then echoes the request's origin instead, which effectively allows **every** site with credentials: dangerous. List origins explicitly, or use `allow_origin_regex` for preview deployments.
* CORS is not authentication. Server-to-server calls and curl ignore it.
* If an ingress (NGINX, OpenShift Route) also adds CORS headers, you get duplicates and the browser fails. Configure it in one place.

## Other built-in middleware

| Middleware | Use |
|---|---|
| `GZipMiddleware(minimum_size=1000)` | compress large responses (often better done at the proxy) |
| `TrustedHostMiddleware(allowed_hosts=[...])` | reject spoofed `Host` headers |
| `HTTPSRedirectMiddleware` | redirect http to https (usually the ingress's job) |
| Uvicorn `--proxy-headers --forwarded-allow-ips` | trust `X-Forwarded-For` and `-Proto` from the proxy, so `request.client.host` and the URL scheme are right |

## Exercise: an API-version header middleware

Write **pure ASGI** middleware `ApiVersion(app, version)`. It adds `x-api-version: <version>` to every
HTTP response. If the request has header `x-require-version` that is not equal to `version`, it responds
directly with **400** and body `b"unsupported version"`, without calling the app.

```python exercise id=apiver
from fastapi import FastAPI

class ApiVersion:
    def __init__(self, app, version: str):
        self.app = app
        self.version = version
    async def __call__(self, scope, receive, send):
        # TODO
        await self.app(scope, receive, send)

app = FastAPI()
app.add_middleware(ApiVersion, version="2")
calls = []

@app.get("/")
async def root():
    calls.append("handler")
    return {"ok": True}

async def main():
    async with client(app) as c:
        for h in [{}, {"x-require-version": "2"}, {"x-require-version": "1"}]:
            r = await c.get("/", headers=h)
            print(r.status_code, r.headers.get("x-api-version"), r.text)
    print(calls)

asyncio.run(main())
```

```text expect id=apiver
200 2 {"ok":true}
200 2 {"ok":true}
400 2 unsupported version
['handler', 'handler']
```

```python solution id=apiver
from fastapi import FastAPI

class ApiVersion:
    def __init__(self, app, version: str):
        self.app = app
        self.version = version
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        header = (b"x-api-version", self.version.encode())
        headers = dict(scope["headers"])
        wanted = headers.get(b"x-require-version")
        if wanted is not None and wanted.decode() != self.version:
            await send({"type": "http.response.start", "status": 400,
                        "headers": [header, (b"content-type", b"text/plain")]})
            await send({"type": "http.response.body", "body": b"unsupported version"})
            return
        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                message.setdefault("headers", []).append(header)
            await send(message)
        await self.app(scope, receive, send_wrapper)

app = FastAPI()
app.add_middleware(ApiVersion, version="2")
calls = []

@app.get("/")
async def root():
    calls.append("handler")
    return {"ok": True}

async def main():
    async with client(app) as c:
        for h in [{}, {"x-require-version": "2"}, {"x-require-version": "1"}]:
            r = await c.get("/", headers=h)
            print(r.status_code, r.headers.get("x-api-version"), r.text)
    print(calls)

asyncio.run(main())
```

## Interview check

**Q: Why might you avoid `@app.middleware("http")`?**
> It is `BaseHTTPMiddleware`: it builds a Request, runs the downstream app in a task with memory streams, and copies the response through. That costs throughput, and historically it caused contextvar and background-task issues. Pure ASGI middleware wraps `send` and `receive` with almost no overhead and handles streaming correctly.

**Q: In what order does middleware run?**
> The last added is outermost, so it runs first on the way in and last on the way out. `ServerErrorMiddleware` wraps everything, and `ExceptionMiddleware` sits just inside user middleware, around the router.

**Q: The SPA reports a CORS error, but only when the API returns 500. Why?**
> The 500 came from a layer that CORS middleware did not wrap (for example `ServerErrorMiddleware` produced it, outside CORS), so the response had no `Access-Control-Allow-Origin` header and the browser hid the real error. Look at server logs, and handle exceptions in a way that still returns a response through the CORS layer.

**Q: Can you use `allow_origins=["*"]` with credentials?**
> The spec forbids `*` for credentialed requests. Starlette works around it by reflecting the request's Origin, which effectively trusts every site with your users' cookies. List exact origins, or use a strict `allow_origin_regex`.

**Q: How do you propagate a request id to logs and downstream calls?**
> Middleware reads `X-Request-ID` (or the W3C `traceparent`), or generates one, stores it in a `ContextVar`, echoes it in the response, and a logging filter adds it to every record. Outgoing httpx calls forward the header. OpenTelemetry automates this with trace context.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
