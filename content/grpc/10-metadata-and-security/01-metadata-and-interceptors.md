---
title: Metadata and interceptors
description: Request metadata, response headers and trailers, -bin keys, and client and server interceptor chains for logging, auth, request ids and default deadlines, with the real grpcio, Go, Java and Node APIs.
minutes: 17
objectives:
  - Send and read metadata, initial headers and trailing metadata
  - Build server and client interceptor chains and reason about their order
  - Implement cross-cutting concerns (auth, request id, logging, default deadline) as interceptors
---

## Explain it like I'm 10

Metadata is extra key and value information sent with a call, such as a login token or a request ID. Interceptors are small pieces of code that wrap every call, so you can add logging, checks or defaults in one place.

Think of airport security. Your passport and boarding pass are metadata: they are not your luggage, but they travel with you. Interceptors are the checkpoints every passenger walks through: check-in, security, passport control. Each one does one job and passes you on.

Tiny example: the client sends metadata authorization: Bearer abc and x-request-id: 42. On the server, one interceptor logs the method and time, another makes sure there is a request ID, and a third checks the token. On the client, an interceptor can add a default deadline if the caller forgot one. Keys ending in -bin carry binary values.

Validation rules, like "email must look like an email", can also run in an interceptor.

Words to know:
- **Metadata**: key and value pairs sent with a call.
- **Headers / trailers**: metadata sent at the start, and at the end, of a response.
- **-bin key**: a metadata key whose value is binary data.
- **Interceptor**: code that wraps each call, like middleware.
- **Interceptor chain**: several interceptors run in order.
- **protovalidate**: a library for declaring validation rules in .proto files.

## Metadata

Metadata is a multimap of key/value pairs carried as HTTP/2 headers: **request metadata** (client to server),
**initial metadata** (server response headers) and **trailing metadata** (with the status).

* Keys are case-insensitive and normalized to lowercase; `grpc-` prefixed keys are reserved.
* Values are ASCII strings, unless the key ends in **`-bin`**: then the value is arbitrary bytes, base64 on the
  wire (the library encodes and decodes for you).
* Keys may repeat (it is a multimap). Keep metadata small: it is uncompressed per call unless HPACK can index it.

```python
# grpcio
response, call = stub.GetUser.with_call(req, metadata=[("authorization", "Bearer t0k"), ("x-request-id", "r-1"),
                                                         ("trace-ctx-bin", b"\x01\x02")])
print(call.initial_metadata(), call.trailing_metadata())
# in the servicer
dict(context.invocation_metadata()).get("x-request-id")
context.send_initial_metadata([("x-served-by", "pod-7")])
context.set_trailing_metadata([("x-cost-units", "3")])
```

```go
// grpc-go
ctx = metadata.AppendToOutgoingContext(ctx, "authorization", "Bearer t0k", "x-request-id", "r-1")
var header, trailer metadata.MD
resp, err := client.GetUser(ctx, req, grpc.Header(&header), grpc.Trailer(&trailer))
// server
md, _ := metadata.FromIncomingContext(ctx)
grpc.SetHeader(ctx, metadata.Pairs("x-served-by", "pod-7"))
grpc.SetTrailer(ctx, metadata.Pairs("x-cost-units", "3"))
```

## Interceptors = middleware

An interceptor wraps every call: it can read or modify metadata and the request, short-circuit with an error,
time the call, and inspect the response or status. They compose into a chain; **the first registered is the
outermost** in grpcio, grpc-go (`grpc.ChainUnaryInterceptor(a, b)` runs a then b) and grpc-java (where, careful,
`ServerInterceptors.intercept(service, a, b)` makes **b** the outermost; the last added runs first).

```python run
LOG = []

def logging_icpt(method, request, context, call_next):
    LOG.append(f"log: -> {method}")
    try:
        resp = call_next(request, context)
        LOG.append(f"log: <- {method} OK")
        return resp
    except RpcError as e:
        LOG.append(f"log: <- {method} {e.code.name}")
        raise

def request_id_icpt(method, request, context, call_next):
    md = dict(context.invocation_metadata())
    context.request_id = md.get("x-request-id", "generated-0001")
    resp = call_next(request, context)
    context.set_trailing_metadata([("x-request-id", context.request_id)])
    return resp

def auth_icpt(method, request, context, call_next):
    if method.startswith("/grpc.health.v1."):          # health checks skip auth
        return call_next(request, context)
    token = dict(context.invocation_metadata()).get("authorization", "")
    if token != "Bearer good":
        context.abort(StatusCode.UNAUTHENTICATED, "missing or invalid token")
    return call_next(request, context)

def get_user(request, context):
    LOG.append(f"handler: request_id={context.request_id}")
    return {"name": request["name"]}

server = Server(interceptors=[logging_icpt, request_id_icpt, auth_icpt])
server.add("/acme.users.v1.UserService/GetUser", UNARY_UNARY, get_user)
GetUser = Channel(server).unary_unary("/acme.users.v1.UserService/GetUser")

print(GetUser({"name": "users/1"}, metadata=[("authorization", "Bearer good"), ("x-request-id", "r-42")]))
try:
    GetUser({"name": "users/1"})
except RpcError as e:
    print("error:", e.code.name)
print("\n".join(LOG))
```

Order matters: logging is outermost so it records auth failures too; auth runs before the handler; and the
request-id interceptor runs before auth, so even rejected calls are traceable.

## Validation as an interceptor: protovalidate

proto3 has no `required`, so request validation is code. The modern standard is **protovalidate** (from Buf, the
successor of `protoc-gen-validate`): constraints are annotations in the proto, evaluated at runtime from the
descriptor (CEL expressions), with libraries for Go, Java, Python, C++ and TypeScript.

```protobuf
import "buf/validate/validate.proto";
message CreateBookRequest {
  string parent = 1 [(buf.validate.field).string.pattern = "^publishers/[a-z0-9-]+$"];
  Book book = 2 [(buf.validate.field).required = true];
  int32 page_size = 3 [(buf.validate.field).int32 = {gte: 0, lte: 1000}];
}
```

```go
// grpc-go: one interceptor validates every request (go-grpc-middleware's protovalidate interceptor)
v, _ := protovalidate.New()
s := grpc.NewServer(grpc.ChainUnaryInterceptor(protovalidate_middleware.UnaryServerInterceptor(v)))
```

The interceptor returns INVALID_ARGUMENT (ideally with `BadRequest` field violations) before the handler runs, and
because the rules live in the schema, clients and gateways can run the same checks. Put it inside auth (do not
spend CPU validating unauthenticated calls) and outside the handler.

## Client interceptors

A client interceptor wraps outgoing calls: inject auth and tracing headers, apply a **default deadline** when the
caller forgot one, add client-side metrics, or implement retries (prefer the built-in retry policy, module 11).

```python
# grpcio client interceptor
class DefaultDeadline(grpc.UnaryUnaryClientInterceptor):
    def intercept_unary_unary(self, continuation, client_call_details, request):
        if client_call_details.timeout is None:
            # grpcio's details object is a namedtuple internally; the documented pattern is to build your own
            # namedtuple subclass of grpc.ClientCallDetails with the changed field
            client_call_details = client_call_details._replace(timeout=2.0)
        return continuation(client_call_details, request)

channel = grpc.intercept_channel(grpc.insecure_channel("localhost:50051"), DefaultDeadline())

# grpcio server interceptor (sees the method name and metadata, wraps the handler)
class AuthInterceptor(grpc.ServerInterceptor):
    def intercept_service(self, continuation, handler_call_details):
        md = dict(handler_call_details.invocation_metadata)
        if md.get("authorization") != "Bearer good":
            return grpc.unary_unary_rpc_method_handler(
                lambda req, ctx: ctx.abort(grpc.StatusCode.UNAUTHENTICATED, "bad token"))
        return continuation(handler_call_details)

server = grpc.server(futures.ThreadPoolExecutor(8), interceptors=[AuthInterceptor()])
```

```go
// grpc-go
func logUnary(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
	start := time.Now()
	resp, err := handler(ctx, req)
	log.Printf("%s %s %v", info.FullMethod, status.Code(err), time.Since(start))
	return resp, err
}
s := grpc.NewServer(grpc.ChainUnaryInterceptor(logUnary, authUnary), grpc.ChainStreamInterceptor(logStream))
conn, _ := grpc.NewClient(target, grpc.WithChainUnaryInterceptor(clientTimeout))
```

```java
// grpc-java
ServerInterceptor auth = new ServerInterceptor() {
  public <Q, R> ServerCall.Listener<Q> interceptCall(ServerCall<Q, R> call, Metadata headers, ServerCallHandler<Q, R> next) {
    String token = headers.get(Metadata.Key.of("authorization", Metadata.ASCII_STRING_MARSHALLER));
    if (!"Bearer good".equals(token)) { call.close(Status.UNAUTHENTICATED, new Metadata()); return new ServerCall.Listener<>() {}; }
    return next.startCall(call, headers);
  }
};
```

Node `@grpc/grpc-js` supports client interceptors (`interceptors: [fn]` in call options) and, in recent versions,
server interceptors passed to the `Server` constructor. Streaming interceptors are separate interfaces in every
language (they wrap the stream object rather than a single request).

## Exercise: a client interceptor chain

Implement two client interceptors with the signature `icpt(method, request, metadata, timeout, call_next)`:
`default_deadline` (sets timeout to 1000 when None) and `inject_auth` (appends `("authorization", "Bearer good")`
if absent). Chain them with `chain(interceptors, final)` where the first interceptor is outermost.

```python exercise id=client
def echo_md(request, context):
    md = dict(context.invocation_metadata())
    return {"auth": md.get("authorization"), "remaining": context.time_remaining()}

server = Server(); server.add("/Echo", UNARY_UNARY, echo_md)
raw = Channel(server).unary_unary("/Echo")

def default_deadline(method, request, metadata, timeout, call_next):
    # TODO
    return call_next(method, request, metadata, timeout)

def inject_auth(method, request, metadata, timeout, call_next):
    # TODO
    return call_next(method, request, metadata, timeout)

def chain(interceptors, final):
    # TODO: return f(method, request, metadata, timeout) applying interceptors outermost-first
    return final

def final(method, request, metadata, timeout):
    return raw(request, timeout=timeout, metadata=metadata)

call = chain([default_deadline, inject_auth], final)
CLOCK.now = 0
print(call("/Echo", {}, [], None))
print(call("/Echo", {}, [("authorization", "Bearer other")], 250))
```

```text expect id=client
{'auth': 'Bearer good', 'remaining': 1000}
{'auth': 'Bearer other', 'remaining': 250}
```

```python solution id=client
def echo_md(request, context):
    md = dict(context.invocation_metadata())
    return {"auth": md.get("authorization"), "remaining": context.time_remaining()}

server = Server(); server.add("/Echo", UNARY_UNARY, echo_md)
raw = Channel(server).unary_unary("/Echo")

def default_deadline(method, request, metadata, timeout, call_next):
    return call_next(method, request, metadata, 1000 if timeout is None else timeout)

def inject_auth(method, request, metadata, timeout, call_next):
    if not any(k == "authorization" for k, _ in metadata):
        metadata = list(metadata) + [("authorization", "Bearer good")]
    return call_next(method, request, metadata, timeout)

def chain(interceptors, final):
    call = final
    for icpt in reversed(interceptors):
        call = (lambda i, nxt: (lambda m, r, md, t: i(m, r, md, t, nxt)))(icpt, call)
    return call

def final(method, request, metadata, timeout):
    return raw(request, timeout=timeout, metadata=metadata)

call = chain([default_deadline, inject_auth], final)
CLOCK.now = 0
print(call("/Echo", {}, [], None))
print(call("/Echo", {}, [("authorization", "Bearer other")], 250))
```

## Interview check

**Q: What is metadata and what are its constraints?**
> Key/value pairs sent as HTTP/2 headers (request, response headers, trailers). Keys are lowercase ASCII, `grpc-` is reserved, values are ASCII unless the key ends in `-bin` (binary, base64 on the wire). Total size is bounded by header limits (often 8-16 KiB), so keep it small.

**Q: What would you put in interceptors?**
> Cross-cutting concerns: authentication and authorization, request ids and tracing context propagation, logging, metrics and latency histograms, default deadlines, panic or exception recovery, validation (protovalidate), rate limiting. Business logic stays in handlers.

**Q: In what order do interceptors run?**
> In grpcio and grpc-go chains the first registered is the outermost (it sees the request first and the response last). In grpc-java `ServerInterceptors.intercept` the last one added runs first. Put recovery and logging outermost and auth before anything expensive.

**Q: Why are streaming interceptors different?**
> A unary interceptor sees one request and one response. A streaming interceptor wraps the stream object and must intercept each `Send`/`Recv` (or `onNext`) to observe messages, and it cannot know the outcome until the stream ends.

**Q: How do you propagate a trace id through a gRPC call chain?**
> A client interceptor injects W3C `traceparent` (or a `-bin` header) from the current context; a server interceptor extracts it into the request context; outgoing calls made with that context carry it on. OpenTelemetry's gRPC instrumentation does exactly this.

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
