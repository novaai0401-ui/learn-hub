---
title: Length-prefixed message framing
description: The 5-byte gRPC message header (compressed flag plus 4-byte big-endian length), why it exists on top of HTTP/2 DATA frames, compression, and a streaming deframer.
minutes: 14
objectives:
  - Encode and decode the gRPC Length-Prefixed-Message format
  - Explain why gRPC needs its own framing inside HTTP/2 DATA frames
  - Write a deframer that handles messages split across or packed into DATA frames
---

## Explain it like I'm 10

Every gRPC message is wrapped in a tiny 5-byte header before it is sent. The header says whether the message is compressed and how long it is. This lets the receiver find where each message ends, even when a stream carries many messages.

Think of a train of carriages. Before each carriage, a small sign says "this carriage is compressed: yes or no" and "it is 120 seats long". The station can then count off exactly 120 seats and know the next sign follows. HTTP/2 might cut the train at random points to fit its tracks, but the signs let you rebuild every carriage.

Tiny example: a 3-byte message is sent as 00 00 00 00 03, followed by the 3 bytes. The first 00 means "not compressed"; the next four bytes are the length 3, biggest byte first. A deframer collects bytes until it has 5 for the header, then that many more for the message.

Words to know:
- **Framing**: marking where each message starts and ends.
- **Length prefix**: a size written before the data.
- **Compressed flag**: one byte saying whether the message is compressed.
- **Big-endian**: the largest byte is written first.
- **DATA frame**: the HTTP/2 frame that carries body bytes.
- **Deframer**: code that splits a byte stream back into messages.

## The format

From the gRPC over HTTP/2 protocol spec (`PROTOCOL-HTTP2.md` in the grpc repo):

```text
Length-Prefixed-Message = Compressed-Flag Message-Length Message
Compressed-Flag         = 0 / 1      ; 1 byte. 1 = compressed with the algorithm in the grpc-encoding header
Message-Length          = 4 bytes, unsigned, big-endian
Message                 = the serialized protobuf (possibly compressed)
```

The body of the HTTP/2 request (and response) is a sequence of these. Note the endianness contrast: protobuf's
fixed32 is **little**-endian; the gRPC length prefix is **big**-endian (network order).

## Why a second layer of framing?

HTTP/2 DATA frames are a transport detail: a proxy or the HTTP/2 library can **split** one message across many
DATA frames (max frame size defaults to 16 KiB) or **pack** several small messages into one. Protobuf messages are
not self-delimiting (there is no end marker), so for streaming gRPC needs its own length prefix to find message
boundaries. A unary call is just a stream with one message each way.

```python run
import struct, zlib

def frame(msg: bytes, compress=False) -> bytes:
    if compress:
        msg = zlib.compress(msg)            # stand-in; real gRPC uses gzip/deflate/snappy/zstd by name
    return struct.pack(">BI", 1 if compress else 0, len(msg)) + msg

hello = bytes.fromhex("0a 05 77 6f 72 6c 64")      # HelloRequest{name: "world"} : field 1 LEN "world"
f = frame(hello)
print(f.hex(" "))
print("flag", f[0], "length", int.from_bytes(f[1:5], "big"), "message", f[5:].hex(" "))
print("empty message frame:", frame(b"").hex(" "))
```

`00 00 00 00 07` then the 7 protobuf bytes. An empty message (`google.protobuf.Empty`, or all-default fields) is
still a 5-byte frame with length 0.

## Compression

Compression is per message: the client advertises `grpc-accept-encoding: gzip, deflate` and sends
`grpc-encoding: gzip` when it compresses; each frame's flag says whether *that* message is compressed. If the
server does not support the algorithm it returns UNIMPLEMENTED. Python: `grpc.Compression.Gzip` on the channel or
per call; Go: `grpc.UseCompressor(gzip.Name)`. Never compress already-compressed data (images) and beware
compressing secrets alongside attacker-controlled data (CRIME/BREACH-style length oracles).

## Exercise: a streaming deframer

DATA frames arrive in arbitrary chunks. Write a `Deframer` class with `feed(chunk)` that returns a list of the
complete messages it can now extract (keeping partial bytes buffered). Raise `ValueError("RESOURCE_EXHAUSTED")`
if a message length exceeds `max_len` (gRPC's default receive limit is 4 MiB), before buffering the body.

```python exercise id=deframer
import struct

def frame(msg):
    return struct.pack(">BI", 0, len(msg)) + msg

class Deframer:
    def __init__(self, max_len=4 * 1024 * 1024):
        self.buf = b""
        self.max_len = max_len

    def feed(self, chunk):
        self.buf += chunk
        out = []
        # TODO: while at least 5 bytes: read flag and length, check max_len, wait for the full body
        return out

stream = frame(b"one") + frame(b"") + frame(b"three!") + frame(b"4")
d = Deframer()
for chunk in [stream[:2], stream[2:9], stream[9:14], stream[14:]]:
    print(d.feed(chunk))
try:
    Deframer(max_len=10).feed(struct.pack(">BI", 0, 11) + b"x")
except ValueError as e:
    print("error:", e)
```

```text expect id=deframer
[]
[b'one']
[b'']
[b'three!', b'4']
error: RESOURCE_EXHAUSTED
```

```python solution id=deframer
import struct

def frame(msg):
    return struct.pack(">BI", 0, len(msg)) + msg

class Deframer:
    def __init__(self, max_len=4 * 1024 * 1024):
        self.buf = b""
        self.max_len = max_len

    def feed(self, chunk):
        self.buf += chunk
        out = []
        while len(self.buf) >= 5:
            flag, length = struct.unpack(">BI", self.buf[:5])
            if length > self.max_len:
                raise ValueError("RESOURCE_EXHAUSTED")
            if len(self.buf) < 5 + length:
                break
            out.append(self.buf[5:5 + length])
            self.buf = self.buf[5 + length:]
        return out

stream = frame(b"one") + frame(b"") + frame(b"three!") + frame(b"4")
d = Deframer()
for chunk in [stream[:2], stream[2:9], stream[9:14], stream[14:]]:
    print(d.feed(chunk))
try:
    Deframer(max_len=10).feed(struct.pack(">BI", 0, 11) + b"x")
except ValueError as e:
    print("error:", e)
```

Check the boundaries by hand: the frames occupy bytes 0-7 (`one`), 8-12 (empty), 13-23 (`three!`) and 24-29
(`4`). The second chunk ends at byte 8, completing `one`; the third ends at byte 13, completing the empty message
and leaving one byte of the next header buffered; the last chunk completes the rest.

## Interview check

**Q: What is the 5-byte prefix on every gRPC message?**
> One byte compressed flag (0 or 1) and a 4-byte big-endian unsigned length, followed by the message bytes. It delimits messages inside the HTTP/2 stream, independent of how DATA frames split them.

**Q: Why can't gRPC just rely on HTTP/2 DATA frames to delimit messages?**
> Frame boundaries are not preserved end to end: intermediaries and HTTP/2 stacks may split or coalesce DATA frames, and protobuf has no terminator. The explicit length makes streaming possible over any compliant HTTP/2 path.

**Q: What is the default maximum message size and how do you change it?**
> 4 MiB for received messages by default in most implementations (send limits are usually unlimited by default). Change with `grpc.max_receive_message_length` / `grpc.max_send_message_length` channel and server options in Python, `grpc.MaxCallRecvMsgSize` in Go. Exceeding it fails with RESOURCE_EXHAUSTED.

**Q: How is compression negotiated?**
> The sender sets `grpc-encoding` (the algorithm for its messages) and advertises `grpc-accept-encoding`. Each message's flag says whether it is compressed, so a stream can mix compressed and uncompressed messages. An unsupported algorithm yields UNIMPLEMENTED.

**Q: Why is a large message a performance problem even below the limit?**
> The whole message is buffered and parsed in memory on both sides, delaying the first byte of processing and causing GC and memory spikes, and it occupies flow-control window. Streaming smaller messages pipelines work and bounds memory.
