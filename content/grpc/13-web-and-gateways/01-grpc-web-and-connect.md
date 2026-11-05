---
title: gRPC-Web and the Connect protocol
description: Why browsers cannot speak native gRPC, how gRPC-Web moves trailers into the body, grpc-web-text, Envoy's grpc_web filter and CORS, and how Connect serves gRPC, gRPC-Web and a simple HTTP/JSON protocol from one handler.
minutes: 16
objectives:
  - Explain why browsers cannot make native gRPC calls
  - Encode and decode a gRPC-Web response including its trailer frame
  - Choose between gRPC-Web with a proxy and Connect
---

## Explain it like I'm 10

Web browsers cannot speak native gRPC, mainly because browser code cannot read HTTP trailers or control HTTP/2 framing. gRPC-Web is a small change to the protocol that browsers can handle, and Connect is a framework that serves gRPC, gRPC-Web and plain HTTP with JSON from the same code.

Think of a family where Grandma cannot read the small print at the bottom of letters. So the family writes that last note on the main page instead. That is gRPC-Web: the final status, normally in trailers, is moved into the body.

Tiny example: the browser calls /shop.Orders/GetOrder with content-type application/grpc-web. Envoy's grpc_web filter translates it into real gRPC for the server. With Connect, the same handler can also answer a curl POST with JSON. CORS settings are needed because the browser page and API may be on different origins.

Words to know:
- **gRPC-Web**: a browser-friendly variant of gRPC.
- **Trailers**: headers sent after the body, which browsers cannot read.
- **grpc-web-text**: a base64 text form of gRPC-Web.
- **Envoy grpc_web filter**: a proxy feature that translates gRPC-Web to gRPC.
- **Connect**: a protocol and library family that supports gRPC, gRPC-Web and HTTP/JSON.
- **CORS**: browser rules for calling another origin.

## Why browsers cannot speak gRPC

Browser `fetch` and XHR do not expose HTTP/2 framing, cannot force HTTP/2, and do not give JavaScript access to
**trailers**, where gRPC puts its status. So a browser cannot be a native gRPC client.

## gRPC-Web

gRPC-Web (`PROTOCOL-WEB.md`) is a small variation that works over HTTP/1.1 or HTTP/2 from a browser:

* content type `application/grpc-web+proto` (binary) or `application/grpc-web-text` (the whole body
  base64-encoded, for environments that cannot handle binary streaming);
* the same 5-byte length-prefixed messages, but the **trailers are sent as the last frame in the body**, marked by
  the **MSB of the flag byte (0x80)**, containing HTTP/1-style header lines `grpc-status:0\r\ngrpc-message:\r\n`;
* supports **unary and server streaming only**; no client streaming or bidi (browsers cannot stream request
  bodies reliably; the fetch streaming upload proposals are not broadly usable for this);
* needs a translator: Envoy's `envoy.filters.http.grpc_web` filter (most common), or servers with built-in
  support (grpc-dotnet, Connect, Armeria, `improbable-eng/grpc-web` for Go, now archived).

```python run
import struct, base64

def msg_frame(body): return struct.pack(">BI", 0x00, len(body)) + body
def trailer_frame(status, message=""):
    text = f"grpc-status:{status}\r\ngrpc-message:{message}\r\n".encode()
    return struct.pack(">BI", 0x80, len(text)) + text

user = bytes.fromhex("0a 07 75 73 65 72 73 2f 31 12 03 41 64 61")    # User{name:"users/1", display_name:"Ada"}
body = msg_frame(user) + trailer_frame(0)
print("HTTP/1.1 200 OK")
print("content-type: application/grpc-web+proto")
print("body:", body.hex(" "))
print("grpc-web-text body:", base64.b64encode(body).decode())
```

```yaml
# Envoy: accept gRPC-Web from browsers, forward native gRPC to the backend
http_filters:
  - name: envoy.filters.http.grpc_web
    typed_config: { "@type": type.googleapis.com/envoy.extensions.filters.http.grpc_web.v3.GrpcWeb }
  - name: envoy.filters.http.cors
    typed_config: { "@type": type.googleapis.com/envoy.extensions.filters.http.cors.v3.Cors }
  - name: envoy.filters.http.router
    typed_config: { "@type": type.googleapis.com/envoy.extensions.filters.http.router.v3.Router }
# plus a CORS policy on the virtual host allowing x-grpc-web, content-type, x-user-agent, grpc-timeout
# and exposing grpc-status, grpc-message
```

Browser clients: `grpc-web` on npm with `protoc-gen-grpc-web` generated stubs, or (more common now) Connect-ES
(`@connectrpc/connect-web`) with `createGrpcWebTransport` or `createConnectTransport`.

## Connect

Connect (from Buf, a CNCF sandbox project) is a family of libraries (connect-go, connect-es, connect-kotlin,
connect-swift, connect-python) whose servers speak **three protocols on the same handler**: gRPC, gRPC-Web, and the
**Connect protocol**. The Connect protocol is plain HTTP:

* unary: `POST /acme.users.v1.UserService/GetUser` with `Content-Type: application/json` (or `application/proto`),
  the bare message as the body; success is HTTP 200 with the response message; errors use real HTTP status codes
  with a JSON body `{"code": "not_found", "message": "...", "details": [...]}`; side-effect-free methods can use
  GET (cacheable);
* streaming uses `application/connect+json` / `+proto` with 5-byte envelopes; the end-of-stream envelope (flag
  0x02) carries a JSON object with the error and trailers.

```bash
# a Connect unary call is just curl
curl -H 'Content-Type: application/json' -d '{"name": "users/1"}' https://api.acme.example/acme.users.v1.UserService/GetUser
```

```go
// connect-go: one handler, three protocols; standard net/http
path, handler := usersv1connect.NewUserServiceHandler(&userServer{})
mux := http.NewServeMux()
mux.Handle(path, handler)
http.ListenAndServe(":8080", h2c.NewHandler(mux, &http2.Server{}))   // h2c for cleartext HTTP/2 gRPC clients
```

## Exercise: decode a gRPC-Web response

Write `parse_grpc_web(body, text=False)` returning `(messages, trailers_dict)`. If `text` is true, base64-decode
first. Data frames have flag bit 0x80 clear; the trailer frame has it set and holds `key:value\r\n` lines (keys
lowercase).

```python exercise id=grpcweb
import struct, base64

def msg_frame(b): return struct.pack(">BI", 0, len(b)) + b
def trailer_frame(text): return struct.pack(">BI", 0x80, len(text)) + text

stream_body = msg_frame(b"\x08\x01") + msg_frame(b"\x08\x02") + trailer_frame(b"grpc-status:0\r\nx-cost:3\r\n")
error_text = base64.b64encode(trailer_frame(b"Grpc-Status:5\r\ngrpc-message:users/9 not found\r\n")).decode()

def parse_grpc_web(body, text=False):
    # TODO
    return [], {}

print(parse_grpc_web(stream_body))
print(parse_grpc_web(error_text, text=True))
```

```text expect id=grpcweb
([b'\x08\x01', b'\x08\x02'], {'grpc-status': '0', 'x-cost': '3'})
([], {'grpc-status': '5', 'grpc-message': 'users/9 not found'})
```

```python solution id=grpcweb
import struct, base64

def msg_frame(b): return struct.pack(">BI", 0, len(b)) + b
def trailer_frame(text): return struct.pack(">BI", 0x80, len(text)) + text

stream_body = msg_frame(b"\x08\x01") + msg_frame(b"\x08\x02") + trailer_frame(b"grpc-status:0\r\nx-cost:3\r\n")
error_text = base64.b64encode(trailer_frame(b"Grpc-Status:5\r\ngrpc-message:users/9 not found\r\n")).decode()

def parse_grpc_web(body, text=False):
    if text:
        body = base64.b64decode(body)
    messages, trailers, i = [], {}, 0
    while i < len(body):
        flag, length = struct.unpack(">BI", body[i:i + 5])
        payload = body[i + 5:i + 5 + length]
        i += 5 + length
        if flag & 0x80:
            for line in payload.decode().split("\r\n"):
                if line:
                    k, _, v = line.partition(":")
                    trailers[k.strip().lower()] = v.strip()
        else:
            messages.append(payload)
    return messages, trailers

print(parse_grpc_web(stream_body))
print(parse_grpc_web(error_text, text=True))
```

## Interview check

**Q: Why can't a browser call a gRPC server directly?**
> Browser APIs cannot control HTTP/2 framing or read HTTP trailers, and gRPC's status lives in trailers. They also cannot stream request bodies reliably. So browsers use gRPC-Web or Connect, translated by a proxy or a server that understands them.

**Q: How does gRPC-Web carry the status?**
> As a final length-prefixed frame in the response body whose flag byte has the 0x80 bit set, containing `grpc-status` and `grpc-message` as HTTP/1-style header lines. If the status is known before any body, it can also be sent in the HTTP headers (Trailers-Only).

**Q: What are gRPC-Web's limitations?**
> Unary and server streaming only (no client or bidi streaming), a translating proxy or compatible server, CORS configuration for cross-origin calls, and grpc-web-text's base64 overhead when binary streaming is not available.

**Q: What is Connect and why do teams adopt it?**
> A protocol and set of libraries that serve gRPC, gRPC-Web and a simple HTTP/JSON protocol from the same handler, on standard HTTP stacks (net/http). Browsers and curl work without a proxy, and existing gRPC clients keep working. It uses the same protos and generated code paths.

**Q: How would you expose one service to browsers, mobile apps and internal services?**
> Define it once in proto; internal services call native gRPC; mobile apps use gRPC or Connect; browsers use Connect or gRPC-Web through Envoy; public partners get REST via JSON transcoding. One contract, several protocols at the edge.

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
