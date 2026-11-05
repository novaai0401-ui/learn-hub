---
title: Hedging for tail latency
description: The hedgingPolicy (maxAttempts, hedgingDelay, nonFatalStatusCodes), how hedged requests cut p99 latency, their cost, cancellation of losers, and language support.
minutes: 14
objectives:
  - Explain how hedging differs from retries
  - Simulate hedged requests and measure the effect on tail latency and load
  - Know when hedging is safe and where it is implemented
---

## Explain it like I'm 10

Hedging means sending the same request to a second server if the first is slow, then using whichever answer comes back first. It cuts the slowest response times, but costs extra work, so it is only safe for requests that can be repeated without harm.

Think of calling two taxi companies when the first is slow to answer. Whichever arrives first, you take, and you cancel the other. It gets you home faster on bad nights, but it costs the taxi firms extra trips, and you would never do it for something like "pay this bill".

Tiny example: hedgingPolicy maxAttempts 2, hedgingDelay 50ms. If the first call has not answered in 50 ms, a second identical call goes to another server. If one answers in 60 ms, the other is cancelled. The p99 latency might drop from 400 ms to 80 ms, at the price of more total calls.

Words to know:
- **Hedging**: sending a backup copy of a slow request.
- **hedgingDelay**: how long to wait before sending the backup.
- **nonFatalStatusCodes**: errors that let other hedged attempts continue.
- **p99 latency**: the time under which 99 percent of calls finish.
- **Tail latency**: the slowest few responses.
- **Idempotent / read-only**: safe to do more than once.

## Retry vs hedge

A **retry** waits for a failure, then tries again. A **hedge** does not wait for failure: if the first attempt has
not answered within `hedgingDelay`, it sends another attempt (to another backend, if the LB policy picks one)
while the first is still running, and takes **the first successful response**, cancelling the others. This
attacks tail latency (a slow GC pause, a noisy neighbour) at the cost of extra load, the idea from Dean and Barroso's
"The Tail at Scale" (2013).

```json
{
  "methodConfig": [{
    "name": [{ "service": "acme.search.v1.SearchService", "method": "Search" }],
    "hedgingPolicy": {
      "maxAttempts": 3,
      "hedgingDelay": "0.05s",
      "nonFatalStatusCodes": ["UNAVAILABLE", "RESOURCE_EXHAUSTED"]
    }
  }]
}
```

A method has either a `retryPolicy` or a `hedgingPolicy`, not both. `maxAttempts` is capped at 5; if
`hedgingDelay` is omitted, all attempts are sent at once. A failure with a non-fatal code triggers the next hedge
immediately (skipping the rest of the delay); a fatal status (one not in `nonFatalStatusCodes`) from any attempt
cancels the outstanding attempts and ends the call with that status. Retry throttling applies to
hedges too, and `grpc-retry-pushback-ms` can delay or stop further hedges.

**Language support**: hedging is part of the retry design (gRFC A6) and is implemented in grpc-java. grpc-go and
the C-core based libraries (Python, C++, Ruby...) implement retries but, at the time of writing, not hedging;
check your version's documentation before relying on it.

## Only hedge idempotent, read-only work

Several attempts may all execute on servers. Hedging a non-idempotent `Charge` can charge twice. Hedge reads
(search, get, cache lookups) or writes with idempotency keys.

## Simulating p99 with and without hedges

```python run
import random

def latency(rng):
    return rng.choice([20] * 90 + [300] * 10)        # 10% of requests hit a slow replica

def percentile(values, p):
    s = sorted(values)
    return s[int(round(p / 100 * (len(s) - 1)))]

def run(hedge_delay=None, max_attempts=2, n=2000, seed=7):
    rng = random.Random(seed)
    results, sent = [], 0
    for _ in range(n):
        first = latency(rng); sent += 1
        best = first
        if hedge_delay is not None:
            for k in range(1, max_attempts):
                start = hedge_delay * k
                if best <= start:
                    break                        # already answered: no hedge sent
                best = min(best, start + latency(rng)); sent += 1
        results.append(best)
    return percentile(results, 50), percentile(results, 99), sent / n

for label, delay in [("no hedging", None), ("hedge after 50ms", 50), ("hedge after 10ms", 10)]:
    p50, p99, load = run(delay)
    print(f"{label:<18} p50={p50:>4}ms p99={p99:>4}ms attempts/request={load:.2f}")
```

Set `hedgingDelay` around the **p95** of normal latency: hedges then fire only for the slow tail, costing a few
percent extra load. A tiny delay approaches "always send two", doubling load for little extra gain.

## Exercise: first successful response wins

Given attempts as `(start_ms, latency_ms, status)` in send order, return `(winner_index, finish_ms, status)` for the
earliest-finishing attempt with status OK; if a fatal status (not OK and not in `non_fatal`) finishes before any OK,
return that attempt instead (fatal ends the call); if all fail non-fatally, return the last one to finish.

```python exercise id=hedge
def resolve(attempts, non_fatal):
    # TODO: order by finish time = start + latency
    return (None, None, None)

NF = {"UNAVAILABLE"}
print(resolve([(0, 300, "OK"), (50, 20, "OK"), (100, 20, "OK")], NF))
print(resolve([(0, 30, "UNAVAILABLE"), (50, 40, "OK")], NF))
print(resolve([(0, 300, "OK"), (50, 10, "INVALID_ARGUMENT")], NF))
print(resolve([(0, 30, "UNAVAILABLE"), (50, 40, "UNAVAILABLE")], NF))
```

```text expect id=hedge
(1, 70, 'OK')
(1, 90, 'OK')
(1, 60, 'INVALID_ARGUMENT')
(1, 90, 'UNAVAILABLE')
```

```python solution id=hedge
def resolve(attempts, non_fatal):
    order = sorted(range(len(attempts)), key=lambda i: attempts[i][0] + attempts[i][1])
    for i in order:
        start, lat, status = attempts[i]
        if status == "OK" or status not in non_fatal:
            return (i, start + lat, status)
    last = order[-1]
    return (last, attempts[last][0] + attempts[last][1], attempts[last][2])

NF = {"UNAVAILABLE"}
print(resolve([(0, 300, "OK"), (50, 20, "OK"), (100, 20, "OK")], NF))
print(resolve([(0, 30, "UNAVAILABLE"), (50, 40, "OK")], NF))
print(resolve([(0, 300, "OK"), (50, 10, "INVALID_ARGUMENT")], NF))
print(resolve([(0, 30, "UNAVAILABLE"), (50, 40, "UNAVAILABLE")], NF))
```

## Interview check

**Q: What is hedging and how is it different from retrying?**
> Sending additional copies of a request after a delay without waiting for the first to fail, then taking the first good response and cancelling the rest. Retries react to failures; hedges react to slowness, trading extra load for lower tail latency.

**Q: How would you choose the hedging delay?**
> Around the p95 (or p90) latency of healthy calls, so hedges fire only for the slow tail. Measure the extra load (typically a few percent) and cap it with retry throttling.

**Q: When must you not hedge?**
> For non-idempotent operations without idempotency keys (several attempts may execute), for expensive calls where doubling load is unaffordable, and when the slowness is caused by load: hedging an overloaded backend adds more load.

**Q: Which gRPC implementations support hedging?**
> It is specified in the retry design and implemented in grpc-java. grpc-go and C-core based languages (Python, C++) support retries but not hedging at the time of writing; you can approximate it in application code with concurrent calls and cancellation.

**Q: What happens to the losing attempts?**
> The library cancels them (RST_STREAM), so servers that check cancellation stop work. Servers that ignore cancellation still do the full work, which is why cancellation-awareness matters for hedging to be cheap.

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
