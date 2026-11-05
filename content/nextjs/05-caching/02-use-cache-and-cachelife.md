---
title: use cache, cacheLife and cacheTag (Next 16)
description: The Cache Components caching API, how cache keys are built, the stale/revalidate/expire triple and the private and remote variants.
minutes: 16
objectives:
  - Apply use cache at function, component and file level
  - Explain cache keys, closure capture and serialization constraints
  - Choose a cacheLife profile and explain stale, revalidate and expire
---

## Explain it like I'm 10

In Next 16 with Cache Components, you mark a function or component with "use cache" to remember its result. The cache key is built from its inputs, so different inputs give different cached results. cacheLife sets how long the result is fresh and when it must be thrown away, and cacheTag labels it so it can be cleared later.

Think of a sticker on a lunch box: "made Monday, good until Wednesday, throw out Friday". The label "pasta" lets the cook clear all pasta boxes at once.

Example: getProduct(7) with "use cache" stores the result under a key including 7. getProduct(8) is a separate entry. cacheTag("product-7") lets you invalidate it after an edit.

**Words to know**
- **"use cache"**: a directive that caches a function or component's output.
- **Cache key**: inputs and context that identify a cached entry.
- **cacheLife**: sets stale, revalidate and expire times.
- **stale / revalidate / expire**: client reuse time / background refresh time / hard removal time.
- **cacheTag**: labels entries for targeted invalidation.
- **private / remote variants**: caches per user, or in a shared remote store.

## The directive

With `cacheComponents: true` (16), `"use cache"` at the top of an async function, component or file caches
its **return value**. It replaces `fetch` cache options, `unstable_cache` and `revalidate` segment config.

```ts
import { cacheLife, cacheTag } from "next/cache";   // unstable_ prefix removed in 16.0

export async function getProduct(id: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("products", `product-${id}`);
  return db.product.findUnique({ where: { id } });
}
```

## Cache keys

Key = **build id** (or `deploymentId`) + **function id** (hash of location/signature) + **serialized arguments**
+ **closed-over variables** (captured automatically). Consequences:

- New deploy, new keys: `use cache` entries never carry over between deploys.
- Arguments must be serializable (same rules as Server Component props). Non-serializable values such as `children` or functions can be **passed through** if the cached function does not inspect them; they are not part of the key.
- Every distinct argument value is a separate entry: passing a whole `user` object where only `user.id` matters fragments the cache.

## Constraints

- You **cannot** call `cookies()`, `headers()` or read `searchParams` inside a `use cache` scope (error `next-request-in-use-cache`), even via a helper. Read them outside and pass values as arguments.
- `React.cache` values set outside are not visible inside (isolated scope).
- Draft mode bypasses cached output.

## cacheLife: stale, revalidate, expire

| Field | Meaning |
|---|---|
| `stale` | how long the **client** router may reuse it without asking the server |
| `revalidate` | after this, the server serves the entry but regenerates in the background (SWR) |
| `expire` | after this with no traffic, the entry is dropped; next request blocks on fresh data |

Preset profiles (16.4 docs):

```text
profile   stale   revalidate  expire
default   5m      15m         never
seconds   30s     1s          1m
minutes   5m      1m          1h
hours     5m      1h          1d
days      5m      1d          1w
weeks     5m      1w          30d
max       5m      30d         1y
```

Custom: `cacheLife({ stale: 60, revalidate: 300, expire: 3600 })` or named profiles in `next.config.ts`
under `cacheLife`. Very short lifetimes exclude the entry from prerenders, turning it into a dynamic hole (wrap it in
Suspense): `revalidate: 0`, `expire` under 5 minutes, or `stale` under 30 seconds. Of the presets only
`seconds` crosses a threshold (its 1-minute `expire`).

## Variants

| Directive | Stored | Can read cookies/headers | Use |
|---|---|---|---|
| `use cache` | in-memory LRU per instance by default (or `cacheHandlers.default`) and the static shell | no | shared data |
| `use cache: remote` | a remote handler (`cacheHandlers.remote`, e.g. Redis) shared across instances | no | high hit-rate data on multi-instance / serverless |
| `use cache: private` | never in a server cache; only within a request and the browser (per `stale`) | yes | per-user data you still want client-cached |

## Simulation: a use cache key builder

```typescript run
// Faithful idea: key = buildId + fnId + serialized args + captured vars. Simplified hashing.
function keyOf(buildId: string, fnId: string, args: unknown[], captured: Record<string, unknown> = {}) {
  return `${buildId}:${fnId}:${JSON.stringify(args)}:${JSON.stringify(captured)}`;
}
const store = new Map<string, string>();
let dbCalls = 0;
function getProductCached(buildId: string, id: string) {
  const k = keyOf(buildId, "lib/data.ts#getProduct", [id]);
  if (!store.has(k)) { dbCalls++; store.set(k, `product ${id}`); }
  return store.get(k);
}
getProductCached("b1", "1"); getProductCached("b1", "1"); getProductCached("b1", "2");
console.log("after 3 calls on build b1, db calls =", dbCalls);
getProductCached("b2", "1");
console.log("after redeploy (b2), db calls =", dbCalls, "(build id is in the key)");
```

## Exercise: classify cacheLife timings

Given `{ stale, revalidate, expire }` (seconds) and an entry age, return what happens on a server request:
`"fresh"` (age < revalidate), `"stale-while-revalidate"` (revalidate <= age < expire) or `"blocking miss"` (age >= expire).
Also return `"dynamic"` (not in shell) when `revalidate === 0` or `expire < 300`.

```typescript exercise id=cachelife-state
type Life = { stale: number; revalidate: number; expire: number };
function state(l: Life, age: number): string {
  // TODO
  return "?";
}
const hours: Life = { stale: 300, revalidate: 3600, expire: 86400 };
console.log(state(hours, 100), state(hours, 4000), state(hours, 90000));
console.log(state({ stale: 30, revalidate: 1, expire: 60 }, 0));
```

```text expect id=cachelife-state
fresh stale-while-revalidate blocking miss
dynamic
```

```typescript solution id=cachelife-state
type Life = { stale: number; revalidate: number; expire: number };
function state(l: Life, age: number): string {
  if (l.revalidate === 0 || l.expire < 300) return "dynamic";
  if (age < l.revalidate) return "fresh";
  if (age < l.expire) return "stale-while-revalidate";
  return "blocking miss";
}
const hours: Life = { stale: 300, revalidate: 3600, expire: 86400 };
console.log(state(hours, 100), state(hours, 4000), state(hours, 90000));
console.log(state({ stale: 30, revalidate: 1, expire: 60 }, 0));
```

## Interview check

**Q: What goes into a `use cache` key?**
> Build id (or deploymentId), a hash of the function's identity, its serialized arguments, and any captured closure variables. In dev also an HMR hash.

**Q: Why can't you call `cookies()` inside `use cache`?**
> The result would be shared across users, leaking per-user data. Read cookies outside and pass the needed value as an argument, or use `use cache: private` if it must stay inside.

**Q: Explain stale, revalidate and expire.**
> `stale`: client reuse window without contacting the server. `revalidate`: after it, the server serves the old entry and regenerates in the background. `expire`: after it with no traffic, the entry is gone and the next request waits for fresh data.

**Q: When is `use cache: remote` worth it?**
> On multiple instances or serverless where the in-memory default does not share entries, for data with a high hit rate where a network round trip to Redis/KV is cheaper than the origin.

**Q: What replaced `unstable_cache` and `fetch(..., { next: { revalidate } })` in 16?**
> With Cache Components, `use cache` + `cacheLife` + `cacheTag`. Without Cache Components, the previous APIs still work in 16.
