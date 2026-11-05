---
title: Async APIs, polling, SSE and webhooks
description: Short polling, long polling, Server-Sent Events, WebSockets and webhooks compared; the SSE wire format with ids, retry and Last-Event-ID resume; an SSE endpoint in FastAPI; and AsyncAPI for documenting event interfaces.
minutes: 16
objectives:
  - Choose a server-to-client update mechanism for a given client and scale
  - Produce and parse the SSE wire format, including resumption
  - Know the operational costs of long-lived connections
---

## Explain it like I'm 10

Some data changes over time, like live scores or chat messages. There are several ways for a client to hear about changes: keep asking, ask and wait, keep a one-way stream open, keep a two-way channel open, or let the server call you.

Think of waiting for a pizza. Short polling is phoning every minute: "Is it ready?". Long polling is phoning and staying on the line until they say yes. Server-Sent Events is a radio that keeps announcing updates. WebSockets is a walkie-talkie where both sides can speak. A webhook is the shop ringing your doorbell.

Tiny example: an SSE stream sends lines like "id: 5" and "data: {\"score\": 2}". If the connection drops, the browser reconnects and sends Last-Event-ID: 5, so the server can continue from event 6.

AsyncAPI is a way to document these event interfaces, like OpenAPI does for normal requests.

Words to know:
- **Short polling**: asking repeatedly at intervals.
- **Long polling**: a request the server holds open until there is news.
- **SSE**: Server-Sent Events, a one-way text stream from server to browser.
- **WebSocket**: a two-way, long-lived connection.
- **Webhook**: the server calling your endpoint.
- **Last-Event-ID**: a header used to resume an SSE stream.
- **AsyncAPI**: a specification for describing event-driven APIs.

## Options

| Mechanism | Direction | Works for | Costs |
|---|---|---|---|
| Short polling (`GET /jobs/1` every N s) | client pull | everything, through any proxy | latency up to N, wasted requests (use ETags + 304) |
| Long polling (server holds the GET until change or timeout) | pull, near real-time | browsers, mobile | a held connection per client; timeouts at proxies |
| **SSE** (`text/event-stream`) | server -> client | browsers (`EventSource`), LLM token streaming | one long-lived HTTP response per client; text only |
| WebSocket | bidirectional | chat, collaborative editing, games | a separate protocol: no HTTP caching/semantics, stateful scaling, auth at handshake only |
| Webhooks | server -> server | integrations | receiver must be publicly reachable; signing/retries (previous lesson) |

Rules of thumb: browsers needing server push -> SSE (simple, HTTP, auto-reconnect); bidirectional
low-latency -> WebSocket; servers integrating with you -> webhooks plus polling as a fallback; mobile
apps in the background -> push notifications (APNs/FCM) that tell the app to fetch.

## The SSE wire format

```text
retry: 5000                          <- client reconnect delay (ms)

id: 41
event: order.updated
data: {"id": "o1", "status": "paid"}

: this is a comment / keep-alive ping

id: 42
data: line one
data: line two                       <- multi-line data joins with "\n"

```

Events end with a blank line. On reconnect the browser sends `Last-Event-ID: 42` so the server can resume
from the next event; that requires the server to keep recent events (a Redis stream or Kafka topic).
Send comment pings every ~15 s so proxies do not kill idle connections, and disable proxy buffering
(`X-Accel-Buffering: no` for nginx).

```python run
from fastapi import FastAPI, Header
from fastapi.responses import StreamingResponse

app = FastAPI()
EVENTS = [(40, "order.created", '{"id": "o1"}'), (41, "order.updated", '{"id": "o1", "status": "paid"}'),
          (42, "order.updated", '{"id": "o1", "status": "shipped"}')]

@app.get("/events")
async def events(last_event_id: int | None = Header(default=None)):
    async def gen():
        yield "retry: 5000\n\n"
        for eid, etype, data in EVENTS:
            if last_event_id is not None and eid <= last_event_id:
                continue                                  # resume after the last seen id
            yield f"id: {eid}\nevent: {etype}\ndata: {data}\n\n"
    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

async def main():
    async with client(app) as c:
        r = await c.get("/events")
        print(r.headers["content-type"])
        print(r.text)
        r = await c.get("/events", headers={"Last-Event-ID": "41"})
        print("--- after reconnect with Last-Event-ID: 41 ---")
        print(r.text)

asyncio.run(main())
```

A real endpoint loops forever reading from a broker (`async for msg in pubsub.listen()`), checks
`await request.is_disconnected()`, and runs behind an ASGI server sized for many idle connections.
Recent FastAPI versions also ship a dedicated SSE response helper; `StreamingResponse` works everywhere.

```javascript
// Browser
const es = new EventSource("/events", { withCredentials: true });
es.addEventListener("order.updated", (e) => render(JSON.parse(e.data)));
// EventSource cannot set an Authorization header: use cookies, or fetch() + a stream reader.
```

## Documenting async APIs

OpenAPI 3.1 describes request/response APIs and can describe outgoing **webhooks** (`webhooks:` at the
top level). For event-driven interfaces (Kafka topics, MQTT, WebSocket messages, SSE streams) use
**AsyncAPI 3.0**: channels, messages, operations and bindings, with similar codegen and docs tooling.

## Exercise: parse an SSE stream

Write `parse_sse(text)` returning a list of `(id, event, data)` tuples: lines starting with `:` are
comments; `field: value` (strip one leading space from the value); `data` lines accumulate joined with
`"\n"`; `event` defaults to `"message"`; `id` persists from the previous event if not set (per spec, the
last event id carries over); an event is dispatched on a blank line only if it has data.

```python exercise id=sse
def parse_sse(text):
    events = []
    # TODO
    return events

stream = "retry: 3000\n\n: ping\n\nid: 1\nevent: greeting\ndata: hello\n\ndata: line one\ndata: line two\n\nid: 7\ndata:{\"x\":1}\n\n"
for e in parse_sse(stream):
    print(e)
```

```text expect id=sse
('1', 'greeting', 'hello')
('1', 'message', 'line one\nline two')
('7', 'message', '{"x":1}')
```

```python solution id=sse
def parse_sse(text):
    events, data, event, last_id = [], [], None, None
    for line in text.split("\n"):
        if line == "":
            if data:
                events.append((last_id, event or "message", "\n".join(data)))
            data, event = [], None
            continue
        if line.startswith(":"):
            continue
        field, _, value = line.partition(":")
        if value.startswith(" "):
            value = value[1:]
        if field == "data":
            data.append(value)
        elif field == "event":
            event = value
        elif field == "id":
            last_id = value
    return events

stream = "retry: 3000\n\n: ping\n\nid: 1\nevent: greeting\ndata: hello\n\ndata: line one\ndata: line two\n\nid: 7\ndata:{\"x\":1}\n\n"
for e in parse_sse(stream):
    print(e)
```

## Interview check

**Q: SSE vs WebSockets?**
> SSE is one-way server-to-client over plain HTTP, with automatic reconnect and `Last-Event-ID` resume, and works with existing HTTP infrastructure; WebSockets are bidirectional and lower overhead per message but a different protocol needing sticky/stateful scaling and custom reconnect logic. For notifications and token streaming, SSE is usually enough.

**Q: How does an SSE client resume after a disconnect?**
> The browser reconnects after the `retry` delay and sends `Last-Event-ID` with the last `id` it saw; the server replays events after that id from a retained log.

**Q: When is polling the right answer?**
> When updates are infrequent, clients are many and varied, or infrastructure is hostile to long-lived connections. Make it cheap with ETags/304, `Retry-After` and sensible intervals.

**Q: How do you scale SSE/WebSocket connections across many pods?**
> Each pod subscribes to a broker (Redis pub/sub or streams, NATS, Kafka) and fans out to its local connections; size servers for many idle connections (async I/O), use L7 load balancing, keep-alive pings, and handle reconnect storms after deploys with jittered retry.

**Q: How do you document an event-driven API?**
> AsyncAPI for channels and message schemas; OpenAPI 3.1 `webhooks` for outgoing HTTP callbacks; plus delivery semantics (at-least-once, ordering, retries, signature scheme).

```python setup
import asyncio, httpx

def client(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
```
