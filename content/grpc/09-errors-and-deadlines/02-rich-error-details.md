---
title: The rich error model - google.rpc.Status and error details
description: Encode a google.rpc.Status with BadRequest, ErrorInfo and RetryInfo details into grpc-status-details-bin by hand, decode it on the client, and use the real APIs in Python, Go and Java.
minutes: 16
objectives:
  - Explain the standard vs rich error model
  - Build and parse grpc-status-details-bin byte by byte
  - Choose the right error detail type for validation, quota and retry hints
---

## Explain it like I'm 10

A status code alone says little. gRPC can attach structured error details, such as which fields were wrong or how long to wait before retrying. These travel in a special trailer as encoded bytes.

Think of a returned school form. A plain "rejected" stamp is not much help. A sticky note listing "box 3: date is in the past; box 5: missing signature; please resubmit in 2 days" is far more useful.

Tiny example: a CreateUser call fails with INVALID_ARGUMENT. Attached is a BadRequest detail listing field "email" with description "not a valid address", and a RetryInfo detail with retry_delay 2s. The whole google.rpc.Status is encoded and sent in grpc-status-details-bin. The client decodes it and shows each field error.

Words to know:
- **Rich error model**: errors with structured extra details.
- **google.rpc.Status**: a message with code, message and a list of details.
- **BadRequest**: a detail listing field violations.
- **ErrorInfo**: a detail with a machine-readable reason and domain.
- **RetryInfo**: a detail saying how long to wait before retrying.
- **grpc-status-details-bin**: the binary trailer carrying the encoded Status.

## Two error models

The **standard** model is a code plus a string message (`grpc-status`, `grpc-message`). The **richer** model
(Google APIs) adds structured details: the server serializes a `google.rpc.Status` and sends it base64-encoded in
the `grpc-status-details-bin` trailer.

```protobuf
// google/rpc/status.proto
message Status {
  int32 code = 1;                          // must equal grpc-status
  string message = 2;                      // developer-facing English message
  repeated google.protobuf.Any details = 3;
}
// google/rpc/error_details.proto (selected)
message ErrorInfo { string reason = 1; string domain = 2; map<string, string> metadata = 3; }
message RetryInfo { google.protobuf.Duration retry_delay = 1; }
message BadRequest {
  message FieldViolation { string field = 1; string description = 2; }
  repeated FieldViolation field_violations = 1;
}
// also: DebugInfo, QuotaFailure, PreconditionFailure, ResourceInfo, RequestInfo, Help, LocalizedMessage
```

Google's guidance (AIP-193): every error should carry an `ErrorInfo` with a stable, machine-readable `reason`
(UPPER_SNAKE_CASE) and `domain`, so clients branch on `reason`, never on message text. Messages are for humans
and may change.

## Building it by hand

```python run
import base64

def any_(type_name, value): return f_len(1, "type.googleapis.com/" + type_name) + f_len(2, value)

def bad_request(violations):
    return b"".join(f_len(1, f_len(1, field) + f_len(2, desc)) for field, desc in violations)

def error_info(reason, domain, metadata):
    entries = b"".join(f_len(3, f_len(1, k) + f_len(2, v)) for k, v in sorted(metadata.items()))
    return f_len(1, reason) + f_len(2, domain) + entries

def retry_info(seconds): return f_len(1, f_varint(1, seconds))         # Duration{seconds}

status = (f_varint(1, StatusCode.INVALID_ARGUMENT.value) + f_len(2, "invalid book")
          + f_len(3, any_("google.rpc.BadRequest", bad_request([("book.title", "must not be empty"),
                                                                  ("book.isbn", "must be 13 digits")])))
          + f_len(3, any_("google.rpc.ErrorInfo", error_info("INVALID_BOOK", "library.example.com", {"publisher": "acme"}))))
trailer = base64.b64encode(status).decode()
print("grpc-status: 3")
print("grpc-message: invalid book")
print("grpc-status-details-bin:", trailer[:60] + "...", f"({len(status)} bytes)")

# client side: decode
for f, wt, v in parse_raw(base64.b64decode(trailer)):
    if f == 3:                                   # each detail is an Any{type_url = 1, value = 2}
        parts = {ff: vv for ff, _, vv in parse_raw(v)}
        print(" detail:", parts[1].decode())
        for _, _, inner in parse_raw(parts[2]):
            print("   ", [x.decode() for _, _, x in parse_raw(inner)] if b"\n" in inner[:1] else inner.decode())
```

Real servers do this with libraries, not by hand:

```python
# Python: pip install grpcio-status googleapis-common-protos
from grpc_status import rpc_status
from google.rpc import status_pb2, code_pb2, error_details_pb2
from google.protobuf import any_pb2

detail = any_pb2.Any()
detail.Pack(error_details_pb2.BadRequest(field_violations=[
    error_details_pb2.BadRequest.FieldViolation(field="book.title", description="must not be empty")]))
st = status_pb2.Status(code=code_pb2.INVALID_ARGUMENT, message="invalid book", details=[detail])
context.abort_with_status(rpc_status.to_status(st))           # inside a servicer method

# client
try:
    stub.CreateBook(req)
except grpc.RpcError as e:
    st = rpc_status.from_call(e)                                # None if no details trailer
    for d in st.details:
        if d.Is(error_details_pb2.BadRequest.DESCRIPTOR):
            br = error_details_pb2.BadRequest(); d.Unpack(br)
```

```go
// Go: google.golang.org/grpc/status + google.golang.org/genproto/googleapis/rpc/errdetails
st := status.New(codes.InvalidArgument, "invalid book")
st, _ = st.WithDetails(&errdetails.BadRequest{FieldViolations: []*errdetails.BadRequest_FieldViolation{
	{Field: "book.title", Description: "must not be empty"}}})
return nil, st.Err()
// client
for _, d := range status.Convert(err).Details() {
	if br, ok := d.(*errdetails.BadRequest); ok { /* ... */ }
}
```

```java
// Java: io.grpc.protobuf.StatusProto
com.google.rpc.Status st = com.google.rpc.Status.newBuilder()
    .setCode(Code.INVALID_ARGUMENT.getNumber()).setMessage("invalid book")
    .addDetails(Any.pack(BadRequest.newBuilder().addFieldViolations(
        BadRequest.FieldViolation.newBuilder().setField("book.title").setDescription("must not be empty")).build()))
    .build();
responseObserver.onError(StatusProto.toStatusRuntimeException(st));
// client: StatusProto.fromThrowable(e)
```

Caveats: the details trailer counts against header-size limits (keep it small, no stack traces to external
clients: `DebugInfo` is for internal callers); gRPC-Web and some proxies may drop or truncate it; and not every
client library surfaces it, so the plain `grpc-message` must still be meaningful.

## Exercise: decode the details trailer

Write `decode_details(b64)` returning `(code, message, [(short_type_name, payload_summary)])` where the summary for
`google.rpc.BadRequest` is a list of `"field: description"` strings, for `google.rpc.RetryInfo` the delay seconds
as an int, and for anything else the string `"?"`.

```python exercise id=details
import base64

def any_(type_name, value): return f_len(1, "type.googleapis.com/" + type_name) + f_len(2, value)
status = (f_varint(1, 8) + f_len(2, "quota exceeded")
          + f_len(3, any_("google.rpc.RetryInfo", f_len(1, f_varint(1, 30))))
          + f_len(3, any_("google.rpc.BadRequest", f_len(1, f_len(1, "page_size") + f_len(2, "max 1000")))) 
          + f_len(3, any_("google.rpc.Help", b"")))
TRAILER = base64.b64encode(status).decode()

def decode_details(b64):
    # TODO: parse Status (1 code varint, 2 message, 3 repeated Any{1 type_url, 2 value})
    return (0, "", [])

print(decode_details(TRAILER))
```

```text expect id=details
(8, 'quota exceeded', [('RetryInfo', 30), ('BadRequest', ['page_size: max 1000']), ('Help', '?')])
```

```python solution id=details
import base64

def any_(type_name, value): return f_len(1, "type.googleapis.com/" + type_name) + f_len(2, value)
status = (f_varint(1, 8) + f_len(2, "quota exceeded")
          + f_len(3, any_("google.rpc.RetryInfo", f_len(1, f_varint(1, 30))))
          + f_len(3, any_("google.rpc.BadRequest", f_len(1, f_len(1, "page_size") + f_len(2, "max 1000")))) 
          + f_len(3, any_("google.rpc.Help", b"")))
TRAILER = base64.b64encode(status).decode()

def decode_details(b64):
    code, message, details = 0, "", []
    for f, wt, v in parse_raw(base64.b64decode(b64)):
        if f == 1:
            code = v
        elif f == 2:
            message = v.decode()
        elif f == 3:
            fields = {ff: vv for ff, _, vv in parse_raw(v)}
            name = fields[1].decode().split("/")[-1]
            payload = fields.get(2, b"")
            short = name.split(".")[-1]
            if name == "google.rpc.BadRequest":
                out = []
                for _, _, fv in parse_raw(payload):
                    parts = {a: b.decode() for a, _, b in parse_raw(fv)}
                    out.append(f"{parts[1]}: {parts[2]}")
                details.append((short, out))
            elif name == "google.rpc.RetryInfo":
                duration = parse_raw(parse_raw(payload)[0][2])
                details.append((short, duration[0][2]))
            else:
                details.append((short, "?"))
    return (code, message, details)

print(decode_details(TRAILER))
```

## Interview check

**Q: What is `grpc-status-details-bin`?**
> A binary trailer holding a serialized `google.rpc.Status` (code, message, repeated `Any` details), base64-encoded on the wire because it is a `-bin` key. It carries structured error details beyond the code and message.

**Q: Which detail types would you use for a validation failure and for rate limiting?**
> `BadRequest` with field violations (field path plus description) for validation, with INVALID_ARGUMENT. For rate limits, RESOURCE_EXHAUSTED with `QuotaFailure` (which quota) and `RetryInfo` (when to retry). Add `ErrorInfo` with a stable reason in both.

**Q: Why should clients branch on ErrorInfo.reason instead of the message?**
> Messages are human-facing, may be localized or reworded at any time. `reason` + `domain` are a stable, documented contract, like an error enum.

**Q: What are the risks of rich error details?**
> They live in headers, so large details can exceed header-size limits and fail the call; some proxies and gRPC-Web paths drop them; `DebugInfo` with stack traces leaks internals if sent to external clients. Keep them small and sanitize at the edge.

**Q: How do you return a rich error from Python grpcio?**
> Build a `google.rpc.status_pb2.Status` with packed `Any` details and call `context.abort_with_status(rpc_status.to_status(status))` from `grpcio-status`; clients use `rpc_status.from_call(rpc_error)` to parse it back.

```python setup
# --- tiny protobuf wire-format toolkit (stdlib only), used by the cells in this lesson ---
import struct
VARINT, I64, LEN, SGROUP, EGROUP, I32 = 0, 1, 2, 3, 4, 5
WT_NAME = {0: "VARINT", 1: "I64", 2: "LEN", 3: "SGROUP", 4: "EGROUP", 5: "I32"}
def hx(b): return b.hex(" ")
def enc_varint(n):
    if n < 0: n += 1 << 64            # int32/int64 negatives are sign-extended to 64 bits: 10 bytes
    out = bytearray()
    while True:
        b, n = n & 0x7F, n >> 7
        if n: out.append(b | 0x80)
        else: out.append(b); return bytes(out)
def dec_varint(buf, i=0):
    result = shift = 0
    while True:
        if i >= len(buf): raise ValueError("truncated varint")
        b = buf[i]; i += 1
        result |= (b & 0x7F) << shift; shift += 7
        if not b & 0x80: return result, i
        if shift >= 70: raise ValueError("varint longer than 10 bytes")
def zz(n, bits=64): return (n << 1) ^ (n >> (bits - 1))
def unzz(z): return (z >> 1) ^ -(z & 1)
def key(field, wt): return enc_varint((field << 3) | wt)
def f_varint(field, v): return key(field, VARINT) + enc_varint(v)
def f_len(field, data):
    data = data.encode() if isinstance(data, str) else data
    return key(field, LEN) + enc_varint(len(data)) + data
def f_fixed32(field, v): return key(field, I32) + struct.pack("<I", v)
def f_fixed64(field, v): return key(field, I64) + struct.pack("<Q", v)
def f_float(field, v): return key(field, I32) + struct.pack("<f", v)
def f_double(field, v): return key(field, I64) + struct.pack("<d", v)
def as_signed(v, bits=64): return v - (1 << bits) if v >= 1 << (bits - 1) else v
def parse_raw(buf):
    """Schema-less decode: list of (field, wire_type, raw_value). This is what `protoc --decode_raw` does."""
    out, i = [], 0
    while i < len(buf):
        k, i = dec_varint(buf, i)
        field, wt = k >> 3, k & 7
        if field == 0: raise ValueError("field number 0 is illegal")
        if wt == VARINT: v, i = dec_varint(buf, i)
        elif wt == I64: v, i = buf[i:i+8], i + 8
        elif wt == I32: v, i = buf[i:i+4], i + 4
        elif wt == LEN:
            n, i = dec_varint(buf, i)
            if i + n > len(buf): raise ValueError("truncated LEN field")
            v, i = buf[i:i+n], i + n
        else: raise ValueError(f"unsupported wire type {wt}")
        out.append((field, wt, v))
    return out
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
