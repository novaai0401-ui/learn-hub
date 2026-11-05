---
title: Deadlines, timeouts and cancellation propagation
description: Why every call needs a deadline, deadline vs timeout, propagating the remaining budget across service hops, cancellation propagation, and server-side checks, simulated on a virtual clock.
minutes: 17
objectives:
  - Set deadlines on every call and explain what happens when none is set
  - Propagate a shrinking deadline through a chain of services
  - Propagate cancellation so downstream work stops when the caller gives up
---

## Explain it like I'm 10

A deadline is the latest moment a client still wants an answer. Every gRPC call should have one. When one service calls another, the remaining time should be passed along, and if the client gives up, the work should stop everywhere.

Think of a pizza promised by 7 p.m. If the kitchen knows the delivery driver needs 15 minutes, it must finish by 6:45. If the customer cancels, the kitchen should stop making it instead of wasting dough. A timeout is "20 minutes from now"; a deadline is "by 7 p.m.", which stays the same however many hands it passes through.

Tiny example: the client sets a 500 ms deadline. Service A spends 100 ms and calls B with the 400 ms that is left. B checks the remaining time and gives up early if it is too short. If the client cancels, A and B both see the cancellation and stop.

Words to know:
- **Deadline**: an absolute time by which the call must finish.
- **Timeout**: a length of time from now.
- **Propagation**: passing the remaining deadline to downstream calls.
- **Cancellation**: telling every hop the result is no longer needed.
- **DEADLINE_EXCEEDED**: the status when time runs out.
- **Virtual clock**: a simulated clock used to test timing exactly.

## Deadline vs timeout

A **timeout** is a duration ("500 ms"); a **deadline** is an absolute point in time ("at 12:00:00.500"). APIs take
either (`timeout=0.5` in Python, `context.WithTimeout` / `WithDeadline` in Go, `withDeadlineAfter` in Java,
`deadline: Date.now() + 500` in Node), but the semantics are a deadline: it covers the whole call, including
connection setup, queuing, retries and server time. On the wire it travels as `grpc-timeout` (relative), so each
hop rebuilds an absolute deadline on its own clock.

**gRPC has no default deadline.** A call without one can wait forever on a hung server, holding a thread, a
connection slot and memory. "Always set a deadline" is the first rule in the grpc.io deadlines guide.

## Propagation

A server that calls other services should pass on **its remaining time**, not start a fresh timeout. Otherwise
the frontend gives up after 1 s while the backend chain keeps working for 10 s, wasting resources on answers nobody
will read. grpc-go and grpc-java propagate automatically if you pass the incoming `ctx` / `Context`; in grpcio you
compute `context.time_remaining()` and pass it as the next `timeout` yourself.

```python run
LOG = []

def make_service(name, own_work_ms, downstream=None, fixed_timeout=None):
    def handler(request, context):
        try:
            for _ in range(own_work_ms // 100):
                context.work(100)                       # 100 ms steps; raises once the deadline has passed
            LOG.append(f"{name} finished its work at t={CLOCK.now}")
        except RpcError as e:
            LOG.append(f"{name} stopped at t={CLOCK.now}: {e.code.name}")
            raise
        if downstream:
            timeout = fixed_timeout if fixed_timeout is not None else context.time_remaining()
            LOG.append(f"{name} calls downstream with timeout={timeout}ms")
            try:
                downstream({}, timeout=timeout)
            except RpcError as e:
                LOG.append(f"{name} saw downstream {e.code.name}")
                context.abort(e.code, "downstream failed")
        return {"ok": name}
    return handler

def build(fixed_timeout=None):
    servers = {n: Server() for n in "ABC"}
    chans = {n: Channel(s) for n, s in servers.items()}
    servers["C"].add("/C", UNARY_UNARY, make_service("C", 400))
    servers["B"].add("/B", UNARY_UNARY, make_service("B", 300, chans["C"].unary_unary("/C"), fixed_timeout))
    servers["A"].add("/A", UNARY_UNARY, make_service("A", 100, chans["B"].unary_unary("/B"), fixed_timeout))
    return chans["A"].unary_unary("/A")

for label, fixed in [("PROPAGATED budget", None), ("FRESH 5000 ms timeout per hop", 5000)]:
    CLOCK.now, LOG[:] = 0, []
    try:
        build(fixed)({}, timeout=600)
    except RpcError as e:
        LOG.append(f"client got {e.code.name}")
    print(label)
    for line in LOG:
        print("  " + line)
```

With propagation, C receives a 200 ms budget and stops at t=600, the moment the client's deadline passes. With a
fresh timeout per hop, C keeps working until t=800 for an answer nobody will read; under load that wasted work is
what turns a slow dependency into an outage. (In this synchronous simulation the client only observes the deadline
when the call returns; a real client gets DEADLINE_EXCEEDED exactly at 600 ms, independently of the server.)

Real code:

```python
# grpcio: propagate manually
def GetPage(self, request, context):
    remaining = context.time_remaining()          # seconds, or None if the caller set no deadline
    user = self.users.GetUser(GetUserRequest(name=request.user), timeout=min(remaining or 1.0, 1.0))
```

```go
// grpc-go: pass the incoming ctx; the deadline and cancellation flow downstream automatically
func (s *srv) GetPage(ctx context.Context, req *pb.GetPageRequest) (*pb.Page, error) {
	user, err := s.users.GetUser(ctx, &pb.GetUserRequest{Name: req.User})
	// a tighter sub-deadline is fine: ctx2, cancel := context.WithTimeout(ctx, 200*time.Millisecond)
	...
}
```

Java propagates with `io.grpc.Context` (the incoming deadline is attached to the current Context; stubs pick it up),
and Node with `{ parent: call, propagate_flags: grpc.propagate.DEADLINE | grpc.propagate.CANCELLATION }`.

## Cancellation

When a client cancels (user navigated away, a hedged sibling won, a parent deadline fired), the client sends
RST_STREAM. The server's context becomes inactive: `context.is_active()` is False and `add_callback` callbacks
fire in grpcio; `ctx.Done()` closes in Go. Servers should check it in loops and before expensive steps, and pass the
context to downstream calls so the cancellation **cascades**.

```python run
def slow_report(request, context):
    done = 0
    for chunk in range(10):
        if chunk == request["cancel_at"]:
            context.cancelled = True              # simulate the client cancelling (RST_STREAM) mid-way
        if not context.is_active():
            print(f"  server: cancelled, stopping after {done} chunks at t={CLOCK.now}")
            return {"partial": done}
        CLOCK.advance(50); done += 1
    print(f"  server: completed {done} chunks at t={CLOCK.now}")
    return {"chunks": done}

server = Server(); server.add("/Report", UNARY_UNARY, slow_report)
Report = Channel(server).unary_unary("/Report")
for cancel_at in [99, 3]:
    CLOCK.now = 0
    try:
        print("client:", Report({"cancel_at": cancel_at}))
    except RpcError as e:
        print("client:", e.code.name)
```

## Exercise: a deadline budget planner

A gateway receives a call with `budget_ms` left. It must call services in sequence, each with an estimated cost.
It reserves `reserve_ms` for its own response work. Return, for each service, the timeout to pass
(`remaining - reserve`, never below 0) and whether to `"call"` it or `"skip"` it (skip when the timeout is smaller
than the service's `min_ms`; skipping costs nothing). After a call, remaining shrinks by the service's `cost_ms`.

```python exercise id=budget
def plan(budget_ms, reserve_ms, services):
    remaining, out = budget_ms, []
    # TODO
    return out

for row in plan(1000, 100, [("auth", 50, 20), ("profile", 300, 100), ("recs", 400, 300), ("ads", 200, 150)]):
    print(row)
```

```text expect id=budget
('auth', 900, 'call')
('profile', 850, 'call')
('recs', 550, 'call')
('ads', 150, 'call')
```

```python solution id=budget
def plan(budget_ms, reserve_ms, services):
    remaining, out = budget_ms, []
    for name, cost_ms, min_ms in services:
        timeout = max(0, remaining - reserve_ms)
        if timeout < min_ms:
            out.append((name, timeout, "skip"))
            continue
        out.append((name, timeout, "call"))
        remaining -= cost_ms
    return out

for row in plan(1000, 100, [("auth", 50, 20), ("profile", 300, 100), ("recs", 400, 300), ("ads", 200, 150)]):
    print(row)
```

Try `plan(700, 100, ...)` too: `recs` gets 250 ms, below its 300 ms minimum, so it is skipped and `ads` still runs.
Degrading optional work beats failing the whole request.

## Exercise: deadline exceeded on the server

Use the mini gRPC: register a handler that calls `context.work(ms)` for each item in `request["steps"]` and returns
the number of completed steps. Call it with a 250 ms timeout for steps `[100, 100, 100]` and print the outcome code.

```python exercise id=deadline
def handler(request, context):
    # TODO
    return {}

server = Server(); server.add("/Work", UNARY_UNARY, handler)
Work = Channel(server).unary_unary("/Work")
CLOCK.now = 0
print(Work({"steps": [100, 100]}, timeout=250))
CLOCK.now = 0
try:
    Work({"steps": [100, 100, 100]}, timeout=250)
except RpcError as e:
    print(e.code.name, "at", CLOCK.now)
```

```text expect id=deadline
{'completed': 2}
DEADLINE_EXCEEDED at 300
```

```python solution id=deadline
def handler(request, context):
    done = 0
    for ms in request["steps"]:
        context.work(ms)
        done += 1
    return {"completed": done}

server = Server(); server.add("/Work", UNARY_UNARY, handler)
Work = Channel(server).unary_unary("/Work")
CLOCK.now = 0
print(Work({"steps": [100, 100]}, timeout=250))
CLOCK.now = 0
try:
    Work({"steps": [100, 100, 100]}, timeout=250)
except RpcError as e:
    print(e.code.name, "at", CLOCK.now)
```

## Interview check

**Q: What is the default deadline in gRPC, and why does that matter?**
> There is none: calls wait indefinitely. One hung dependency then exhausts threads, connections and memory across callers. Always set a deadline based on the latency SLO, and enforce it in a client interceptor or service config if teams forget.

**Q: How should deadlines propagate across services?**
> Pass the remaining budget, not a fresh timeout. Go and Java do it when you pass the incoming context; Python requires `context.time_remaining()`. Each hop may use a tighter sub-deadline but never a longer one. That way downstream work stops when the user has given up.

**Q: What does the server do when a deadline expires mid-call?**
> The library marks the call done and the client receives DEADLINE_EXCEEDED, but your handler keeps running unless it checks: `context.is_active()` / callbacks in Python, `ctx.Done()` in Go, `Context.current().isCancelled()` in Java. Check before expensive steps and pass the context downstream.

**Q: How does cancellation propagate?**
> The client sends RST_STREAM; the server's call context is cancelled; any outgoing calls made with that context are cancelled in turn (automatically in Go and Java, with `propagate_flags` in Node, manually in Python). Database queries and other work should take the same context.

**Q: How do you choose a deadline value?**
> From the end-to-end latency SLO, working backwards through the call graph: the edge gets the user-facing budget, each hop subtracts its own work and a reserve. Base per-dependency values on measured p99 plus headroom, and leave room for one retry or hedge if you use them.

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
