---
title: Why L4 load balancers fail with gRPC
description: Connection-level vs request-level balancing, simulated - why a Kubernetes ClusterIP or an NLB pins all of a client's calls to one pod, why new pods get no traffic, and the options to fix it.
minutes: 15
objectives:
  - Explain why connection-level (L4) balancing produces skew with HTTP/2 multiplexing
  - Demonstrate the skew and the scale-out problem in a simulation
  - List the four ways to get per-request balancing
---

## Explain it like I'm 10

Many load balancers share out connections, not individual requests. Because gRPC sends all its calls over one long-lived connection, such a balancer can send every call from a client to the same server, while other servers sit idle.

Think of a school with four dinner ladies. The doorman sends each class to one dinner lady when it arrives. If one huge class arrives first and stays all lunchtime, that one dinner lady serves everyone in it, while the others wait. New dinner ladies who start halfway through get nobody.

Tiny example: three client pods each open one connection through a Kubernetes ClusterIP Service to six server pods. Only three server pods ever get traffic. Scaling up to ten server pods changes nothing, because the existing connections stay pinned. Fixes include client-side balancing, a proxy that balances per request, or limiting connection age.

Words to know:
- **Load balancer**: spreads work across several servers.
- **L4 (layer 4)**: works at the connection level, without reading requests.
- **L7 (layer 7)**: understands individual requests, such as HTTP/2 streams.
- **Connection pinning**: all calls on a connection going to one server.
- **ClusterIP**: a Kubernetes Service that balances connections.
- **NLB**: a cloud network load balancer working at layer 4.

## The mismatch

An **L4** load balancer (TCP/UDP: AWS NLB, kube-proxy behind a Kubernetes ClusterIP Service, IPVS) picks a backend
**per connection**. That works for HTTP/1.1, where clients open many short connections. gRPC does the opposite: a
channel opens **one long-lived HTTP/2 connection** per backend address it knows and multiplexes every call over
it. Behind a single virtual IP the client sees one address, opens one connection, and **every call from that client
goes to the same pod** for the life of the connection: hours or days.

Consequences you see in production:

* load skew: some pods at 90% CPU, others idle, because a few heavy clients are pinned to them;
* scaling out does not help: new pods receive **no** traffic from existing clients until those reconnect;
* a deploy or restart shifts everything at once (all clients reconnect and re-pin, randomly).

```python run
import random

def simulate(clients, backends, calls_per_client, mode, seed=1):
    rng = random.Random(seed)
    load = {b: 0 for b in backends}
    if mode == "L4 (per connection)":
        pinned = {c: rng.choice(backends) for c in clients}        # one connection per client, chosen once
        for c in clients:
            load[pinned[c]] += calls_per_client[c]
    else:                                                           # L7 / client-side: per request
        i = 0
        for c in clients:
            for _ in range(calls_per_client[c]):
                load[backends[i % len(backends)]] += 1; i += 1
    return load

clients = [f"c{i}" for i in range(6)]
calls = {"c0": 900, "c1": 50, "c2": 50, "c3": 300, "c4": 100, "c5": 100}      # one heavy client
pods = ["pod-a", "pod-b", "pod-c"]
for mode in ["L4 (per connection)", "L7 (per request)"]:
    print(f"{mode:<22}", simulate(clients, pods, calls, mode))

# scale out: two new pods appear, existing connections stay where they are
before = simulate(clients, pods, calls, "L4 (per connection)")
after = dict(before, **{"pod-d": 0, "pod-e": 0})
print("after scale-out, L4   ", after)
```

## Getting per-request balancing

| Option | How | Trade-offs |
|---|---|---|
| **L7 proxy** | Envoy, NGINX (`grpc_pass`), HAProxy, cloud L7 LBs (GCP, ALB with gRPC target groups) terminate HTTP/2 and balance each stream | an extra hop; must speak HTTP/2 to backends |
| **Service mesh** | Linkerd or Istio sidecars (Envoy) balance per request transparently | operational weight, sidecar resources; ambient mode reduces it |
| **Client-side LB** | client resolves all backend addresses (Kubernetes headless Service, DNS) and uses `round_robin` | each client language must support it; DNS re-resolution lag |
| **Proxyless xDS** | gRPC clients get endpoints and policies from an xDS control plane (Istio, Traffic Director) | control plane needed; per-language feature coverage varies |

Mitigations when you are stuck with L4: `max_connection_age` on servers so clients reconnect (and re-roll the
dice) periodically, and a channel pool (several channels per client), both crude.

## Exercise: measure the skew

Write `imbalance(load)` returning max / mean rounded to 2 (1.0 is perfect balance), and use `simulate` from the run
cell above (copied here) to print it for both modes with a different seed.

```python exercise id=skew
import random

def simulate(clients, backends, calls_per_client, mode, seed=1):
    rng = random.Random(seed)
    load = {b: 0 for b in backends}
    if mode == "L4":
        pinned = {c: rng.choice(backends) for c in clients}
        for c in clients:
            load[pinned[c]] += calls_per_client[c]
    else:
        i = 0
        for c in clients:
            for _ in range(calls_per_client[c]):
                load[backends[i % len(backends)]] += 1; i += 1
    return load

def imbalance(load):
    # TODO
    return 0.0

calls = {f"c{i}": n for i, n in enumerate([900, 50, 50, 300, 100, 100])}
pods = ["pod-a", "pod-b", "pod-c"]
for mode in ["L4", "L7"]:
    load = simulate(list(calls), pods, calls, mode, seed=4)
    print(mode, load, imbalance(load))
```

```text expect id=skew
L4 {'pod-a': 950, 'pod-b': 250, 'pod-c': 300} 1.9
L7 {'pod-a': 500, 'pod-b': 500, 'pod-c': 500} 1.0
```

```python solution id=skew
import random

def simulate(clients, backends, calls_per_client, mode, seed=1):
    rng = random.Random(seed)
    load = {b: 0 for b in backends}
    if mode == "L4":
        pinned = {c: rng.choice(backends) for c in clients}
        for c in clients:
            load[pinned[c]] += calls_per_client[c]
    else:
        i = 0
        for c in clients:
            for _ in range(calls_per_client[c]):
                load[backends[i % len(backends)]] += 1; i += 1
    return load

def imbalance(load):
    values = list(load.values())
    return round(max(values) / (sum(values) / len(values)), 2)

calls = {f"c{i}": n for i, n in enumerate([900, 50, 50, 300, 100, 100])}
pods = ["pod-a", "pod-b", "pod-c"]
for mode in ["L4", "L7"]:
    load = simulate(list(calls), pods, calls, mode, seed=4)
    print(mode, load, imbalance(load))
```

## Interview check

**Q: Why does an L4 load balancer not balance gRPC traffic well?**
> It balances connections, and gRPC multiplexes all calls from a client over one long-lived HTTP/2 connection. Every call from that client lands on the same backend, causing skew, and new backends get no traffic until clients reconnect.

**Q: Your Kubernetes gRPC service scaled from 3 to 10 pods but CPU stayed high on the old 3. Why?**
> The Service is a ClusterIP (kube-proxy, L4): existing clients' connections stay pinned to the original pods. Fix with client-side round_robin over a headless Service, a mesh or L7 proxy, or at least `max_connection_age` on the servers so clients reconnect.

**Q: What is the difference between L4 and L7 balancing for gRPC?**
> L4 sees TCP connections and picks a backend per connection. L7 terminates HTTP/2, understands streams, and picks a backend per call (stream), with gRPC-aware features: retries on status codes, health checks, header-based routing.

**Q: Is `max_connection_age` a real fix?**
> A mitigation: periodic GOAWAY makes clients reconnect and redistribute, so load evens out over minutes, but it does not balance per request, and the reconnections add latency spikes and handshake cost. Prefer per-request balancing.

**Q: Why not just open many connections per client?**
> A channel pool improves spread statistically but wastes connections, still balances coarsely, and does not react to backend changes. It is a workaround for environments where you cannot change the LB.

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
