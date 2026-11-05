---
title: Observability - OpenTelemetry, metrics, logs and channelz
description: RED metrics per method, trace context propagation through metadata, OpenTelemetry instrumentation for grpcio, grpc-go and grpc-java, the per-attempt vs per-call distinction, channelz, and debug logging switches.
minutes: 16
objectives:
  - Instrument gRPC clients and servers with OpenTelemetry
  - Compute RED metrics per method and status from call records
  - Use channelz and debug environment variables to diagnose connection problems
---

## Explain it like I'm 10

Running gRPC in production means knowing how each method behaves: how many calls, how many errors, how slow. Traces show the path of a call through services. gRPC also has built-in debug tools for looking inside channels.

Think of a train network's control room. Screens show how many trains run on each line, how many are late, and how late (metrics). Each train has an ID so you can follow its journey across lines (traces). Engineers can also open a hatch to inspect a single train's engine (channelz).

Tiny example: for method /shop.Orders/GetOrder you track rate 200 per second, errors 1 percent, p99 duration 80 ms. Trace context travels in metadata so the payments service's span joins the same trace. If a call was retried twice, per-attempt metrics show three attempts, but per-call metrics show one call.

Words to know:
- **RED metrics**: Rate, Errors and Duration.
- **Trace / span**: a request's whole journey, and one step of it.
- **Trace context**: IDs passed between services to link spans.
- **OpenTelemetry**: the standard toolkit for metrics, traces and logs.
- **Per-attempt vs per-call**: measuring each retry, or the call as a whole.
- **channelz**: a gRPC tool exposing live channel and connection details.
- **Debug logging switches**: environment settings like GRPC_TRACE for detailed logs.

## What to measure

Per method (`rpc.service`, `rpc.method`) and per **status code** (`rpc.grpc.status_code`): **R**ate, **E**rrors
(non-OK codes, split by code: UNAVAILABLE and DEADLINE_EXCEEDED mean different things), **D**uration histograms
(p50/p99), plus message sizes and, for streams, messages per stream. On the client, distinguish **per attempt**
(each retry or hedge) from **per call** (what the application experienced): gRPC's native OpenTelemetry plugin
(gRFC A66) exports `grpc.client.attempt.started`, `grpc.client.attempt.duration`, `grpc.client.call.duration`,
`grpc.server.call.started` and `grpc.server.call.duration`, among others.

## Instrumentation

```python
# Python: opentelemetry-instrumentation-grpc
from opentelemetry.instrumentation.grpc import GrpcInstrumentorServer, GrpcInstrumentorClient
GrpcInstrumentorServer().instrument()     # patches grpc.server to add an OTel interceptor
GrpcInstrumentorClient().instrument()
# or explicitly: grpc.server(executor, interceptors=[server_interceptor()])
```

```go
// Go: stats handlers (preferred over interceptors; they see every attempt and message)
srv := grpc.NewServer(grpc.StatsHandler(otelgrpc.NewServerHandler()))
conn, _ := grpc.NewClient(target, grpc.WithStatsHandler(otelgrpc.NewClientHandler()), grpc.WithTransportCredentials(creds))
```

```java
// Java: grpc-opentelemetry module (native metrics per gRFC A66)
GrpcOpenTelemetry grpcOtel = GrpcOpenTelemetry.newBuilder().sdk(openTelemetrySdk).build();
grpcOtel.registerGlobal();      // or grpcOtel.configureServerBuilder(builder) / configureChannelBuilder(...)
```

Traces propagate via metadata: the client injects W3C `traceparent` (and `tracestate`), the server extracts it,
creates a server span as a child, and calls made with that context continue the trace. Log with the trace id and
request id on every line so logs join traces.

```python run
import random

def traceparent(trace_id, span_id): return f"00-{trace_id}-{span_id}-01"

def tracing_icpt(method, request, context, call_next):
    parent = dict(context.invocation_metadata()).get("traceparent", "")
    trace_id = parent.split("-")[1] if parent else "f" * 32
    span = {"method": method, "trace_id": trace_id, "parent": parent.split("-")[2] if parent else None}
    start = CLOCK.now
    try:
        resp = call_next(request, context)
        span["status"] = "OK"
        return resp
    except RpcError as e:
        span["status"] = e.code.name
        raise
    finally:
        span["ms"] = CLOCK.now - start
        SPANS.append(span)

SPANS = []
def get_user(request, context):
    context.work(random.choice([5, 5, 5, 80]))
    if request["name"] == "users/0":
        context.abort(StatusCode.NOT_FOUND, "missing")
    return {"name": request["name"]}

random.seed(1)
server = Server(interceptors=[tracing_icpt]); server.add("/acme.users.v1.UserService/GetUser", UNARY_UNARY, get_user)
GetUser = Channel(server).unary_unary("/acme.users.v1.UserService/GetUser")
for i in range(6):
    try:
        GetUser({"name": f"users/{i % 3}"}, metadata=[("traceparent", traceparent("4bf92f3577b34da6a3ce929d0e0e4736", f"{i:016x}"))])
    except RpcError:
        pass
for s in SPANS:
    print(s)
```

## channelz and debug switches

**channelz** is a gRPC service (`grpc.channelz.v1.Channelz`) exposing live internals: channels, subchannels,
sockets, their connectivity states, calls started/succeeded/failed, last call times, and socket-level stats (streams,
flow-control windows, keepalives). Enable it (Python `grpcio-channelz`: `channelz.add_channelz_servicer(server)`; Go
`service.RegisterChannelzServiceToServer(s)`, or the `admin` package which bundles channelz and CSDS) on an
internal port and query it with grpcurl or `grpcdebug`.

```bash
GRPC_VERBOSITY=debug GRPC_TRACE=http,connectivity_state,round_robin python client.py     # C-core / Python
GRPC_GO_LOG_VERBOSITY_LEVEL=99 GRPC_GO_LOG_SEVERITY_LEVEL=info ./server                    # grpc-go
GODEBUG=http2debug=2 ./server                                                              # Go net/http2 frames
grpcurl -plaintext localhost:50052 grpc.channelz.v1.Channelz/GetTopChannels
```

## Exercise: RED metrics from spans

Given call records `(method, status, ms)`, return per method (sorted): `count`, `error_rate` (non-OK share,
rounded to 2; NOT_FOUND counts as an error here), and `p99` using nearest-rank (`ceil(0.99 * n)`-th smallest).

```python exercise id=red
import math
RECORDS = [("GetUser", "OK", 5), ("GetUser", "OK", 7), ("GetUser", "NOT_FOUND", 3), ("GetUser", "OK", 120),
           ("ListUsers", "OK", 40), ("ListUsers", "DEADLINE_EXCEEDED", 500), ("ListUsers", "OK", 35),
           ("GetUser", "OK", 6)]

def red(records):
    # TODO
    return {}

for method, stats in sorted(red(RECORDS).items()):
    print(method, stats)
```

```text expect id=red
GetUser {'count': 5, 'error_rate': 0.2, 'p99': 120}
ListUsers {'count': 3, 'error_rate': 0.33, 'p99': 500}
```

```python solution id=red
import math
RECORDS = [("GetUser", "OK", 5), ("GetUser", "OK", 7), ("GetUser", "NOT_FOUND", 3), ("GetUser", "OK", 120),
           ("ListUsers", "OK", 40), ("ListUsers", "DEADLINE_EXCEEDED", 500), ("ListUsers", "OK", 35),
           ("GetUser", "OK", 6)]

def red(records):
    out = {}
    for method in {r[0] for r in records}:
        rows = [r for r in records if r[0] == method]
        lat = sorted(r[2] for r in rows)
        errors = sum(1 for r in rows if r[1] != "OK")
        out[method] = {"count": len(rows), "error_rate": round(errors / len(rows), 2),
                       "p99": lat[math.ceil(0.99 * len(lat)) - 1]}
    return out

for method, stats in sorted(red(RECORDS).items()):
    print(method, stats)
```

In practice, decide which codes count against an SLO: client errors (NOT_FOUND, INVALID_ARGUMENT) usually do not.

## Interview check

**Q: Which metrics matter most for a gRPC service?**
> Per method and status code: request rate, error rate by code, latency histograms (server and client side), plus message sizes, active streams, and on the client per-attempt vs per-call latency to see retries. Saturation: thread pool or event loop usage, connection counts, flow-control stalls.

**Q: How does distributed tracing work across gRPC calls?**
> Interceptors or stats handlers inject the trace context (W3C `traceparent`) into outgoing metadata and extract it on the server, creating child spans with attributes `rpc.system=grpc`, `rpc.service`, `rpc.method` and the status code. Passing the context to downstream calls continues the trace.

**Q: What is channelz?**
> A built-in introspection service exposing live channel, subchannel, server and socket state: connectivity, call counts, failures, last activity, flow-control windows. It answers "is my client connected to all backends and which are failing?" without restarting with debug logs.

**Q: Why record both per-attempt and per-call metrics?**
> With retries and hedging, the application sees one call while the network sees several attempts. Per-call latency is user-facing; per-attempt shows backend health and retry amplification. A rising attempts-per-call ratio is an early warning.

**Q: How do you debug a client that cannot connect?**
> Check channel state (channelz or `channel_ready_future` with a timeout), enable `GRPC_VERBOSITY=debug GRPC_TRACE=...` (C-core) or grpc-go's log env vars, test the endpoint with grpcurl (plaintext vs TLS, authority/SNI), check DNS resolution, ALPN `h2` on any TLS proxy, and whether a proxy speaks HTTP/2 upstream.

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
