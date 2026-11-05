---
title: REST vs GraphQL vs gRPC vs tRPC
description: The same operation in all four styles, how each handles schema, caching, errors, versioning, streaming and browsers, a protobuf wire-size experiment, a toy GraphQL field resolver, and a decision procedure.
minutes: 18
objectives:
  - Compare the four styles on contract, transport, caching, errors and evolution
  - Measure why gRPC payloads are small
  - Recommend a style for a scenario and defend it
---

## Explain it like I'm 10

REST, GraphQL, gRPC and tRPC are four popular ways for programs to talk. They can all do the same jobs, but they differ in how they describe data, cache, report errors, change over time, stream and work in browsers.

Think of four ways to order food. REST is a menu of fixed dishes at fixed counters. GraphQL is telling one waiter exactly which items you want on your plate. gRPC is a kitchen hatch with a strict order form and very compact notes, great between kitchen staff. tRPC is talking directly to the chef because you both work in the same small kitchen and speak the same language.

Tiny example: getting user 7's name. REST: GET /users/7. GraphQL: { user(id: 7) { name } }. gRPC: call GetUser with id 7 using a binary message. tRPC: call api.user.get(7) from TypeScript with shared types.

gRPC messages are small because field names are sent as numbers, not words.

Words to know:
- **GraphQL**: a query language where clients choose the fields they want.
- **gRPC**: a high-speed RPC framework using Protocol Buffers over HTTP/2.
- **tRPC**: a TypeScript library that shares types between client and server.
- **RPC**: remote procedure call, calling a function on another machine.
- **Schema**: the formal description of data and operations.
- **Protocol Buffers (protobuf)**: a compact binary data format.
- **Resolver**: GraphQL code that fetches one field's value.

## One operation, four styles

```http
# REST
GET /users/42?fields=name,orders&expand=orders HTTP/1.1
```

```graphql
# GraphQL: POST /graphql (or GET with persisted queries)
query { user(id: "42") { name orders(first: 5) { id total } } }
```

```protobuf
// gRPC: HTTP/2, Protobuf
service Users { rpc GetUser(GetUserRequest) returns (User); rpc WatchOrders(WatchRequest) returns (stream Order); }
message GetUserRequest { string id = 1; }
message User { string id = 1; string name = 2; repeated Order orders = 3; }
```

```typescript
// tRPC: TypeScript types shared directly between server and client (no schema file)
export const appRouter = router({ userById: publicProcedure.input(z.string()).query(({ input }) => db.user(input)) });
const user = await trpc.userById.query("42");      // fully typed on the client
```

| | REST | GraphQL | gRPC | tRPC |
|---|---|---|---|---|
| Contract | OpenAPI (optional) | SDL schema (required, introspectable) | `.proto` (required) | TypeScript types |
| Transport | HTTP/1.1-3, JSON usually | HTTP POST, JSON | HTTP/2, binary Protobuf | HTTP, JSON |
| Shape control | server decides (+ fields/expand) | client selects fields | server decides | server decides |
| HTTP caching | native (GET, ETag, CDN) | hard (POST; needs persisted queries or client caches) | none at HTTP level | GET queries cacheable |
| Errors | status codes + Problem Details | HTTP 200 with `errors[]`, partial data | gRPC status codes (`NOT_FOUND`, `UNAVAILABLE`) + details | TRPCError codes mapped to HTTP |
| Streaming | SSE, chunked | subscriptions (WebSocket/SSE), `@defer` | client, server and bidirectional streams | subscriptions |
| Browser | native | native | needs gRPC-Web/Connect proxy | native |
| Evolution | versioning or additive | additive + `@deprecated` fields, "versionless" | field numbers: add fields, never reuse numbers | refactor freely within one repo |
| Best at | public APIs, cacheable resources, broad tooling | many clients with different data needs; aggregating many services (federation) | internal low-latency service-to-service, streaming, polyglot | full-stack TypeScript monorepos |
| Main costs | over/under-fetching, N+1 round trips | query cost control, N+1 in resolvers, caching, authorization per field | tooling/debugging, browser support, L7 LB needed | TypeScript-only, tight coupling |

## Why gRPC payloads are small

Protobuf writes `(field_number << 3 | wire_type)` tags and varints instead of key names and text:

```python run
import json

def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        out.append(b | (0x80 if n else 0))
        if not n:
            return bytes(out)

def field_varint(num, value):
    return varint(num << 3 | 0) + varint(value)

def field_string(num, s):
    data = s.encode()
    return varint(num << 3 | 2) + varint(len(data)) + data

msg = field_varint(1, 150) + field_string(2, "Ada")
print(msg.hex(" "))                                    # 08 96 01 12 03 41 64 61
print("protobuf bytes:", len(msg), "| JSON bytes:", len(json.dumps({"id": 150, "name": "Ada"}, separators=(",", ":"))))
```

`08 96 01` is the classic example from the Protobuf encoding docs: field 1, varint 150. The schema (field
numbers) is what makes it decodable, which is also why you can never reuse a field number.

## GraphQL's core idea in 20 lines

```python run
USERS = {"42": {"id": "42", "name": "Ada", "email": "ada@example.com", "order_ids": ["o1", "o2"]}}
ORDERS = {"o1": {"id": "o1", "total": 1999}, "o2": {"id": "o2", "total": 500}}
CALLS = []

def resolve(obj_type, obj, selection):
    out = {}
    for field, sub in selection.items():
        if obj_type == "User" and field == "orders":
            CALLS.append("orders")
            out["orders"] = [resolve("Order", ORDERS[i], sub) for i in obj["order_ids"]]
        else:
            out[field] = obj[field]
    return out

# query { user(id: "42") { name orders { total } } }
print(resolve("User", USERS["42"], {"name": None, "orders": {"total": None}}))
print("email was never sent; resolver calls:", CALLS)
```

Real GraphQL servers add a parser, types, validation, DataLoader batching (to avoid N+1 in resolvers),
query depth/cost limits and per-field authorization.

## Exercise: recommend a style

Implement `recommend(s)` with rules in this order: public third-party API -> `"REST"`; TypeScript
full-stack monorepo owned by one team -> `"tRPC"`; internal service-to-service needing streaming or very
low latency -> `"gRPC"`; many client types with very different data needs -> `"GraphQL"`; otherwise
`"REST"`.

```python exercise id=recommend
def recommend(s):
    # TODO
    return "?"

scenarios = [
    {"public": True, "varied_clients": True},
    {"ts_monorepo": True},
    {"internal": True, "streaming": True},
    {"internal": True, "low_latency": True},
    {"varied_clients": True},
    {"internal": True},
]
print([recommend(s) for s in scenarios])
```

```text expect id=recommend
['REST', 'tRPC', 'gRPC', 'gRPC', 'GraphQL', 'REST']
```

```python solution id=recommend
def recommend(s):
    if s.get("public"):
        return "REST"
    if s.get("ts_monorepo"):
        return "tRPC"
    if s.get("internal") and (s.get("streaming") or s.get("low_latency")):
        return "gRPC"
    if s.get("varied_clients"):
        return "GraphQL"
    return "REST"

scenarios = [
    {"public": True, "varied_clients": True},
    {"ts_monorepo": True},
    {"internal": True, "streaming": True},
    {"internal": True, "low_latency": True},
    {"varied_clients": True},
    {"internal": True},
]
print([recommend(s) for s in scenarios])
```

These are defaults, not laws: plenty of companies run GraphQL publicly (GitHub, Shopify) and REST
internally. In an interview, state the deciding constraints (consumers, caching, latency, team, tooling).

## Interview check

**Q: When would you choose GraphQL over REST?**
> When many clients (web, mobile, partners) need different shapes of a rich, connected data graph and you want to avoid over/under-fetching and endpoint proliferation, often aggregating many services via federation. You pay with query cost control, resolver N+1 (DataLoaders), harder HTTP caching and per-field authorization.

**Q: Why is gRPC popular for internal services?**
> Compact binary Protobuf, HTTP/2 multiplexing and streaming, strongly typed generated stubs in many languages, deadlines and status codes built in. Downsides: not browser-native, harder to debug by hand, needs L7 load balancing.

**Q: How does caching differ between REST and GraphQL?**
> REST GETs use standard HTTP caching: ETags, Cache-Control, CDNs. GraphQL usually POSTs to one URL, so HTTP caches do not help; you rely on client normalised caches (Apollo, Relay), persisted queries over GET, or server-side response caching keyed by query and variables.

**Q: What is tRPC and its main constraint?**
> End-to-end type-safe RPC for TypeScript: the client imports the server's router type, so there is no schema file or codegen. It only works when both sides are TypeScript and deployed together, so it is unsuitable for public or polyglot APIs.

**Q: How do errors differ across the styles?**
> REST: HTTP status plus a body (Problem Details). GraphQL: typically 200 with an `errors` array and possibly partial data, so monitoring must inspect bodies. gRPC: a status code enum (`INVALID_ARGUMENT`, `NOT_FOUND`, `UNAVAILABLE`) plus rich error details. tRPC: error codes mapped to HTTP statuses.
