---
title: HTTP/2 flow control and HPACK, simulated
description: A credit-based flow-control simulation showing how a slow gRPC consumer stalls a fast producer, BDP-based window tuning, MAX_CONCURRENT_STREAMS, and a closer look at HPACK's dynamic table.
minutes: 15
objectives:
  - Simulate stream-level flow control with WINDOW_UPDATE and observe backpressure
  - Explain connection vs stream windows, BDP probing and max concurrent streams
  - Explain how HPACK's dynamic table evicts entries
---

## Explain it like I'm 10

Flow control stops a fast sender from overwhelming a slow receiver. HTTP/2 does this with credits: the receiver says how many more bytes it can take. This lesson also covers stream limits, a well-known attack, and how header compression remembers previous headers.

Think of a lunch queue with tokens. The dinner lady gives you 3 plate tokens; you can only take 3 plates until she hands you more. If you eat slowly, you get tokens slowly, so the kitchen cannot pile plates on you. For headers, both sides keep a shared list of common phrases, so instead of saying the whole phrase again, you just say "phrase 62".

Tiny example: the window starts at 65,535 bytes. The sender sends 60,000 and must stop near the limit until a WINDOW_UPDATE gives more credit. MAX_CONCURRENT_STREAMS might be 100, so the 101st call waits. Tuning the window to the network's bandwidth-delay product helps on long, fast links.

Words to know:
- **Flow control**: the receiver limiting how much data is in flight.
- **Window / credit**: the number of bytes the sender may still send.
- **WINDOW_UPDATE**: the frame that adds more credit.
- **BDP**: bandwidth-delay product, how much data fills the network pipe.
- **MAX_CONCURRENT_STREAMS**: the limit on open streams per connection.
- **Rapid Reset**: an attack opening and cancelling streams very fast.
- **HPACK dynamic table**: a shared memory of recent headers.

## Credit-based flow control

The receiver starts each stream with a window (default 65,535 bytes; gRPC implementations raise it and use
**BDP probing**, measuring bandwidth-delay product with PINGs, to grow it automatically). The sender decrements
the window as it sends DATA; at zero it must stop. The receiver sends WINDOW_UPDATE as **the application consumes**
data, not when bytes arrive. So a server streaming to a slow client is throttled to the client's pace with bounded
memory on both sides.

```python run
WINDOW = 10            # bytes of credit per stream (tiny, for the demo)
MSG = 4                # each gRPC message is 4 bytes on the wire

window, sent, in_buffer, consumed, log = WINDOW, 0, 0, 0, []
for tick in range(12):
    # producer: wants to send a message every tick
    if window >= MSG:
        window -= MSG; in_buffer += MSG; sent += 1; action = "send"
    else:
        action = "BLOCKED"
    # consumer: slow, reads one message every 3 ticks and returns credit
    if tick % 3 == 2 and in_buffer >= MSG:
        in_buffer -= MSG; consumed += 1; window += MSG
        action += " | WINDOW_UPDATE +4"
    log.append(f"t={tick:>2} window={window:>2} buffered={in_buffer:>2} {action}")
print("\n".join(log))
print("sent", sent, "consumed", consumed, "max buffered <= window:", in_buffer <= WINDOW)
```

In grpcio's sync API, a server-streaming handler is a generator, and the framework only pulls the next item when it
can send. In Go, `stream.Send()` blocks when the window is exhausted. In async Python (`grpc.aio`),
`await context.write(msg)` waits. That blocking **is** backpressure; an implementation that queues unboundedly
instead (for example pushing into an unbounded channel from another goroutine) loses it.

## Connection vs stream windows, and concurrency limits

* There is a window **per stream** and one for the **whole connection**; both must have credit.
* A single huge stream can starve the connection window, slowing every other call on that connection.
* `SETTINGS_MAX_CONCURRENT_STREAMS` limits in-flight streams per connection. Defaults vary a lot:
  grpc-go servers advertise effectively unlimited (`math.MaxUint32`) unless you set `grpc.MaxConcurrentStreams`,
  Envoy defaults to 2^31-1, nginx's `http2_max_concurrent_streams` is 128, and RFC 9113 only recommends "no smaller
  than 100". Operators and managed LBs commonly cap it around 100, so treat 100 as a typical configured value, not a
  gRPC default. Calls beyond it queue in the client until a stream frees up, which looks like latency
  with no server-side explanation. Fixes: more connections (a channel pool or a subchannel per backend) or fewer
  long-lived streams per connection.

## Abuse limits: HTTP/2 Rapid Reset and friends

Every HTTP/2 server is a target for protocol-level abuse, and gRPC servers inherit it. The best known is
**Rapid Reset (CVE-2023-44487, October 2023)**: a client opens a stream and immediately sends RST_STREAM, over and
over. Cancelled streams do not count against `MAX_CONCURRENT_STREAMS`, so one connection could make the server
start unbounded work. gRPC releases patched in October 2023 (grpc-go 1.56.3/1.57.1/1.58.3, C-core and grpc-java
equivalents) bound it: grpc-go, for example, now refuses to run more handlers than `MaxConcurrentStreams` at once,
and several HTTP/2 stacks (Envoy, Go's x/net/http2, others) now close connections whose clients reset streams abusively. Senior answers name the defensive knobs:
`MAX_CONCURRENT_STREAMS` explicitly set, `SETTINGS_MAX_HEADER_LIST_SIZE` (header-flood protection, grpc-go
`MaxHeaderListSize`), receive message size limits, keepalive enforcement (ping floods), connection idle/age limits,
and staying current on gRPC patch releases. At the edge, Envoy has its own limits (`max_concurrent_streams`,
overload manager, premature-reset checks).

## HPACK's dynamic table

The table has a size limit (`SETTINGS_HEADER_TABLE_SIZE`, default 4,096 bytes); each entry costs
`len(name) + len(value) + 32`. New entries go in front; when full, the **oldest** entries are evicted.

## Exercise: an HPACK dynamic table

Implement `DynamicTable(max_size)` with `add(name, value)` (evicting oldest entries until it fits; an entry larger
than the whole table empties the table and is not added), `size()` and `entries()` (newest first).

```python exercise id=hpack
class DynamicTable:
    def __init__(self, max_size):
        self.max_size = max_size
        self.items = []          # newest first

    def size(self):
        # TODO: each entry costs len(name) + len(value) + 32
        return 0

    def add(self, name, value):
        # TODO
        pass

    def entries(self):
        return [f"{n}: {v}" for n, v in self.items]

t = DynamicTable(120)
t.add(":path", "/acme.users.v1.UserService/GetUser")   # 5 + 34 + 32 = 71
print(t.size(), t.entries())
t.add("content-type", "application/grpc")              # 12 + 16 + 32 = 60 -> evicts the oldest
print(t.size(), t.entries())
t.add("x", "y")                                         # 34
print(t.size(), t.entries())
t.add("huge", "v" * 200)
print(t.size(), t.entries())
```

```text expect id=hpack
71 [':path: /acme.users.v1.UserService/GetUser']
60 ['content-type: application/grpc']
94 ['x: y', 'content-type: application/grpc']
0 []
```

```python solution id=hpack
class DynamicTable:
    def __init__(self, max_size):
        self.max_size = max_size
        self.items = []          # newest first

    def size(self):
        return sum(len(n) + len(v) + 32 for n, v in self.items)

    def add(self, name, value):
        cost = len(name) + len(value) + 32
        while self.items and self.size() + cost > self.max_size:
            self.items.pop()     # evict the oldest
        if cost <= self.max_size:
            self.items.insert(0, (name, value))

    def entries(self):
        return [f"{n}: {v}" for n, v in self.items]

t = DynamicTable(120)
t.add(":path", "/acme.users.v1.UserService/GetUser")   # 5 + 34 + 32 = 71
print(t.size(), t.entries())
t.add("content-type", "application/grpc")              # 12 + 16 + 32 = 60 -> evicts the oldest
print(t.size(), t.entries())
t.add("x", "y")                                         # 34
print(t.size(), t.entries())
t.add("huge", "v" * 200)
print(t.size(), t.entries())
```

## Exercise: stream and connection windows together

A sender has two streams. Each DATA send on a stream is limited by **both** that stream's window and the shared
connection window. Write `send_round(want, stream_win, conn)` that visits streams in id order, sends
`min(want, stream window, connection window)` bytes on each, updates all three, and returns `(sent, conn)`.
Then apply the receiver's WINDOW_UPDATEs (connection +10, stream 1 +8) and send another round.

```python exercise id=windows
def send_round(want, stream_win, conn):
    sent = {}
    # TODO
    return sent, conn

want = {1: 12, 3: 6}
stream_win = {1: 8, 3: 8}
conn = 10
sent, conn = send_round(want, stream_win, conn)
print(sent, conn, stream_win)
conn += 10; stream_win[1] += 8              # WINDOW_UPDATE on stream 0 (connection) and on stream 1
sent, conn = send_round(want, stream_win, conn)
print(sent, conn, stream_win)
print("left to send:", want)
```

```text expect id=windows
{1: 8, 3: 2} 0 {1: 0, 3: 6}
{1: 4, 3: 4} 2 {1: 4, 3: 2}
left to send: {1: 0, 3: 0}
```

```python solution id=windows
def send_round(want, stream_win, conn):
    sent = {}
    for sid in sorted(want):
        n = min(want[sid], stream_win[sid], conn)
        sent[sid] = n
        want[sid] -= n
        stream_win[sid] -= n
        conn -= n
    return sent, conn

want = {1: 12, 3: 6}
stream_win = {1: 8, 3: 8}
conn = 10
sent, conn = send_round(want, stream_win, conn)
print(sent, conn, stream_win)
conn += 10; stream_win[1] += 8              # WINDOW_UPDATE on stream 0 (connection) and on stream 1
sent, conn = send_round(want, stream_win, conn)
print(sent, conn, stream_win)
print("left to send:", want)
```

In round 1, stream 3 still had 6 bytes of its own credit but got only 2: stream 1 used up the shared connection
window. That is the "one big stream slows every call on the connection" effect in miniature.

## Interview check

**Q: How does flow control create backpressure in a gRPC stream?**
> The receiver only returns window credit as its application reads messages. When a slow consumer stops reading, the sender's window reaches zero and its send call blocks (or its async write waits), so the producer slows to the consumer's rate with bounded buffers.

**Q: What is BDP probing?**
> gRPC measures the bandwidth-delay product using PING round trips and the bytes received in between, then raises the flow-control window so a single stream can fill a high-latency, high-bandwidth link. A fixed 64 KiB window would cap throughput at 64 KiB per round trip.

**Q: Why can calls queue even though the server is idle?**
> The connection hit `MAX_CONCURRENT_STREAMS` limit (often configured around 100 by operators, proxies or managed LBs; grpc-go's own default is unlimited) because of many long-lived streams or many concurrent calls on one connection. New calls wait in the client for a free stream. Use more connections, or reduce long-lived streams per channel.

**Q: Can one big stream slow other calls on the same connection?**
> Yes. It shares the connection-level window and the TCP connection; a large transfer can use up connection credit and bandwidth, and a packet loss stalls everything (TCP head-of-line). Separate bulk transfers onto their own channel.

**Q: How does HPACK evict entries and why might it matter?**
> The dynamic table is bounded (default 4096 bytes, each entry costs name + value + 32); adding an entry evicts the oldest until it fits. Many distinct large headers churn the table and remove the compression benefit; extremely large headers can also hit header-list size limits (`SETTINGS_MAX_HEADER_LIST_SIZE`, often 8-16 KiB), failing calls.
