---
title: WebSockets and Server-Sent Events
description: FastAPI WebSocket endpoints driven over raw ASGI, auth on the handshake, connection managers, scaling across workers with Redis pub/sub, and SSE with StreamingResponse as the simpler alternative.
minutes: 18
objectives:
  - Write WebSocket endpoints, and test them by driving ASGI events
  - Authenticate the handshake and handle disconnects
  - Choose between WebSockets, SSE and polling, and scale them past one process
---

## Explain it like I'm 10

Normal web requests are question and answer. Sometimes the server needs to push updates live, like chat messages or scores. WebSockets keep a two-way line open. Server-sent events are a simpler one-way stream from server to client.

Think of a walkie-talkie versus a radio station. A WebSocket is a walkie-talkie: both sides can talk any time. SSE is a radio station: the server broadcasts, and listeners just tune in.

Tiny example: a chat endpoint accepts a WebSocket, checks the token during the handshake, and sends "hello Ana". A connection manager keeps a list of connected sockets. With 4 server processes, each has only its own list, so messages are shared through Redis pub/sub. SSE streams "score: 2-1" lines with StreamingResponse.

**Words to know**
- **WebSocket**: a long-lived, two-way connection.
- **Handshake**: the first exchange that opens the connection; a good place to check auth.
- **Connection manager**: code tracking open connections.
- **Redis pub/sub**: Redis messaging that shares messages between processes.
- **SSE (server-sent events)**: a one-way stream of text events over HTTP.
- **StreamingResponse**: a FastAPI response that sends data in pieces.

## A WebSocket endpoint

```python
from fastapi import WebSocket, WebSocketDisconnect

@app.websocket("/ws/rooms/{room}")
async def room_ws(websocket: WebSocket, room: str, token: str | None = None):
    user = verify(token)                       # browsers cannot set Authorization on WS
    if user is None:
        await websocket.close(code=1008)       # policy violation, before accept()
        return
    await websocket.accept()
    try:
        while True:
            text = await websocket.receive_text()
            await websocket.send_json({"room": room, "from": user, "text": text})
    except WebSocketDisconnect:
        ...                                    # remove from the manager
```

Real tests use `TestClient(app).websocket_connect("/ws/...")` (needs a thread). Here we drive the **same
endpoint** by speaking ASGI's websocket protocol by hand: `websocket.connect`, then
`websocket.receive` events in, and `websocket.accept` / `websocket.send` / `websocket.close` events out.

```python run
import asyncio
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()
log = []

@app.websocket("/ws/echo")
async def echo(websocket: WebSocket, token: str | None = None):
    if token != "secret":
        await websocket.close(code=1008)
        return
    await websocket.accept()
    try:
        while True:
            msg = await websocket.receive_text()
            await websocket.send_json({"echo": msg.upper()})
    except WebSocketDisconnect as e:
        log.append(f"client left with code {e.code}")

async def ws_session(app, path, query=b"", messages=()):
    inbox = asyncio.Queue()
    await inbox.put({"type": "websocket.connect"})
    for m in messages:
        await inbox.put({"type": "websocket.receive", "text": m})
    await inbox.put({"type": "websocket.disconnect", "code": 1000})
    out = []
    async def send(event):
        out.append({k: v for k, v in event.items() if k in ("type", "text", "code")})
    scope = {"type": "websocket", "path": path, "raw_path": path.encode(), "query_string": query,
             "headers": [], "scheme": "ws", "server": ("test", 80), "client": ("10.0.0.1", 5000),
             "root_path": "", "subprotocols": [], "asgi": {"version": "3.0"}}
    await app(scope, inbox.get, send)
    return out

async def main():
    print(await ws_session(app, "/ws/echo", b"token=nope"))
    for ev in await ws_session(app, "/ws/echo", b"token=secret", ["hi", "there"]):
        print(ev)
    print(log)

asyncio.run(main())
```

Closing before `accept()` makes the server reject the handshake. Over the network the client sees HTTP
403, and the ASGI event is `websocket.close`.

**Auth:** the browser `WebSocket` API cannot set custom headers. The options are a short-lived token in the
query string (keep it out of access logs), a cookie (and then check `Origin`, because WebSockets have no
CORS, and cross-site WebSocket hijacking is real), or a first "auth" message after accept with a timeout.

## Connection manager, and why it does not scale by itself

```python run
import asyncio

class FakeWS:                          # stands in for fastapi.WebSocket
    def __init__(self, name): self.name, self.inbox = name, []
    async def send_json(self, data): self.inbox.append(data)

class ConnectionManager:
    def __init__(self):
        self.rooms: dict[str, set] = {}
    def join(self, room, ws): self.rooms.setdefault(room, set()).add(ws)
    def leave(self, room, ws): self.rooms.get(room, set()).discard(ws)
    async def broadcast(self, room, data):
        targets = list(self.rooms.get(room, ()))
        results = await asyncio.gather(*(ws.send_json(data) for ws in targets), return_exceptions=True)
        for ws, r in zip(targets, results):             # drop dead sockets instead of crashing the loop
            if isinstance(r, Exception):
                self.leave(room, ws)

async def main():
    m = ConnectionManager()
    a, b, c = FakeWS("a"), FakeWS("b"), FakeWS("c")
    m.join("general", a); m.join("general", b); m.join("random", c)
    await m.broadcast("general", {"text": "hello"})
    m.leave("general", b)
    await m.broadcast("general", {"text": "bye"})
    print({w.name: w.inbox for w in (a, b, c)})

asyncio.run(main())
```

The `rooms` dict lives in **one process**. With 4 workers times 3 pods, users in the same room are spread
across 12 managers, and a broadcast reaches only one twelfth of them. Fix it with a **pub/sub backplane**:
every process subscribes to Redis (`PUBLISH room:general ...`), NATS or Kafka, and forwards messages to its
local sockets. Also:
* Load balancers and ingresses need WebSocket upgrade support and long idle timeouts (an OpenShift Route needs `haproxy.router.openshift.io/timeout`). Send app-level pings or heartbeats.
* Rolling deploys drop connections, so clients must reconnect with backoff and resume (last event id).
* Sticky sessions are only needed if state is per-process. With a backplane, they are not.

## SSE: often the better choice

**Server-Sent Events** are a one-way server-to-client stream over plain HTTP (`text/event-stream`), with
automatic reconnection and `Last-Event-ID` built into the browser's `EventSource`. That is ideal for
notifications, progress bars and LLM token streaming. It passes through proxies like normal HTTP (disable
buffering: `X-Accel-Buffering: no`), and it works with HTTP/2 multiplexing.

```python run
import asyncio
from fastapi import FastAPI, Request
from fastapi.responses import StreamingResponse

app = FastAPI()

async def progress(job_id: str, start: int):
    for pct in range(start, 101, 25):
        await asyncio.sleep(0)                         # real code: await queue.get() / redis pubsub
        yield f"id: {pct}\nevent: progress\ndata: {{\"job\": \"{job_id}\", \"pct\": {pct}}}\n\n"
    yield "event: done\ndata: {}\n\n"

@app.get("/jobs/{job_id}/events")
async def events(job_id: str, request: Request):
    last = int(request.headers.get("last-event-id", "-25"))      # resume after a reconnect
    return StreamingResponse(progress(job_id, last + 25), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

async def main():
    async with client(app) as c:
        async with c.stream("GET", "/jobs/j1/events") as r:
            print(r.headers["content-type"])
            body = "".join([chunk async for chunk in r.aiter_text()])
        print([line for line in body.splitlines() if line.startswith(("event", "data"))][:4])
        r = await c.get("/jobs/j1/events", headers={"Last-Event-ID": "50"})
        print([l for l in r.text.splitlines() if l.startswith("id")])

asyncio.run(main())
```

> FastAPI 0.135 added first-class SSE helpers (`EventSourceResponse`). On 0.115 a `StreamingResponse`
> with the SSE wire format, as above, does the job. The `sse-starlette` package is the long-standing
> alternative.

| Need | Choose |
|---|---|
| Server pushes updates, client rarely sends | SSE |
| Bidirectional, low latency (chat, collaboration, games) | WebSocket |
| Updates every 30 s or more, simplest infrastructure | polling with ETags |

## Exercise: a chat room over ASGI

Complete the `/ws/chat` endpoint. On connect it accepts and sends `{"system": "welcome <name>"}` (name
from the query). Each received text gets `{"from": name, "text": text}` sent back. When the client sends
`"/quit"`, the server closes with code 1000. Use the provided `ws_session` driver.

```python exercise id=chat
import asyncio
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()

@app.websocket("/ws/chat")
async def chat(websocket: WebSocket, name: str = "anon"):
    await websocket.accept()
    # TODO: welcome, echo loop, /quit closes with 1000
    await websocket.close(code=1000)

async def ws_session(app, path, query=b"", messages=()):
    inbox = asyncio.Queue()
    await inbox.put({"type": "websocket.connect"})
    for m in messages:
        await inbox.put({"type": "websocket.receive", "text": m})
    await inbox.put({"type": "websocket.disconnect", "code": 1000})
    out = []
    async def send(event):
        out.append({k: v for k, v in event.items() if k in ("type", "text", "code")})
    scope = {"type": "websocket", "path": path, "raw_path": path.encode(), "query_string": query,
             "headers": [], "scheme": "ws", "server": ("test", 80), "client": ("10.0.0.1", 5000),
             "root_path": "", "subprotocols": [], "asgi": {"version": "3.0"}}
    await app(scope, inbox.get, send)
    return out

async def main():
    for ev in await ws_session(app, "/ws/chat", b"name=ada", ["hi", "/quit", "ignored"]):
        print(ev)

asyncio.run(main())
```

```text expect id=chat
{'type': 'websocket.accept'}
{'type': 'websocket.send', 'text': '{"system":"welcome ada"}'}
{'type': 'websocket.send', 'text': '{"from":"ada","text":"hi"}'}
{'type': 'websocket.close', 'code': 1000}
```

```python solution id=chat
import asyncio
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()

@app.websocket("/ws/chat")
async def chat(websocket: WebSocket, name: str = "anon"):
    await websocket.accept()
    await websocket.send_json({"system": f"welcome {name}"}, mode="text")
    try:
        while True:
            text = await websocket.receive_text()
            if text == "/quit":
                await websocket.close(code=1000)
                return
            await websocket.send_json({"from": name, "text": text})
    except WebSocketDisconnect:
        pass

async def ws_session(app, path, query=b"", messages=()):
    inbox = asyncio.Queue()
    await inbox.put({"type": "websocket.connect"})
    for m in messages:
        await inbox.put({"type": "websocket.receive", "text": m})
    await inbox.put({"type": "websocket.disconnect", "code": 1000})
    out = []
    async def send(event):
        out.append({k: v for k, v in event.items() if k in ("type", "text", "code")})
    scope = {"type": "websocket", "path": path, "raw_path": path.encode(), "query_string": query,
             "headers": [], "scheme": "ws", "server": ("test", 80), "client": ("10.0.0.1", 5000),
             "root_path": "", "subprotocols": [], "asgi": {"version": "3.0"}}
    await app(scope, inbox.get, send)
    return out

async def main():
    for ev in await ws_session(app, "/ws/chat", b"name=ada", ["hi", "/quit", "ignored"]):
        print(ev)

asyncio.run(main())
```

## Interview check

**Q: How do you authenticate a WebSocket in FastAPI?**
> During the handshake, before `accept()`: a short-lived token in the query string or a subprotocol, or a session cookie together with an `Origin` check, since there is no CORS for WebSockets. Close with 1008 if it is invalid. Revalidate long-lived connections, because a token can expire mid-connection.

**Q: Your chat works locally but messages are missing in production. Why?**
> Multiple workers and pods each hold their own in-memory connection manager, so broadcasts only reach sockets on the same process. Add a pub/sub backplane (Redis, NATS, Kafka) that every process subscribes to, and fan out locally.

**Q: SSE or WebSockets for streaming LLM tokens or job progress?**
> SSE: it is one-directional, plain HTTP, with auto-reconnect and `Last-Event-ID` resume, and it works through standard proxies (with buffering off). WebSockets add bidirectional complexity you do not need there.

**Q: How do you handle a client disconnecting?**
> `receive_*` raises `WebSocketDisconnect` (with the close code), so wrap the loop, remove the socket from managers in `finally`, and treat send failures to dead sockets as removals. For SSE, the generator is cancelled when the client goes away, so clean up in `finally`, or poll `request.is_disconnected()`.

**Q: What infrastructure settings matter for WebSockets on Kubernetes or OpenShift?**
> Ingress or Route support for the Upgrade header, long idle timeouts (or app heartbeats below the timeout), connection draining on deploys with client reconnect and backoff, and enough file descriptors. Autoscale on connection count, not CPU.

```python setup
import asyncio, httpx

def client(app):
    # In-process HTTP client: httpx calls the ASGI app directly. No server, no threads.
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
