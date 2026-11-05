---
title: Client state vs server state, and caching
description: Separating server state (a cache of remote data) from client state, query caches with staleTime, gcTime, deduplication and invalidation, optimistic updates with rollback, normalisation, and where Redux fits today.
minutes: 18
objectives:
  - Classify state as server, client/UI, URL or form state and pick a tool for each
  - Implement a query cache with deduplication, staleTime, invalidation and stale-while-revalidate behaviour
  - Implement optimistic updates with rollback
  - Argue when Redux Toolkit (and RTK Query) is still the right choice
---

## Explain it like I'm 10

Front-end data comes in two kinds. Server state is a copy of data that really lives on a server, so it can go out of date. Client state lives only in the browser, like whether a menu is open. They need different tools.

**Picture it:** a school noticeboard. The timetable is printed by the office (server state); your copy might be old, so you check now and then. The doodle on your own notebook (client state) is yours alone. A query cache is a smart notebook that remembers the timetable, knows how old the copy is, and fetches a new one when it gets stale.

**Tiny example:** `staleTime` of 30 seconds: data younger than that is used without asking. Three components asking at once share one request. When you click "like", the count goes up instantly (optimistic), and rolls back if the server says no.

**Words to know:**
- **Server state**: cached data owned by a server.
- **Client state**: data only the UI owns.
- **Query cache**: a store for server data keyed by query.
- **staleTime**: how long data counts as fresh.
- **gcTime**: how long unused data is kept before deletion.
- **Deduplication**: sharing one request among many callers.
- **Invalidation**: marking data as out of date.
- **Optimistic update**: showing a change before the server confirms.
- **Normalisation**: storing each entity once by id.

## Kinds of state

| Kind | Examples | Owner | Tooling |
|---|---|---|---|
| **Server state** | products, orders, user profile | the server; the client holds a **cache** | TanStack Query, SWR, RTK Query, Apollo/Relay, React Server Components + framework caches |
| **Client/UI state** | modal open, selected tab, theme, wizard step | the client | `useState`, `useReducer`, context, Zustand, Jotai, Redux Toolkit |
| **URL state** | filters, page, sort, selected id | the URL | router search params (shareable, survives reload) |
| **Form state** | dirty fields, validation | the form | React Hook Form, server actions with `useActionState` |

The classic mistake is putting server data in a global client store and hand-writing loading flags, refetching, caching and invalidation for every entity. A query cache treats remote data as a cache with **keys**, **freshness** and **invalidation**, which is what it really is.

## Query cache mechanics (TanStack Query terms, v5)

- **Query key**: `["product", id]`; the cache is keyed by its hash.
- **staleTime** (default 0): how long data is considered fresh. Fresh data is served without refetching.
- **gcTime** (default 5 minutes; called `cacheTime` before v5): how long **unused** data stays in memory.
- **Stale-while-revalidate**: stale data is shown immediately while a background refetch runs (on mount, window focus, reconnect).
- **Deduplication**: concurrent requests for the same key share one in-flight promise.
- **Invalidation**: after a mutation, `invalidateQueries({ queryKey: ["product"] })` marks matching entries stale and refetches active ones.

```js run
function createQueryCache({ fetcher, staleTime }) {
  const entries = new Map();   // key -> { data, updatedAt, promise }
  let now = 0, calls = 0;
  const clock = { advance: ms => (now += ms) };
  async function query(key) {
    const k = JSON.stringify(key);
    const e = entries.get(k);
    if (e?.promise) return { data: await e.promise, source: "deduped in-flight" };
    if (e && now - e.updatedAt < staleTime) return { data: e.data, source: "fresh cache" };
    const promise = (async () => { calls++; return fetcher(key); })();
    entries.set(k, { ...e, promise });
    if (e) {                                   // stale: return old data now, refresh in background
      promise.then(data => entries.set(k, { data, updatedAt: now }));
      return { data: e.data, source: "stale (revalidating)" };
    }
    const data = await promise;
    entries.set(k, { data, updatedAt: now });
    return { data, source: "network" };
  }
  const invalidate = prefix => { for (const [k, e] of entries) if (k.startsWith(JSON.stringify(prefix).slice(0, -1))) e.updatedAt = -Infinity; };
  return { query, invalidate, clock, calls: () => calls, settle: () => Promise.all([...entries.values()].map(e => e.promise)) };
}
let version = 1;
const qc = createQueryCache({ fetcher: async ([, id]) => `product ${id} v${version}`, staleTime: 30_000 });
const show = async (label, p) => { const r = await p; console.log(`${label.padEnd(26)} ${r.data.padEnd(14)} ${r.source}`); };

await Promise.all([show("mount A", qc.query(["product", 1])), show("mount B (same time)", qc.query(["product", 1]))]);
qc.clock.advance(10_000);
await show("10 s later", qc.query(["product", 1]));
version = 2; qc.clock.advance(25_000);
await show("35 s later (stale)", qc.query(["product", 1]));
await qc.settle();
await show("after background refetch", qc.query(["product", 1]));
version = 3; qc.invalidate(["product"]);
await show("after invalidate", qc.query(["product", 1]));
await qc.settle();
console.log(`network calls: ${qc.calls()}`);
```

(Simplified: no gcTime eviction, refetch-on-focus, retries or structural sharing. Note the dedupe check must come before the freshness check, or concurrent mounts double-fetch.)

## Optimistic updates

Update the cache before the server confirms, keep a snapshot, roll back on error, and re-sync on settle:

```js
useMutation({
  mutationFn: toggleLike,
  onMutate: async id => {
    await queryClient.cancelQueries({ queryKey: ["post", id] });
    const previous = queryClient.getQueryData(["post", id]);
    queryClient.setQueryData(["post", id], p => ({ ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) }));
    return { previous };
  },
  onError: (_e, id, ctx) => queryClient.setQueryData(["post", id], ctx.previous),
  onSettled: (_d, _e, id) => queryClient.invalidateQueries({ queryKey: ["post", id] }),
});
```

```js exercise id=optimistic
// Implement optimistic(cache, key, update, request): apply update(cache[key]) immediately, then await request().
// On success set cache[key] to the server's returned value. On failure restore the snapshot.
// Return "committed" or "rolled back". Log the cache value right after the optimistic apply via `seen`.
const seen = [];
async function optimistic(cache, key, update, request) {
  // TODO
  return "committed";
}
const cache = { post: { likes: 10, liked: false } };
const like = p => ({ likes: p.likes + 1, liked: true });
console.log(await optimistic(cache, "post", like, async () => ({ likes: 12, liked: true })), JSON.stringify(cache.post));
console.log(await optimistic(cache, "post", p => ({ ...p, likes: 0 }), async () => { throw new Error("500"); }), JSON.stringify(cache.post));
console.log(seen.join(" | "));
```

```text expect id=optimistic
committed {"likes":12,"liked":true}
rolled back {"likes":12,"liked":true}
{"likes":11,"liked":true} | {"likes":0,"liked":true}
```

```js solution id=optimistic
const seen = [];
async function optimistic(cache, key, update, request) {
  const snapshot = cache[key];
  cache[key] = update(snapshot);
  seen.push(JSON.stringify(cache[key]));
  try {
    cache[key] = await request();
    return "committed";
  } catch {
    cache[key] = snapshot;
    return "rolled back";
  }
}
const cache = { post: { likes: 10, liked: false } };
const like = p => ({ likes: p.likes + 1, liked: true });
console.log(await optimistic(cache, "post", like, async () => ({ likes: 12, liked: true })), JSON.stringify(cache.post));
console.log(await optimistic(cache, "post", p => ({ ...p, likes: 0 }), async () => { throw new Error("500"); }), JSON.stringify(cache.post));
console.log(seen.join(" | "));
```

## Normalised vs document caches

- **Document cache** (TanStack Query, SWR, RTK Query): each query result stored under its key. Simple; the same entity in two lists can disagree until both are invalidated. Usually fine with targeted invalidation or `setQueryData`.
- **Normalised cache** (Apollo, Relay, urql graphcache, RTK's `createEntityAdapter` for client-side): entities stored once by `__typename:id`, queries hold references. An update to a product updates every list. More machinery; best with GraphQL where ids and types are known.

## Where Redux fits now

Redux Toolkit is still a strong choice for **complex client state** with many actors (editors, trading UIs, workflow builders), when you want time-travel debugging, strict event logs and middleware, or when the org already standardised on it. **RTK Query** gives the query-cache model inside Redux (tags for invalidation: `providesTags`/`invalidatesTags`). What has gone: storing every API response in hand-written reducers with `isLoading` flags. With React Server Components, much server state never reaches a client store at all: it is fetched and rendered on the server, and the framework cache (Next.js `fetch` cache, `revalidateTag`) does the invalidation.

## Interview check

**Q: What is the difference between server state and client state?**
> Server state is owned remotely and the client only holds a possibly stale cache of it, needing fetching, caching, deduplication, invalidation and synchronisation. Client state is owned by the browser (UI flags, local drafts) and is synchronous and authoritative. Mixing them in one store leads to hand-written cache logic.

**Q: Explain staleTime vs gcTime in TanStack Query.**
> staleTime is how long data counts as fresh, so no refetch happens on mount or focus. gcTime (cacheTime before v5) is how long inactive data stays in memory before garbage collection. Data can be stale but still cached, which enables stale-while-revalidate.

**Q: How do you implement an optimistic update safely?**
> Cancel in-flight queries for the key, snapshot the current data, apply the optimistic change, send the mutation, restore the snapshot on error, and invalidate or refetch on settle to converge with the server. Make the server operation idempotent.

**Q: When would you choose a normalised cache?**
> When the same entities appear in many views and must stay consistent after mutations, typically with GraphQL where types and ids are reliable (Apollo, Relay). With REST and coarse invalidation, a document cache is simpler.

**Q: Is Redux still relevant?**
> Yes for complex, highly interactive client state and teams that value explicit actions, middleware and devtools, and RTK Query covers server caching inside Redux. It is no longer the default place for all server data; query caches and server components handle that better.
