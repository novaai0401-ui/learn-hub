---
title: Status codes
description: All 17 gRPC status codes, which ones the library generates versus the application, how to choose between look-alike codes, retryability, and the HTTP-to-gRPC mapping.
minutes: 15
objectives:
  - Recite the status codes and pick the right one for a failure
  - Separate codes the framework produces from codes applications should return
  - Decide which codes are safe to retry
---

## Explain it like I'm 10

Every gRPC call ends with a status code, one of 17 standard values. They tell the client what went wrong and whether trying again might help. Some are produced by the library, others by your own code.

Think of a set of coloured cards a referee holds up. Green is OK. Others say "you asked for something that does not exist", "you are not allowed", "too slow, time ran out", "the pitch is closed right now". The client reads the card and decides whether to try again.

Tiny example: OK (0) is success. NOT_FOUND for a missing order. INVALID_ARGUMENT for a bad email. PERMISSION_DENIED when logged in but not allowed, UNAUTHENTICATED when not logged in. UNAVAILABLE often means "try again soon". DEADLINE_EXCEEDED means time ran out. Mixing up FAILED_PRECONDITION, ABORTED and UNAVAILABLE changes whether clients should retry.

Words to know:
- **Status code**: the number and name that ends every call.
- **OK**: the call succeeded.
- **Library-generated vs application code**: codes gRPC itself sets, versus codes your handler chooses.
- **Retryable**: a failure that may succeed if tried again.
- **UNAVAILABLE / DEADLINE_EXCEEDED**: service temporarily unreachable, and time ran out.
- **HTTP-to-gRPC mapping**: how an HTTP error like 503 becomes a gRPC code.

## The codes

| # | Code | Meaning | Typically produced by |
|---|---|---|---|
| 0 | OK | success | |
| 1 | CANCELLED | the caller cancelled | library (client cancel, or propagated) |
| 2 | UNKNOWN | unknown error, e.g. an uncaught server exception or an unmappable status | library or app |
| 3 | INVALID_ARGUMENT | the request is invalid regardless of system state | app |
| 4 | DEADLINE_EXCEEDED | the deadline expired before the operation completed (it may have succeeded!) | library |
| 5 | NOT_FOUND | the entity does not exist | app |
| 6 | ALREADY_EXISTS | create of an existing entity | app |
| 7 | PERMISSION_DENIED | authenticated but not allowed | app / auth interceptor |
| 8 | RESOURCE_EXHAUSTED | quota or rate limit, out of memory, message too large | app or library |
| 9 | FAILED_PRECONDITION | system not in the required state (non-empty directory, wrong etag in some APIs) | app |
| 10 | ABORTED | concurrency conflict, transaction aborted; retry at a higher level | app |
| 11 | OUT_OF_RANGE | past the valid range (read past EOF, page beyond end) | app |
| 12 | UNIMPLEMENTED | method not implemented or unknown | library (unknown path) or app |
| 13 | INTERNAL | an invariant broke; serious | library (protocol errors) or app |
| 14 | UNAVAILABLE | transient: server down, connection failed, overloaded; retry with backoff | library mostly |
| 15 | DATA_LOSS | unrecoverable data loss or corruption | app |
| 16 | UNAUTHENTICATED | missing or invalid credentials | auth layer |

Tie-breakers from the official guidance (`statuscodes.md` and `google/rpc/code.proto`):

* **FAILED_PRECONDITION vs ABORTED vs UNAVAILABLE**: retry the single call → UNAVAILABLE; retry at a higher level
  (re-read, then read-modify-write) → ABORTED; do not retry until the state is fixed → FAILED_PRECONDITION.
* **INVALID_ARGUMENT vs OUT_OF_RANGE**: OUT_OF_RANGE when the value might be valid later (iterating past the end).
* **NOT_FOUND vs PERMISSION_DENIED**: returning NOT_FOUND for a resource the caller may not see avoids leaking
  existence.
* **Never return OK with an error in the body**, and avoid UNKNOWN and INTERNAL for business errors.

The library itself never generates INVALID_ARGUMENT, NOT_FOUND, ALREADY_EXISTS, FAILED_PRECONDITION, ABORTED,
OUT_OF_RANGE or DATA_LOSS: those come from applications, which is why they are safe signals about business logic.

## Retryability

```python run
RETRYABLE = {"UNAVAILABLE"}                        # safe for any call: the request probably was not processed
CONDITIONAL = {"DEADLINE_EXCEEDED", "RESOURCE_EXHAUSTED", "ABORTED", "INTERNAL", "UNKNOWN"}

def retry_advice(code, idempotent):
    if code in RETRYABLE:
        return "retry with backoff"
    if code in CONDITIONAL:
        if code == "ABORTED":
            return "retry the whole read-modify-write"
        if code == "RESOURCE_EXHAUSTED":
            return "retry after RetryInfo delay, if quota (not message size)"
        return "retry only if idempotent" if idempotent else "do not retry"
    return "do not retry"

for code in ["UNAVAILABLE", "DEADLINE_EXCEEDED", "ABORTED", "INVALID_ARGUMENT", "RESOURCE_EXHAUSTED", "INTERNAL"]:
    print(f"{code:<20} idempotent: {retry_advice(code, True):<40} non-idempotent: {retry_advice(code, False)}")
```

DEADLINE_EXCEEDED is the trap: the server may have **completed** the operation. Retrying a non-idempotent
`Transfer` after a deadline can execute it twice.

## HTTP status to gRPC code

When a call fails before reaching a gRPC server (a proxy, LB or ingress returns plain HTTP), clients synthesize a
code from the HTTP status (`http-grpc-status-mapping.md`):

| HTTP | gRPC |
|---|---|
| 400 Bad Request | INTERNAL |
| 401 Unauthorized | UNAUTHENTICATED |
| 403 Forbidden | PERMISSION_DENIED |
| 404 Not Found | UNIMPLEMENTED |
| 429, 502, 503, 504 | UNAVAILABLE |
| anything else | UNKNOWN |

## Exercise: map HTTP failures

Implement `from_http(status)` per the table above, and `classify(code)` returning `"client"` for codes caused by the
caller's request (INVALID_ARGUMENT, NOT_FOUND, ALREADY_EXISTS, PERMISSION_DENIED, UNAUTHENTICATED,
FAILED_PRECONDITION, OUT_OF_RANGE), `"transient"` for UNAVAILABLE, DEADLINE_EXCEEDED, RESOURCE_EXHAUSTED and
ABORTED, and `"server"` otherwise.

```python exercise id=http
def from_http(status):
    # TODO
    return "UNKNOWN"

def classify(code):
    # TODO
    return "server"

for s in [400, 401, 403, 404, 429, 500, 502, 503, 504]:
    code = from_http(s)
    print(s, code, classify(code))
```

```text expect id=http
400 INTERNAL server
401 UNAUTHENTICATED client
403 PERMISSION_DENIED client
404 UNIMPLEMENTED server
429 UNAVAILABLE transient
500 UNKNOWN server
502 UNAVAILABLE transient
503 UNAVAILABLE transient
504 UNAVAILABLE transient
```

```python solution id=http
def from_http(status):
    table = {400: "INTERNAL", 401: "UNAUTHENTICATED", 403: "PERMISSION_DENIED", 404: "UNIMPLEMENTED",
             429: "UNAVAILABLE", 502: "UNAVAILABLE", 503: "UNAVAILABLE", 504: "UNAVAILABLE"}
    return table.get(status, "UNKNOWN")

def classify(code):
    if code in {"INVALID_ARGUMENT", "NOT_FOUND", "ALREADY_EXISTS", "PERMISSION_DENIED", "UNAUTHENTICATED",
                "FAILED_PRECONDITION", "OUT_OF_RANGE"}:
        return "client"
    if code in {"UNAVAILABLE", "DEADLINE_EXCEEDED", "RESOURCE_EXHAUSTED", "ABORTED"}:
        return "transient"
    return "server"

for s in [400, 401, 403, 404, 429, 500, 502, 503, 504]:
    code = from_http(s)
    print(s, code, classify(code))
```

## Interview check

**Q: Which status codes are safe to retry automatically?**
> UNAVAILABLE in general, since it signals the request was likely not processed (connection refused, server shutting down). Others only with care: DEADLINE_EXCEEDED and INTERNAL only for idempotent calls, RESOURCE_EXHAUSTED after a backoff if it is quota, ABORTED by repeating the whole transaction. Never retry INVALID_ARGUMENT or PERMISSION_DENIED.

**Q: FAILED_PRECONDITION vs ABORTED vs UNAVAILABLE?**
> If the client can retry just this call, UNAVAILABLE; if it must retry at a higher level (re-read and re-apply), ABORTED; if it must not retry until the system state is fixed (delete a non-empty folder), FAILED_PRECONDITION.

**Q: What does a client see when the server throws an uncaught exception?**
> UNKNOWN (grpcio: "Exception calling application: ..."; Go servers return whatever error, mapped to UNKNOWN unless it carries a status). Log the stack trace server-side; never leak it to clients.

**Q: Why might you see UNIMPLEMENTED though the method exists?**
> The request hit a server that does not have it: wrong service or package name (method path mismatch), an old server version during rollout, a proxy that answered 404 (mapped to UNIMPLEMENTED), or gRPC-Web traffic reaching a server without a gRPC-Web translator.

**Q: Why is DEADLINE_EXCEEDED dangerous for non-idempotent operations?**
> The deadline is a client-side give-up; the server may still finish the work, or have finished it just before. Retrying blindly can double-charge. Use idempotency keys so a retry is deduplicated.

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
