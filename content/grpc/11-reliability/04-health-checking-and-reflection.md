---
title: Health checking and server reflection
description: The grpc.health.v1 Health service (Check and Watch), per-service status, Kubernetes gRPC probes, client-side health checking, server reflection and grpcurl.
minutes: 15
objectives:
  - Implement the standard health service including Watch
  - Wire health checks into Kubernetes probes and client-side load balancing
  - Use server reflection with grpcurl and decide when to disable it
---

## Explain it like I'm 10

gRPC has a standard health service that tells callers whether a server, or a particular service on it, is ready. Reflection lets tools ask a server which services and methods it offers, so you can explore it without the .proto files.

Think of a shop with a sign in the window: "Open", "Closed" or "Back in 5 minutes". Delivery vans and customers check the sign before going in. Reflection is like a menu by the door that lists everything the shop sells, so a visitor can order without a printed catalogue.

Tiny example: calling grpc.health.v1.Health/Check with service "shop.Orders" returns SERVING or NOT_SERVING. Watch keeps you updated when it changes. Kubernetes can use a gRPC probe to restart or stop sending traffic to an unhealthy pod. With reflection on, grpcurl -plaintext localhost:50051 list shows every service.

Words to know:
- **Health service**: the standard grpc.health.v1.Health API.
- **Check / Watch**: ask once, or stream status changes.
- **SERVING / NOT_SERVING**: the main health statuses.
- **Kubernetes probe**: a check that decides whether a pod is alive or ready.
- **Client-side health checking**: clients avoiding unhealthy servers themselves.
- **Server reflection**: a service describing the server's own API.
- **grpcurl**: a command-line tool for calling gRPC servers.

## The standard health protocol

```protobuf
syntax = "proto3";
package grpc.health.v1;

message HealthCheckRequest { string service = 1; }   // "" = the server as a whole
message HealthCheckResponse {
  enum ServingStatus { UNKNOWN = 0; SERVING = 1; NOT_SERVING = 2; SERVICE_UNKNOWN = 3; /* Watch only */ }
  ServingStatus status = 1;
}
service Health {
  rpc Check(HealthCheckRequest) returns (HealthCheckResponse);
  rpc Watch(HealthCheckRequest) returns (stream HealthCheckResponse);
}
```

* `Check` for an unknown service name returns **NOT_FOUND**. `Watch` instead streams `SERVICE_UNKNOWN` and keeps
  the stream open, sending a new message whenever the status changes.
* Every language ships an implementation: `grpc_health.v1.health.HealthServicer` (`pip install grpcio-health-checking`),
  `google.golang.org/grpc/health` (`health.NewServer()`), `io.grpc.protobuf.services.HealthStatusManager` in Java,
  and `grpc-health-check` for Node.
* The status must reflect **readiness** (can serve traffic: dependencies reachable, caches warm), and set
  NOT_SERVING during shutdown before GOAWAY.

```python run
class HealthServicer:
    def __init__(self):
        self.status, self.watchers = {"": "SERVING"}, []

    def set(self, service, status):
        self.status[service] = status
        for svc, queue in self.watchers:
            if svc == service:
                queue.append({"status": status})

    def check(self, request, context):
        if request["service"] not in self.status:
            context.abort(StatusCode.NOT_FOUND, "unknown service")
        return {"status": self.status[request["service"]]}

health = HealthServicer()
health.set("acme.orders.v1.OrderService", "SERVING")
server = Server(); server.add("/grpc.health.v1.Health/Check", UNARY_UNARY, health.check)
Check = Channel(server).unary_unary("/grpc.health.v1.Health/Check")

print(Check({"service": ""}))
print(Check({"service": "acme.orders.v1.OrderService"}))
health.set("acme.orders.v1.OrderService", "NOT_SERVING")       # e.g. the database became unreachable
print(Check({"service": "acme.orders.v1.OrderService"}))
try:
    Check({"service": "acme.payments.v1.PaymentService"})
except RpcError as e:
    print(e.code.name, e.details)
```

## Where health checks are used

```yaml
# Kubernetes: native gRPC probes (stable since Kubernetes 1.27); no grpc_health_probe binary needed
readinessProbe:
  grpc:
    port: 50051
    service: acme.orders.v1.OrderService     # optional; "" checks the whole server
  periodSeconds: 5
livenessProbe:
  grpc:
    port: 50051
  initialDelaySeconds: 10
```

Older clusters run the `grpc_health_probe -addr=:50051` binary in an `exec` probe. Note that kubelet gRPC probes do
not support TLS or custom authentication, so serve health on a port that does not require client certificates.

**Client-side health checking**: with `"healthCheckConfig": {"serviceName": "acme.orders.v1.OrderService"}` in the
service config (and a policy like `round_robin`), the client opens a `Watch` stream to every backend and only sends
traffic to subchannels reporting SERVING. Envoy and meshes have equivalent active gRPC health checks.

## Server reflection

The reflection service (`grpc.reflection.v1.ServerReflection`, older `v1alpha`) lets tools ask a server for its
services and file descriptors at runtime, so `grpcurl` and Postman can call it without the `.proto` files.

```python
from grpc_reflection.v1alpha import reflection          # pip install grpcio-reflection
SERVICE_NAMES = (orders_pb2.DESCRIPTOR.services_by_name["OrderService"].full_name, reflection.SERVICE_NAME)
reflection.enable_server_reflection(SERVICE_NAMES, server)
```

```bash
grpcurl -plaintext localhost:50051 list
grpcurl -plaintext localhost:50051 describe acme.orders.v1.OrderService
grpcurl -plaintext -d '{"name": "orders/1"}' localhost:50051 acme.orders.v1.OrderService/GetOrder
grpcurl -plaintext -d '{"service": ""}' localhost:50051 grpc.health.v1.Health/Check
# without reflection: point at the protos or a descriptor set
grpcurl -import-path ./proto -proto acme/orders/v1/order_service.proto -d '{}' host:443 acme.orders.v1.OrderService/ListOrders
```

Reflection exposes your full API surface: enable it in development and internal environments, or behind auth;
many teams disable it on internet-facing servers.

## Exercise: a Watch stream

Implement `watch(request, context)` as a server-streaming generator: it first yields the current status (or
`SERVICE_UNKNOWN` if the service is not registered), then yields each change from `CHANGES` (a list of
`(service, status)` events delivered in order) that concerns the requested service, skipping changes that do not
alter the last sent status.

```python exercise id=watch
STATUS = {"": "SERVING", "orders": "SERVING"}
CHANGES = [("orders", "SERVING"), ("payments", "SERVING"), ("orders", "NOT_SERVING"), ("orders", "NOT_SERVING"),
           ("payments", "NOT_SERVING"), ("orders", "SERVING")]

def watch(request, context):
    # TODO
    yield from ()

server = Server(); server.add("/grpc.health.v1.Health/Watch", UNARY_STREAM, watch)
Watch = Channel(server).unary_stream("/grpc.health.v1.Health/Watch")
print([m["status"] for m in Watch({"service": "orders"})])
print([m["status"] for m in Watch({"service": "payments"})])
```

```text expect id=watch
['SERVING', 'NOT_SERVING', 'SERVING']
['SERVICE_UNKNOWN', 'SERVING', 'NOT_SERVING']
```

```python solution id=watch
STATUS = {"": "SERVING", "orders": "SERVING"}
CHANGES = [("orders", "SERVING"), ("payments", "SERVING"), ("orders", "NOT_SERVING"), ("orders", "NOT_SERVING"),
           ("payments", "NOT_SERVING"), ("orders", "SERVING")]

def watch(request, context):
    last = STATUS.get(request["service"], "SERVICE_UNKNOWN")
    yield {"status": last}
    for service, status in CHANGES:
        if service == request["service"] and status != last:
            last = status
            yield {"status": status}

server = Server(); server.add("/grpc.health.v1.Health/Watch", UNARY_STREAM, watch)
Watch = Channel(server).unary_stream("/grpc.health.v1.Health/Watch")
print([m["status"] for m in Watch({"service": "orders"})])
print([m["status"] for m in Watch({"service": "payments"})])
```

## Interview check

**Q: How do you health-check a gRPC service?**
> Implement `grpc.health.v1.Health` (every language provides it), set per-service statuses based on real readiness, and point Kubernetes native gRPC probes, Envoy health checks or client-side health checking at it. Flip to NOT_SERVING at the start of shutdown.

**Q: Check vs Watch?**
> Check is a unary poll; unknown service gives NOT_FOUND. Watch is a server stream that sends the current status and every change, returning SERVICE_UNKNOWN for unknown services; client-side health checking uses Watch so it reacts immediately.

**Q: Liveness vs readiness for a gRPC server?**
> Readiness answers "should I get traffic?" (dependencies OK, warmed up) and may flap; liveness answers "is the process wedged?" and should be cheap and not depend on downstreams, otherwise a database outage restarts every pod.

**Q: What is server reflection and its risk?**
> A service that serves the server's descriptors so tools like grpcurl can discover and call methods without the protos. It reveals the whole API surface, including internal or admin methods, so restrict it in production or behind auth.

**Q: How did people probe gRPC before native Kubernetes support?**
> With the `grpc_health_probe` binary in an exec probe, or a sidecar HTTP endpoint. Native `grpc:` probes are beta since 1.24 and GA since 1.27 and need no extra binary, but do not support TLS client auth.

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
