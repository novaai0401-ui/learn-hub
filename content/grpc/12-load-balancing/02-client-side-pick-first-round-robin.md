---
title: Client-side load balancing - pick_first vs round_robin
description: Name resolution, subchannels and pickers, the pick_first and round_robin policies (and weighted_round_robin, least_request, ring_hash), headless Services, and DNS re-resolution, simulated.
minutes: 17
objectives:
  - Describe the resolver, LB policy, subchannel and picker architecture
  - Implement pick_first and round_robin pickers that react to subchannel state
  - Configure client-side LB in Python, Go, Java and Node, and pair it with Kubernetes headless Services
---

## Explain it like I'm 10

With client-side load balancing, the gRPC client itself learns all the server addresses and chooses one for each call. Different policies choose differently, such as always using the first server, or taking turns.

Think of a pupil handing in homework to several teachers. With "pick first", you always give it to the first teacher who is in. With "round robin", you give the first piece to teacher A, the next to B, the next to C, then back to A. Other rules pick the teacher with the smallest pile.

Tiny example: DNS for orders.svc returns three addresses. The resolver passes them to the policy, which opens a subchannel to each. round_robin sends calls 1, 2, 3, 4 to servers A, B, C, A. A Kubernetes headless Service returns every pod address rather than one virtual address, so this works.

Re-resolving DNS from time to time lets the client discover new pods.

Words to know:
- **Name resolution**: turning a name into a list of addresses.
- **Subchannel**: a connection to one server address.
- **Picker**: the part that chooses a subchannel for each call.
- **pick_first / round_robin**: use the first working server, or rotate through all.
- **weighted_round_robin, least_request, ring_hash**: smarter policies by weight, load or key.
- **Headless Service**: a Kubernetes Service that returns all pod IPs.

## The architecture

```text
target "dns:///orders.prod.svc.cluster.local:50051"
   |
resolver (dns, xds, unix, passthrough...)  -> list of addresses + service config
   |
LB policy (pick_first, round_robin, ...)    -> creates one subchannel per address, tracks their states
   |
picker                                      -> for EACH call, chooses a READY subchannel
```

* **pick_first** (the default in every language): connect to addresses in order, use the **first** that becomes
  READY for all calls; move to the next on failure. Only one connection. With `shuffleAddressList: true` clients
  spread across backends randomly, but each client still pins to one.
* **round_robin**: connects to **every** address and rotates calls across READY subchannels; non-READY ones are
  skipped and reconnect in the background.
* Others: **weighted_round_robin** (weights from backend-reported utilisation via ORCA), **least_request** (P2C:
  pick two at random, take the one with fewer outstanding calls; via xDS), **ring_hash** (consistent hashing on a
  request hash for affinity; via xDS), **outlier detection** wrapping a policy to eject failing backends.

```json
{ "loadBalancingConfig": [ { "round_robin": {} } ] }
```

```python
channel = grpc.insecure_channel("dns:///orders.prod.svc.cluster.local:50051",
                                options=[("grpc.lb_policy_name", "round_robin")])   # or via grpc.service_config
```

```go
conn, _ := grpc.NewClient("dns:///orders.prod.svc.cluster.local:50051",
	grpc.WithDefaultServiceConfig(`{"loadBalancingConfig": [{"round_robin":{}}]}`),
	grpc.WithTransportCredentials(creds))
```

```java
ManagedChannel ch = ManagedChannelBuilder.forTarget("dns:///orders.prod.svc.cluster.local:50051")
    .defaultLoadBalancingPolicy("round_robin").usePlaintext().build();
```

```javascript
const client = new pkg.OrderService("dns:///orders.prod.svc.cluster.local:50051", creds,
  { "grpc.service_config": JSON.stringify({ loadBalancingConfig: [{ round_robin: {} }] }) });
```

In Kubernetes the target must resolve to **pod IPs**, not the ClusterIP: use a **headless Service**
(`clusterIP: None`), whose DNS name returns one A record per ready pod. DNS caveats: clients re-resolve when a
connection drops or on a periodic timer (grpc-go and C-core rate-limit re-resolution to at most every 30 s); a new
pod is discovered only on re-resolution, which is why servers also set `max_connection_age` to trigger it.

## Simulated pickers

```python run
class Subchannel:
    def __init__(self, addr): self.addr, self.state, self.calls = addr, "READY", 0

class PickFirst:
    def __init__(self, subchannels): self.subs = subchannels
    def pick(self):
        for s in self.subs:                       # first READY in address order
            if s.state == "READY":
                return s
        raise RpcError(StatusCode.UNAVAILABLE, "no READY subchannel")

class RoundRobin:
    def __init__(self, subchannels): self.subs, self.next = subchannels, 0
    def pick(self):
        for _ in range(len(self.subs)):
            s = self.subs[self.next % len(self.subs)]
            self.next += 1
            if s.state == "READY":
                return s
        raise RpcError(StatusCode.UNAVAILABLE, "no READY subchannel")

def run(policy_cls, events):
    subs = [Subchannel(a) for a in ["10.0.0.1", "10.0.0.2", "10.0.0.3"]]
    picker = policy_cls(subs)
    for i in range(12):
        if i in events:
            addr, state = events[i]
            next(s for s in subs if s.addr == addr).state = state
        picker.pick().calls += 1
    return {s.addr: s.calls for s in subs}

events = {4: ("10.0.0.1", "TRANSIENT_FAILURE"), 8: ("10.0.0.1", "READY")}
print("pick_first :", run(PickFirst, events))
print("round_robin:", run(RoundRobin, events))
```

pick_first sends everything to `.1`, fails over to `.2` when `.1` breaks, and returns to `.1` when it recovers
(this toy re-evaluates per pick; the real pick_first stays on the connected subchannel until it fails).
round_robin spreads calls and simply skips `.1` while it is down.

## Exercise: weighted round robin

Implement `WeightedRR(weights)` whose `pick()` returns addresses in proportion to integer weights using smooth
weighted round robin (the NGINX algorithm): every pick, add each weight to its `current`; choose the largest
`current` (ties broken by address order); subtract the total weight from the chosen one.

```python exercise id=wrr
class WeightedRR:
    def __init__(self, weights):
        self.weights = dict(weights)
        self.current = {a: 0 for a in weights}

    def pick(self):
        # TODO
        return None

w = WeightedRR({"a": 5, "b": 1, "c": 1})
print("".join(w.pick() for _ in range(14)))
```

```text expect id=wrr
aabacaaaabacaa
```

```python solution id=wrr
class WeightedRR:
    def __init__(self, weights):
        self.weights = dict(weights)
        self.current = {a: 0 for a in weights}

    def pick(self):
        total = sum(self.weights.values())
        for a, w in self.weights.items():
            self.current[a] += w
        chosen = max(self.weights, key=lambda a: self.current[a])   # max returns the first on ties
        self.current[chosen] -= total
        return chosen

w = WeightedRR({"a": 5, "b": 1, "c": 1})
print("".join(w.pick() for _ in range(14)))
```

Smooth WRR interleaves (`a a b a c a a`) instead of bursting (`a a a a a b c`). gRPC's weighted_round_robin uses an
deadline-based scheduler (gRFC A58 describes earliest-deadline-first; current implementations use an equivalent static-stride scheduler) over weights computed from ORCA load reports (QPS, errors and CPU utilisation),
but the goal is the same.

## Interview check

**Q: pick_first vs round_robin?**
> pick_first (the default) connects to one address and sends all calls there, failing over in order; one connection, no balancing. round_robin connects to all resolved addresses and rotates calls over READY ones, skipping failed subchannels. For a service with several backends you almost always want round_robin (or a weighted policy).

**Q: Why does client-side LB in Kubernetes need a headless Service?**
> A normal Service resolves to one ClusterIP, so the client has one address and round_robin has nothing to rotate over. A headless Service's DNS returns every ready pod IP, giving the client one subchannel per pod.

**Q: How does a client learn about new pods with DNS-based LB?**
> Only when it re-resolves: on connection failures, GOAWAY, or a periodic refresh (rate-limited, typically 30 s minimum). Servers set `max_connection_age` to make clients reconnect and re-resolve; xDS avoids the problem by pushing endpoint updates.

**Q: What are weighted_round_robin and ORCA?**
> ORCA (Open Request Cost Aggregation) lets backends report load (CPU utilisation, QPS, errors) in trailers or out-of-band streams; weighted_round_robin turns those into per-backend weights, so slower or busier pods get fewer calls. It helps with heterogeneous hardware and noisy neighbours.

**Q: When would you choose ring_hash?**
> When requests for the same key should hit the same backend (cache affinity, stateful sessions). Consistent hashing moves only a fraction of keys when backends change. It is available through xDS configuration (and as an LB policy in recent grpc versions), with a hash taken from a header or channel id.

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
