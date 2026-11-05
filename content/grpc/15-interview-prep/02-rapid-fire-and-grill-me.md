---
title: Rapid-fire drill and a grill-me mock round
description: Thirty quick questions with one-line answers, then a mock interview where every answer triggers a harder follow-up, from varints to xDS.
minutes: 20
objectives:
  - Answer short factual gRPC questions instantly
  - Survive a chain of escalating follow-ups on one topic
  - Spot the subtle wrong answers interviewers listen for
---

## Explain it like I'm 10

This lesson is two kinds of practice. Rapid fire: thirty quick questions with one-line answers. Grill me: a mock interview where each answer leads to a harder question, from tiny wire details to large-scale load balancing.

Think of sports training. Rapid fire is quick passing drills. The grill is a coach who keeps adding a defender each time you get past one, until you find your limit.

Tiny example: rapid fire asks "What wire type is a string?" Answer: length-delimited, type 2. The grill might start at "How are integers encoded?", then go to "Why are negative int32 values 10 bytes?", then "What would you use instead?", then "How would you change an existing field safely?".

Words to know:
- **Rapid fire**: short questions with fast answers.
- **Grill me**: a chain of escalating follow-up questions.
- **Escalating**: each question going one level deeper.
- **Varint to xDS**: the range from wire-level encoding to control-plane load balancing.

## Rapid fire

```python run
RAPID = [
    ("Default max receive message size?", "4 MiB"),
    ("Tag byte for field 1, varint?", "0x08"),
    ("Tag for field 16, wire type 0?", "0x80 0x01"),
    ("Largest field number?", "536,870,911 (2^29 - 1)"),
    ("Reserved implementation range?", "19000-19999"),
    ("Bytes for int32 -1?", "10"),
    ("Bytes for sint32 -1?", "1 (ZigZag 1)"),
    ("Wire type of double?", "1 (I64)"),
    ("Wire type of packed repeated int32?", "2 (LEN)"),
    ("Where is grpc-status sent?", "HTTP/2 trailers (or Trailers-Only)"),
    ("HTTP :status of a failed gRPC call?", "200 (usually)"),
    ("Length prefix endianness?", "big-endian, 4 bytes after a 1-byte flag"),
    ("grpc-timeout for 250 ms in grpc-go?", "250000u"),
    ("Default deadline?", "none"),
    ("Retry maxAttempts cap?", "5"),
    ("Default LB policy?", "pick_first"),
    ("Keepalive enforcement default min interval?", "5 minutes"),
    ("GOAWAY code for excessive pings?", "ENHANCE_YOUR_CALM (too_many_pings)"),
    ("Health service name?", "grpc.health.v1.Health"),
    ("Check on unknown service returns?", "NOT_FOUND"),
    ("Kubernetes gRPC probes GA in?", "1.27"),
    ("Who can't do client streaming?", "browsers via gRPC-Web"),
    ("gRPC-Web trailer frame flag?", "0x80"),
    ("Binary metadata key suffix?", "-bin"),
    ("Rich error trailer?", "grpc-status-details-bin"),
    ("JSON form of int64?", "string"),
    ("Enum zero value convention?", "<ENUM>_UNSPECIFIED"),
    ("Edition 2023 default presence?", "EXPLICIT"),
    ("Unknown method path returns?", "UNIMPLEMENTED"),
    ("Stream id parity for client streams?", "odd"),
]
for i, (q, a) in enumerate(RAPID, 1):
    print(f"{i:>2}. {q:<46} {a}")
```

## Grill me: one topic, escalating

Cover the answers and go round by round. The interviewer stops when you are wrong; staff candidates get to round 6.

**Round 1. "We added a field to a message. Is that safe?"**
> Yes: old readers skip the unknown number and keep it as an unknown field, new readers see the default for old data.

**Round 2. "An old service in the middle parses and re-serializes the message. Is the new field lost?"**
> Not in modern runtimes: unknown fields are preserved and re-serialized (proto3 since 3.5). It is lost if the service converts to JSON, copies field by field, or applies a field mask that only copies known paths.

**Round 3. "The new field is a `bool enable_fraud_checks = 9;` defaulting to false. Problem?"**
> Old writers never set it, so every message from them reads as false: fraud checks off. Defaults must be safe; invert the meaning (`skip_fraud_checks`) or use an enum with UNSPECIFIED and treat unspecified as on.

**Round 4. "Later the team deletes field 9 and a year after that adds `string coupon = 9;`. What happens?"**
> Old data and old clients still send field 9 as a varint (bool). New readers see a wire-type mismatch: the record is treated as unknown and `coupon` reads empty, so no crash, but meaning is ambiguous, and if the old type had been a string it would be silently misread. They should have reserved 9 and the name; buf breaking would have caught the deletion.

**Round 5. "How would you have caught it in CI, and what can CI not catch?"**
> `buf breaking --against` main or the BSR with FILE or WIRE_JSON rules (deleted field without reservation, type changes, renumbering). It cannot catch semantic changes: units, meanings, default inversions; those need review checklists, contract tests and golden fixtures.

**Round 6. "These messages are also stored in Kafka for 30 days and replayed. What else changes in your plan?"**
> Compatibility now spans stored data, not just live clients: readers must handle every schema version in retention, so use a schema registry with compatibility mode (backward or full transitive), never reuse numbers even after code is gone, and test new consumers against archived samples.

## Grill me: load balancing

1. "Why is traffic uneven across our gRPC pods?" (L4 pins connections.)
2. "We switched to round_robin and it is still uneven." (The target resolves to the ClusterIP: use a headless Service; or the client is not re-resolving.)
3. "Now new pods take minutes to get traffic." (DNS re-resolution only on reconnect or rate-limited refresh: set `max_connection_age`, or use xDS.)
4. "One pod is slow and drags p99 up." (round_robin ignores load: least_request or weighted_round_robin with ORCA, outlier detection.)
5. "With max_connection_age at 1 minute we see latency spikes." (Reconnection storms and handshakes: use 5-30 minutes with jitter and a grace period.)

## Exercise: grade the answers

Each candidate answer is scored by keywords. Write `score(answer, required, forbidden)` returning
`"pass"` if every required keyword appears (case-insensitive) and no forbidden one does, else `"fail: missing X"`
(the first missing keyword in list order) or `"fail: said X"` (the first forbidden one present, checked first).

```python exercise id=grade
def score(answer, required, forbidden):
    # TODO
    return "?"

cases = [
    ("Set a deadline on every call and propagate the remaining budget downstream", ["deadline", "propagate"], ["default deadline of"]),
    ("gRPC has a default deadline of 30s so it is fine", ["deadline"], ["default deadline of"]),
    ("Use a headless service and round_robin", ["headless", "round_robin", "max_connection_age"], []),
    ("Reserve the number and the NAME of deleted fields", ["reserve", "name"], ["renumber"]),
]
for answer, req, forb in cases:
    print(score(answer, req, forb))
```

```text expect id=grade
pass
fail: said default deadline of
fail: missing max_connection_age
pass
```

```python solution id=grade
def score(answer, required, forbidden):
    text = answer.lower()
    for word in forbidden:
        if word.lower() in text:
            return f"fail: said {word}"
    for word in required:
        if word.lower() not in text:
            return f"fail: missing {word}"
    return "pass"

cases = [
    ("Set a deadline on every call and propagate the remaining budget downstream", ["deadline", "propagate"], ["default deadline of"]),
    ("gRPC has a default deadline of 30s so it is fine", ["deadline"], ["default deadline of"]),
    ("Use a headless service and round_robin", ["headless", "round_robin", "max_connection_age"], []),
    ("Reserve the number and the NAME of deleted fields", ["reserve", "name"], ["renumber"]),
]
for answer, req, forb in cases:
    print(score(answer, req, forb))
```

## Interview check

**Q: A candidate says "gRPC retries failed calls automatically". What is right and wrong about it?**
> Transparent retries happen only when the request provably never reached the server application. Configured retries require a `retryPolicy` in the service config, apply only to listed codes, only before the call commits, within maxAttempts (max 5) and the deadline, and subject to throttling.

**Q: "Protobuf is self-describing." Correct?**
> No. The wire carries only field numbers and wire types; you need the schema (descriptors) to interpret it. Reflection, `Any` type URLs and schema registries exist for that reason.

**Q: "Streaming is always faster than unary." Correct?**
> No. Streams save per-call overhead for high message rates on one flow, but pin to one backend, lose per-message deadlines, statuses and retries, and complicate deploys. For ordinary request/response, unary with a reused channel is fast enough and operationally simpler.

**Q: "Just raise max message size to 1 GB." Response?**
> Large messages are fully buffered and parsed in memory on both sides, hurt latency and GC, hog flow-control windows and can OOM. Stream in chunks or put blobs in object storage and pass references.

**Q: "We use DEADLINE_EXCEEDED retries for payments." Response?**
> Dangerous: the payment may have succeeded server-side. Only retry with an idempotency key the server deduplicates on, and prefer retrying UNAVAILABLE, where the request likely never ran.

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
