---
title: The top 20 gRPC interview questions
description: Twenty questions that come up again and again in senior and staff interviews, each with a model answer, the follow-up an interviewer will ask, and where in this track it is covered.
minutes: 25
objectives:
  - Answer the 20 most common gRPC and protobuf questions with depth
  - Anticipate the follow-up question for each
  - Self-test with a status-code and compatibility drill
---

## Explain it like I'm 10

This lesson lists twenty gRPC questions that come up again and again in senior and staff interviews, each with a model answer, the follow-up an interviewer will ask, and where in the track it is covered.

Think of practising for a quiz where you know the twenty most likely questions. If you can answer each one clearly and handle the "why?" that comes next, you will be ready for almost anything.

Tiny example: "Why does gRPC load balancing break behind a normal Kubernetes Service?" Model answer: the Service balances connections, and gRPC keeps one long-lived connection, so all calls stick to one pod. Follow-up: "How do you fix it?" Use client-side round robin with a headless Service, an L7 proxy or mesh, or a max connection age.

A drill at the end tests status codes and schema compatibility.

Words to know:
- **Model answer**: a strong example answer.
- **Follow-up**: the next, deeper question.
- **Staff level**: a senior engineering level expected to reason across systems.
- **Compatibility**: whether old and new versions still work together.

Answer out loud first, then read the model answer. Each one ends with the **follow-up** a good interviewer asks.

**1. What is gRPC and why would you use it?**
> An RPC framework using Protocol Buffers as IDL and wire format over HTTP/2: generated typed clients in many languages, four call types including bidi streaming, deadlines, cancellation, metadata, pluggable auth and LB. Use it for internal, polyglot, low-latency service-to-service APIs. *Follow-up: when would you not?* Public APIs, browser-only clients without a proxy, async workflows (queues). (01/01, 01/03)

**2. Why HTTP/2?**
> Multiplexed streams on one connection, flow control, HPACK, binary framing and trailers for the status after a streamed body. *Follow-up: what does it not fix?* TCP head-of-line blocking; and long-lived connections break L4 load balancing. (01/02, 12/01)

**3. How does protobuf encode a message?**
> A sequence of records: varint tag `(field_number << 3) | wire_type` then the payload (varint, 8 bytes, 4 bytes, or length-delimited). No names, defaults omitted, fields can appear in any order. *Follow-up: decode `08 96 01`.* Field 1, varint, 150. (03/01)

**4. What makes protobuf backward and forward compatible?**
> Numbers identify fields, unknown fields are skipped by wire type and preserved, new fields default for old data. Rules: never change or reuse numbers, reserve deleted ones, only switch between compatible types. *Follow-up: what silently corrupts data?* Renumbering, int32 to sint32, reusing a number. (05/01, 05/02)

**5. proto2 vs proto3 vs Editions?**
> proto3 removed required and defaults, introduced implicit presence and open enums; `optional` came back in 3.15. Editions (2023, 2024) replace syntax versions with features like `field_presence` and `enum_type`, with 2023 defaulting to explicit presence. *Follow-up: does migrating change bytes?* No. (02/04)

**6. What is field presence and when do you use `optional`?**
> Whether "unset" is distinguishable from the default. Plain proto3 scalars cannot tell 0 from unset; `optional`, messages and oneofs can. Use it when zero is meaningful or for partial updates. *Follow-up: alternatives?* Wrappers, FieldMask. (02/04, 06/02)

**7. Explain the four RPC types with examples.**
> Unary (Get), server streaming (subscriptions, large results), client streaming (uploads, telemetry), bidi (chat, interactive sessions). *Follow-up: downsides of streams?* Pinned to one backend, no retries after the first response, need resumption, complicate deploys. (08/*)

**8. How do deadlines work and why must you set them?**
> A per-call absolute time sent as `grpc-timeout`; there is no default, so missing deadlines hang resources. Propagate the remaining budget downstream. *Follow-up: what does the server do on expiry?* Keeps running unless it checks the context; pass the context to cancel downstream work. (09/03)

**9. How does cancellation propagate?**
> The client sends RST_STREAM; the server's context is cancelled; calls made with that context are cancelled too (automatic in Go and Java). *Follow-up: why does it matter for hedging?* Losing hedges must be cheap. (09/03, 11/02)

**10. Name the status codes you use most and how to choose.**
> INVALID_ARGUMENT, NOT_FOUND, ALREADY_EXISTS, PERMISSION_DENIED, UNAUTHENTICATED, FAILED_PRECONDITION, ABORTED, RESOURCE_EXHAUSTED, UNAVAILABLE, DEADLINE_EXCEEDED, INTERNAL. *Follow-up: FAILED_PRECONDITION vs ABORTED vs UNAVAILABLE?* Do not retry, retry at a higher level, retry the call. (09/01)

**11. How do you return rich errors?**
> `google.rpc.Status` with `Any` details (BadRequest, ErrorInfo, RetryInfo, QuotaFailure...) in the `grpc-status-details-bin` trailer. *Follow-up: risks?* Header size limits, proxies dropping it, leaking DebugInfo. (09/02)

**12. How do interceptors work and what do you put in them?**
> Middleware wrapping each call (unary and stream variants, client and server). Auth, logging, metrics, tracing, default deadlines, recovery. *Follow-up: ordering?* First registered is outermost in Python and Go; last added runs first in Java's `ServerInterceptors.intercept`. (10/01)

**13. How do you secure gRPC?**
> TLS or mTLS channel credentials plus per-call tokens (call credentials), authorization by peer identity (SPIFFE) and claims in an interceptor or the mesh. *Follow-up: why no tokens on insecure channels?* Leakage; libraries refuse. (10/02)

**14. Why does gRPC break L4 load balancing, and how do you fix it?**
> One long-lived HTTP/2 connection per client multiplexes all calls, so an L4 LB pins everything to one backend. Fix with L7 proxies, a mesh, client-side round_robin over a headless Service, or proxyless xDS. *Follow-up: what about new pods?* They get nothing until clients reconnect; `max_connection_age`. (12/01-03)

**15. pick_first vs round_robin?**
> pick_first uses one connection to the first reachable address (the default); round_robin connects to all and rotates per call. *Follow-up: where do addresses come from?* The resolver: DNS (headless Service), xDS. (12/02)

**16. How do retries work in gRPC?**
> Service config `retryPolicy`: maxAttempts (capped at 5), jittered exponential backoff, retryable codes, only before the call commits, bounded by the deadline, with retry throttling and server pushback. *Follow-up: what is hedging?* Parallel attempts after a delay for tail latency, idempotent calls only. (11/01, 11/02)

**17. What are keepalives and what is `too_many_pings`?**
> HTTP/2 PINGs that detect dead connections through NATs and LBs. If the client pings more often than the server's enforcement policy allows, the server sends GOAWAY ENHANCE_YOUR_CALM. *Follow-up: what LB timeout should keepalive beat?* The idle timeout (for example AWS NLB 350 s). (11/03)

**18. How do browsers call gRPC services?**
> gRPC-Web through Envoy (or a compatible server), or Connect; trailers move into the body; only unary and server streaming. Or REST via transcoding. *Follow-up: why not native?* No access to HTTP/2 framing or trailers. (13/01, 13/02)

**19. How do you version and evolve a gRPC API?**
> Versioned packages (`v1`, `v2`), additive changes only within a version, reserved fields, deprecation, expand/contract migrations, buf lint and breaking checks in CI, and a BSR or package registry for generated code. *Follow-up: is adding an RPC breaking?* No; removing or renaming is. (02/05, 05/*)

**20. How do you test and observe gRPC services?**
> In-process servers, mocked stubs, contract tests with buf breaking and golden fixtures; OpenTelemetry spans and per-method RED metrics by status code, per-attempt vs per-call metrics, channelz, debug tracing. (14/01, 14/03)

## Drill: status codes and compatibility

```python run
QUIZ = [
    ("Client sent page_size = -5", "INVALID_ARGUMENT"),
    ("Book publishers/acme/books/9 does not exist", "NOT_FOUND"),
    ("Optimistic-lock etag mismatch on update", "ABORTED"),
    ("Delete a folder that is not empty", "FAILED_PRECONDITION"),
    ("Per-user quota of 100 req/min exceeded", "RESOURCE_EXHAUSTED"),
    ("Pod is shutting down, refused new stream", "UNAVAILABLE"),
    ("Token expired", "UNAUTHENTICATED"),
    ("Valid token, but caller lacks orders.write", "PERMISSION_DENIED"),
    ("Method not deployed on this server version", "UNIMPLEMENTED"),
    ("Checksum mismatch on stored blob", "DATA_LOSS"),
]
for i, (scenario, code) in enumerate(QUIZ, 1):
    print(f"{i:>2}. {scenario:<46} -> {code}")
```

## Exercise: compatibility verdicts

Write `verdict(change)` returning `"safe"`, `"breaking"` or `"json-breaking"` (wire safe but breaks JSON/field
masks) for these change kinds: `add_field`, `rename_field`, `renumber_field`, `int32_to_int64`, `int32_to_sint32`,
`delete_and_reserve`, `delete_without_reserve` (breaking: allows reuse), `add_enum_value`, `rename_package`,
`add_rpc`, `string_to_bytes`.

```python exercise id=verdict
def verdict(change):
    # TODO
    return "?"

for c in ["add_field", "rename_field", "renumber_field", "int32_to_int64", "int32_to_sint32", "delete_and_reserve",
          "delete_without_reserve", "add_enum_value", "rename_package", "add_rpc", "string_to_bytes"]:
    print(f"{c:<24} {verdict(c)}")
```

```text expect id=verdict
add_field                safe
rename_field             json-breaking
renumber_field           breaking
int32_to_int64           safe
int32_to_sint32          breaking
delete_and_reserve       safe
delete_without_reserve   breaking
add_enum_value           safe
rename_package           breaking
add_rpc                  safe
string_to_bytes          json-breaking
```

```python solution id=verdict
VERDICTS = {
    "add_field": "safe", "rename_field": "json-breaking", "renumber_field": "breaking",
    "int32_to_int64": "safe", "int32_to_sint32": "breaking", "delete_and_reserve": "safe",
    "delete_without_reserve": "breaking", "add_enum_value": "safe", "rename_package": "breaking",
    "add_rpc": "safe", "string_to_bytes": "json-breaking",
}

def verdict(change):
    return VERDICTS[change]

for c in ["add_field", "rename_field", "renumber_field", "int32_to_int64", "int32_to_sint32", "delete_and_reserve",
          "delete_without_reserve", "add_enum_value", "rename_package", "add_rpc", "string_to_bytes"]:
    print(f"{c:<24} {verdict(c)}")
```

`string_to_bytes` is wire compatible (both LEN, if the bytes are valid UTF-8 when read as string), but JSON writes
bytes as base64, so JSON consumers break. `int32_to_int64` is wire safe with truncation for old readers when values
exceed 32 bits, and a source change for generated code; buf's `FILE` category would flag it.

## Interview check

**Q: In one minute: what happens, end to end, when a Python client calls `stub.GetUser(req, timeout=0.5)`?**
> The stub serializes the request, the channel's LB picker chooses a READY subchannel (connecting through the resolver if needed), a new HTTP/2 stream opens with HEADERS (`:path`, `grpc-timeout: 500m`, metadata), a DATA frame carries the 5-byte prefix and protobuf; the server decodes, runs interceptors and the handler, and replies with HEADERS, DATA and trailers carrying `grpc-status`; the client parses and returns or raises `RpcError`.

**Q: What are the three most common gRPC production incidents?**
> Missing deadlines causing resource exhaustion during a dependency slowdown; load skew from L4 balancing (or new pods getting no traffic); and connection drops from idle timeouts or keepalive misconfiguration (UNAVAILABLE spikes). Schema breakages from reused field numbers are a close fourth.

**Q: How is gRPC different from Thrift?**
> Both are IDL plus codegen RPC systems. gRPC standardizes on HTTP/2 transport and protobuf, with streaming, deadlines and a rich ecosystem (xDS, meshes, gRPC-Web, OpenTelemetry). Thrift has pluggable transports and protocols but a smaller modern ecosystem.

**Q: How would you migrate a REST service to gRPC without breaking clients?**
> Write protos that model the existing resources (AIP style), implement the gRPC service, put JSON transcoding (gRPC-Gateway or Envoy) in front with `google.api.http` rules matching the old URLs, migrate internal callers to native gRPC, and retire the old REST code once traffic moves.

**Q: What is the single most important habit for gRPC reliability?**
> Setting and propagating deadlines on every call. It bounds resource usage, enables fail-fast and graceful degradation, and makes retries and hedging safe to reason about.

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
