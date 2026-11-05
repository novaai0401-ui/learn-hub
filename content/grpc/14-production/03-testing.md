---
title: Testing gRPC services and clients
description: Handler unit tests, in-process servers (grpcio on a local port, Go bufconn, Java InProcessServer), mocking stubs, error-path tests with status codes, and contract tests with buf breaking and golden files.
minutes: 15
objectives:
  - Test servicer logic directly and through an in-process server
  - Mock a stub to test client code, including error and retry paths
  - Build contract tests that catch incompatible changes before deploy
---

## Explain it like I'm 10

Testing a gRPC service has layers: test the handler code directly, start a real server inside the test, fake the services you call, check that errors return the right status codes, and make sure your .proto contract has not broken.

Think of testing a model car. First check each part on the bench (unit tests). Then build the car and run it on a small track in your room (in-process server). Use a cardboard cut-out of the other cars instead of real ones (mocks). Finally, check it still fits the official track measurements (contract tests).

Tiny example: call the GetOrder handler with id "missing" and check it raises NOT_FOUND. Start a server on a local port in the test and call it through a real stub. In Go, bufconn gives an in-memory connection. buf breaking checks the schema, and a golden file stores expected encoded bytes.

Words to know:
- **Unit test**: tests one function on its own.
- **In-process server**: a real gRPC server running inside the test.
- **bufconn / InProcessServer**: Go and Java tools for in-memory gRPC.
- **Mock stub**: a fake client that returns chosen replies.
- **Error-path test**: checks failures return the right status.
- **Contract test**: checks the API agreement has not broken.
- **Golden file**: a saved expected output to compare against.

## The test pyramid for gRPC

| Level | What | Tools |
|---|---|---|
| Unit | call the servicer method with a fake context | plain pytest, `grpc_testing` (Python), direct calls in Go/Java |
| In-process | real server + real channel, no network | grpcio server on `localhost:0`, Go `bufconn`, Java `InProcessServerBuilder` + `GrpcCleanupRule` |
| Client | client code against a mocked stub or fake server | `unittest.mock`, gomock / mockery on generated interfaces, Mockito |
| Contract | the schema itself | `buf breaking`, golden binary fixtures, consumer-driven contracts (Pact has a protobuf/gRPC plugin) |
| End to end | deployed services | grpcurl smoke tests, synthetic probes |

```python
# Python in-process test with a real server on an ephemeral port
import grpc, pytest
from concurrent import futures

@pytest.fixture
def stub():
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=4))
    users_pb2_grpc.add_UserServiceServicer_to_server(UserService(FakeRepo()), server)
    port = server.add_insecure_port("localhost:0")            # 0 = pick a free port
    server.start()
    with grpc.insecure_channel(f"localhost:{port}") as ch:
        yield users_pb2_grpc.UserServiceStub(ch)
    server.stop(None)

def test_not_found(stub):
    with pytest.raises(grpc.RpcError) as e:
        stub.GetUser(users_pb2.GetUserRequest(name="users/404"), timeout=1)
    assert e.value.code() == grpc.StatusCode.NOT_FOUND
```

```go
// Go: bufconn, an in-memory listener
lis := bufconn.Listen(1 << 20)
s := grpc.NewServer(); pb.RegisterUserServiceServer(s, &server{}); go s.Serve(lis)
conn, _ := grpc.NewClient("passthrough:///bufnet",
	grpc.WithContextDialer(func(ctx context.Context, _ string) (net.Conn, error) { return lis.DialContext(ctx) }),
	grpc.WithTransportCredentials(insecure.NewCredentials()))
```

```java
// Java: in-process transport
String name = InProcessServerBuilder.generateName();
grpcCleanup.register(InProcessServerBuilder.forName(name).directExecutor().addService(new UserService()).build().start());
UserServiceGrpc.UserServiceBlockingStub stub = UserServiceGrpc.newBlockingStub(
    grpcCleanup.register(InProcessChannelBuilder.forName(name).directExecutor().build()));
```

## Running tests against the mini gRPC

```python run
import unittest
from unittest import mock

USERS = {"users/1": "Ada"}

def get_user(request, context):
    if not request.get("name", "").startswith("users/"):
        context.abort(StatusCode.INVALID_ARGUMENT, "name must look like users/{id}")
    if request["name"] not in USERS:
        context.abort(StatusCode.NOT_FOUND, "not found")
    return {"name": request["name"], "display_name": USERS[request["name"]]}

class ServerTests(unittest.TestCase):
    def setUp(self):                                    # in-process server per test
        server = Server(); server.add("/GetUser", UNARY_UNARY, get_user)
        self.GetUser = Channel(server).unary_unary("/GetUser")

    def test_found(self):
        self.assertEqual(self.GetUser({"name": "users/1"})["display_name"], "Ada")

    def test_not_found(self):
        with self.assertRaises(RpcError) as cm:
            self.GetUser({"name": "users/2"})
        self.assertEqual(cm.exception.code, StatusCode.NOT_FOUND)

    def test_invalid(self):
        with self.assertRaises(RpcError) as cm:
            self.GetUser({"name": "2"})
        self.assertEqual(cm.exception.code, StatusCode.INVALID_ARGUMENT)

def greeting(stub, name):                               # client code under test
    try:
        return "Hello, " + stub.GetUser({"name": name})["display_name"]
    except RpcError as e:
        if e.code == StatusCode.NOT_FOUND:
            return "Hello, stranger"
        raise

class ClientTests(unittest.TestCase):
    def test_uses_fallback_on_not_found(self):
        stub = mock.Mock()
        stub.GetUser.side_effect = RpcError(StatusCode.NOT_FOUND, "nope")
        self.assertEqual(greeting(stub, "users/9"), "Hello, stranger")
        stub.GetUser.assert_called_once_with({"name": "users/9"})

    def test_propagates_unavailable(self):
        stub = mock.Mock(); stub.GetUser.side_effect = RpcError(StatusCode.UNAVAILABLE, "down")
        with self.assertRaises(RpcError):
            greeting(stub, "users/1")

suite = unittest.TestSuite()
for case in (ServerTests, ClientTests):
    suite.addTests(unittest.defaultTestLoader.loadTestsFromTestCase(case))
ran = unittest.TestResult()          # run silently and report counts (pytest would print the usual summary)
suite.run(ran)
print("ran", ran.testsRun, "failures", len(ran.failures), "errors", len(ran.errors))
```

## Contract tests

* `buf breaking --against '.git#branch=main'` in CI (module 5) protects the wire and JSON contract.
* **Golden fixtures**: commit serialized messages (binary and JSON) produced by version N; tests in version N+1 must
  still parse them to the same values. This catches semantic drift that buf cannot see if you also assert values.
* **Consumer-driven contracts**: consumers publish the calls they make (Pact with its protobuf plugin); providers
  verify them in CI.

## Exercise: test a retrying client with a scripted fake

Write `call_with_retry(stub_call, request, attempts)` that retries on UNAVAILABLE only, up to `attempts` total, and
returns the response or re-raises the last error. Then test it with a fake that fails twice with UNAVAILABLE and
then succeeds, and another that fails with INVALID_ARGUMENT; print the results and call counts.

```python exercise id=retrytest
def call_with_retry(stub_call, request, attempts):
    # TODO
    return stub_call(request)

class ScriptedFake:
    def __init__(self, script): self.script, self.calls = list(script), 0
    def __call__(self, request):
        self.calls += 1
        item = self.script.pop(0)
        if isinstance(item, StatusCode):
            raise RpcError(item, "scripted")
        return item

fake = ScriptedFake([StatusCode.UNAVAILABLE, StatusCode.UNAVAILABLE, {"ok": True}])
print(call_with_retry(fake, {}, 3), fake.calls)
fake = ScriptedFake([StatusCode.INVALID_ARGUMENT, {"ok": True}])
try:
    call_with_retry(fake, {}, 3)
except RpcError as e:
    print(e.code.name, fake.calls)
fake = ScriptedFake([StatusCode.UNAVAILABLE] * 5)
try:
    call_with_retry(fake, {}, 3)
except RpcError as e:
    print(e.code.name, fake.calls)
```

```text expect id=retrytest
{'ok': True} 3
INVALID_ARGUMENT 1
UNAVAILABLE 3
```

```python solution id=retrytest
def call_with_retry(stub_call, request, attempts):
    for attempt in range(1, attempts + 1):
        try:
            return stub_call(request)
        except RpcError as e:
            if e.code != StatusCode.UNAVAILABLE or attempt == attempts:
                raise

class ScriptedFake:
    def __init__(self, script): self.script, self.calls = list(script), 0
    def __call__(self, request):
        self.calls += 1
        item = self.script.pop(0)
        if isinstance(item, StatusCode):
            raise RpcError(item, "scripted")
        return item

fake = ScriptedFake([StatusCode.UNAVAILABLE, StatusCode.UNAVAILABLE, {"ok": True}])
print(call_with_retry(fake, {}, 3), fake.calls)
fake = ScriptedFake([StatusCode.INVALID_ARGUMENT, {"ok": True}])
try:
    call_with_retry(fake, {}, 3)
except RpcError as e:
    print(e.code.name, fake.calls)
fake = ScriptedFake([StatusCode.UNAVAILABLE] * 5)
try:
    call_with_retry(fake, {}, 3)
except RpcError as e:
    print(e.code.name, fake.calls)
```

## Interview check

**Q: How do you test a gRPC service without network flakiness?**
> Start a real server in-process (grpcio on `localhost:0`, Go bufconn, Java in-process transport) and call it through a real channel and stub. You exercise serialization, interceptors and status mapping without ports or containers.

**Q: How do you test client code that calls gRPC?**
> Depend on the stub interface and inject a mock or fake (Mockito, gomock, `unittest.mock`) that returns responses or raises status errors, including UNAVAILABLE and DEADLINE_EXCEEDED, so retry and fallback paths are covered. For realistic behaviour, use a fake in-process server.

**Q: What is a contract test for protobuf APIs?**
> Checks that the schema and its semantics remain compatible: `buf breaking` against the last release, golden serialized fixtures from old versions that new code must parse identically, and consumer-driven contracts verified by the provider in CI.

**Q: What should every gRPC handler test cover beyond the happy path?**
> Validation errors (INVALID_ARGUMENT with details), NOT_FOUND and PERMISSION_DENIED, deadline handling (time remaining and cancellation), metadata-dependent behaviour (auth), and for streams: early client cancel, empty streams and errors mid-stream.

**Q: How do you test deadlines and cancellation deterministically?**
> Inject a clock or use very short deadlines with fake slow dependencies; in Go pass a context you cancel; in Java use a `Context.CancellableContext`; assert the server stops work and the client sees DEADLINE_EXCEEDED or CANCELLED. This track's virtual clock is the same idea.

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
