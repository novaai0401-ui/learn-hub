---
title: gRPC vs REST vs GraphQL vs message queues
description: A decision framework for choosing between gRPC, REST, GraphQL and asynchronous messaging, and the cases where gRPC is the wrong tool.
minutes: 13
objectives:
  - Compare the four styles on contract, transport, coupling, tooling and browser support
  - Say clearly when NOT to use gRPC
  - Make the trade-offs explicit in a design review
---

## Explain it like I'm 10

gRPC is one of several ways for services to talk. REST, GraphQL and message queues each suit different jobs. This lesson gives a way to choose, and names cases where gRPC is the wrong tool.

Think of ways to get a message to a friend. A phone call (gRPC) is fast and two-way, great when you both speak the same language and are ready right now. A letter in a public post box (REST) works for anyone, anywhere, and post offices can keep copies. A custom order form (GraphQL) lets you ask for exactly what you want. A notice board (a queue) lets you leave a message even if your friend is out.

Tiny example: two internal services in the same company calling each other thousands of times a second: gRPC fits well. A public API that browsers call directly: REST is simpler. Sending "order placed" to five other teams who process it later: a queue.

Words to know:
- **REST**: resource-based web APIs using normal HTTP.
- **GraphQL**: a query language where the client chooses the fields.
- **Message queue**: a system that stores messages until a receiver is ready.
- **Asynchronous**: the sender does not wait for the receiver to finish.
- **Decision framework**: a set of questions that guides a choice.

## The comparison

| | gRPC | REST/JSON | GraphQL | Message queue / log (Kafka, RabbitMQ, SQS) |
|---|---|---|---|---|
| Contract | `.proto`, mandatory, codegen | OpenAPI, optional | SDL schema, mandatory | schema registry optional (Avro, Protobuf) |
| Encoding | binary protobuf (JSON possible) | text JSON | JSON | anything |
| Transport | HTTP/2 | HTTP/1.1 or 2 | usually HTTP POST | broker protocol |
| Coupling | synchronous, temporal coupling | synchronous | synchronous | **asynchronous**: the producer does not wait |
| Streaming | 4 call types, native | SSE, chunked, WebSocket | subscriptions | the whole point |
| Browser | needs gRPC-Web or Connect, often a proxy | native | native | not directly |
| Caching | none built in (every call is a POST) | HTTP caching, CDN, ETag | hard | n/a |
| Human debugging | grpcurl, reflection | curl, browser | GraphiQL | broker UIs |
| Best at | internal service-to-service, polyglot, low latency, streaming | public APIs, simple CRUD, cacheable reads | client-shaped aggregation for many UIs | decoupling, buffering, fan-out, retry over time |

## When NOT to use gRPC

* **Public APIs for unknown third parties**: they expect REST/JSON and curl. Offer REST through transcoding instead (module 13).
* **Browser-first apps** with no proxy budget: gRPC-Web needs a proxy or a Connect/gRPC-Web-aware server, and browsers cannot do client or bidirectional streaming with it.
* **Cacheable reads behind CDNs**: gRPC calls are POSTs with no HTTP caching semantics.
* **Fire-and-forget or long-running work** where the caller should not wait: use a queue. gRPC couples the caller's availability to the callee's.
* **A tiny team, one language, simple CRUD**: the proto toolchain and codegen may cost more than they save.
* **Infrastructure that cannot carry HTTP/2 end to end** (old L7 proxies, some gateways and serverless platforms that downgrade to HTTP/1.1 or drop trailers).

## A reproducible decision helper

```python run
OPTIONS = {
    "gRPC":    {"internal": 3, "browser": 1, "streaming": 3, "polyglot": 3, "cacheable": 0, "async_decoupling": 0, "latency": 3},
    "REST":    {"internal": 2, "browser": 3, "streaming": 1, "polyglot": 2, "cacheable": 3, "async_decoupling": 0, "latency": 2},
    "GraphQL": {"internal": 1, "browser": 3, "streaming": 2, "polyglot": 2, "cacheable": 1, "async_decoupling": 0, "latency": 1},
    "Queue":   {"internal": 2, "browser": 0, "streaming": 2, "polyglot": 3, "cacheable": 0, "async_decoupling": 3, "latency": 1},
}

def rank(weights):
    scores = {name: sum(attrs[k] * w for k, w in weights.items()) for name, attrs in OPTIONS.items()}
    return sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))

print("internal polyglot low-latency:", rank({"internal": 2, "polyglot": 2, "latency": 3}))
print("public cacheable catalog API :", rank({"browser": 3, "cacheable": 3}))
print("order-placed event fan-out   :", rank({"async_decoupling": 3, "polyglot": 1}))
```

The scores are judgment, not truth; the value is in making the weights explicit. Many real systems use **all of
them**: gRPC between services, REST or GraphQL at the edge (often transcoded from the same protos), and a log like
Kafka for events, with protobuf as the event schema too.

## Exercise: pick the transport

Write `choose(req)` applying these rules in order: if `req["needs_decoupling"]` return `"queue"`; elif
`req["public"]` and not `req["internal_only"]` return `"rest"`; elif `req["client_shapes_data"]` return `"graphql"`;
else return `"grpc"`.

```python exercise id=choose
def choose(req):
    # TODO
    return "?"

cases = [
    {"needs_decoupling": False, "public": False, "internal_only": True, "client_shapes_data": False},
    {"needs_decoupling": True, "public": False, "internal_only": True, "client_shapes_data": False},
    {"needs_decoupling": False, "public": True, "internal_only": False, "client_shapes_data": True},
    {"needs_decoupling": False, "public": False, "internal_only": False, "client_shapes_data": True},
]
print([choose(c) for c in cases])
```

```text expect id=choose
['grpc', 'queue', 'rest', 'graphql']
```

```python solution id=choose
def choose(req):
    if req["needs_decoupling"]:
        return "queue"
    if req["public"] and not req["internal_only"]:
        return "rest"
    if req["client_shapes_data"]:
        return "graphql"
    return "grpc"

cases = [
    {"needs_decoupling": False, "public": False, "internal_only": True, "client_shapes_data": False},
    {"needs_decoupling": True, "public": False, "internal_only": True, "client_shapes_data": False},
    {"needs_decoupling": False, "public": True, "internal_only": False, "client_shapes_data": True},
    {"needs_decoupling": False, "public": False, "internal_only": False, "client_shapes_data": True},
]
print([choose(c) for c in cases])
```

## Interview check

**Q: gRPC vs REST: when do you pick each?**
> gRPC for internal, polyglot, latency-sensitive or streaming service-to-service calls where a strict contract and codegen pay off. REST for public or partner APIs, browser clients, cacheable resources and anywhere curl-ability and HTTP caching matter. Many teams define the API once in proto and expose REST through transcoding.

**Q: Is gRPC always faster than REST?**
> No. Protobuf is smaller and cheaper to parse than JSON and HTTP/2 reuses connections, but for small payloads latency is dominated by the network and server work. Measure. The bigger wins are often the contract, codegen and streaming.

**Q: When is a message queue better than gRPC?**
> When the producer should not wait for, or depend on, the consumer's availability: event fan-out, absorbing load spikes, work that may retry over minutes, audit logs. gRPC creates temporal coupling: if the callee is down, the caller fails now.

**Q: gRPC vs GraphQL?**
> GraphQL lets clients shape responses and aggregate many backends for varied UIs, so it suits the edge. gRPC has fixed server-defined methods, binary encoding and strong streaming, so it suits the backend. A common shape is a GraphQL BFF at the edge calling gRPC services.

**Q: Give three situations where gRPC is the wrong choice.**
> A public developer API (expects REST/JSON and curl), a browser app without a proxy (gRPC-Web limits, no client streaming), and asynchronous workflows better served by a queue. Also any path that cannot carry HTTP/2 and trailers end to end.
