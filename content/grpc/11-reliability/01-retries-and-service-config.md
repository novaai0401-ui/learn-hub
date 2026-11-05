---
title: Retries and the service config
description: The service config JSON, the retryPolicy fields (maxAttempts, backoff, retryableStatusCodes), jittered exponential backoff, commit points, pushback and retry throttling, simulated deterministically.
minutes: 18
objectives:
  - Write a service config with per-method timeouts and retry policies
  - Explain jittered exponential backoff, when a call is committed, and server pushback
  - Implement retry throttling and explain how it prevents retry storms
---

## Explain it like I'm 10

gRPC can retry failed calls automatically, using rules written in a "service config". You choose how many attempts, how long to wait between them, and which errors are worth retrying. Throttling stops retries from making an outage worse.

Think of a delivery driver with written instructions: "If nobody answers, try again up to 3 times. Wait 1 minute, then 2, then 4, plus a little random time. Only retry if the door was locked, not if the address was wrong. If most houses on the street are failing today, stop retrying."

Tiny example: retryPolicy maxAttempts 3, initialBackoff 0.1s, maxBackoff 1s, backoffMultiplier 2, retryableStatusCodes ["UNAVAILABLE"]. Once the server has started sending a reply, the call is "committed" and will not be retried. The server can also push back with "do not retry".

Words to know:
- **Service config**: JSON settings for how a client calls a service.
- **retryPolicy**: the rules for automatic retries.
- **maxAttempts**: the total number of tries including the first.
- **Backoff / jitter**: growing waits, with randomness added.
- **retryableStatusCodes**: which status codes trigger a retry.
- **Commit point**: the moment after which a call can no longer be retried.
- **Retry throttling**: turning off retries when too many calls are failing.

## The service config

gRPC clients take a **service config**: JSON that sets per-method behaviour (timeouts, retries, hedging, message
limits, wait-for-ready) and the load-balancing policy. It can come from the client (default service config) or
from name resolution (DNS TXT records or xDS), so a service owner can tune clients centrally.

```json
{
  "loadBalancingConfig": [{ "round_robin": {} }],
  "methodConfig": [
    {
      "name": [{ "service": "acme.orders.v1.OrderService", "method": "GetOrder" },
               { "service": "acme.orders.v1.OrderService", "method": "ListOrders" }],
      "timeout": "0.5s",
      "waitForReady": false,
      "retryPolicy": {
        "maxAttempts": 4,
        "initialBackoff": "0.1s",
        "maxBackoff": "1s",
        "backoffMultiplier": 2,
        "retryableStatusCodes": ["UNAVAILABLE", "RESOURCE_EXHAUSTED"]
      }
    }
  ],
  "retryThrottling": { "maxTokens": 10, "tokenRatio": 0.1 }
}
```

```python
# Python: pass it as a channel option (retries are enabled by default in recent grpcio; grpc.enable_retries = 1)
import json, grpc
channel = grpc.insecure_channel("orders.internal:50051", options=[("grpc.service_config", json.dumps(cfg))])
```

```go
conn, _ := grpc.NewClient(target, grpc.WithDefaultServiceConfig(cfgJSON), grpc.WithTransportCredentials(creds))
```

```java
ManagedChannel ch = ManagedChannelBuilder.forTarget(target).defaultServiceConfig(cfgMap).enableRetry().build();
```

Rules from the retry design (gRFC A6):

* `maxAttempts` includes the original call and is capped at **5** by the client (larger values are clamped).
* Backoff is **jittered**: the current gRFC A6 text says retry n waits
  `min(initialBackoff * multiplier^(n-1), maxBackoff) * random(0.8, 1.2)` (plus or minus 20%, the same jitter the
  grpc.io retry guide describes: a 100 ms backoff becomes 80-120 ms). Earlier revisions of A6, and some older
  implementations, used "full jitter" `random(0, cap)`; if an interviewer quotes either, say which one you mean.
* Validation: `maxAttempts` must be an integer > 1; `initialBackoff` and `maxBackoff` must be durations > 0;
  `backoffMultiplier` > 0; `retryableStatusCodes` a non-empty list (names or integers). For `retryThrottling`,
  `maxTokens` is in (0, 1000] and `tokenRatio` > 0 (only three decimal places count). An invalid retry policy makes
  the whole service config invalid.
* A call is retried only while **uncommitted**: once the client has received response headers (or any message)
  the call is committed and failures are returned to the application. Streams are retried only before the first
  response.
* The server can steer with the **`grpc-retry-pushback-ms`** trailer: a value means "retry after exactly N ms" (and the
  backoff then resets to `initialBackoff`); a negative or unparseable value means "do not retry".
* Transparent retries: if the request never left the client or never reached the server application (for example
  a stream refused by GOAWAY), the library retries it even without a policy.
* The whole retry sequence is bounded by the call's **deadline**: retries never extend it.

```python run
import random
random.seed(0)

def backoff_caps(initial, multiplier, maximum, attempts):
    return [min(initial * multiplier ** (n - 1), maximum) for n in range(1, attempts)]

def call_with_retries(outcomes, policy, deadline_ms):
    """outcomes: per attempt (status, latency_ms). Returns the trace."""
    t, trace = 0, []
    caps = backoff_caps(policy["initial"], policy["mult"], policy["max"], policy["maxAttempts"])
    for attempt, (status, latency) in enumerate(outcomes[:policy["maxAttempts"]], start=1):
        if t + latency > deadline_ms:
            trace.append(f"#{attempt} t={t} DEADLINE_EXCEEDED")
            return trace
        t += latency
        trace.append(f"#{attempt} t={t} {status}")
        if status == "OK" or status not in policy["retryable"] or attempt == policy["maxAttempts"]:
            return trace
        wait = round(caps[attempt - 1] * random.uniform(0.8, 1.2))   # A6: +/-20% jitter
        trace.append(f"   backoff {wait}ms (base {caps[attempt - 1]}ms)")
        t += wait
    return trace

policy = {"maxAttempts": 4, "initial": 100, "mult": 2, "max": 1000, "retryable": {"UNAVAILABLE"}}
print("caps:", backoff_caps(100, 2, 1000, 6))
print(call_with_retries([("UNAVAILABLE", 20), ("UNAVAILABLE", 20), ("OK", 30)], policy, 1000))
print(call_with_retries([("INVALID_ARGUMENT", 10)], policy, 1000))
print(call_with_retries([("UNAVAILABLE", 300)] * 4, policy, 1000))
```

Jitter matters: without it, every client that failed at the same moment retries at the same moment, producing
synchronized waves against a recovering server.

## Retry throttling

Each client channel keeps a token count starting at `maxTokens`. Every failed attempt subtracts 1; every success
adds `tokenRatio`. Retries are only allowed while tokens are **above `maxTokens / 2`**. When a backend is
broadly failing, clients stop retrying, so retries cannot multiply load (with 4 attempts, a naive client sends up to
4x traffic exactly when the backend is weakest).

## Exercise: retry throttling

Implement `Throttle(max_tokens, token_ratio)` with `on_failure()`, `on_success()` (tokens capped at max) and
`can_retry()` (tokens > max/2). Then run the scenario and print the tokens and decision after each event.

```python exercise id=throttle
class Throttle:
    def __init__(self, max_tokens, token_ratio):
        self.max, self.ratio, self.tokens = max_tokens, token_ratio, float(max_tokens)

    def on_failure(self):
        pass  # TODO

    def on_success(self):
        pass  # TODO

    def can_retry(self):
        return True  # TODO

t = Throttle(10, 0.1)
for event in ["fail"] * 6 + ["ok"] * 3 + ["fail"]:
    t.on_failure() if event == "fail" else t.on_success()
    print(event, round(t.tokens, 2), t.can_retry())
```

```text expect id=throttle
fail 9.0 True
fail 8.0 True
fail 7.0 True
fail 6.0 True
fail 5.0 False
fail 4.0 False
ok 4.1 False
ok 4.2 False
ok 4.3 False
fail 3.3 False
```

```python solution id=throttle
class Throttle:
    def __init__(self, max_tokens, token_ratio):
        self.max, self.ratio, self.tokens = max_tokens, token_ratio, float(max_tokens)

    def on_failure(self):
        self.tokens = max(0.0, self.tokens - 1)

    def on_success(self):
        self.tokens = min(float(self.max), self.tokens + self.ratio)

    def can_retry(self):
        return self.tokens > self.max / 2

t = Throttle(10, 0.1)
for event in ["fail"] * 6 + ["ok"] * 3 + ["fail"]:
    t.on_failure() if event == "fail" else t.on_success()
    print(event, round(t.tokens, 2), t.can_retry())
```

Recovery is deliberately slow: it takes 10 successes to earn back one failure's token.

## Exercise: parse a duration and clamp the policy

Service config durations are strings like `"0.1s"`. Write `normalize(policy)` returning
`(max_attempts, initial_ms, max_ms, multiplier)` with `maxAttempts` clamped to 5, and raising `ValueError` if
`maxAttempts < 2` or `retryableStatusCodes` is empty (both are invalid per the spec).

```python exercise id=normalize
def ms(duration):
    # TODO: "0.25s" -> 250
    return 0

def normalize(p):
    # TODO
    return ()

print(normalize({"maxAttempts": 4, "initialBackoff": "0.1s", "maxBackoff": "1s", "backoffMultiplier": 2,
                 "retryableStatusCodes": ["UNAVAILABLE"]}))
print(normalize({"maxAttempts": 9, "initialBackoff": "0.25s", "maxBackoff": "5s", "backoffMultiplier": 1.5,
                 "retryableStatusCodes": ["UNAVAILABLE"]}))
for bad in [{"maxAttempts": 1, "retryableStatusCodes": ["UNAVAILABLE"]}, {"maxAttempts": 3, "retryableStatusCodes": []}]:
    try:
        normalize({"initialBackoff": "1s", "maxBackoff": "1s", "backoffMultiplier": 1, **bad})
    except ValueError as e:
        print("invalid:", e)
```

```text expect id=normalize
(4, 100, 1000, 2)
(5, 250, 5000, 1.5)
invalid: maxAttempts must be >= 2
invalid: retryableStatusCodes must not be empty
```

```python solution id=normalize
def ms(duration):
    return round(float(duration.rstrip("s")) * 1000)

def normalize(p):
    if p["maxAttempts"] < 2:
        raise ValueError("maxAttempts must be >= 2")
    if not p["retryableStatusCodes"]:
        raise ValueError("retryableStatusCodes must not be empty")
    return (min(p["maxAttempts"], 5), ms(p["initialBackoff"]), ms(p["maxBackoff"]), p["backoffMultiplier"])

print(normalize({"maxAttempts": 4, "initialBackoff": "0.1s", "maxBackoff": "1s", "backoffMultiplier": 2,
                 "retryableStatusCodes": ["UNAVAILABLE"]}))
print(normalize({"maxAttempts": 9, "initialBackoff": "0.25s", "maxBackoff": "5s", "backoffMultiplier": 1.5,
                 "retryableStatusCodes": ["UNAVAILABLE"]}))
for bad in [{"maxAttempts": 1, "retryableStatusCodes": ["UNAVAILABLE"]}, {"maxAttempts": 3, "retryableStatusCodes": []}]:
    try:
        normalize({"initialBackoff": "1s", "maxBackoff": "1s", "backoffMultiplier": 1, **bad})
    except ValueError as e:
        print("invalid:", e)
```

## Interview check

**Q: How do you configure retries in gRPC?**
> With a `retryPolicy` in the service config's `methodConfig`: `maxAttempts` (capped at 5), `initialBackoff`, `maxBackoff`, `backoffMultiplier` and `retryableStatusCodes`, plus optional channel-wide `retryThrottling`. Supply it as the default service config on the channel or through the resolver (DNS TXT or xDS).

**Q: When does gRPC stop retrying a call even if the status is retryable?**
> When the call is committed (response headers or a message received), when `maxAttempts` is reached, when the deadline would be exceeded, when throttling tokens are at or below half, or when the server's pushback says not to.

**Q: Why jitter?**
> Clients that failed together would otherwise retry together, creating synchronized load spikes that knock a recovering server down again. Jitter spreads them out: gRFC A6 multiplies each backoff by random(0.8, 1.2); full jitter (random between 0 and the cap) spreads even more at the cost of sometimes retrying almost immediately.

**Q: What prevents retry storms?**
> Retry throttling per channel (token bucket that disables retries when failures dominate), capped attempts, backoff, deadlines that bound the total, pushback from overloaded servers, and retrying at one layer only, not at every hop (retries multiply: 3 attempts at each of 3 layers is 27x).

**Q: Which calls should you retry?**
> Idempotent ones (reads, idempotent writes with request ids) on UNAVAILABLE, and possibly RESOURCE_EXHAUSTED with backoff. Non-idempotent operations only with idempotency keys. Never retry INVALID_ARGUMENT, PERMISSION_DENIED or NOT_FOUND.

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
