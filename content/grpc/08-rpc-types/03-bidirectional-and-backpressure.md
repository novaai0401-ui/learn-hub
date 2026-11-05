---
title: Bidirectional streaming, backpressure and choosing a call type
description: Bidi streams as two independent ordered streams, ping-pong vs full-duplex patterns, half-close, backpressure with bounded buffers, and a decision guide for the four RPC types.
minutes: 16
objectives:
  - Implement a bidirectional streaming handler with a generator over the request iterator
  - Explain half-close, full duplex and how backpressure propagates
  - Choose the right RPC type for a scenario and justify it
---

## Explain it like I'm 10

In a bidirectional stream, both client and server send streams of messages at the same time, each in its own order. Backpressure is what stops one side from flooding the other when it is faster.

Think of two friends on walkie-talkies who can both talk at once, like a two-way pipe. Each friend's messages arrive in the order they were sent, but the two directions are independent. If one friend talks too fast, the other's notebook fills up; a polite rule says "stop when my notebook is full".

Tiny example: a chat service with rpc Chat(stream Msg) returns (stream Msg);. Ana can send three messages while the server sends two. A bounded buffer of 10 messages means the sender waits when 10 are unread. If each side waits for the other to read first, they can deadlock.

When a side has nothing more to send, it "half-closes" its direction.

Words to know:
- **Bidirectional (bidi) streaming**: both sides stream at once.
- **Full-duplex**: both directions active at the same time.
- **Ping-pong**: taking turns, one message each way.
- **Half-close**: one side says "I am done sending".
- **Backpressure**: a slow receiver making a fast sender slow down.
- **Bounded buffer**: a queue with a maximum size.
- **Deadlock**: both sides waiting on each other forever.

## Bidi: two independent streams on one HTTP/2 stream

```protobuf
rpc Chat(stream ChatMessage) returns (stream ChatMessage);
```

Client and server each send an ordered stream of messages; neither has to wait for the other. Patterns:

* **Ping-pong**: one response per request (request/response over one stream, saving per-call overhead).
* **Full duplex**: independent flows (chat, multiplayer state sync, a collaborative editor, a voice stream with
  partial transcripts).
* **Half-close**: the client signals "no more requests" (END_STREAM on its side) while still reading responses.
  In grpcio this happens when the request iterator is exhausted; in Go, `stream.CloseSend()`; in Java,
  `requestObserver.onCompleted()`.

```python run
def chat(request_iterator, context):
    users = set()
    for msg in request_iterator:                         # runs until the client half-closes
        if msg["text"] == "/join":
            users.add(msg["user"])
            yield {"system": f"{msg['user']} joined", "online": len(users)}
        else:
            yield {"from": msg["user"], "text": msg["text"].upper()}
    yield {"system": "client half-closed; server ends the stream"}

server = Server()
server.add("/chat.v1.Chat/Chat", STREAM_STREAM, chat)
Chat = Channel(server).stream_stream("/chat.v1.Chat/Chat")

def outgoing():
    for user, text in [("ada", "/join"), ("bob", "/join"), ("ada", "hi bob"), ("bob", "hey")]:
        print(" client sends:", text)
        yield {"user": user, "text": text}

for reply in Chat(outgoing()):
    print("client recvs:", reply)
```

The interleaving shows that the generator model is lazy: the server pulls a request only when it is ready, which
is exactly the shape of backpressure. Real grpcio sync bidi works the same way (the handler iterates
`request_iterator` and yields), but the client's request iterator is consumed on a separate thread; with `grpc.aio`
you can `await call.write(...)` and `await call.read()` independently.

## Backpressure with bounded buffers

If the producer is faster than the consumer, something must give: block the producer, drop, or buffer. gRPC blocks
(flow control). Your own code must not undo it by adding an unbounded queue between the network and the handler.

```python run
from collections import deque

def run(buffer_limit, produce_per_tick=3, consume_per_tick=1, ticks=6):
    buf, produced, blocked, max_len = deque(), 0, 0, 0
    for _ in range(ticks):
        for _ in range(produce_per_tick):
            if buffer_limit is not None and len(buf) >= buffer_limit:
                blocked += 1                      # producer must wait: backpressure
            else:
                buf.append(produced); produced += 1
        for _ in range(consume_per_tick):
            if buf: buf.popleft()
        max_len = max(max_len, len(buf))
    return {"produced": produced, "blocked_attempts": blocked, "max_buffered": max_len}

print("unbounded:", run(None))
print("bounded 4:", run(4))
```

Unbounded, memory grows linearly with time (in production: until the OOM killer). Bounded, the producer is held to
the consumer's rate. Choose consciously; for market data, dropping stale ticks (latest-value-wins) is often better
than blocking.

## Manual flow control (grpc-java) and the bidi deadlock

Blocking APIs (grpcio sync generators, Go's `Send`) give you backpressure for free. Callback APIs do not: in
grpc-java, `StreamObserver.onNext` **never blocks**, it just buffers. To respect flow control you check
`isReady()` and resume in an on-ready handler, and on the receiving side you can stop automatic message requests
and pull explicitly (the grpc.io "Flow Control" guide and grpc-java's manual flow-control example):

```java
// server streaming without unbounded buffering
ServerCallStreamObserver<Item> out = (ServerCallStreamObserver<Item>) responseObserver;
out.setOnReadyHandler(() -> {                 // called whenever the transport can accept more
  while (out.isReady() && source.hasNext()) {
    out.onNext(source.next());
  }
  if (!source.hasNext()) out.onCompleted();
});
// receiving side: take control of inbound demand
// (client: ClientResponseObserver.beforeStart(requestStream) -> requestStream.disableAutoRequestWithInitialRequest(1))
serverCallStreamObserver.disableAutoRequest();
serverCallStreamObserver.request(1);          // ask for exactly one more message when ready to process it
```

Node's `call.write()` returns `false` when its buffer is full (wait for the `'drain'` event), and `grpc.aio`'s
`await write()` waits. The guide's warning, and a classic interview trap: if **both** sides of a bidi stream write
heavily without reading (or both block on synchronous reads), each fills the other's window and the stream
**deadlocks**. Read and write on independent tasks, or bound how much you send before reading.

## Choosing the call type

| Scenario | Type | Why |
|---|---|---|
| Get/Create/Update a resource | unary | simplest; retries, LB per call, caching |
| Large result the client processes incrementally; live subscriptions | server streaming | one request, many results; no polling |
| Upload, telemetry batches, aggregation | client streaming | many inputs, one result |
| Chat, games, interactive sessions, speech recognition | bidi | both sides send independently |
| Thousands of tiny calls per second between two services | unary (often enough) or bidi ping-pong | bidi saves per-call cost but pins traffic to one backend |

Costs of streaming: a long-lived stream is pinned to **one backend** (load balancing happens only when a call
starts), interferes with graceful shutdown, has no built-in resumption, retries apply only before the first
response message, and debugging is harder. Do not use streams just to look modern.

## Exercise: a bidi running total with acknowledgements

For each request `{"id": n, "amount": x}` reply `{"ack": n, "total": running_total}`. If an amount is negative,
reply `{"nack": n, "reason": "negative"}` without changing the total. After the client half-closes, send a final
`{"final_total": total, "count": accepted}`.

```python exercise id=ledger
def ledger(request_iterator, context):
    # TODO
    yield from ()

server = Server()
server.add("/demo.v1.Ledger/Stream", STREAM_STREAM, ledger)
Stream = Channel(server).stream_stream("/demo.v1.Ledger/Stream")
for r in Stream({"id": i, "amount": a} for i, a in enumerate([10, -5, 7.5, 2])):
    print(r)
```

```text expect id=ledger
{'ack': 0, 'total': 10}
{'nack': 1, 'reason': 'negative'}
{'ack': 2, 'total': 17.5}
{'ack': 3, 'total': 19.5}
{'final_total': 19.5, 'count': 3}
```

```python solution id=ledger
def ledger(request_iterator, context):
    total, count = 0, 0
    for msg in request_iterator:
        if msg["amount"] < 0:
            yield {"nack": msg["id"], "reason": "negative"}
            continue
        total += msg["amount"]
        count += 1
        yield {"ack": msg["id"], "total": total}
    yield {"final_total": total, "count": count}

server = Server()
server.add("/demo.v1.Ledger/Stream", STREAM_STREAM, ledger)
Stream = Channel(server).stream_stream("/demo.v1.Ledger/Stream")
for r in Stream({"id": i, "amount": a} for i, a in enumerate([10, -5, 7.5, 2])):
    print(r)
```

## Interview check

**Q: What is half-close in a bidi stream?**
> One side sends END_STREAM to say it has no more messages while continuing to receive. The client typically half-closes after its last request and keeps reading until the server finishes with trailers. The server cannot "half-close" separately from finishing: its END_STREAM comes with the trailers.

**Q: What are the operational downsides of long-lived streams?**
> They pin to one backend, so new pods get no traffic and load skews; they complicate deploys (GOAWAY drains and reconnection storms); proxies' idle and max-duration timeouts kill them; retries do not apply after the first message; and you need resumption logic. Periodically recycling streams (max connection age) helps balance.

**Q: How does backpressure work end to end in a bidi stream?**
> Each direction has its own flow-control window. If the server stops reading requests, the client's sends block when the window fills; if the client stops reading responses, the server's sends block. Code must not hide this behind unbounded queues.

**Q: Would you replace WebSockets with gRPC bidi streaming?**
> Between services, yes: typed messages, deadlines, auth and LB integration. For browsers, no: gRPC-Web does not support bidi or client streaming, so use WebSockets, SSE, or a Connect/WebTransport-based approach.

**Q: Why does bidi ping-pong sometimes beat unary for very high call rates, and what does it cost?**
> It avoids per-call headers, stream setup and HPACK work, sending only messages on an existing stream. The cost is that every message goes to the same backend, you lose per-call deadlines, status and retries, and you must build correlation ids and error handling yourself.

```python setup
# --- mini in-memory gRPC (stdlib only): codes, context, server, channel, virtual clock ---
import enum, json
class StatusCode(enum.Enum):
    OK = 0; CANCELLED = 1; UNKNOWN = 2; INVALID_ARGUMENT = 3; DEADLINE_EXCEEDED = 4; NOT_FOUND = 5
    ALREADY_EXISTS = 6; PERMISSION_DENIED = 7; RESOURCE_EXHAUSTED = 8; FAILED_PRECONDITION = 9
    ABORTED = 10; OUT_OF_RANGE = 11; UNIMPLEMENTED = 12; INTERNAL = 13; UNAVAILABLE = 14
    DATA_LOSS = 15; UNAUTHENTICATED = 16
class RpcError(Exception):
    def __init__(self, code, details="", trailing=None):
        super().__init__(f"{code.name}: {details}")
        self.code, self.details, self.trailing = code, details, dict(trailing or {})
class Clock:
    """Virtual time in milliseconds: deadline demos are deterministic and instant."""
    def __init__(self): self.now = 0
    def advance(self, ms): self.now += ms
CLOCK = Clock()
def wire(msg):
    """Messages cross the 'network' serialized, so client and server never share objects."""
    return json.loads(json.dumps(msg))
class Context:
    def __init__(self, method, metadata=(), deadline=None):
        self.method, self.metadata, self.deadline = method, list(metadata), deadline
        self.cancelled, self.trailing = False, {}
    def invocation_metadata(self): return list(self.metadata)
    def set_trailing_metadata(self, md): self.trailing.update(dict(md))
    def time_remaining(self):
        return None if self.deadline is None else max(0, self.deadline - CLOCK.now)
    def is_active(self):
        return not self.cancelled and (self.deadline is None or CLOCK.now < self.deadline)
    def check(self):
        if self.cancelled: raise RpcError(StatusCode.CANCELLED, "call cancelled")
        if self.deadline is not None and CLOCK.now >= self.deadline:
            raise RpcError(StatusCode.DEADLINE_EXCEEDED, "deadline exceeded")
    def work(self, ms):
        """Simulated work: advance the virtual clock, then fail if the deadline passed or the call was cancelled."""
        CLOCK.advance(ms); self.check()
    def abort(self, code, details): raise RpcError(code, details, self.trailing)
UNARY_UNARY, UNARY_STREAM, STREAM_UNARY, STREAM_STREAM = "unary_unary", "unary_stream", "stream_unary", "stream_stream"
class Server:
    def __init__(self, interceptors=()):
        self.methods, self.interceptors = {}, list(interceptors)
    def add(self, path, kind, fn): self.methods[path] = (kind, fn)
    def invoke(self, path, request, ctx):
        """request is a message, or an iterator of messages for client/bidi streaming."""
        if path not in self.methods:
            raise RpcError(StatusCode.UNIMPLEMENTED, f"Method not found: {path}")
        kind, fn = self.methods[path]
        def call(req, c):
            try:
                return fn(req, c)
            except RpcError:
                raise
            except Exception as e:      # grpcio turns handler exceptions into UNKNOWN
                raise RpcError(StatusCode.UNKNOWN, f"Exception calling application: {e}")
        for icpt in reversed(self.interceptors):          # the first interceptor is the outermost
            call = (lambda nxt, i: (lambda req, c: i(path, req, c, nxt)))(call, icpt)
        return kind, call(request, ctx)
class Channel:
    """Client side: calls the in-process server. Timeouts are relative ms; deadlines are absolute CLOCK times."""
    def __init__(self, server): self.server = server
    def _ctx(self, path, metadata, timeout):
        return Context(path, metadata or (), None if timeout is None else CLOCK.now + timeout)
    def unary_unary(self, path):
        def call(request, timeout=None, metadata=None):
            ctx = self._ctx(path, metadata, timeout); ctx.check()
            _, resp = self.server.invoke(path, wire(request), ctx)
            ctx.check()
            return wire(resp)
        return call
    def unary_stream(self, path):
        def call(request, timeout=None, metadata=None):
            ctx = self._ctx(path, metadata, timeout); ctx.check()
            _, it = self.server.invoke(path, wire(request), ctx)
            for msg in it:
                yield wire(msg)
        return call
    def stream_unary(self, path):
        def call(request_iterator, timeout=None, metadata=None):
            ctx = self._ctx(path, metadata, timeout); ctx.check()
            _, resp = self.server.invoke(path, (wire(m) for m in request_iterator), ctx)
            return wire(resp)
        return call
    def stream_stream(self, path):
        def call(request_iterator, timeout=None, metadata=None):
            ctx = self._ctx(path, metadata, timeout); ctx.check()
            _, it = self.server.invoke(path, (wire(m) for m in request_iterator), ctx)
            for msg in it:
                yield wire(msg)
        return call
```
