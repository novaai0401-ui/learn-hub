---
title: Server streaming and client streaming
description: Server-streaming RPCs as generators, client-streaming RPCs consuming a request iterator, chunked uploads, and the production APIs in Python, Go, Java and Node.
minutes: 16
objectives:
  - Implement server-streaming and client-streaming handlers with generators and iterators
  - Chunk a large payload into a client stream and reassemble it with validation
  - Know the streaming APIs in grpcio, grpc-go, grpc-java and grpc-js
---

## Explain it like I'm 10

gRPC can stream. In server streaming, the client sends one request and gets many replies over time. In client streaming, the client sends many messages and gets one reply at the end.

Think of a radio request show. Server streaming: you phone in once ("play songs by Queen") and they play song after song. Client streaming: you post lots of postcards one by one, and at the end the host reads out a total: "you sent 12 postcards".

Tiny example: rpc ListOrders(ListRequest) returns (stream Order); lets the server send orders one at a time as it finds them. rpc Upload(stream Chunk) returns (UploadResult); lets the client send a big file in 64 KB chunks and get back "received 10 MB".

In Python, a server stream is often a generator that yields each reply.

Words to know:
- **Server streaming**: one request, many responses.
- **Client streaming**: many requests, one response.
- **stream keyword**: marks a streaming side in the .proto file.
- **Generator**: a function that yields values one at a time.
- **Request iterator**: the object a server reads incoming stream messages from.
- **Chunked upload**: sending a large file in pieces.

## Server streaming: one request, many responses

```protobuf
rpc ListBooksStream(ListBooksRequest) returns (stream Book);
rpc WatchPrices(WatchPricesRequest) returns (stream PriceTick);   // live feed
```

The handler is a **generator**: each `yield` is one message (one length-prefixed frame on the wire); returning
ends the stream with OK trailers. The client iterates. Messages arrive in order; the stream is one HTTP/2 stream.

```python run
def watch_prices(request, context):
    price = request["start"]
    for i in range(request["ticks"]):
        context.work(100)                       # 100 ms between ticks on the virtual clock
        price = round(price * (1.01 if i % 2 == 0 else 0.995), 2)
        yield {"symbol": request["symbol"], "price": price, "t": CLOCK.now}

server = Server()
server.add("/market.v1.Market/WatchPrices", UNARY_STREAM, watch_prices)
WatchPrices = Channel(server).unary_stream("/market.v1.Market/WatchPrices")

for tick in WatchPrices({"symbol": "ACME", "start": 100.0, "ticks": 4}, timeout=1000):
    print(tick)
```

Note the deadline applies to the **whole stream**, not each message: a `WatchPrices` that should run for hours
needs a long (or no) deadline plus keepalive (module 11), and the client cancels when done.

## Client streaming: many requests, one response

```protobuf
rpc UploadFile(stream FileChunk) returns (UploadFileResponse);
message FileChunk { oneof data { FileInfo info = 1; bytes chunk = 2; } }   // first message: metadata
```

The handler receives an **iterator** of requests and returns one response after consuming it. Typical uses:
uploads, batched metric ingestion, aggregations.

```python run
import hashlib

def upload(request_iterator, context):
    info, digest, size = None, hashlib.sha256(), 0
    for msg in request_iterator:
        if info is None:
            if "info" not in msg:
                context.abort(StatusCode.INVALID_ARGUMENT, "first message must carry info")
            info = msg["info"]
            continue
        data = msg["chunk"].encode()
        size += len(data)
        if size > info["max_bytes"]:
            context.abort(StatusCode.RESOURCE_EXHAUSTED, "file too large")
        digest.update(data)
    return {"name": info["name"], "size": size, "sha256": digest.hexdigest()[:16]}

server = Server()
server.add("/files.v1.Files/Upload", STREAM_UNARY, upload)
Upload = Channel(server).stream_unary("/files.v1.Files/Upload")

def chunks(text, size):
    yield {"info": {"name": "notes.txt", "max_bytes": 64}}
    for i in range(0, len(text), size):
        yield {"chunk": text[i:i + size]}

print(Upload(chunks("hello gRPC streaming world", 8)))
try:
    Upload(chunks("x" * 100, 30))
except RpcError as e:
    print(e.code.name, e.details)
```

(Bytes are carried as text here because the mini wire is JSON; real protobuf carries `bytes` natively.)

## The production APIs

```python
# grpcio server streaming: the servicer method is a generator
def WatchPrices(self, request, context):
    while context.is_active():
        yield market_pb2.PriceTick(symbol=request.symbol, price=next_price())
# client
for tick in stub.WatchPrices(market_pb2.WatchPricesRequest(symbol="ACME"), timeout=60):
    ...
# grpcio client streaming: the servicer gets request_iterator; the client passes any iterator/generator
def Upload(self, request_iterator, context):
    for chunk in request_iterator: ...
    return files_pb2.UploadFileResponse(size=n)
response = stub.Upload(chunk_generator(), timeout=30)
```

```go
// grpc-go server streaming
func (s *srv) WatchPrices(req *pb.WatchPricesRequest, stream pb.Market_WatchPricesServer) error {
	for {
		select {
		case <-stream.Context().Done():
			return stream.Context().Err()      // cancelled or deadline exceeded
		case p := <-prices:
			if err := stream.Send(&pb.PriceTick{Symbol: req.Symbol, Price: p}); err != nil {
				return err
			}
		}
	}
}
// grpc-go client streaming (server side)
func (s *srv) Upload(stream pb.Files_UploadServer) error {
	for {
		chunk, err := stream.Recv()
		if err == io.EOF {
			return stream.SendAndClose(&pb.UploadFileResponse{Size: n})
		}
		if err != nil { return err }
		n += int64(len(chunk.GetChunk()))
	}
}
```

```java
// grpc-java client streaming: return a StreamObserver for the requests
@Override public StreamObserver<FileChunk> upload(StreamObserver<UploadFileResponse> out) {
  return new StreamObserver<>() {
    long n = 0;
    public void onNext(FileChunk c) { n += c.getChunk().size(); }
    public void onError(Throwable t) { /* client cancelled or failed */ }
    public void onCompleted() { out.onNext(UploadFileResponse.newBuilder().setSize(n).build()); out.onCompleted(); }
  };
}
```

```javascript
// grpc-js server streaming: call.write(...) then call.end()
watchPrices(call) {
  const timer = setInterval(() => call.write({ symbol: call.request.symbol, price: next() }), 100);
  call.on("cancelled", () => clearInterval(timer));
}
```

## Exercise: server-streamed pages

Implement `list_stream(request, context)` that yields the items of `DATA` whose id starts with `request["prefix"]`,
in batches: each message is `{"items": [...]}` with at most `request["batch"]` items. If `batch` is not positive
abort with INVALID_ARGUMENT `"batch must be positive"`.

```python exercise id=batches
DATA = [f"{p}{i}" for p in ("a", "b") for i in range(5)]

def list_stream(request, context):
    # TODO: validate, filter, yield batches
    yield from ()

server = Server()
server.add("/demo.v1.Demo/List", UNARY_STREAM, list_stream)
List = Channel(server).unary_stream("/demo.v1.Demo/List")
for msg in List({"prefix": "a", "batch": 2}):
    print(msg)
try:
    list(List({"prefix": "a", "batch": 0}))
except RpcError as e:
    print(e.code.name, e.details)
```

```text expect id=batches
{'items': ['a0', 'a1']}
{'items': ['a2', 'a3']}
{'items': ['a4']}
INVALID_ARGUMENT batch must be positive
```

```python solution id=batches
DATA = [f"{p}{i}" for p in ("a", "b") for i in range(5)]

def list_stream(request, context):
    if request["batch"] <= 0:
        context.abort(StatusCode.INVALID_ARGUMENT, "batch must be positive")
    matches = [d for d in DATA if d.startswith(request["prefix"])]
    for i in range(0, len(matches), request["batch"]):
        yield {"items": matches[i:i + request["batch"]]}

server = Server()
server.add("/demo.v1.Demo/List", UNARY_STREAM, list_stream)
List = Channel(server).unary_stream("/demo.v1.Demo/List")
for msg in List({"prefix": "a", "batch": 2}):
    print(msg)
try:
    list(List({"prefix": "a", "batch": 0}))
except RpcError as e:
    print(e.code.name, e.details)
```

Notice the error only surfaces when the client starts iterating: a generator handler runs lazily. In grpcio the
same is true: the error arrives when you iterate the response, not when you call the stub.

## Exercise: client-streaming statistics

Implement `stats(request_iterator, context)` returning `{"count", "mean", "max"}` (mean rounded to 2 decimals) of
the `value` fields; an empty stream returns `{"count": 0, "mean": 0.0, "max": None}`.

```python exercise id=stats
def stats(request_iterator, context):
    # TODO
    return {}

server = Server()
server.add("/demo.v1.Demo/Stats", STREAM_UNARY, stats)
Stats = Channel(server).stream_unary("/demo.v1.Demo/Stats")
print(Stats({"value": v} for v in [3, 9, 4.5]))
print(Stats(iter([])))
```

```text expect id=stats
{'count': 3, 'mean': 5.5, 'max': 9}
{'count': 0, 'mean': 0.0, 'max': None}
```

```python solution id=stats
def stats(request_iterator, context):
    values = [m["value"] for m in request_iterator]
    if not values:
        return {"count": 0, "mean": 0.0, "max": None}
    return {"count": len(values), "mean": round(sum(values) / len(values), 2), "max": max(values)}

server = Server()
server.add("/demo.v1.Demo/Stats", STREAM_UNARY, stats)
Stats = Channel(server).stream_unary("/demo.v1.Demo/Stats")
print(Stats({"value": v} for v in [3, 9, 4.5]))
print(Stats(iter([])))
```

## Interview check

**Q: When would you use server streaming instead of a paginated unary List?**
> For live feeds and subscriptions (prices, events, log tailing), or for large result sets the client processes incrementally where pagination round trips would add latency. Paginated unary is simpler to retry, cache and load-balance, so keep List paginated for normal CRUD.

**Q: How does a deadline interact with a long stream?**
> The deadline bounds the whole call, so a stream with a 5 s deadline dies after 5 s even if messages are flowing. Long-lived streams use a long or no deadline, keepalive pings, application-level heartbeats and client cancellation, and the client must reconnect and resume (with a resume token or offset) when the stream ends.

**Q: How do you upload a large file over gRPC?**
> Client streaming: a first message with metadata (name, size, checksum), then chunks of e.g. 64 KiB-1 MiB as `bytes`, with the server validating size and checksum and returning one response. Make it resumable with an upload id and offsets, or upload to object storage directly with a signed URL.

**Q: How does a grpc-go server notice the client went away during a stream?**
> `stream.Context().Done()` closes with `context.Canceled` or `DeadlineExceeded`, and `Send` returns an error. Handlers must select on it and return, or they leak goroutines and keep producing data no one reads.

**Q: Are messages in a stream ordered and reliable?**
> Yes, within one stream, messages arrive in order without loss (HTTP/2 over TCP). There is no ordering across different calls, and if the stream fails midway the client does not know which messages the server processed, so design resumption and idempotency explicitly.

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
