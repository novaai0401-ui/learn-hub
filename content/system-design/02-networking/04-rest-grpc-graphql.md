---
title: REST, gRPC and GraphQL
description: Choosing an API style for public, internal and front-end-facing APIs, with pagination, versioning and BFF trade-offs.
minutes: 14
objectives:
  - Compare REST, gRPC and GraphQL on coupling, performance, caching and tooling
  - Explain the N+1 problem in GraphQL and the DataLoader fix
  - Decide where a Backend-for-Frontend fits
---

## Explain it like I'm 10

An API style is the set of rules for how programs ask each other for data. REST, gRPC and GraphQL are three popular styles, each good at different jobs.

Think of ordering food. REST is a menu with fixed dishes: "dish 12, please." gRPC is a strict, coded order slip passed between kitchen stations: fast and exact, but only staff can read it. GraphQL is a build-your-own salad bar: you list exactly the items you want in one trip.

Tiny example: a page shows 3 posts and each post's author. Done naively, that is 1 call for the posts plus 3 calls for authors. A batching helper collects the 3 author ids and asks once, so it becomes 2 calls total.

Words to know:
- **REST**: an API style built on URLs and standard HTTP verbs like GET and POST.
- **gRPC**: a fast style for service-to-service calls using a compact binary format.
- **GraphQL**: a style where the client sends a query naming exactly which fields it wants.
- **Protobuf**: the compact binary message format gRPC uses.
- **N+1 problem**: one query for a list, then one extra query per item.
- **DataLoader**: a helper that batches those per-item lookups into one.
- **BFF (Backend-for-Frontend)**: a small server that shapes data for one particular app.
- **Pagination**: returning a long list in pages.

## Comparison

| | REST (HTTP+JSON) | gRPC (HTTP/2 + Protobuf) | GraphQL |
|---|---|---|---|
| Contract | OpenAPI (optional) | `.proto`, codegen, strict | schema (SDL), introspection |
| Payload | JSON text | compact binary | JSON, client-selected fields |
| HTTP caching | excellent (GET + ETag, CDN) | none built in | hard (POST, one endpoint); persisted queries help |
| Streaming | SSE/chunked | client, server, bidi streams | subscriptions (usually WebSocket) |
| Browser support | native | needs gRPC-Web proxy | native |
| Best for | public APIs, resources | service to service, low latency | many clients with different data needs |

```protobuf
service Orders {
  rpc GetOrder(GetOrderRequest) returns (Order);
  rpc WatchOrders(WatchRequest) returns (stream OrderEvent);
}
message Order { string id = 1; int64 total_cents = 2; }  // field numbers are the contract
```

Protobuf evolution: never reuse a field number; add new optional fields; old clients ignore unknown fields.

## GraphQL N+1 and DataLoader

A query for 50 posts with authors naively calls `getAuthor` 50 times. DataLoader batches all keys requested in the same tick into one `getAuthors([ids])` call and caches per request.

```js run
// Minimal DataLoader: collect keys during the current microtask, then batch.
function makeLoader(batchFn) {
  let queue = [];
  return key => new Promise(resolve => {
    queue.push({ key, resolve });
    if (queue.length === 1) queueMicrotask(async () => {
      const q = queue; queue = [];
      const keys = [...new Set(q.map(x => x.key))];
      const values = await batchFn(keys);
      const byKey = new Map(keys.map((k, i) => [k, values[i]]));
      q.forEach(x => x.resolve(byKey.get(x.key)));
    });
  });
}
let calls = 0;
const authorLoader = makeLoader(async ids => { calls++; return ids.map(id => ({ id, name: "author" + id })); });
const posts = [{ a: 1 }, { a: 2 }, { a: 1 }, { a: 3 }];
const authors = await Promise.all(posts.map(p => authorLoader(p.a)));
console.log(authors.map(a => a.name).join(","), "backend calls:", calls);
```

## Backend-for-Frontend (BFF)

A BFF is an API layer owned by a front-end team that aggregates and shapes internal services for one experience (web, mobile). It is often the Next.js server itself (route handlers, server components). Benefits: fewer round trips, tailored payloads, secrets stay server-side. Risks: duplicated logic across BFFs, a BFF turning into a monolith.

## Versioning and pagination

- REST: URL (`/v1`) or header versioning; additive changes need no version bump.
- Pagination: cursor (keyset) over offset for large or changing sets.
- Errors: consistent problem format (RFC 9457 Problem Details), proper status codes, retryable vs not.

## Exercise: keyset pagination

Implement `page(items, cursor, limit)` over items sorted by `(ts desc, id desc)`. The cursor is the `{ts, id}` of the last item seen (or `null`). Return `{ ids, next }` where `next` is the cursor of the last item or `null` when no more items. Print the pages until the end.

```js exercise id=sd-keyset
const items = [
  { id: 6, ts: 300 }, { id: 5, ts: 300 }, { id: 4, ts: 200 },
  { id: 3, ts: 200 }, { id: 2, ts: 100 },
];
function page(items, cursor, limit) {
  // TODO
  return { ids: [], next: null };
}
let c = null;
do { const p = page(items, c, 2); console.log(p.ids.join(",")); c = p.next; } while (c);
```

```text expect id=sd-keyset
6,5
4,3
2
```

```js solution id=sd-keyset
const items = [
  { id: 6, ts: 300 }, { id: 5, ts: 300 }, { id: 4, ts: 200 },
  { id: 3, ts: 200 }, { id: 2, ts: 100 },
];
function page(items, cursor, limit) {
  const after = cursor
    ? items.filter(i => i.ts < cursor.ts || (i.ts === cursor.ts && i.id < cursor.id))
    : items;
  const slice = after.slice(0, limit);
  const last = slice[slice.length - 1];
  const more = after.length > limit;
  return { ids: slice.map(i => i.id), next: more ? { ts: last.ts, id: last.id } : null };
}
let c = null;
do { const p = page(items, c, 2); console.log(p.ids.join(",")); c = p.next; } while (c);
```

## Interview check

**Q: When would you choose gRPC over REST?**
> Internal service-to-service calls where you want strict contracts, codegen, compact payloads, deadlines and streaming. Not for public browser APIs without a gRPC-Web or JSON transcoding gateway.

**Q: What are GraphQL's operational risks?**
> Expensive arbitrary queries (mitigate with depth/complexity limits and persisted queries), N+1 resolvers (DataLoader), poor HTTP caching, and authorization needing to be enforced per field/resolver.

**Q: Why is offset pagination bad at scale?**
> The database must skip offset rows (O(offset)), and inserts shift pages causing duplicates or gaps. Keyset uses an index range from the last key.

**Q: What is a BFF and when is it worth it?**
> An experience-specific API layer that aggregates services for one client. Worth it when clients need very different shapes or you want to cut mobile round trips; costs duplication and another deployable.

**Q: How do you evolve a Protobuf schema safely?**
> Add fields with new numbers, never change types or reuse numbers, mark removed ones `reserved`. Deploy readers before writers for new semantics.
