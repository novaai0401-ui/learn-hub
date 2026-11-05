---
title: RPC history and why gRPC exists
description: From Sun RPC, CORBA and SOAP to Stubby and gRPC, what problem an RPC framework solves, and how this track simulates gRPC with the standard library.
minutes: 14
objectives:
  - Explain what a remote procedure call is and the failure modes it hides
  - Place gRPC in the history of RPC systems and explain why Google open-sourced it
  - Name the three layers of gRPC (IDL, wire format, transport) and what each one buys you
---

## Explain it like I'm 10

A remote procedure call, or RPC, lets one program call a function that actually runs on another computer, as if it were local. gRPC is a modern RPC framework, first built at Google, and it is the latest in a long line of tools that tried to solve the same problem.

Think of a walkie-talkie to a friend's house. You say "add 2 and 3", your friend works it out and says "5" back. To you it feels like asking someone in the same room, but the message actually crossed the street. Older systems did this too, but they were complicated, slow or tied to one language.

Tiny example: a shop's checkout program calls GetPrice(item=7) on the price service. The checkout code looks like a normal function call. Underneath, gRPC turns the request into compact bytes, sends them over HTTP/2, and turns the reply back into an object.

Words to know:
- **RPC**: remote procedure call, calling a function on another machine.
- **Framework**: a ready-made toolkit that handles common work for you.
- **CORBA, SOAP, Sun RPC**: older RPC systems.
- **Stubby**: Google's internal system that inspired gRPC.
- **Protocol Buffers**: the data format gRPC uses by default.
- **HTTP/2**: the web protocol gRPC travels over.
- **Stub**: generated client code that makes a remote call look local.

## What "remote procedure call" means

A remote procedure call makes a call on another machine look like a local function call:

```text
client code:   user = users.GetUser(GetUserRequest(name="users/42"))
                         |
        stub: serialize request -> send bytes -> wait -> parse reply bytes
                         |
        network (one HTTP/2 stream)
                         |
        server: parse request -> call your handler -> serialize reply
```

The **stub** (client) and **servicer** (server base class) are generated from an interface definition, so neither
side writes serialization code by hand. That is the whole idea, and also the main trap: a remote call is
**not** a local call. It can be slow, it can fail halfway, the server may have done the work even though you got
an error, and the network is not reliable (the "fallacies of distributed computing"). Most of a serious RPC
framework is about the failure cases: deadlines, retries, status codes and cancellation.

## A short history

| Era | System | Lesson learned |
|---|---|---|
| 1984 | Birrell and Nelson, "Implementing Remote Procedure Calls" (Xerox PARC) | Stubs generated from an interface; at-most-once semantics are hard |
| 1988 | Sun RPC / ONC RPC + XDR (powers NFS) | A compact binary encoding plus an IDL works well |
| 1991+ | CORBA (IIOP), DCOM, Java RMI | Distributed *objects* with remote references and lifecycles got far too complex |
| 1998+ | XML-RPC, SOAP + WSDL | Verbose XML and heavy WS-* standards |
| 2000s | REST + JSON | Simple and web friendly, but schema optional, contract drift, chatty text |
| ~2001 | Google **Stubby** (internal) + Protocol Buffers | Schema-first, binary, cross-language, at enormous scale |
| 2007 | Apache Thrift (Facebook) | Same idea with pluggable transports |
| 2008 | Protocol Buffers open-sourced | |
| 2015-2016 | **gRPC** open-sourced (Stubby's successor, on HTTP/2), 1.0 in 2016 | A standard transport that proxies understand, plus streaming |
| 2017 | gRPC joins the CNCF | The default for service-to-service calls in cloud-native stacks |
| 2022 | Connect (Buf) | gRPC-compatible, also speaks plain HTTP/1.1 + JSON to browsers |

Google rebuilt Stubby on **HTTP/2** instead of a custom TCP protocol so that load balancers, proxies and
(eventually) browsers could speak it, and so it could multiplex many calls over one connection.

## The three layers of gRPC

1. **IDL**: a `.proto` file describes messages and services. `protoc` plugins or `buf generate` emit typed code for
   a dozen languages.
2. **Serialization**: the Protocol Buffers binary wire format: small, fast, with precise rules for adding fields
   without breaking old clients.
3. **Transport**: HTTP/2, with a 5-byte length prefix on every message, metadata in headers, and the status in
   **trailers**. This gives streaming in both directions, multiplexing, flow control and header compression.

```protobuf
syntax = "proto3";
package acme.users.v1;

service UserService {
  rpc GetUser(GetUserRequest) returns (User);                   // unary
  rpc WatchUsers(WatchUsersRequest) returns (stream UserEvent); // server streaming
}

message GetUserRequest { string name = 1; }  // e.g. "users/42"
message User {
  string name = 1;
  string display_name = 2;
  int64 create_unix = 3;
}
message WatchUsersRequest {}
message UserEvent { User user = 1; }
```

## How this track runs code

`grpcio` and `protobuf` are C extensions that cannot run in the browser here, so every runnable cell builds the
mechanics **from scratch with the standard library**: varints, a `.proto` parser, an encoder and decoder, the gRPC
5-byte framing, HTTP/2 frames, and an in-memory server and client with deadlines on a virtual clock. Byte-level
results are checked against the official encoding guide at protobuf.dev. Production code for Python (grpcio), Go,
Java and Node (`@grpc/grpc-js`) is shown in static fences, and `workbench/grpc-lab/` has a real server and client
you run locally.

Here is the essence of an RPC stub: the "network" is a function that only moves bytes.

```python run
import json

# server side: the business logic and a dispatcher that speaks bytes
def get_user(req):
    return {"name": req["name"], "display_name": "Ada"}

def server_dispatch(method, payload: bytes) -> bytes:
    handlers = {"/acme.users.v1.UserService/GetUser": get_user}
    return json.dumps(handlers[method](json.loads(payload))).encode()

# the "network": only bytes cross it
def network(method, payload):
    print(f"wire -> {method} ({len(payload)} bytes)")
    return server_dispatch(method, payload)

# client side: what generated stub code boils down to
class UserServiceStub:
    def GetUser(self, req):
        return json.loads(network("/acme.users.v1.UserService/GetUser", json.dumps(req).encode()))

print(UserServiceStub().GetUser({"name": "users/42"}))
```

(JSON stands in for protobuf here; module 4 replaces it with a real protobuf encoder.) The method is addressed
by a **path**: `/<package>.<Service>/<Method>`. That is literally the HTTP/2 `:path` pseudo-header gRPC sends,
which you will see in module 7.

## Exercise: build the method path

gRPC routes by `/{package}.{Service}/{Method}`; with no package it is `/{Service}/{Method}`. Implement `method_path`.

```python exercise id=path
def method_path(package, service, method):
    # TODO
    return ""

print(method_path("acme.users.v1", "UserService", "GetUser"))
print(method_path("", "Greeter", "SayHello"))
print(method_path("grpc.health.v1", "Health", "Check"))
```

```text expect id=path
/acme.users.v1.UserService/GetUser
/Greeter/SayHello
/grpc.health.v1.Health/Check
```

```python solution id=path
def method_path(package, service, method):
    full = f"{package}.{service}" if package else service
    return f"/{full}/{method}"

print(method_path("acme.users.v1", "UserService", "GetUser"))
print(method_path("", "Greeter", "SayHello"))
print(method_path("grpc.health.v1", "Health", "Check"))
```

## Interview check

**Q: What is gRPC, in one breath?**
> An open-source RPC framework from Google (successor to the internal Stubby, open-sourced 2015, a CNCF project) that uses Protocol Buffers as its IDL and wire format and HTTP/2 as its transport. It gives typed generated stubs in many languages, four call types including bidirectional streaming, deadlines, cancellation, metadata, and pluggable auth, load balancing and retries.

**Q: Why build on HTTP/2 instead of raw TCP like Stubby?**
> HTTP/2 gives multiplexed streams over one connection, flow control, header compression and standard framing that proxies, load balancers and meshes already understand. Trailers let it send a status after a streamed body. A standard transport made gRPC deployable outside Google.

**Q: What is the biggest conceptual danger of RPC?**
> Making remote calls look local. A remote call can time out after the server did the work, be slow, or partially fail. You need deadlines on every call, idempotency before retrying, and explicit status codes, which is why gRPC makes deadlines, status and cancellation first-class.

**Q: How does gRPC differ from CORBA or SOAP?**
> No distributed objects or remote references, just messages and services; a compact binary encoding instead of XML; a lightweight IDL with strict compatibility rules. It keeps the useful part (IDL plus codegen) and drops object identity and lifecycle.

**Q: What is a stub and who writes it?**
> Generated client code that exposes each RPC as a method: it serializes the request, sends it on a channel, and parses the reply or raises a status error. The server gets a generated base class (servicer) you implement. Code generators (`protoc` plugins, `grpcio-tools`, `buf generate`) produce both from the `.proto`.
