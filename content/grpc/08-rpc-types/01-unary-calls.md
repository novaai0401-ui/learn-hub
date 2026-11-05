---
title: Unary calls and a mini gRPC
description: The in-memory gRPC used for the rest of the track, a unary service end to end, and the equivalent production server and client in Python grpcio, Go, Java and Node.
minutes: 16
objectives:
  - Implement and call a unary RPC on the mini in-memory gRPC
  - Write the same service with grpcio, grpc-go, grpc-java and @grpc/grpc-js
  - Explain channels, stubs, servicers and the server's thread pool
---

## Explain it like I'm 10

A unary call is the simplest kind of gRPC call: one request in, one response out, just like calling a normal function. This lesson sets up a small in-memory gRPC used for the rest of the track and shows the real version in several languages.

Think of asking a shopkeeper one question and getting one answer: "How much is this apple?" "50p." No back-and-forth, no stream of answers.

Tiny example: service Shop { rpc GetPrice(PriceRequest) returns (PriceReply); }. The client calls stub.GetPrice(PriceRequest(item="apple")) and gets PriceReply(pence=50). The server has a handler function that receives the request and returns the reply.

The same service can be written with Python grpcio, Go, Java or Node, and they can all talk to each other.

Words to know:
- **Unary RPC**: one request, one response.
- **Service**: a named group of RPC methods in a .proto file.
- **Handler**: server code that answers one method.
- **Stub**: client code that sends calls to the server.
- **Channel**: the client's connection to a server.
- **In-memory gRPC**: a simulation that skips the real network for learning.

## The mini gRPC in the setup

The hidden setup defines a small, faithful model of the grpcio API shape:

| Mini | grpcio equivalent |
|---|---|
| `Server().add(path, kind, fn)` | `add_XServicer_to_server(servicer, server)` registering method handlers |
| `Channel(server).unary_unary(path)` | `channel.unary_unary(path, request_serializer=..., response_deserializer=...)` (what a stub does) |
| handler `fn(request, context)` | servicer method `def GetUser(self, request, context)` |
| `context.abort(code, details)` | `context.abort(grpc.StatusCode.NOT_FOUND, "...")` |
| `context.invocation_metadata()`, `time_remaining()`, `is_active()` | same names in grpcio |
| `RpcError` with `.code` and `.details` | `grpc.RpcError` with `.code()` and `.details()` |
| `CLOCK` virtual milliseconds | real time |

Messages are dicts serialized across the "wire" (a JSON round trip, so the client and server never share
objects). Simplifications: no threads (calls run synchronously), no real HTTP/2, and exceptions raised mid-stream
are not converted.

```python run
users = {"users/1": {"name": "users/1", "display_name": "Ada"}}

def get_user(request, context):
    user = users.get(request["name"])
    if user is None:
        context.abort(StatusCode.NOT_FOUND, f"{request['name']} not found")
    return user

server = Server()
server.add("/acme.users.v1.UserService/GetUser", UNARY_UNARY, get_user)

channel = Channel(server)
GetUser = channel.unary_unary("/acme.users.v1.UserService/GetUser")
print(GetUser({"name": "users/1"}, timeout=500))
try:
    GetUser({"name": "users/9"}, timeout=500)
except RpcError as e:
    print("error:", e.code.name, "-", e.details)
try:
    channel.unary_unary("/acme.users.v1.UserService/DeleteUser")({"name": "users/1"})
except RpcError as e:
    print("error:", e.code.name, "-", e.details)
```

## The real thing

```protobuf
// users.proto
syntax = "proto3";
package acme.users.v1;
service UserService { rpc GetUser(GetUserRequest) returns (User); }
message GetUserRequest { string name = 1; }
message User { string name = 1; string display_name = 2; }
```

```python
# server.py  (python -m grpc_tools.protoc -I. --python_out=. --grpc_python_out=. users.proto)
from concurrent import futures
import grpc, users_pb2, users_pb2_grpc

class UserService(users_pb2_grpc.UserServiceServicer):
    def GetUser(self, request, context):
        if request.name != "users/1":
            context.abort(grpc.StatusCode.NOT_FOUND, f"{request.name} not found")
        return users_pb2.User(name=request.name, display_name="Ada")

server = grpc.server(futures.ThreadPoolExecutor(max_workers=16))
users_pb2_grpc.add_UserServiceServicer_to_server(UserService(), server)
server.add_insecure_port("[::]:50051")      # add_secure_port(addr, grpc.ssl_server_credentials(...)) in prod
server.start()
server.wait_for_termination()
```

```python
# client.py
import grpc, users_pb2, users_pb2_grpc
with grpc.insecure_channel("localhost:50051") as channel:      # one channel, reused for all calls
    stub = users_pb2_grpc.UserServiceStub(channel)
    try:
        user = stub.GetUser(users_pb2.GetUserRequest(name="users/1"), timeout=0.5)
    except grpc.RpcError as e:
        print(e.code(), e.details())
```

Asyncio variant: `grpc.aio.server()`, `async def GetUser(...)`, `await server.start()`, and
`grpc.aio.insecure_channel(...)` with `await stub.GetUser(...)`.

```go
// Go (google.golang.org/grpc)
type server struct{ pb.UnimplementedUserServiceServer }

func (s *server) GetUser(ctx context.Context, req *pb.GetUserRequest) (*pb.User, error) {
	if req.GetName() != "users/1" {
		return nil, status.Errorf(codes.NotFound, "%s not found", req.GetName())
	}
	return &pb.User{Name: req.GetName(), DisplayName: "Ada"}, nil
}

lis, _ := net.Listen("tcp", ":50051")
s := grpc.NewServer()
pb.RegisterUserServiceServer(s, &server{})
s.Serve(lis)

// client: grpc.NewClient replaces the deprecated grpc.Dial / DialContext
conn, err := grpc.NewClient("dns:///users.internal:50051", grpc.WithTransportCredentials(insecure.NewCredentials()))
defer conn.Close()
ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
defer cancel()
user, err := pb.NewUserServiceClient(conn).GetUser(ctx, &pb.GetUserRequest{Name: "users/1"})
if st, ok := status.FromError(err); ok && st.Code() == codes.NotFound { /* ... */ }
```

```java
// Java (io.grpc)
class UserService extends UserServiceGrpc.UserServiceImplBase {
  @Override public void getUser(GetUserRequest req, StreamObserver<User> out) {
    if (!req.getName().equals("users/1")) {
      out.onError(Status.NOT_FOUND.withDescription(req.getName() + " not found").asRuntimeException());
      return;
    }
    out.onNext(User.newBuilder().setName(req.getName()).setDisplayName("Ada").build());
    out.onCompleted();
  }
}
Server server = ServerBuilder.forPort(50051).addService(new UserService()).build().start();

ManagedChannel ch = ManagedChannelBuilder.forTarget("users.internal:50051").usePlaintext().build();
User u = UserServiceGrpc.newBlockingStub(ch).withDeadlineAfter(500, TimeUnit.MILLISECONDS)
    .getUser(GetUserRequest.newBuilder().setName("users/1").build());
```

```javascript
// Node (@grpc/grpc-js + @grpc/proto-loader, dynamic loading)
const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");
const def = protoLoader.loadSync("users.proto", { keepCase: false, longs: String, defaults: true });
const pkg = grpc.loadPackageDefinition(def).acme.users.v1;

const server = new grpc.Server();
server.addService(pkg.UserService.service, {
  getUser(call, callback) {
    if (call.request.name !== "users/1") return callback({ code: grpc.status.NOT_FOUND, details: "not found" });
    callback(null, { name: call.request.name, displayName: "Ada" });
  },
});
server.bindAsync("0.0.0.0:50051", grpc.ServerCredentials.createInsecure(), () => {});

const client = new pkg.UserService("localhost:50051", grpc.credentials.createInsecure());
client.getUser({ name: "users/1" }, { deadline: Date.now() + 500 }, (err, user) => console.log(err?.code, user));
```

Channels are expensive (connections, TLS, name resolution, LB state) and thread-safe: create **one per target and
reuse it**; stubs are cheap. In grpcio's sync server, each in-flight call occupies a thread from the executor, so
`max_workers` bounds concurrency; long-lived streams hold threads too (use `grpc.aio` or bigger pools for many streams).

## Exercise: a key-value service

Implement `Put` (stores `value` under `key`, returns `{"created": True}` if new else `{"created": False}`; empty key
-> INVALID_ARGUMENT `"key is required"`) and `Get` (returns `{"value": ...}`, missing -> NOT_FOUND `"key X not found"`).

```python exercise id=kv
store = {}

def put(request, context):
    # TODO
    return {}

def get(request, context):
    # TODO
    return {}

server = Server()
server.add("/kv.v1.KV/Put", UNARY_UNARY, put)
server.add("/kv.v1.KV/Get", UNARY_UNARY, get)
ch = Channel(server)
Put, Get = ch.unary_unary("/kv.v1.KV/Put"), ch.unary_unary("/kv.v1.KV/Get")

print(Put({"key": "a", "value": "1"}))
print(Put({"key": "a", "value": "2"}))
print(Get({"key": "a"}))
for call, req in [(Get, {"key": "zz"}), (Put, {"key": "", "value": "x"})]:
    try:
        call(req)
    except RpcError as e:
        print(e.code.name, e.details)
```

```text expect id=kv
{'created': True}
{'created': False}
{'value': '2'}
NOT_FOUND key zz not found
INVALID_ARGUMENT key is required
```

```python solution id=kv
store = {}

def put(request, context):
    if not request.get("key"):
        context.abort(StatusCode.INVALID_ARGUMENT, "key is required")
    created = request["key"] not in store
    store[request["key"]] = request.get("value", "")
    return {"created": created}

def get(request, context):
    if request["key"] not in store:
        context.abort(StatusCode.NOT_FOUND, f"key {request['key']} not found")
    return {"value": store[request["key"]]}

server = Server()
server.add("/kv.v1.KV/Put", UNARY_UNARY, put)
server.add("/kv.v1.KV/Get", UNARY_UNARY, get)
ch = Channel(server)
Put, Get = ch.unary_unary("/kv.v1.KV/Put"), ch.unary_unary("/kv.v1.KV/Get")

print(Put({"key": "a", "value": "1"}))
print(Put({"key": "a", "value": "2"}))
print(Get({"key": "a"}))
for call, req in [(Get, {"key": "zz"}), (Put, {"key": "", "value": "x"})]:
    try:
        call(req)
    except RpcError as e:
        print(e.code.name, e.details)
```

## Interview check

**Q: What is a channel and how many should a client create?**
> A channel is a virtual connection to a target: name resolution, load balancing, one or more HTTP/2 subchannels, TLS and reconnection. It is expensive to create and thread-safe, so create one per target per process and reuse it; stubs are cheap wrappers.

**Q: What happens if a servicer method raises an unexpected exception?**
> grpcio catches it and the client receives UNKNOWN with details `"Exception calling application: <str(exception)>"`, so the exception **message does reach the client** (the traceback does not). Never put secrets in exception messages; use `context.abort` or set the code and details explicitly for expected errors, and add a server interceptor that catches unexpected exceptions, logs them and returns a sanitized INTERNAL.

**Q: What limits concurrency in a grpcio sync server?**
> The `ThreadPoolExecutor` size: each active call (including long streams) holds a worker thread; extra calls wait. `maximum_concurrent_rpcs` can reject excess calls with RESOURCE_EXHAUSTED. The asyncio server (`grpc.aio`) handles many concurrent streams cheaply.

**Q: Why does grpc-go recommend `grpc.NewClient` over `grpc.Dial`?**
> `NewClient` (grpc-go 1.63+) does not connect eagerly and uses the `dns` resolver by default (Dial used passthrough), matching other languages; `Dial`/`DialContext` with `WithBlock` encouraged blocking at startup. Connections are established lazily on the first RPC.

**Q: Why use dynamic loading with @grpc/proto-loader vs generated code in Node?**
> proto-loader parses `.proto` at runtime: no build step, but no static types. For TypeScript, generated code (ts-proto, protobuf-es with Connect, or `proto-loader-gen-types`) gives compile-time types; many teams prefer it for large codebases.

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
