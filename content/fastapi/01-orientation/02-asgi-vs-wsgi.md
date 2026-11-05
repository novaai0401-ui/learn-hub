---
title: ASGI vs WSGI
description: The ASGI calling convention (scope, receive, send), why it replaced WSGI for async Python, and where servers and middleware fit.
minutes: 14
objectives:
  - Write a raw ASGI application and drive it by hand
  - Contrast the WSGI and ASGI calling conventions
  - Explain the server, middleware and app layers
---

## Explain it like I'm 10

A Python web app and the web server need an agreed way to talk. WSGI is the older agreement: one request in, one response out, and wait. ASGI is the newer agreement that lets the app wait for slow things without blocking, and handle long connections.

Think of a waiter. A WSGI waiter takes one table's order, stands at the kitchen until the food is ready, serves it, and only then moves on. An ASGI waiter takes an order, and while the food cooks, goes to serve other tables, coming back when the kitchen calls.

Tiny example: an ASGI app is a function that receives a scope (a description such as "GET /hello"), a receive channel for incoming messages, and a send channel. It sends a start message with status 200, then a body message saying "hi".

**Words to know**
- **WSGI**: the older Python standard for synchronous web apps.
- **ASGI**: the async standard supporting many connections and WebSockets.
- **scope / receive / send**: request details, a way to read messages, and a way to send messages.
- **Server (Uvicorn)**: the program that speaks HTTP and calls your ASGI app.
- **Middleware**: a layer that wraps the app to add behaviour.
- **Async**: code that can pause while waiting, letting other work run.

## WSGI: one call, one response

WSGI (PEP 3333, 2003) is a **synchronous** function call:

```python
def app(environ, start_response):
    start_response("200 OK", [("Content-Type", "text/plain")])
    return [b"hello"]
```

The server calls it once per request and blocks a worker (a process or thread) until it returns.
Concurrency equals the number of workers. Nothing can be pushed later, so WebSockets, long polling
and streaming to a slow client all tie up a whole worker. Flask (classic) and Django (classic) are WSGI.

## ASGI: an async callable with two channels

ASGI (2018, from the Django Channels team) is:

```python
async def app(scope, receive, send): ...
```

| Argument | What it is |
|---|---|
| `scope` | dict describing the connection: `type` (`"http"`, `"websocket"`, `"lifespan"`), `method`, `path`, `headers` as a list of byte pairs, `query_string` |
| `receive` | awaitable giving incoming events: `http.request` (body chunks with `more_body`), `http.disconnect`, `websocket.receive` and so on |
| `send` | awaitable that emits events: `http.response.start` (status, headers) then one or more `http.response.body` |

The call is **per connection**, not per request, and it is async. One process can hold thousands of
idle connections. Responses can stream, and the same interface covers HTTP, WebSockets and lifespan
(startup and shutdown).

```python run
import asyncio

async def app(scope, receive, send):
    assert scope["type"] == "http"
    event = await receive()
    body = event.get("body", b"")
    await send({"type": "http.response.start", "status": 200,
                "headers": [(b"content-type", b"text/plain")]})
    await send({"type": "http.response.body", "body": b"you sent " + body, "more_body": True})
    await send({"type": "http.response.body", "body": b" (chunk 2)"})

async def fake_server():
    scope = {"type": "http", "method": "POST", "path": "/", "headers": [], "query_string": b""}
    inbox = [{"type": "http.request", "body": b"ping", "more_body": False}]
    sent = []
    async def receive():
        return inbox.pop(0)
    async def send(msg):
        sent.append(msg)
    await app(scope, receive, send)
    for m in sent:
        print(m["type"], m.get("status", m.get("body")))

asyncio.run(fake_server())
```

That is all a server does. Uvicorn parses bytes from the socket into `scope` and `receive` events, and
turns your `send` events back into bytes.

## The layers

```text
 client ── TCP/TLS ──► ASGI server (uvicorn / hypercorn / granian)
                          │  scope, receive, send
                          ▼
                    middleware stack  (CORS, GZip, your timing middleware, ...)
                          ▼
                    ExceptionMiddleware ──► Router ──► Route ──► FastAPI endpoint
                                                         (deps → validate → call → serialize)
```

Every middleware is itself an ASGI app that wraps the next one. That is why "pure ASGI middleware"
(a class with `async def __call__(self, scope, receive, send)`) is the fastest kind. It sees raw events
and can wrap `send` to read the status code.

## Pure ASGI middleware by hand

```python run
from fastapi import FastAPI

app = FastAPI()

@app.get("/ping")
async def ping():
    return {"ok": True}

class StatusRecorder:
    def __init__(self, app):
        self.app = app
        self.seen = []
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                self.seen.append((scope["path"], message["status"]))
            await send(message)
        await self.app(scope, receive, send_wrapper)

wrapped = StatusRecorder(app)

async def main():
    async with client(wrapped) as c:
        await c.get("/ping")
        await c.get("/nope")
    print(wrapped.seen)

asyncio.run(main())
```

## Sync code in an async server

ASGI does not forbid sync code. Starlette and FastAPI run `def` endpoints in a thread pool
(`anyio.to_thread.run_sync`). Django 3+ and Flask 2+ have async views as well, but their core is still
largely sync. The rule "one blocking call in `async def` stalls the whole event loop" comes from the
ASGI model: one thread runs many connections.

## Exercise: a raw ASGI router

Write a raw ASGI app (no FastAPI) that returns `200` with body `b"pong"` for `GET /ping`. Any other
path gets `404` with body `b"not found"`. The driver calls it through httpx.

```python exercise id=raw_asgi
async def app(scope, receive, send):
    # TODO: route on scope["path"]; send http.response.start then http.response.body
    await send({"type": "http.response.start", "status": 500, "headers": []})
    await send({"type": "http.response.body", "body": b"todo"})

async def main():
    async with client(app) as c:
        for path in ["/ping", "/other"]:
            r = await c.get(path)
            print(path, r.status_code, r.text)

asyncio.run(main())
```

```text expect id=raw_asgi
/ping 200 pong
/other 404 not found
```

```python solution id=raw_asgi
async def app(scope, receive, send):
    if scope["path"] == "/ping" and scope["method"] == "GET":
        status, body = 200, b"pong"
    else:
        status, body = 404, b"not found"
    await send({"type": "http.response.start", "status": status,
                "headers": [(b"content-type", b"text/plain")]})
    await send({"type": "http.response.body", "body": body})

async def main():
    async with client(app) as c:
        for path in ["/ping", "/other"]:
            r = await c.get(path)
            print(path, r.status_code, r.text)

asyncio.run(main())
```

## Interview check

**Q: What is the difference between WSGI and ASGI?**
> WSGI is a synchronous call per request: `app(environ, start_response)` returns an iterable, and a worker is blocked for the whole request. ASGI is an async callable per connection, `app(scope, receive, send)`, with event channels in both directions. It supports concurrency on one thread, streaming, WebSockets and lifespan events.

**Q: What does the `lifespan` scope type do?**
> The server sends `lifespan.startup` before serving and `lifespan.shutdown` on exit. Starlette maps this to the `lifespan` async context manager, which is where you open and close pools and clients.

**Q: Why is pure ASGI middleware faster than `BaseHTTPMiddleware`?**
> It only wraps `send` and `receive`, with no extra task and no request/response object construction. `BaseHTTPMiddleware` builds a `Request`, runs the downstream app in a task group and streams the response back through memory streams. That adds overhead, and historically it broke contextvars propagation and background tasks.

**Q: Can a WSGI app run under an ASGI server?**
> Yes, with an adapter such as `a2wsgi.WSGIMiddleware` (Starlette's own `WSGIMiddleware` is deprecated). It runs the WSGI app in a thread pool, so it is useful for migrating Flask routes gradually into a FastAPI app.

**Q: Where does HTTP parsing happen in a FastAPI deployment?**
> In the ASGI server: Uvicorn uses httptools or h11 for HTTP/1.1, and Hypercorn also supports HTTP/2 and HTTP/3. FastAPI only sees `scope` and events. TLS is usually terminated even earlier, at the ingress or load balancer.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
