---
title: HTTP API performance
description: Compression (gzip, Brotli, zstd) measured, payload size levers, N+1 over HTTP and its fixes (batch endpoints, expand, BFF), latency budgets, connection reuse, and serialization costs.
minutes: 16
objectives:
  - Measure what compression and field selection save
  - Count and remove N+1 request patterns
  - Reason about a latency budget for an endpoint
---

## Explain it like I'm 10

API performance is about how fast and how cheaply each answer arrives. Main levers are sending fewer bytes, making fewer round trips, reusing connections and spending less time turning data into text.

Think of delivering lunch to a class. You can pack food tightly in a smaller box (compression), leave out things nobody ordered (smaller payloads), and deliver everyone's lunch in one trip rather than walking back for each child (avoiding N+1 calls). Each walk has a fixed cost, however small the lunch.

Tiny example: a big JSON list shrinks to a small fraction of its size with gzip, because the same keys repeat on every row (but a tiny body like {"ok":true} actually gets bigger). A screen that lists 12 orders and then makes one more call per order for its customer is N+1: 13 requests. Asking once with ?expand=customer, or one batch call like /customers?ids=c0,c1, fixes it. A latency budget splits a target like 300 ms between the network, the gateway, the service, the database and a safety margin.

Words to know:
- **Latency**: how long a request takes.
- **Compression (gzip, Brotli, zstd)**: making the body smaller to send.
- **Payload**: the data in a request or response.
- **N+1 problem**: one call, followed by one more call per item.
- **Round trip**: a request and its reply across the network.
- **Latency budget**: splitting allowed time between steps.
- **Connection reuse**: keeping a connection open for many requests.
- **Serialization**: turning objects into bytes like JSON.

## Compression

Clients send `Accept-Encoding: gzip, br, zstd`; the server replies with `Content-Encoding: br` and
`Vary: Accept-Encoding`. JSON compresses very well because keys repeat.

```python run
import gzip, json, zlib

rows = [{"order_id": f"ord_{i:06d}", "status": "shipped" if i % 3 else "paid", "currency": "EUR",
         "total_amount": 1000 + i, "customer_reference": f"cus_{i % 50:04d}"} for i in range(500)]
body = json.dumps(rows).encode()
slim = json.dumps([{"id": r["order_id"], "total": r["total_amount"]} for r in rows]).encode()

def gz(b):
    return len(zlib.compress(b, 6))           # deflate payload size, close to gzip minus a small header

print(f"full JSON          {len(body):7} bytes, gzip ~{gz(body):6}  ({gz(body) / len(body):.0%})")
print(f"fields=id,total    {len(slim):7} bytes, gzip ~{gz(slim):6}")
tiny = b'{"ok":true}'
print(f"tiny body          {len(tiny):7} bytes, gzip ~{len(gzip.compress(tiny, mtime=0)):6}  (compression makes it bigger)")
```

Practice: compress above ~1 KB, at the edge or reverse proxy (nginx `gzip on; brotli on;`), with moderate
levels (Brotli 4 to 6 for dynamic content). Beware compressing secrets alongside attacker-controlled
input over TLS (BREACH); mitigations include not reflecting input next to tokens.

## Payload levers

* Sparse fieldsets and slim default representations; `expand` for opt-in detail.
* Pagination with sane default and maximum page sizes.
* Avoid deeply nested duplicate objects (send `customer_id`, let clients fetch or `expand` once).
* Binary formats (Protobuf via gRPC, CBOR, MessagePack) when JSON parsing dominates, usually internally.
* Conditional requests (304) and caching (module 7) beat any byte shaving.

## N+1 over HTTP

The REST version of the ORM N+1: list 50 orders, then fetch each order's customer, one request each.
On a phone with 150 ms RTT that is seconds, even on HTTP/2 when the calls are dependent.

```python run
REQUESTS = []
ORDERS = [{"id": f"o{i}", "customer_id": f"c{i % 4}"} for i in range(12)]
CUSTOMERS = {f"c{i}": {"id": f"c{i}", "name": f"Customer {i}"} for i in range(4)}

def api(path, **params):
    REQUESTS.append(path)
    if path == "/orders":
        return [dict(o, customer=CUSTOMERS[o["customer_id"]]) if params.get("expand") == "customer" else o
                for o in ORDERS]
    if path == "/customers":
        return [CUSTOMERS[i] for i in params["ids"]]
    return CUSTOMERS[path.split("/")[-1]]

def naive():
    return [(o["id"], api(f"/customers/{o['customer_id']}")["name"]) for o in api("/orders")]

def batched():
    orders = api("/orders")
    ids = sorted({o["customer_id"] for o in orders})
    by_id = {c["id"]: c for c in api("/customers", ids=ids)}
    return [(o["id"], by_id[o["customer_id"]]["name"]) for o in orders]

def expanded():
    return [(o["id"], o["customer"]["name"]) for o in api("/orders", expand="customer")]

for fn in (naive, batched, expanded):
    REQUESTS.clear()
    result = fn()
    print(f"{fn.__name__:8} requests={len(REQUESTS):2} first={result[0]}")
```

Fixes, in order of preference: **expand/include** on the list endpoint, a **batch get**
(`GET /customers?ids=c0,c1,c2` or `:batchGet`), a **BFF** that does the fan-out close to the services, or
GraphQL with DataLoaders. Server-side, the same pattern appears as N+1 database queries behind `expand`:
batch those too.

## Latency budget

```text
p99 target 300 ms for GET /orders/{id}
  TLS + network (edge)        40
  gateway (auth, rate limit)  10
  service                     30
  DB query (indexed)          20
  downstream pricing call     80   <- with 100 ms timeout, cached 60 s
  serialization + compress    10
  headroom                   110
```

Other levers: keep-alive and connection pools to downstreams (a new TLS handshake per call costs RTTs),
parallelise independent downstream calls (`asyncio.gather`), timeouts on everything, caches with
stampede protection, and moving slow work to async jobs (module 4).

## Exercise: count requests

A screen shows `n` orders, each with its customer and its 2 most recent shipment events. Write
`requests_needed(n, strategy)` for: `"naive"` (1 list + n customers + n shipments calls), `"batched"`
(1 list + 1 batch customers + 1 batch shipments), `"expand"` (1 list with `expand=customer,shipments`),
`"paged-naive"` (like naive, but the list is fetched in pages of 20: `ceil(n/20)` list calls).

```python exercise id=nplus1
import math

def requests_needed(n, strategy):
    # TODO
    return 0

for s in ["naive", "batched", "expand", "paged-naive"]:
    print(s, requests_needed(50, s), requests_needed(1, s))
```

```text expect id=nplus1
naive 101 3
batched 3 3
expand 1 1
paged-naive 103 3
```

```python solution id=nplus1
import math

def requests_needed(n, strategy):
    if strategy == "naive":
        return 1 + 2 * n
    if strategy == "batched":
        return 3
    if strategy == "expand":
        return 1
    if strategy == "paged-naive":
        return math.ceil(n / 20) + 2 * n
    raise ValueError(strategy)

for s in ["naive", "batched", "expand", "paged-naive"]:
    print(s, requests_needed(50, s), requests_needed(1, s))
```

At 150 ms per sequential round trip, naive costs about 15 s for 50 orders (if done sequentially) and
expand costs 150 ms.

## Interview check

**Q: How do you reduce API payload size?**
> Compression (gzip/Brotli/zstd) with `Vary: Accept-Encoding`, slim default representations, sparse fieldsets, pagination limits, references instead of nested duplicates, and caching with ETags so unchanged data is not resent.

**Q: What is N+1 over HTTP and how do you fix it?**
> A client lists N items then makes one request per item for related data. Fix with `expand`/`include`, batch-get endpoints (`?ids=`), a BFF that aggregates server-side, or GraphQL with batching; and make sure the server resolves those with batched DB queries.

**Q: Does HTTP/2 solve N+1?**
> Partly: it removes connection overhead and allows parallel requests, but dependent calls are still sequential round trips and each request still costs server work. Fewer, better-shaped requests still win.

**Q: When is compression harmful?**
> For tiny bodies (overhead exceeds savings), already-compressed content (images, video), CPU-bound servers at high levels, and when mixing secrets with attacker-controlled input over TLS (BREACH).

**Q: An endpoint's p99 is 2 s. How do you investigate?**
> Traces to find the slow span; check DB query plans and N+1, downstream call latencies and missing timeouts, pool waits and saturation, payload size and serialization; then fix the biggest contributor (index, cache, batch, parallelise, async job).
