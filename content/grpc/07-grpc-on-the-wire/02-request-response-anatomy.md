---
title: Anatomy of a call - headers, grpc-timeout and trailers
description: The exact HTTP/2 headers of a gRPC request, the grpc-timeout format, response headers, trailers with grpc-status and grpc-message, Trailers-Only responses, and what proxies must preserve.
minutes: 16
objectives:
  - List the request pseudo-headers and gRPC headers and explain each
  - Encode and parse grpc-timeout values
  - Explain why gRPC needs HTTP trailers and what Trailers-Only means
---

## Explain it like I'm 10

A gRPC call is an HTTP/2 exchange with a specific set of headers. The request names the method, the reply sends data, and the final result, success or error, arrives in trailers at the very end.

Think of sending a parcel with a note on the front saying where it goes and how long the sender will wait. The reply comes back as a parcel, and only at the end is a signed slip: "all went well" or "something failed, here is why". That slip arrives after the contents, which is why proxies must not throw it away.

Tiny example: the request has :method POST, :path /shop.Orders/GetOrder, content-type application/grpc and grpc-timeout 500m (500 milliseconds). The response sends headers, the message, then trailers with grpc-status 0 (OK). If the call fails at once, the server can send only trailers, called Trailers-Only.

Words to know:
- **Pseudo-header**: special HTTP/2 headers starting with ":", like :path.
- **:path**: the method name, as /package.Service/Method.
- **grpc-timeout**: how long the client will wait, like 500m.
- **Trailers**: headers sent after the body.
- **grpc-status / grpc-message**: the result code and an optional message.
- **Trailers-Only**: a response with no body, just the final status.
- **Percent-encoding**: escaping special characters in grpc-message.

## A unary call on the wire

```text
CLIENT -> HEADERS (stream 1, END_HEADERS)
  :method = POST
  :scheme = https
  :path = /acme.users.v1.UserService/GetUser
  :authority = users.internal:443
  content-type = application/grpc+proto        ("application/grpc" means proto too)
  te = trailers                                 (required: detects proxies that would drop trailers)
  grpc-timeout = 250m                           (deadline as a relative timeout)
  grpc-encoding = identity
  grpc-accept-encoding = gzip, identity
  user-agent = grpc-python/1.xx ...
  authorization = Bearer eyJ...                 (custom metadata: plain headers)
  x-request-id = 7f3a9c
  trace-bin = <base64>                          (keys ending in -bin carry binary values, base64 encoded)
CLIENT -> DATA (stream 1, END_STREAM)   00 00 00 00 0a  0a 08 75 73 65 72 73 2f 34 32

SERVER -> HEADERS (stream 1)            :status = 200, content-type = application/grpc+proto
SERVER -> DATA (stream 1)               00 00 00 00 0b  <User bytes>
SERVER -> HEADERS (stream 1, END_STREAM)   <- TRAILERS
  grpc-status = 0
  grpc-message =                                (percent-encoded UTF-8, optional)
  grpc-status-details-bin = <base64 google.rpc.Status>   (rich errors, optional)
```

Key points:

* The HTTP `:status` is **200** even for most failed calls; the real outcome is **`grpc-status` in the trailers**.
  A non-200 HTTP status means something before gRPC failed (a proxy, a 404 path, a 503 from a load balancer) and
  clients map it to a gRPC code (for example 503 to UNAVAILABLE, 404 to UNIMPLEMENTED, 401 to UNAUTHENTICATED).
* **Trailers** are needed because the status is only known after the (possibly streamed) body is sent. This is
  the single biggest reason browsers and many old proxies cannot speak native gRPC.
* **Trailers-Only**: when the call fails before any message is sent, the server sends one HEADERS frame with
  `:status`, `content-type`, `grpc-status` and `grpc-message` and END_STREAM.
* Header keys are lowercase ASCII; keys starting with `grpc-` are reserved; binary values use `-bin` keys.

## grpc-timeout

`grpc-timeout = TimeoutValue TimeoutUnit`, where the value is at most **8 ASCII digits** and the unit is one of
`H` (hours), `M` (minutes), `S` (seconds), `m` (milliseconds), `u` (microseconds), `n` (nanoseconds). The client
converts its absolute deadline into a remaining timeout when it sends; each hop recomputes.

```python run
UNITS = [("n", 1), ("u", 1_000), ("m", 1_000_000), ("S", 1_000_000_000), ("M", 60_000_000_000), ("H", 3_600_000_000_000)]

def encode_timeout(nanos):
    for unit, size in UNITS:                       # smallest unit whose value fits in 8 digits
        value = -(-nanos // size)                  # round up so we never shorten the deadline
        if value < 100_000_000:
            return f"{value}{unit}"
    raise ValueError("timeout too large")

def decode_timeout(text):
    return int(text[:-1]) * dict(UNITS)[text[-1]]

for ns in [250_000_000, 1_500_000_000, 30 * 60 * 10**9, 5]:
    t = encode_timeout(ns)
    print(f"{ns:>16} ns -> grpc-timeout: {t:<10} -> {decode_timeout(t)} ns")
```

This mirrors grpc-go, which picks the smallest unit whose value fits in 8 digits, so 250 ms is sent as `250000u`.

## Percent-encoded grpc-message

`grpc-message` is percent-encoded: bytes outside printable ASCII 0x20-0x7E, and `%` itself, become `%XX`.

## Exercise: build the trailers

Write `trailers(code, message)` returning a list of `(key, value)` header pairs: `grpc-status` as a decimal string,
and `grpc-message` percent-encoded (UTF-8 bytes outside 0x20-0x7E and `%` encoded as uppercase `%XX`), omitted when
the message is empty.

```python exercise id=trailers
def trailers(code, message):
    # TODO
    return []

print(trailers(0, ""))
print(trailers(5, "book publishers/acme/books/9 not found"))
print(trailers(3, "price must be \u2265 0 (100% sure)"))
```

```text expect id=trailers
[('grpc-status', '0')]
[('grpc-status', '5'), ('grpc-message', 'book publishers/acme/books/9 not found')]
[('grpc-status', '3'), ('grpc-message', 'price must be %E2%89%A5 0 (100%25 sure)')]
```

```python solution id=trailers
def trailers(code, message):
    out = [("grpc-status", str(code))]
    if message:
        enc = "".join(chr(b) if 0x20 <= b <= 0x7E and b != 0x25 else f"%{b:02X}" for b in message.encode("utf-8"))
        out.append(("grpc-message", enc))
    return out

print(trailers(0, ""))
print(trailers(5, "book publishers/acme/books/9 not found"))
print(trailers(3, "price must be \u2265 0 (100% sure)"))
```

## Exercise: encode grpc-timeout like grpc-go

Write `encode_timeout(ns)` that picks the **smallest** unit (`n`, `u`, `m`, `S`, `M`, `H`) whose value fits in 8
digits (at most 99,999,999), rounding **up** so a hop never shortens the caller's deadline, and `decode_timeout(text)`
returning nanoseconds. Non-positive timeouts encode as `"0n"`.

```python exercise id=timeout
def encode_timeout(ns):
    # TODO
    return ""

def decode_timeout(text):
    # TODO
    return 0

for ns in [250_000_000, 1, 100_000_000, 99_999_999, 1_500_000_001, 30 * 3600 * 10**9, 0]:
    t = encode_timeout(ns)
    print(ns, t, decode_timeout(t))
```

```text expect id=timeout
250000000 250000u 250000000
1 1n 1
100000000 100000u 100000000
99999999 99999999n 99999999
1500000001 1500001u 1500001000
108000000000000 108000S 108000000000000
0 0n 0
```

```python solution id=timeout
UNITS = [("n", 1), ("u", 1_000), ("m", 1_000_000), ("S", 10**9), ("M", 60 * 10**9), ("H", 3600 * 10**9)]

def encode_timeout(ns):
    if ns <= 0:
        return "0n"
    for unit, size in UNITS:
        value = -(-ns // size)                 # ceiling division
        if value <= 99_999_999:
            return f"{value}{unit}"
    raise ValueError("timeout too large")

def decode_timeout(text):
    return int(text[:-1]) * dict(UNITS)[text[-1]]

for ns in [250_000_000, 1, 100_000_000, 99_999_999, 1_500_000_001, 30 * 3600 * 10**9, 0]:
    t = encode_timeout(ns)
    print(ns, t, decode_timeout(t))
```

Note the round trip of `1500000001` is `1500001000`: one nanosecond became 999 extra nanoseconds, never fewer. Other
implementations choose units differently (C-core sends 250 ms as `250m`); every receiver must accept all six units.

## Interview check

**Q: Where does a gRPC call's status live?**
> In the HTTP/2 trailers (`grpc-status`, `grpc-message`, optionally `grpc-status-details-bin`), sent after the response body; or in a single Trailers-Only HEADERS frame if there is no body. HTTP `:status` is 200 for any call that reached gRPC.

**Q: Why does gRPC require `te: trailers`?**
> It signals that the client supports trailers, and a proxy that strips `te` or cannot forward trailers breaks gRPC visibly instead of silently losing the status. Its absence is a hint of an HTTP/1.1 hop on the path.

**Q: How is a deadline transmitted?**
> As `grpc-timeout`, a relative duration with at most 8 digits and a unit (H, M, S, m, u, n). Each server converts it back into an absolute deadline on its own clock, so clock skew between machines does not matter, and it propagates the remaining time on outgoing calls.

**Q: How are binary metadata values sent?**
> Keys ending in `-bin` carry base64-encoded binary values (the receiver decodes them); other values must be printable ASCII. Rich error details travel this way in `grpc-status-details-bin`.

**Q: A client gets "HTTP status 502, received HTML" as a gRPC error. What does that mean?**
> Something in front of the server answered with plain HTTP: a load balancer, ingress or proxy error page, often because the backend is down, HTTP/2 is not configured end to end, or TLS/ALPN failed. The gRPC server never handled the call; the client maps it to UNAVAILABLE or UNKNOWN.
