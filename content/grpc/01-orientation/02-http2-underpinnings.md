---
title: HTTP/2 underpinnings
description: Why HTTP/1.1 is a poor RPC transport, and how HTTP/2 connections, streams, frames, multiplexing, HPACK and flow control work, simulated in Python.
minutes: 16
objectives:
  - Explain head-of-line blocking in HTTP/1.1 and how HTTP/2 multiplexing removes it at the HTTP layer
  - Describe connection, stream and frame, and decode the 9-byte frame header
  - Explain the idea behind HPACK and flow control
---

## Explain it like I'm 10

gRPC rides on HTTP/2, a newer version of the web's protocol. HTTP/2 lets many requests share one connection at the same time, by cutting each message into small labelled pieces called frames.

Think of one big conveyor belt between two buildings. Instead of waiting for one long parcel to finish travelling, every parcel is cut into small boxes, each labelled with its parcel number. Boxes from different parcels share the belt and are put back together at the other end. Headers are written in a shorthand both sides remember, so repeats are tiny.

Tiny example: three calls, A, B and C, run at once on one connection. The frames go A1, B1, A2, C1, B2. Each frame header says "I belong to stream 3" or "stream 5". Flow control means the receiver says "I can take 64 more kilobytes", so a fast sender cannot flood a slow reader.

Words to know:
- **HTTP/2**: a binary version of HTTP that multiplexes requests.
- **Connection**: one network link between client and server.
- **Stream**: one request and its response inside a connection.
- **Frame**: a small labelled chunk of a stream.
- **Multiplexing**: many streams sharing one connection at once.
- **HPACK**: HTTP/2's header compression.
- **Flow control**: the receiver limiting how much data may be sent to it.

## Why not HTTP/1.1?

HTTP/1.1 runs one request at a time per connection; a slow response blocks everything queued behind it
(**head-of-line blocking**). Browsers work around it with about 6 connections per host. For RPC with thousands of
concurrent calls that means thousands of TCP connections and TLS handshakes, plus text headers repeated on every request.

HTTP/2 (RFC 9113, which obsoletes RFC 7540) keeps HTTP semantics (methods, headers, status) but changes the wire:

| Concept | Meaning |
|---|---|
| **Connection** | One TCP (usually TLS, ALPN `h2`) connection, long-lived |
| **Stream** | One request/response exchange with an id. Client-initiated ids are **odd** (1, 3, 5...) and only increase |
| **Frame** | The unit on the wire: a 9-byte header plus payload. Frames of different streams interleave |
| **Multiplexing** | Many streams in flight on one connection at once (bounded by `SETTINGS_MAX_CONCURRENT_STREAMS`) |
| **HPACK** | Header compression: static table, per-connection dynamic table, Huffman coding (RFC 7541) |
| **Flow control** | Per-stream and per-connection credit windows (initial 65,535 bytes), refilled with WINDOW_UPDATE |

## The frame header

Every frame starts with **length** (24 bits), **type** (8), **flags** (8), and a reserved bit plus a 31-bit **stream id**.

| Type | Code | What gRPC uses it for |
|---|---|---|
| DATA | 0x0 | the length-prefixed protobuf messages |
| HEADERS | 0x1 | request headers, response headers, and **trailers** (`grpc-status`) |
| RST_STREAM | 0x3 | cancelling one call |
| SETTINGS | 0x4 | connection parameters (window size, max concurrent streams, max frame size) |
| PING | 0x6 | keepalive and bandwidth-delay-product probing |
| GOAWAY | 0x7 | graceful shutdown: "no new streams; last processed id is N" |
| WINDOW_UPDATE | 0x8 | flow-control credit |

Flags: `END_STREAM` = 0x1 (on DATA or HEADERS: this side is done sending), `END_HEADERS` = 0x4.

```python run
TYPES = {0: "DATA", 1: "HEADERS", 3: "RST_STREAM", 4: "SETTINGS", 6: "PING", 7: "GOAWAY", 8: "WINDOW_UPDATE"}

def frame(ftype, flags, stream_id, payload=b""):
    return len(payload).to_bytes(3, "big") + bytes([ftype, flags]) + (stream_id & 0x7FFFFFFF).to_bytes(4, "big") + payload

def parse_frame(buf):
    length = int.from_bytes(buf[0:3], "big")
    ftype, flags = buf[3], buf[4]
    sid = int.from_bytes(buf[5:9], "big") & 0x7FFFFFFF
    return TYPES[ftype], flags, sid, buf[9:9 + length]

f = frame(0, 0x1, 3, b"hello")
print(f.hex(" "))
print(parse_frame(f))
```

`00 00 05` is length 5, `00` is DATA, `01` is END_STREAM, `00 00 00 03` is stream 3, then the payload.

## Multiplexing, simulated

Three calls share one connection. The sender chops each stream's body into frames and interleaves them; the
receiver reassembles by stream id. A big response no longer blocks a small one at the HTTP layer.

```python run
from collections import deque

streams = {1: b"A" * 10, 3: b"B" * 4, 5: b"C" * 7}   # stream id -> bytes to send
MAX_FRAME = 3
queues = {sid: deque(data[i:i + MAX_FRAME] for i in range(0, len(data), MAX_FRAME)) for sid, data in streams.items()}

wire = []
while any(queues.values()):                      # round-robin scheduler over active streams
    for sid in sorted(queues):
        if queues[sid]:
            chunk = queues[sid].popleft()
            wire.append((sid, chunk, not queues[sid]))   # END_STREAM on the last frame

print(" ".join(f"{sid}:{c.decode()}{'*' if end else ''}" for sid, c, end in wire))
print("streams finished in order:", [sid for sid, _, end in wire if end])
```

Stream 3 (small) finishes first even though stream 1 started first. Interview caveat: HTTP/2 still runs on
**one TCP connection**, so a lost packet stalls *all* streams until it is retransmitted (TCP head-of-line
blocking). HTTP/3 over QUIC fixes that; gRPC over HTTP/3 exists only experimentally in some implementations, and
HTTP/2 remains the standard gRPC transport.

## HPACK in one idea

Headers like `content-type: application/grpc` and `:path: /pkg.Svc/Method` repeat on every call. HPACK keeps a
**dynamic table** per connection: the first time a header is sent as a literal and added to the table; afterwards
it is sent as an index of a byte or so. The static table has 61 common entries (`:method: POST` is index 3).

```python run
STATIC = {(":method", "POST"): 3, (":scheme", "https"): 7}
dynamic = []                                    # newest first; real indices start at 62

def encoded_size(headers):
    size = 0
    for h in headers:
        if h in STATIC or h in dynamic:
            size += 1                           # indexed header field
        else:
            size += 2 + len(h[0]) + len(h[1])   # literal with incremental indexing (no Huffman here)
            dynamic.insert(0, h)
    return size

call = [(":method", "POST"), (":scheme", "https"), (":path", "/acme.users.v1.UserService/GetUser"),
        (":authority", "users.internal:443"), ("content-type", "application/grpc"), ("te", "trailers")]
print("first call header bytes :", encoded_size(call))
print("second call header bytes:", encoded_size(call))
print("call with a unique request id:", encoded_size(call + [("x-request-id", "7f3a9c")]))
```

Real HPACK also Huffman-codes literals and bounds the dynamic table (`SETTINGS_HEADER_TABLE_SIZE`, default 4096
bytes). A header whose value changes on every call (a request id) is sent as a literal every time, which is why
huge custom metadata costs real bytes on every call.

## Flow control

Each receiver advertises a window. The sender may only send DATA up to that credit; the receiver returns credit
with WINDOW_UPDATE as the application consumes data. A slow consumer therefore pushes back on a fast producer:
this is the mechanism behind gRPC streaming **backpressure** (module 7 and module 8 simulate it).

## Exercise: parse a frame sequence

Given a buffer of frames back to back, return a list of `(type_name, stream_id, payload_len, end_stream)`.

```python exercise id=frames
TYPES = {0: "DATA", 1: "HEADERS", 3: "RST_STREAM", 4: "SETTINGS", 6: "PING", 7: "GOAWAY", 8: "WINDOW_UPDATE"}

def frame(ftype, flags, sid, payload=b""):
    return len(payload).to_bytes(3, "big") + bytes([ftype, flags]) + sid.to_bytes(4, "big") + payload

buf = (frame(4, 0, 0, b"\x00\x03\x00\x00\x00\x64") + frame(1, 0x4, 1, b"h" * 20)
       + frame(0, 0, 1, b"d" * 9) + frame(1, 0x5, 1, b"t" * 8))

def parse_all(buf):
    out = []
    # TODO: loop: read the 9-byte header, skip the payload; END_STREAM is flag 0x1
    return out

for f in parse_all(buf):
    print(f)
```

```text expect id=frames
('SETTINGS', 0, 6, False)
('HEADERS', 1, 20, False)
('DATA', 1, 9, False)
('HEADERS', 1, 8, True)
```

```python solution id=frames
TYPES = {0: "DATA", 1: "HEADERS", 3: "RST_STREAM", 4: "SETTINGS", 6: "PING", 7: "GOAWAY", 8: "WINDOW_UPDATE"}

def frame(ftype, flags, sid, payload=b""):
    return len(payload).to_bytes(3, "big") + bytes([ftype, flags]) + sid.to_bytes(4, "big") + payload

buf = (frame(4, 0, 0, b"\x00\x03\x00\x00\x00\x64") + frame(1, 0x4, 1, b"h" * 20)
       + frame(0, 0, 1, b"d" * 9) + frame(1, 0x5, 1, b"t" * 8))

def parse_all(buf):
    out, i = [], 0
    while i < len(buf):
        length = int.from_bytes(buf[i:i + 3], "big")
        ftype, flags = buf[i + 3], buf[i + 4]
        sid = int.from_bytes(buf[i + 5:i + 9], "big") & 0x7FFFFFFF
        out.append((TYPES[ftype], sid, length, bool(flags & 0x1)))
        i += 9 + length
    return out

for f in parse_all(buf):
    print(f)
```

The first frame is SETTINGS on stream 0 (connection-level) carrying `SETTINGS_MAX_CONCURRENT_STREAMS` (id 0x3) = 100.
The final HEADERS frame with END_STREAM is exactly the shape of a gRPC response's **trailers**.

## Interview check

**Q: What does HTTP/2 multiplexing buy gRPC?**
> Many concurrent calls over one connection with interleaved frames: no per-call TCP or TLS handshake and no HTTP-level head-of-line blocking. Long-lived streams in both directions can share the connection with short unary calls.

**Q: Does HTTP/2 eliminate head-of-line blocking?**
> At the HTTP layer yes, at the TCP layer no: one lost segment stalls every stream on the connection until it is retransmitted. HTTP/3 over QUIC gives each stream independent loss recovery.

**Q: Why do stream ids matter operationally?**
> Client streams use odd, increasing ids. When a server shuts down it sends GOAWAY with the last stream id it processed, so the client knows which calls never started and can be safely retried on another connection. Ids are 31-bit, so a very long-lived connection must eventually be replaced.

**Q: What is HPACK and what is its practical consequence?**
> Header compression with a static table, a per-connection dynamic table and Huffman coding. Repeated headers cost a byte or two, so stable gRPC metadata is cheap, but unique per-call values are sent as literals every time. It also makes the connection stateful, one more reason connections are long-lived.

**Q: How does HTTP/2 flow control relate to backpressure?**
> Receivers grant byte credit per stream and per connection; a sender stops when credit runs out and resumes on WINDOW_UPDATE. If a gRPC consumer stops reading, the window fills and the producer's writes block or are deferred, propagating backpressure end to end without unbounded buffering.
