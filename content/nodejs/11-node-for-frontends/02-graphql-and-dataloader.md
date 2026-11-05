---
title: "GraphQL basics, the N+1 problem and DataLoader"
description: Schema, queries and resolvers, how execution walks the tree, why naive resolvers cause N+1 calls, DataLoader batching per tick, and production concerns (depth limits, persisted queries, caching).
minutes: 16
objectives:
  - Read a GraphQL schema and explain how resolvers execute field by field
  - Explain the N+1 problem and fix it with a per-request DataLoader
  - Implement DataLoader's batching and caching semantics
  - Protect a GraphQL endpoint (depth/complexity limits, persisted queries) and know its caching trade-offs
---

## Explain it like I'm 10

GraphQL is a way for the front end to ask for exactly the data it needs in one request, described by a schema. Each field is filled by a resolver function. Done naively, this can cause many repeated database calls, called the N+1 problem. DataLoader fixes it by collecting requests made at the same moment and fetching them together.

Think of a class ordering lunch. If each pupil phones the canteen separately, that is 30 calls. A class monitor collects everyone's order and makes one call.

Example: a query for 10 posts and each post's author. Naively: 1 query for posts plus 10 for authors (N+1 = 11). With DataLoader: 1 for posts plus 1 batched query for the 10 authors.

**Words to know**
- **GraphQL**: a query language for APIs with a typed schema.
- **Schema**: the types and fields an API offers.
- **Resolver**: a function that produces a field's value.
- **N+1 problem**: one query for a list, then one more per item.
- **DataLoader**: a utility that batches and caches loads within one tick.
- **Persisted query / depth limit**: pre-registered queries / a cap on nesting to block abusive queries.

## The model

GraphQL is a typed query language over a schema; the client asks for exactly the fields it needs in one request, typically `POST /graphql`.

```graphql
type User   { id: ID!, name: String!, orders(limit: Int = 5): [Order!]! }
type Order  { id: ID!, total: Int!, items: [Item!]! }
type Item   { sku: String!, product: Product! }
type Product { sku: String!, title: String! }
type Query  { user(id: ID!): User, users(ids: [ID!]!): [User!]! }
```

```graphql
query Home { users(ids: ["1", "2", "3"]) { name orders(limit: 2) { total items { product { title } } } } }
```

```js
// Apollo Server / GraphQL Yoga / Mercurius resolvers
const resolvers = {
  Query: { users: (_, { ids }, ctx) => ctx.loaders.user.loadMany(ids) },
  User:  { orders: (user, { limit }, ctx) => ctx.loaders.ordersByUser.load(user.id).then(o => o.slice(0, limit)) },
  Item:  { product: (item, _, ctx) => ctx.loaders.product.load(item.sku) },
};
```

Execution walks the query tree: resolve `users`, then **for each user** resolve `orders`, then for each order each item's `product`. Fields at the same level resolve concurrently; a resolver receives its parent object, arguments, and a per-request `context`.

## N+1

A naive `User.orders` resolver that queries the DB per user makes 1 query for users + N for orders + M for products. With 50 users and 5 orders each, a single GraphQL request becomes hundreds of DB calls. REST has the same problem in BFFs; GraphQL just makes it easy to trigger from the client.

## DataLoader

DataLoader collects every `load(key)` made during **one tick** of the event loop, then calls your **batch function once** with all the keys, and caches results per request. The contract of the batch function: given `keys`, return an array of the same length **in the same order** (with `Error` instances for missing keys).

Real DataLoader schedules the dispatch with `process.nextTick` after promise jobs (so loads issued by sibling resolvers in the same tick are combined). The model below uses `queueMicrotask` plus a promise hop, which gives the same batching for this example. Create loaders **per request** (in the GraphQL context): a global loader would cache one user's data for everyone.

```js run
function createLoader(batchFn) {
  let queue = [];
  const cache = new Map();
  const dispatch = async () => {
    const batch = queue; queue = [];
    const results = await batchFn(batch.map(q => q.key));
    batch.forEach((q, i) => results[i] instanceof Error ? q.reject(results[i]) : q.resolve(results[i]));
  };
  return {
    load(key) {
      if (cache.has(key)) return cache.get(key);
      const p = new Promise((resolve, reject) => {
        queue.push({ key, resolve, reject });
        if (queue.length === 1) queueMicrotask(() => Promise.resolve().then(dispatch));
      });
      cache.set(key, p);
      return p;
    },
    loadMany(keys) { return Promise.all(keys.map(k => this.load(k))); },
  };
}

const dbCalls = [];
const ORDERS = { 1: [{ id: "a", skus: ["p1", "p2"] }], 2: [{ id: "b", skus: ["p2"] }], 3: [{ id: "c", skus: ["p3", "p1"] }] };
const PRODUCTS = { p1: "Keyboard", p2: "Mouse", p3: "Monitor" };
const ordersByUser = createLoader(async ids => { dbCalls.push(`SELECT orders WHERE user_id IN (${ids})`); return ids.map(id => ORDERS[id] ?? []); });
const product = createLoader(async skus => { dbCalls.push(`SELECT products WHERE sku IN (${skus})`); return skus.map(s => PRODUCTS[s] ?? new Error(`no ${s}`)); });

// what the executor effectively does for: users { orders { items { product { title } } } }
const users = [1, 2, 3];
const result = await Promise.all(users.map(async u => ({
  user: u,
  orders: await Promise.all((await ordersByUser.load(u)).map(async o => ({ id: o.id, titles: await Promise.all(o.skus.map(s => product.load(s))) }))),
})));
console.log(JSON.stringify(result));
console.log(dbCalls.join("\n"));
```

Two batched queries instead of 3 + 5, and `p1`/`p2` were fetched once thanks to the cache.

```js exercise id=dataloader-order
// The batch function contract: results must match keys by POSITION. The DB returns rows
// in arbitrary order and omits missing ids. Write orderResults(keys, rows) that maps rows
// (each with .id) back to keys, using an Error for missing ones, then print:
// ["Ada","Linus",null,"Grace"]
// (print null where the result is an Error)
const keys = ["u1", "u2", "u9", "u3"];
const rowsFromDb = [{ id: "u3", name: "Grace" }, { id: "u1", name: "Ada" }, { id: "u2", name: "Linus" }];
function orderResults(keys, rows) {
  // TODO
  return rows.map(r => r.name);
}
console.log(JSON.stringify(orderResults(keys, rowsFromDb).map(r => r instanceof Error ? null : r)));
```

```text expect id=dataloader-order
["Ada","Linus",null,"Grace"]
```

```js solution id=dataloader-order
const keys = ["u1", "u2", "u9", "u3"];
const rowsFromDb = [{ id: "u3", name: "Grace" }, { id: "u1", name: "Ada" }, { id: "u2", name: "Linus" }];
function orderResults(keys, rows) {
  const byId = new Map(rows.map(r => [r.id, r.name]));
  return keys.map(k => byId.has(k) ? byId.get(k) : new Error(`not found: ${k}`));
}
console.log(JSON.stringify(orderResults(keys, rowsFromDb).map(r => r instanceof Error ? null : r)));
```

## Production concerns

* **Abuse**: a client can send a deeply nested or huge query. Enforce depth limits, query complexity/cost analysis, timeouts, and pagination arguments with maximums. Disable introspection in public production APIs if your threat model requires it.
* **Persisted queries**: clients send a hash of a pre-registered query (Apollo APQ / trusted documents). Smaller requests, GET-cacheable, and with an allow-list only known queries run.
* **Caching**: one `POST /graphql` URL defeats HTTP caching; use persisted queries over GET with `Cache-Control`, response caching keyed by query+variables, and normalised client caches (Apollo Client, urql, Relay).
* **Errors**: GraphQL returns `200` with an `errors` array and partial `data`; monitoring must look inside responses, not just at status codes.
* **Federation**: Apollo Federation / GraphQL Mesh compose subgraphs owned by different teams into one supergraph, an alternative to hand-written BFF aggregation.

| | REST BFF | GraphQL |
|---|---|---|
| Fit | a few screens, stable needs | many clients/screens with varying data needs |
| Caching | HTTP/CDN native | needs persisted queries or app-level caching |
| Over/under-fetching | per endpoint design | client chooses fields |
| Risk | endpoint sprawl | query cost abuse, N+1, harder monitoring |

## Interview check

**Q: What is the N+1 problem in GraphQL?**
> Field resolvers run per parent object, so resolving a list of N parents with a child field that queries the DB individually produces 1 + N queries (and worse at deeper levels).

**Q: How does DataLoader fix it?**
> It collects all `load` calls made in the same tick, invokes one batch function with all keys (e.g. `WHERE id IN (...)`), returns results in key order and memoises per key for the request.

**Q: Why must DataLoaders be created per request?**
> Their cache would otherwise be shared across users and live forever: data leaks between users (authorisation bypass) and stale data/memory growth.

**Q: How do you protect a public GraphQL API?**
> Depth and complexity limits, timeouts, max page sizes, persisted/trusted queries, rate limiting by cost, authorisation in resolvers (or a directive layer), and sensible introspection policy.

**Q: How does caching differ from REST?**
> REST resources map to URLs that HTTP caches and CDNs understand. GraphQL usually uses one POST URL, so you need persisted queries over GET, server response caching keyed by query+variables, or client-side normalised caches.
