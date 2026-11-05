---
title: "Scenario: gRPC calls fail intermittently behind our load balancer"
description: A structured debugging walk-through of intermittent UNAVAILABLE and DEADLINE_EXCEEDED errors behind a load balancer - idle timeouts, keepalive, GOAWAY during deploys, HTTP/1.1 hops, stream limits and skew - with a simulation and a diagnosis exercise.
minutes: 25
objectives:
  - Run a hypothesis-driven investigation of intermittent gRPC failures
  - Map symptoms (codes, timing, error strings) to root causes
  - Prescribe fixes for each root cause, in client, server and LB configuration
---

## Explain it like I'm 10

This lesson walks through debugging a classic production problem: gRPC calls that fail now and then with UNAVAILABLE or DEADLINE_EXCEEDED, but only behind a load balancer. It shows a step-by-step way to find the cause and fix it.

Think of a phone line that sometimes goes dead. You first note when it happens: only after long silences? Only during building work? Then you check the usual suspects: a switchboard that hangs up quiet lines, workers swapping cables, an old exchange that cannot handle the new phones. Then you prove it, and fix it at several levels.

Tiny example: errors happen after 6 minutes of no traffic. The load balancer's idle timeout is 350 seconds and silently drops the connection. The next call fails with UNAVAILABLE. Fix: a keepalive ping every 60 seconds, so the connection never looks idle, plus a retry for UNAVAILABLE.

Words to know:
- **Intermittent failure**: a fault that appears only sometimes.
- **Idle timeout**: a balancer closing connections with no traffic.
- **Keepalive**: pings that keep a connection active.
- **GOAWAY during deploys**: servers closing connections while being replaced.
- **HTTP/1.1 hop**: a proxy in the path that does not speak HTTP/2.
- **Stream limit**: a cap on concurrent calls per connection.
- **REFUSED_STREAM**: the server refusing a new call, often because the stream limit was hit; safe to retry.

## The prompt

"Our Go and Python services call `orders` through an AWS NLB (or a cloud L7 LB, or an ingress). Around 0.5% of
calls fail with `UNAVAILABLE` and some hang until `DEADLINE_EXCEEDED`. It gets worse at night and during deploys.
Debug it."

## Step 1: characterise the failure

Ask for, and look at:

* **Exact status and message**: `UNAVAILABLE: Connection reset by peer`, `connection error: desc = "transport is closing"`,
  `GOAWAY received`, `upstream connect error or disconnect/reset before headers`, `received HTTP status 502`,
  `stream terminated by RST_STREAM with error code: REFUSED_STREAM`, `too_many_pings`.
* **Timing**: first call after idle? during deploys? at a fixed connection age? at peak only?
* **Which side**: client metrics vs server metrics (if the server never saw the call, it is the network or LB).
* **Distribution**: all clients or some, all pods or some (skew)?

## Step 2: the usual suspects

| Symptom | Likely cause | Fix |
|---|---|---|
| Failures after idle periods (worse at night), first call fails or hangs | LB/NAT **idle timeout** silently dropped the connection (NLB 350 s, many LBs 60 s) | client keepalive below the idle timeout (for example 30-60 s) with `permit_without_calls`, server enforcement allowing it; or enable LB TCP keepalive |
| `too_many_pings`, GOAWAY ENHANCE_YOUR_CALM | client keepalive more frequent than server enforcement | align both settings |
| Spikes during deploys, `transport is closing`, RST | pods killed without draining; no GOAWAY grace | readiness off + preStop sleep, `GracefulStop`/`stop(grace)`, `max_connection_age_grace`, retry policy on UNAVAILABLE |
| Failures at a fixed connection age | LB or proxy **max connection duration** or server `max_connection_age` without grace | add grace; make streams resumable |
| `502`/`503` with HTML or `received HTTP status`, intermittent | an L7 hop downgrades to HTTP/1.1 or the LB health-checks the wrong protocol; some targets unhealthy | HTTP/2 end to end (ALPN h2, `backend-protocol: GRPC`), gRPC health checks on the LB |
| `REFUSED_STREAM`, latency spikes at peak | `MAX_CONCURRENT_STREAMS` reached on few connections | more connections or backends, per-request LB |
| DEADLINE_EXCEEDED on some pods only, CPU skew | **L4 pinning**: heavy clients stuck on hot pods | per-request LB (L7, mesh, round_robin + headless), `max_connection_age` |
| UNAVAILABLE right after scale-in | clients still connected to terminated pod IPs; DNS caching | GOAWAY on shutdown, re-resolution, xDS |

## Simulation: idle timeout vs keepalive

```python run
def run(idle_timeout_s, keepalive_s, gaps, dead_detect_s=20):
    """gaps: seconds of idleness before each call. The LB silently drops flows idle longer than idle_timeout_s."""
    results = []
    for gap in gaps:
        if gap <= idle_timeout_s or (keepalive_s is not None and keepalive_s < idle_timeout_s):
            results.append("OK")                           # flow never idle long enough (pings keep it alive)
        elif keepalive_s is not None and gap >= keepalive_s + dead_detect_s:
            results.append("OK*")                          # a ping already found the dead flow; channel reconnected
        else:
            results.append("hang->DEADLINE_EXCEEDED")      # writes into a silently dropped flow
    return results

gaps = [5, 400, 30, 900, 10, 360]
print("no keepalive, NLB 350s idle    :", run(350, None, gaps))
print("keepalive 600s (too long)      :", run(350, 600, gaps))
print("keepalive 60s                  :", run(350, 60, gaps))
```

With keepalive longer than the idle timeout the flow still dies; only gaps long enough for a ping to fire and time
out (`OK*`, after a reconnect) are rescued, and calls in between still hang. With keepalive under the idle timeout
the flow never goes idle. (Real stacks may also see `UNAVAILABLE: connection reset` when the LB answers with a RST
instead of dropping silently; that fails fast and is retryable.)

## Step 3: confirm with evidence

```bash
# client-side transport logs
GRPC_GO_LOG_SEVERITY_LEVEL=info GRPC_GO_LOG_VERBOSITY_LEVEL=2 ./checkout
GRPC_VERBOSITY=debug GRPC_TRACE=http,connectivity_state,subchannel python worker.py
# is the path HTTP/2 end to end? look at headers and trailers
grpcurl -v -d '{"name":"orders/1"}' orders.prod.example:443 acme.orders.v1.OrderService/GetOrder
# connection states and per-subchannel failures
grpcurl -plaintext localhost:50052 grpc.channelz.v1.Channelz/GetTopChannels
# LB side: idle timeout, target health check protocol, HTTP/2 to targets, connection draining settings
```

Then correlate failure timestamps with deploys, connection ages and idle gaps.

## Step 4: fix in layers

1. **Client**: keepalive below the LB idle timeout; deadlines everywhere; retry policy for UNAVAILABLE with
   throttling; `round_robin` or xDS instead of one pinned connection.
2. **Server**: keepalive enforcement compatible with clients; `max_connection_age` + grace; graceful shutdown with
   health NOT_SERVING first.
3. **LB / platform**: HTTP/2 end to end, gRPC health checks, connection draining longer than the server grace,
   per-request (L7) balancing, idle timeout raised where possible.
4. **Verify**: failure rate by code and by connection age, attempts-per-call ratio, channelz subchannel states.

## Exercise: diagnose from symptoms

Write `diagnose(symptom)` returning the root cause key for these symptom dicts: `"idle_timeout"` if failures follow
idle gaps longer than the LB idle timeout and keepalive is off or longer than it; `"too_many_pings"` if the error
mentions too_many_pings; `"no_graceful_shutdown"` if failures cluster at deploys; `"http1_hop"` if the error contains
`received HTTP status`; `"l4_pinning"` if failures are on a subset of pods with CPU skew; else `"unknown"`. Check in
that order: too_many_pings, http1_hop, idle_timeout, no_graceful_shutdown, l4_pinning.

```python exercise id=diagnose
def diagnose(s):
    # TODO
    return "unknown"

cases = [
    {"error": "UNAVAILABLE: connection reset", "idle_gap_s": 600, "lb_idle_s": 350, "keepalive_s": None},
    {"error": "UNAVAILABLE: GOAWAY ENHANCE_YOUR_CALM too_many_pings", "keepalive_s": 10},
    {"error": "UNAVAILABLE: transport is closing", "during_deploy": True},
    {"error": "UNKNOWN: received HTTP status 502 with body <html>"},
    {"error": "DEADLINE_EXCEEDED", "pods_affected": "subset", "cpu_skew": True},
    {"error": "UNAVAILABLE: connection reset", "idle_gap_s": 600, "lb_idle_s": 350, "keepalive_s": 60},
]
for c in cases:
    print(diagnose(c))
```

```text expect id=diagnose
idle_timeout
too_many_pings
no_graceful_shutdown
http1_hop
l4_pinning
unknown
```

```python solution id=diagnose
def diagnose(s):
    err = s.get("error", "")
    if "too_many_pings" in err:
        return "too_many_pings"
    if "received HTTP status" in err:
        return "http1_hop"
    if s.get("idle_gap_s", 0) > s.get("lb_idle_s", float("inf")):
        ka = s.get("keepalive_s")
        if ka is None or ka >= s["lb_idle_s"]:
            return "idle_timeout"
    if s.get("during_deploy"):
        return "no_graceful_shutdown"
    if s.get("pods_affected") == "subset" and s.get("cpu_skew"):
        return "l4_pinning"
    return "unknown"

cases = [
    {"error": "UNAVAILABLE: connection reset", "idle_gap_s": 600, "lb_idle_s": 350, "keepalive_s": None},
    {"error": "UNAVAILABLE: GOAWAY ENHANCE_YOUR_CALM too_many_pings", "keepalive_s": 10},
    {"error": "UNAVAILABLE: transport is closing", "during_deploy": True},
    {"error": "UNKNOWN: received HTTP status 502 with body <html>"},
    {"error": "DEADLINE_EXCEEDED", "pods_affected": "subset", "cpu_skew": True},
    {"error": "UNAVAILABLE: connection reset", "idle_gap_s": 600, "lb_idle_s": 350, "keepalive_s": 60},
]
for c in cases:
    print(diagnose(c))
```

The last case has keepalive under the idle timeout, so idle drops are ruled out: keep digging (server crashes,
OOM kills, network policy, a proxy's max connection duration).

## Interview check

**Q: First three things you check for intermittent UNAVAILABLE behind an LB?**
> The exact error strings and whether the server saw the calls; correlation with idle periods, deploys and connection age; and the LB's idle timeout, protocol (HTTP/2 end to end, ALPN h2) and health-check configuration versus client keepalive settings.

**Q: Why do calls hang until DEADLINE_EXCEEDED instead of failing fast?**
> The connection is dead but the client does not know (silently dropped by an LB or NAT), so writes go nowhere until a TCP retransmission timeout. Keepalive pings with a short timeout detect it; deadlines bound the damage.

**Q: How do you make deploys invisible to gRPC clients?**
> Readiness probe fails first, preStop sleep for endpoint propagation, then graceful stop with GOAWAY and a grace period longer than typical calls; clients retry UNAVAILABLE and transparently retry streams the GOAWAY marks as unprocessed; LB connection draining configured longer than the server grace.

**Q: What does `REFUSED_STREAM` mean?**
> The server refused a new stream, typically because the connection hit MAX_CONCURRENT_STREAMS or the server is shutting down; the request was not processed, so it is safe to retry, and gRPC retries it transparently.

**Q: Why did the problem get worse at night?**
> Lower traffic means longer idle gaps on each connection, so more connections exceed the LB idle timeout and are silently dropped; the next morning's first calls fail. Classic keepalive misconfiguration.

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
