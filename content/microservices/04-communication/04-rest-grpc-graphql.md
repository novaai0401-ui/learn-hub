---
title: REST, gRPC and GraphQL
description: Picking an API style per boundary, with deadlines, streaming, payload size and federation.
minutes: 13
objectives:
  - Choose an API style for a given boundary
  - Explain what gRPC gives and costs
  - Explain GraphQL federation and its N+1 risk
---

## Explain it like I'm 10

Different boundaries in a system may suit different API styles. REST is great for public and browser use, gRPC for fast internal calls and streaming, and GraphQL for clients that need flexible, combined data.

Think of choosing transport for each trip. A bike is fine to the corner shop, a train for a fast trip between two fixed stations, and a taxi when you need to stop at several places in one ride. No single vehicle is best everywhere.

Tiny example: the public website uses REST. Orders calls Payments with gRPC and an 800 ms deadline, so if Payments is slow the call fails fast instead of hanging. The mobile app uses one GraphQL query to get user, orders and recommendations together. Federation lets several teams each own part of one GraphQL graph.

Words to know:
- **REST**: resource-based HTTP APIs.
- **gRPC**: a fast RPC framework using Protocol Buffers over HTTP/2.
- **GraphQL**: a query language where clients choose fields.
- **Deadline**: the latest time an answer is useful.
- **Streaming**: sending many messages over one call.
- **Payload size**: how big each message is.
- **Federation**: combining several GraphQL services into one graph.

## Pick per boundary

| | REST + JSON | gRPC + Protobuf | GraphQL |
|---|---|---|---|
| Best at | Public APIs, caching | Internal service calls | Many client shapes |
| Contract | OpenAPI (optional) | `.proto` (required) | Schema (required) |
| Transport | HTTP/1.1 or 2 | HTTP/2 | Usually HTTP POST |
| Streaming | SSE, chunked | Four call types built in | Subscriptions |
| HTTP caching | Natural | No | Hard |
| Browsers | Native | Needs gRPC-Web or a proxy | Native |

A common layout is REST or GraphQL at the edge and gRPC inside. gRPC's real gains are the mandatory contract, generated clients, and **deadlines** that propagate over hops. Its binary size advantage matters less than people claim once JSON is compressed. Its costs: harder debugging by hand, and L4 balancers pin a connection (see the discovery lesson).

**GraphQL federation** composes subgraphs owned by different teams behind a router. Each resolver can become a remote call, so N+1 across services is the classic failure; DataLoader-style batching fixes it. Limit query depth and cost, since a client writes the query.

```python run
import json, struct
# A small record: JSON text versus a fixed binary layout (id int32, cents int32, status int8).
rec = {"id": 42, "cents": 1999, "status": 1}
j = json.dumps(rec, separators=(",", ":")).encode()
b = struct.pack("<iib", rec["id"], rec["cents"], rec["status"])
print(len(j), len(b))
```

Binary wins because field names are not repeated. This fixed layout only illustrates the idea: Protobuf uses field tags and varints.

```python exercise id=loader
# DataLoader: 3 resolvers ask for users u1,u2,u1 in one tick. Dedupe keys and make one batch call.
# Print the batch sent, the call count, then each resolver's result.
asks = ["u1", "u2", "u1"]
db = {"u1": "Asha", "u2": "Ravi"}
print("TODO")
```
```text expect id=loader
['u1', 'u2']
1
['Asha', 'Ravi', 'Asha']
```
```python solution id=loader
asks = ["u1", "u2", "u1"]
db = {"u1": "Asha", "u2": "Ravi"}
keys = list(dict.fromkeys(asks))
calls = 1
res = {k: db[k] for k in keys}
print(keys)
print(calls)
print([res[a] for a in asks])
```

## A deadline over gRPC

**TypeScript (Node, @grpc/grpc-js)**
```ts
client.getOrder({ id }, { deadline: Date.now() + 800 }, (err, order) => { /* DEADLINE_EXCEEDED on expiry */ });
```
**Java (Spring Boot, grpc-java)**
```java
var order = stub.withDeadlineAfter(800, TimeUnit.MILLISECONDS).getOrder(request);
```
**Python (FastAPI, grpc.aio)**
```python
order = await stub.GetOrder(request, timeout=0.8)
```
**Go**
```go
ctx, cancel := context.WithTimeout(ctx, 800*time.Millisecond)
defer cancel()
order, err := client.GetOrder(ctx, req)
```

## Interview check

**Q: Why gRPC internally and REST externally?**
> Internal callers can share generated code and benefit from deadlines and streaming. External callers want plain HTTP, caching and easy tooling.

**Q: What does gRPC propagate that REST does not?**
> Deadlines, as a `grpc-timeout` header that servers carry onto their own outgoing calls, plus cancellation.

**Q: Does GraphQL replace a BFF?**
> It can cover the data-shaping part. It adds query cost control, and it makes HTTP caching harder.

**Q: GraphQL federation failure mode?**
> One query fans out to many subgraphs, with N+1 calls and a shared router. Batch, limit cost, and set per-subgraph timeouts.

**Q: gRPC errors versus HTTP status?**
> gRPC has its own status codes, such as `UNAVAILABLE` and `DEADLINE_EXCEEDED`. Retry policy maps to those, and a mesh sees HTTP 200 with a `grpc-status` trailer.
