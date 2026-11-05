---
title: "Design question: an internal service-to-service API with gRPC"
description: A worked staff-level answer to "design the internal API between checkout and the payments and inventory services with gRPC", from requirements and proto design to deadlines, retries, idempotency, LB, security, evolution and observability.
minutes: 25
objectives:
  - Structure a gRPC API design answer the way strong candidates do
  - Produce the proto, the reliability policy and the platform configuration
  - Do the capacity and connection arithmetic out loud
---

## Explain it like I'm 10

This lesson works through a full staff-level answer to a design question: design the internal gRPC API between a checkout service and the payments and inventory services. It covers every step from asking questions to watching it in production.

Think of planning a school fair with three stalls that must work together: the ticket desk, the cash box and the prize table. First you ask questions (how many visitors?), then agree the forms everyone will use, then decide what happens if a stall is slow or closed, then where the stalls go, and finally check the numbers add up.

Tiny example: checkout first reserves inventory with an 80 ms deadline. Then it calls PaymentService.CreatePayment with a 250 ms deadline and a request_id, so a retry returns the original payment instead of charging twice. If payment fails, checkout releases the reservation (compensation). Mesh mTLS protects calls, load balancing spreads them per request, and metrics track errors per method and status code.

Words to know:
- **Clarify**: ask questions to pin down requirements first.
- **Contract first**: design the .proto API before code.
- **Call semantics**: deadlines, retries and idempotency rules for each call.
- **Platform**: load balancing, security and deployment choices.
- **Back-of-envelope numbers**: rough sums for traffic, latency and capacity.
- **Compensation**: an action that undoes an earlier step, like releasing stock.

## The prompt

"Checkout must reserve inventory and charge payment for every order. 30 services in Go, Java and Python.
Peak 5,000 orders/s. Design the internal APIs and how they are called."

## 1. Clarify (2 minutes)

* Latency SLO for checkout? (p99 < 400 ms end to end.) Consistency? (Never charge without a reservation; never
  double charge.)
* Who calls whom? (checkout → inventory, checkout → payments; payments → external PSP.)
* Do we need events? (Yes: `OrderPlaced` for email, analytics; that is a log/queue, not gRPC.)
* Environment: Kubernetes, a mesh? (Kubernetes, Istio available.)

## 2. Contract first

```protobuf
syntax = "proto3";
package acme.payments.v1;

import "google/api/field_behavior.proto";
import "google/protobuf/timestamp.proto";
import "acme/common/v1/money.proto";

service PaymentService {
  // Idempotent by request_id: replays return the original Payment.
  rpc CreatePayment(CreatePaymentRequest) returns (Payment);
  rpc GetPayment(GetPaymentRequest) returns (Payment);
  rpc CapturePayment(CapturePaymentRequest) returns (Payment);   // custom method :capture
  rpc RefundPayment(RefundPaymentRequest) returns (Payment);
}

message Payment {
  string name = 1 [(google.api.field_behavior) = IDENTIFIER];      // "payments/{payment}"
  string order = 2;                                                  // "orders/{order}"
  acme.common.v1.Money amount = 3;
  State state = 4 [(google.api.field_behavior) = OUTPUT_ONLY];
  google.protobuf.Timestamp create_time = 5 [(google.api.field_behavior) = OUTPUT_ONLY];
  string etag = 6;
  enum State {
    STATE_UNSPECIFIED = 0;
    STATE_AUTHORIZED = 1;
    STATE_CAPTURED = 2;
    STATE_REFUNDED = 3;
    STATE_FAILED = 4;
  }
}

message CreatePaymentRequest {
  string request_id = 1 [(google.api.field_behavior) = REQUIRED];  // UUID; idempotency key (AIP-155)
  string order = 2 [(google.api.field_behavior) = REQUIRED];
  acme.common.v1.Money amount = 3 [(google.api.field_behavior) = REQUIRED];
  string payment_method_token = 4;
}
message GetPaymentRequest { string name = 1; }
message CapturePaymentRequest { string name = 1; string etag = 2; string request_id = 3; }
message RefundPaymentRequest { string name = 1; acme.common.v1.Money amount = 2; string request_id = 3; }
```

Design notes to say out loud: resource names, unique request/response types, `Money` as units + nanos + currency
(never a double), enums with UNSPECIFIED, idempotency keys on every mutation, etags for state transitions, all in
`v1` packages in a shared buf module with lint and breaking checks, generated SDKs per language.

## 3. Call semantics

| Concern | Decision |
|---|---|
| Call types | all unary; no streaming needed for request/response business operations |
| Deadlines | checkout edge budget 400 ms; inventory reserve 80 ms, payments create 250 ms; propagate remaining budget |
| Retries | service config: `UNAVAILABLE` only, maxAttempts 3, backoff 50-200 ms, retry throttling; mutations safe because of request_id |
| Hedging | only for `GetPayment` reads (grpc-java services), delay around p95 |
| Errors | INVALID_ARGUMENT + BadRequest; FAILED_PRECONDITION for invalid state transitions; ABORTED for etag conflicts; RESOURCE_EXHAUSTED + RetryInfo for PSP throttling; ErrorInfo reasons like `CARD_DECLINED` |
| Consistency | reserve inventory, then authorize payment; compensate (release reservation) on failure; outbox pattern publishes `OrderPlaced` to Kafka |

## 4. Platform

* **LB**: Istio sidecars or proxyless xDS with `LEAST_REQUEST`, outlier detection; or client-side round_robin over
  headless Services. Servers set `max_connection_age` 10 min.
* **Security**: mesh mTLS with SPIFFE identities; AuthorizationPolicy: only `checkout` may call
  `PaymentService/CreatePayment`; end-user identity as a signed JWT in metadata for audit.
* **Health**: `grpc.health.v1` per service, readiness tied to DB and PSP connectivity; native gRPC probes.
* **Observability**: OpenTelemetry stats handlers, per-method RED by code, per-attempt metrics, trace propagation,
  channelz on an admin port.
* **Edge**: the public API is REST via transcoding at the gateway; browsers never call these services directly.

## 5. Numbers

```python run
import math

orders_per_s = 5000
calls_per_order = {"inventory.Reserve": 1, "payments.Create": 1, "payments.Get": 0.2}
latency_ms = {"inventory.Reserve": 15, "payments.Create": 120, "payments.Get": 8}
checkout_pods, backend_pods = 40, {"inventory": 20, "payments": 30}
max_streams = 100                      # an assumed configured cap (proxy/LB); grpc-go's own default is unlimited

for method, per_order in calls_per_order.items():
    rps = orders_per_s * per_order
    in_flight = rps * latency_ms[method] / 1000          # Little's law: L = lambda * W
    svc = method.split(".")[0]
    per_backend = in_flight / backend_pods[svc]
    per_conn = in_flight / (checkout_pods * backend_pods[svc])   # round_robin: one connection per client-backend pair
    print(f"{method:<18} rps={rps:>6.0f} in-flight={in_flight:>6.1f} per-backend={per_backend:>5.1f} "
          f"per-connection={per_conn:.2f} (limit {max_streams})")
```

Little's law shows payments carries 600 concurrent calls; spread over 30 pods that is 20 per pod, far from stream
limits, but a slow PSP (say 2 s) multiplies in-flight calls by 16: that is why deadlines and throttling matter.

## Exercise: in-flight budget

Write `in_flight(rps, latency_ms)` (Little's law) and `pods_needed(rps, latency_ms, per_pod_concurrency)` (ceil of
in-flight divided by per-pod capacity). Print both for payments at normal latency (120 ms) and degraded (2000 ms),
5,000 rps, 40 concurrent calls per pod.

```python exercise id=little
import math

def in_flight(rps, latency_ms):
    # TODO
    return 0

def pods_needed(rps, latency_ms, per_pod_concurrency):
    # TODO
    return 0

for lat in [120, 2000]:
    print(lat, in_flight(5000, lat), pods_needed(5000, lat, 40))
```

```text expect id=little
120 600.0 15
2000 10000.0 250
```

```python solution id=little
import math

def in_flight(rps, latency_ms):
    return rps * latency_ms / 1000

def pods_needed(rps, latency_ms, per_pod_concurrency):
    return math.ceil(in_flight(rps, latency_ms) / per_pod_concurrency)

for lat in [120, 2000]:
    print(lat, in_flight(5000, lat), pods_needed(5000, lat, 40))
```

You do not scale to 250 pods during a PSP brownout: you shed load with deadlines, circuit breaking and
RESOURCE_EXHAUSTED, keeping in-flight work bounded.

## Interview check

**Q: Why make every mutation take a request_id?**
> Deadlines and retries mean a caller can never be sure whether a mutation ran. A client-generated idempotency key stored with the result lets the server return the original outcome on replay, making retries and hedges safe.

**Q: Why not stream between checkout and payments?**
> Each operation is an independent request/response with its own deadline, status and retry semantics; unary calls balance per call across pods and are simpler to operate. Streaming would pin traffic and require custom correlation and error handling.

**Q: How do you keep 30 services' clients consistent?**
> One buf module with shared protos, lint and breaking checks in CI, generated SDKs published per language, a default service config (timeouts, retries) distributed through the resolver or xDS, and shared interceptors for auth, telemetry and deadlines.

**Q: How do you represent money?**
> Never as a double. A `Money` message with currency code, integer units and nanos (like `google.type.Money`), or integer minor units plus currency, with validation.

**Q: How does an order become visible to email and analytics?**
> Through an event (`OrderPlaced`) published via the transactional outbox to Kafka with a protobuf schema in a registry, not via synchronous gRPC fan-out, so those consumers cannot slow down or fail checkout.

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
