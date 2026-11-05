---
title: Performance tuning
description: Connection and channel reuse, message size limits, compression trade-offs, streaming vs unary, flow-control windows, concurrency limits, and payload design, with a latency cost model.
minutes: 15
objectives:
  - Quantify the cost of creating channels per call versus reusing one
  - Set message size limits and compression deliberately
  - Find the usual performance bottlenecks in gRPC services
---

## Explain it like I'm 10

gRPC is fast by default, but a few big levers make the most difference: reusing channels, sizing messages sensibly, choosing compression wisely, picking streaming or unary calls, tuning flow-control windows and limiting concurrency.

Think of running a school bus service. Keep the buses running instead of buying a new bus for each trip (channel reuse). Do not try to fit the whole school on one bus (message size limits). Folding coats makes room but takes time (compression). One bus doing a round trip all day can beat many separate trips (streaming).

Tiny example: creating a new channel per call adds DNS, a TCP handshake, a TLS handshake and HTTP/2 setup, several network round trips, before every call. Reusing one channel pays that once. A default maximum message of 4 MB blocks giant replies; paging is often better than raising it. A cost model adds network time, encode time and server time to predict latency.

Words to know:
- **Channel reuse**: keeping one connection for many calls.
- **Message size limit**: the largest message allowed, 4 MB by default to receive.
- **Compression trade-off**: smaller bytes in exchange for CPU time.
- **Streaming vs unary**: one long call with many messages, or many short calls.
- **Flow-control window**: how much data may be in flight.
- **Concurrency limit**: the maximum number of calls at the same time.
- **Latency cost model**: adding up each step's time to estimate total delay.

## The big levers

1. **Reuse channels.** A new channel costs DNS, a TCP handshake (1 RTT), a TLS 1.3 handshake (1 RTT), the HTTP/2
   preface and SETTINGS exchange, and cold flow-control windows. One channel per target, shared by all threads;
   stubs are free. The official performance best practices say exactly this.
2. **Keep messages reasonably small.** Default max receive is 4 MiB; raising it to hundreds of MB means huge
   allocations and latency spikes. Chunk with streaming or store blobs elsewhere.
3. **Compression only where it pays**: on slow or metered links and for text-heavy payloads; usually off for
   intra-datacenter calls (CPU cost and latency). Never on encrypted or already compressed data.
4. **Streaming for high message rates** on one logical flow (fewer headers and stream setups), unary for
   everything else (better balancing, retries).
5. **Concurrency**: grpcio sync servers are bounded by `max_workers`; use `grpc.aio` for many concurrent or
   long-lived calls. Watch `MAX_CONCURRENT_STREAMS` (whatever the server or proxy advertises; around 100 is a common configured cap): with very high concurrency, use
   several channels (with distinct channel args so they do not share a subchannel) or a pool.
6. **Flow-control windows** for high-bandwidth, high-latency links: BDP probing is on by default; static window
   overrides (`grpc.http2.lookahead_bytes` and similar) are rarely needed.
7. **Payload design**: avoid deep nesting, giant repeated fields and `Struct`/`Any` in hot paths; use
   `bytes` for opaque blobs; consider field masks to return less.
8. **Language specifics**: arenas in C++, avoid copying `ByteString` in Java, reuse buffers and use
   `proto.MarshalOptions` / `vtprotobuf` in Go, and in Python prefer the upb-backed protobuf (default since 4.21).

```python
# Python: message size limits and compression on the channel and server
channel = grpc.insecure_channel(target, options=[
    ("grpc.max_receive_message_length", 16 * 1024 * 1024),
    ("grpc.max_send_message_length", 16 * 1024 * 1024),
], compression=grpc.Compression.Gzip)
stub.GetReport(req, compression=grpc.Compression.NoCompression)      # per call override
server = grpc.server(executor, options=[("grpc.max_receive_message_length", 16 * 1024 * 1024)],
                     maximum_concurrent_rpcs=500)                      # excess calls get RESOURCE_EXHAUSTED
```

```go
conn, _ := grpc.NewClient(target, grpc.WithTransportCredentials(creds),
	grpc.WithDefaultCallOptions(grpc.MaxCallRecvMsgSize(16<<20), grpc.UseCompressor(gzip.Name)))
srv := grpc.NewServer(grpc.MaxRecvMsgSize(16<<20), grpc.MaxConcurrentStreams(1000), grpc.NumStreamWorkers(uint32(runtime.NumCPU())))
```

## A latency cost model

```python run
RTT = 2.0              # ms within a region
TLS_RTTS = 1           # TLS 1.3 full handshake
SERVER_MS = 1.5        # server work per call

def per_call_channel(n):
    setup = RTT * (1 + TLS_RTTS) + RTT      # TCP + TLS + HTTP/2 preface/settings
    return n * (setup + RTT + SERVER_MS)

def reused_channel(n, concurrency=1):
    setup = RTT * (1 + TLS_RTTS) + RTT
    return setup + (n / concurrency) * (RTT + SERVER_MS)

for n in [1, 100, 10_000]:
    print(f"{n:>6} calls: new channel each {per_call_channel(n):>10.1f} ms | reused {reused_channel(n):>9.1f} ms"
          f" | reused, 50 in flight {reused_channel(n, 50):>8.1f} ms")
```

Multiplexing is the multiplier: 50 concurrent calls on one connection finish in roughly 1/50 of the sequential time,
until a bottleneck (server workers, MAX_CONCURRENT_STREAMS, bandwidth) appears.

## Exercise: choose a chunk size

A 50 MiB file is uploaded with client streaming. Each message costs 5 bytes of gRPC framing plus about 10 bytes of
protobuf overhead (tag and length). Write `plan(total, chunk, limit)` returning `(messages, overhead_bytes,
ok)` where `ok` is False if a single message (chunk + 15) exceeds `limit`.

```python exercise id=chunks
def plan(total, chunk, limit):
    # TODO: messages = ceil(total / chunk)
    return (0, 0, True)

MiB = 1024 * 1024
for chunk in [16 * 1024, 64 * 1024, 1 * MiB, 4 * MiB]:
    print(chunk, plan(50 * MiB, chunk, 4 * MiB))
```

```text expect id=chunks
16384 (3200, 48000, True)
65536 (800, 12000, True)
1048576 (50, 750, True)
4194304 (13, 195, False)
```

```python solution id=chunks
import math

def plan(total, chunk, limit):
    messages = math.ceil(total / chunk)
    return (messages, messages * 15, chunk + 15 <= limit)

MiB = 1024 * 1024
for chunk in [16 * 1024, 64 * 1024, 1 * MiB, 4 * MiB]:
    print(chunk, plan(50 * MiB, chunk, 4 * MiB))
```

A 4 MiB chunk plus framing overflows the default 4 MiB limit: a classic off-by-a-few-bytes production failure
(RESOURCE_EXHAUSTED). Chunks of 64 KiB to 1 MiB keep overhead negligible and memory bounded.

## Interview check

**Q: Top performance best practices for gRPC?**
> Reuse channels; set deadlines; keep messages small and stream big data; enable keepalive for long-lived connections; use async servers for high concurrency; balance per request; avoid unnecessary compression; and use multiple channels if MAX_CONCURRENT_STREAMS becomes the bottleneck.

**Q: Why is creating a channel per request bad?**
> Each new channel performs DNS, TCP and TLS handshakes and HTTP/2 setup, starts with cold windows, and leaks resources if not closed. It adds several RTTs per call and defeats multiplexing and load-balancing state.

**Q: When does compression hurt?**
> On fast internal networks where CPU becomes the bottleneck, for small messages (overhead exceeds savings), for already compressed or encrypted data, and when attacker-controlled data is compressed alongside secrets (length side channels).

**Q: What happens if a message exceeds the size limit?**
> The receiver fails the call with RESOURCE_EXHAUSTED ("received message larger than max"). Raise limits deliberately on both sides if needed, but prefer streaming chunks or pagination.

**Q: Your Python gRPC server stalls at about 10 concurrent requests. Why?**
> Likely the sync server's ThreadPoolExecutor `max_workers=10`: each in-flight call (and each open stream) occupies a thread. Increase workers for blocking I/O, switch to `grpc.aio`, or run several processes (with `SO_REUSEPORT` via the `grpc.so_reuseport` option) for CPU-bound work, since the GIL limits threads.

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
