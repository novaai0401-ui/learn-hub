---
title: TLS, mTLS, token auth and per-call credentials
description: Channel credentials vs call credentials, TLS and ALPN h2, mutual TLS with SPIFFE identities, bearer tokens and per-call credential plugins, and authorization by peer identity.
minutes: 17
objectives:
  - Configure TLS and mTLS for gRPC servers and clients in Python, Go and Java
  - Attach tokens with call credentials and explain why they require a secure channel
  - Authorize calls by service identity (mTLS SAN) and by token claims
---

## Explain it like I'm 10

gRPC security has two layers. Channel credentials, such as TLS, protect the whole connection. Call credentials, such as a token, are attached to each call. Mutual TLS lets both sides prove who they are.

Think of a secret clubhouse. TLS is the locked, tinted tunnel to the door, so nobody can see or change what passes through. Mutual TLS means both the club and the visitor show ID badges. A call credential is the extra wristband you show for each room inside.

Tiny example: the client connects with TLS and checks the server's certificate. With mTLS, the server also checks the client's certificate, which might carry the identity spiffe://shop/payments. Each call also sends authorization: Bearer token. The server allows the call only if the payments identity is allowed to call this method.

Words to know:
- **TLS**: encryption and identity checking for a connection.
- **Certificate**: a signed document proving a server's or client's identity.
- **ALPN h2**: the TLS step that agrees to use HTTP/2.
- **mTLS**: mutual TLS, where both sides present certificates.
- **SPIFFE ID**: a standard identity name for a workload.
- **Channel credentials / call credentials**: per-connection and per-call security.
- **Bearer token**: a token that grants access to whoever holds it.

## Two layers of credentials

| | Channel credentials | Call credentials |
|---|---|---|
| Scope | the connection | each call |
| Examples | TLS, mTLS, ALTS (Google internal), insecure | OAuth2/JWT bearer tokens, API keys, Google default credentials |
| Proves | the server's identity (and the client's with mTLS); encrypts | the caller's (user or service) identity, per request |
| Python | `grpc.ssl_channel_credentials(...)` | `grpc.access_token_call_credentials(tok)`, `grpc.metadata_call_credentials(plugin)` |
| Combine | `grpc.composite_channel_credentials(channel_creds, call_creds)` | |

gRPC libraries **refuse to send call credentials over an insecure channel** (they would leak the token), with
narrow exceptions such as `grpc.local_channel_credentials()` for localhost or UDS. gRPC over TLS negotiates
HTTP/2 with **ALPN `h2`**; a TLS-terminating proxy that does not offer `h2` breaks gRPC.

```python
# server: TLS, optionally requiring client certificates (mTLS)
with open("server.key", "rb") as k, open("server.crt", "rb") as c, open("ca.crt", "rb") as ca:
    creds = grpc.ssl_server_credentials([(k.read(), c.read())], root_certificates=ca.read(),
                                        require_client_auth=True)        # True = mTLS
server.add_secure_port("[::]:50051", creds)

# client: verify the server with our CA, present our own cert (mTLS), plus a per-call token
channel_creds = grpc.ssl_channel_credentials(root_certificates=ca_pem, private_key=client_key, certificate_chain=client_crt)
call_creds = grpc.access_token_call_credentials(token)                   # adds "authorization: Bearer <token>"
channel = grpc.secure_channel("orders.internal:50051", grpc.composite_channel_credentials(channel_creds, call_creds))

# a refreshing token plugin
class TokenPlugin(grpc.AuthMetadataPlugin):
    def __call__(self, context, callback):           # context.service_url, context.method_name
        callback((("authorization", f"Bearer {token_cache.get()}"),), None)
call_creds = grpc.metadata_call_credentials(TokenPlugin())

# server: who is calling? (peer identity from the client certificate)
def GetOrder(self, request, context):
    ctx = context.auth_context()                     # e.g. {'x509_subject_alternative_name': [b'spiffe://acme/ns/web/sa/frontend'], ...}
```

```go
// grpc-go mTLS
cert, _ := tls.LoadX509KeyPair("client.crt", "client.key")
pool := x509.NewCertPool(); pool.AppendCertsFromPEM(caPEM)
creds := credentials.NewTLS(&tls.Config{Certificates: []tls.Certificate{cert}, RootCAs: pool, MinVersion: tls.VersionTLS13})
conn, _ := grpc.NewClient("orders.internal:50051", grpc.WithTransportCredentials(creds),
	grpc.WithPerRPCCredentials(oauth.TokenSource{TokenSource: ts}))
// server side identity
p, _ := peer.FromContext(ctx)
tlsInfo := p.AuthInfo.(credentials.TLSInfo)
uris := tlsInfo.State.PeerCertificates[0].URIs       // SPIFFE ID lives in the URI SAN
```

```java
// grpc-java
ChannelCredentials creds = TlsChannelCredentials.newBuilder()
    .trustManager(new File("ca.crt")).keyManager(new File("client.crt"), new File("client.key")).build();
ManagedChannel ch = Grpc.newChannelBuilder("orders.internal:50051", creds).build();
OrdersGrpc.OrdersBlockingStub stub = OrdersGrpc.newBlockingStub(ch).withCallCredentials(myCallCredentials);
```

In meshes (Istio, Linkerd) the sidecars do mTLS transparently and issue SPIFFE identities
(`spiffe://cluster.local/ns/<ns>/sa/<service-account>`); the app speaks plaintext to its local proxy. Proxyless
gRPC with xDS can get certificates from the mesh too. Either way, authorization should use the **peer identity**.

## Simulating token auth

Tokens here are HMAC-signed `claims.signature` strings (a stand-in for JWT; real systems use JWTs verified against
the issuer's JWKS, or opaque tokens checked by introspection), with expiry on the virtual clock.

```python run
import hmac, hashlib, json, base64

SECRET = b"demo-secret"

def mint(sub, scopes, exp):
    body = base64.urlsafe_b64encode(json.dumps({"sub": sub, "scopes": scopes, "exp": exp}, sort_keys=True).encode()).decode()
    sig = hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()[:16]
    return f"{body}.{sig}"

def verify(token):
    body, _, sig = token.partition(".")
    good = hmac.new(SECRET, body.encode(), hashlib.sha256).hexdigest()[:16]
    if not hmac.compare_digest(sig, good):
        raise RpcError(StatusCode.UNAUTHENTICATED, "bad signature")
    claims = json.loads(base64.urlsafe_b64decode(body))
    if CLOCK.now >= claims["exp"]:
        raise RpcError(StatusCode.UNAUTHENTICATED, "token expired")
    return claims

def auth_icpt(method, request, context, call_next):
    header = dict(context.invocation_metadata()).get("authorization", "")
    if not header.startswith("Bearer "):
        context.abort(StatusCode.UNAUTHENTICATED, "missing bearer token")
    context.claims = verify(header[7:])
    return call_next(request, context)

def delete_order(request, context):
    if "orders.write" not in context.claims["scopes"]:
        context.abort(StatusCode.PERMISSION_DENIED, "orders.write scope required")
    return {"deleted": request["name"], "by": context.claims["sub"]}

server = Server(interceptors=[auth_icpt]); server.add("/DeleteOrder", UNARY_UNARY, delete_order)
Delete = Channel(server).unary_unary("/DeleteOrder")
CLOCK.now = 0
writer, reader = mint("svc-admin", ["orders.write"], exp=1000), mint("svc-report", ["orders.read"], exp=1000)
for label, md in [("writer", [("authorization", "Bearer " + writer)]), ("reader", [("authorization", "Bearer " + reader)]),
                  ("tampered", [("authorization", "Bearer " + writer[:-1] + "0")]), ("none", [])]:
    try:
        print(label, Delete({"name": "orders/1"}, metadata=md))
    except RpcError as e:
        print(label, e.code.name, e.details)
CLOCK.now = 1000
try:
    Delete({"name": "orders/1"}, metadata=[("authorization", "Bearer " + writer)])
except RpcError as e:
    print("after expiry", e.code.name, e.details)
```

UNAUTHENTICATED means "who are you?" (missing, invalid or expired credentials); PERMISSION_DENIED means "I know who
you are and you may not do this".

## Exercise: authorize by service identity

With mTLS the server knows the caller's SPIFFE id. Write `authorize(spiffe_id, method, policy)` where `policy` maps a
method path to a list of allowed `(namespace, service_account)` pairs, with `"*"` as a wildcard for the service
account. Parse `spiffe://<trust-domain>/ns/<ns>/sa/<sa>`; anything else is `"UNAUTHENTICATED"`; a method not in the
policy is denied (default deny); return `"OK"` or `"PERMISSION_DENIED"`.

```python exercise id=spiffe
POLICY = {
    "/acme.orders.v1.OrderService/GetOrder": [("web", "frontend"), ("ops", "*")],
    "/acme.orders.v1.OrderService/DeleteOrder": [("ops", "admin")],
}

def authorize(spiffe_id, method, policy):
    # TODO
    return "?"

cases = [("spiffe://acme.internal/ns/web/sa/frontend", "GetOrder"),
         ("spiffe://acme.internal/ns/web/sa/frontend", "DeleteOrder"),
         ("spiffe://acme.internal/ns/ops/sa/oncall", "GetOrder"),
         ("spiffe://acme.internal/ns/ops/sa/admin", "DeleteOrder"),
         ("https://evil.example/ns/ops/sa/admin", "DeleteOrder"),
         ("spiffe://acme.internal/ns/ops/sa/admin", "PurgeAll")]
for sid, m in cases:
    print(m, authorize(sid, "/acme.orders.v1.OrderService/" + m, POLICY))
```

```text expect id=spiffe
GetOrder OK
DeleteOrder PERMISSION_DENIED
GetOrder OK
DeleteOrder OK
DeleteOrder UNAUTHENTICATED
PurgeAll PERMISSION_DENIED
```

```python solution id=spiffe
import re
POLICY = {
    "/acme.orders.v1.OrderService/GetOrder": [("web", "frontend"), ("ops", "*")],
    "/acme.orders.v1.OrderService/DeleteOrder": [("ops", "admin")],
}

def authorize(spiffe_id, method, policy):
    m = re.fullmatch(r"spiffe://[^/]+/ns/([^/]+)/sa/([^/]+)", spiffe_id)
    if not m:
        return "UNAUTHENTICATED"
    ns, sa = m.groups()
    for allowed_ns, allowed_sa in policy.get(method, []):
        if ns == allowed_ns and allowed_sa in ("*", sa):
            return "OK"
    return "PERMISSION_DENIED"

cases = [("spiffe://acme.internal/ns/web/sa/frontend", "GetOrder"),
         ("spiffe://acme.internal/ns/web/sa/frontend", "DeleteOrder"),
         ("spiffe://acme.internal/ns/ops/sa/oncall", "GetOrder"),
         ("spiffe://acme.internal/ns/ops/sa/admin", "DeleteOrder"),
         ("https://evil.example/ns/ops/sa/admin", "DeleteOrder"),
         ("spiffe://acme.internal/ns/ops/sa/admin", "PurgeAll")]
for sid, m in cases:
    print(m, authorize(sid, "/acme.orders.v1.OrderService/" + m, POLICY))
```

This is the model of Istio's `AuthorizationPolicy` (principals plus paths) and of grpc's xDS RBAC filter and
`grpc.authz` policy engine (grpc-go `authz.NewStatic`, grpc-java `AuthorizationPolicyTranslator`).

## Interview check

**Q: Channel credentials vs call credentials?**
> Channel credentials secure the connection (TLS or mTLS: encryption plus server, and optionally client, identity). Call credentials attach per-call auth, typically a bearer token in the `authorization` metadata, and can be refreshed per call. They compose with `composite_channel_credentials` (Python) or `WithPerRPCCredentials` (Go).

**Q: Why won't gRPC send call credentials over an insecure channel?**
> The token would travel in cleartext and could be replayed. Libraries enforce a minimum security level (Go's `RequireTransportSecurity`), allowing exceptions only for local connections.

**Q: How does mTLS work and what identity does it give?**
> Both sides present certificates signed by a trusted CA; the server verifies the client's chain and reads its identity from the certificate (a SPIFFE URI SAN in meshes). It authenticates services, not end users, so you often combine it with a user token (JWT) passed in metadata.

**Q: UNAUTHENTICATED vs PERMISSION_DENIED?**
> UNAUTHENTICATED: the caller's identity could not be established (no, invalid or expired credentials); clients may refresh and retry. PERMISSION_DENIED: identity known but not allowed; retrying will not help.

**Q: How do you do auth when TLS terminates at a proxy or sidecar?**
> The mesh sidecar does mTLS and forwards identity (for example in `x-forwarded-client-cert` with Envoy) to the app over localhost; authorization runs in the proxy (Istio AuthorizationPolicy) or in the app using the forwarded identity, which the app must accept only from its own sidecar.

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
