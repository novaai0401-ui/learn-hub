---
title: "RTK Query internals: cache lifetime, invalidation, polling, optimistic updates, code splitting"
description: The behaviour of RTK Query checked against the Redux Toolkit docs and source - subscriptions and keepUnusedDataFor, tag invalidation and invalidationBehavior, polling, onQueryStarted with updateQueryData, and injectEndpoints.
minutes: 16
objectives:
  - Explain when a cache entry is fetched, shared, refetched, removed and expired
  - Configure polling and optimistic or pessimistic updates correctly
  - Split an API across features with injectEndpoints and know what overrideExisting does
---

## Explain it like I'm 10

A closer look at how RTK Query manages its cache. Each request result is stored with a count of how many components are using it. When nobody uses it, it is kept for a while, then removed. Tags mark which results to refetch after a change. You can also poll on a timer, update the cache yourself for instant feedback, and add new endpoints from other files.

Think of a school lost-and-found box. An item stays while someone is still claiming it. Once nobody claims it, it is kept for 60 seconds, then thrown out. A "this item changed" note means fetch a fresh one.

Example: a component using getPosts unmounts. After keepUnusedDataFor (60 seconds by default), the posts are removed unless another component subscribes again.

**Words to know**
- **Subscription**: a component's registered use of a cache entry.
- **keepUnusedDataFor**: how long unused data stays cached.
- **providesTags / invalidatesTags**: labels a query provides and a mutation invalidates.
- **Polling**: refetching on a timer.
- **onQueryStarted / updateQueryData**: hooks to patch the cache optimistically.
- **injectEndpoints**: adding endpoints to an API from separate files.

Sources for every fact here: the Redux Toolkit docs pages "Cache Behavior", "Automated Re-fetching", "Manual Cache Updates", "Polling", "Code Splitting" and the `createApi` reference, plus the RTK Query middleware source (`invalidationByTags.ts`, `polling.ts`) where the docs are silent.

## Cache entry lifecycle

A cache entry is keyed by **endpoint name + serialised argument**. Each component using the hook adds a **subscription** (a reference count).

| Event | What RTK Query does |
|---|---|
| First subscriber | starts the request; `isLoading` and `isFetching` are true |
| More subscribers to the same key | share the entry and any in-flight request (dedupe) |
| Refetch (polling, invalidation, `refetch()`) | `isFetching` true, `isLoading` stays false because data exists |
| Arg change in the hook | subscribes to the new key, unsubscribes the old; `data` keeps the previous argument's result until the new one arrives, while `currentData` is `undefined` until it loads |
| Last subscriber leaves | starts a **`keepUnusedDataFor`** timer: default **60 seconds**, set on `createApi` or per endpoint (endpoint wins) |
| New subscriber before the timer fires | timer cancelled, cached data served (refetched only if `refetchOnMountOrArgChange` says so: default `false`, `true`, or a number of seconds since the last fulfilled request) |
| Timer fires | entry removed from the store |

`refetchOnFocus` and `refetchOnReconnect` only work after `setupListeners(store.dispatch)`.

## Invalidation

`providesTags` labels entries; a mutation's `invalidatesTags` names tags to invalidate. From the middleware source:
- Invalidation is triggered when the mutation is **fulfilled** or **rejected with a value** (a `baseQuery` error such as HTTP 500). The array form therefore invalidates even on server errors; use `invalidatesTags: (result, error) => result ? [...] : []` to invalidate only on success.
- An invalidated entry **with subscribers is refetched**; one **without subscribers is removed** immediately.
- `invalidationBehavior` (RTK 2) defaults to `"delayed"`: invalidation waits until all running queries and mutations settle, which batches concurrent mutations and avoids refetching a query that is already running with stale input. `"immediately"` invalidates as soon as the mutation finishes.
- The `"LIST"` id convention: a list query provides `{ type: "Post", id: "LIST" }` plus one tag per item; `addPost` invalidates only `LIST`, `updatePost` invalidates its own id, which also hits the list because the list provides every item id.

## Manual cache updates

```ts
updatePost: build.mutation<Post, Pick<Post, "id"> & Partial<Post>>({
  query: ({ id, ...patch }) => ({ url: `posts/${id}`, method: "PATCH", body: patch }),
  async onQueryStarted({ id, ...patch }, { dispatch, queryFulfilled }) {
    // optimistic: patch now, undo on failure
    const result = dispatch(api.util.updateQueryData("getPost", id, draft => { Object.assign(draft, patch); }));
    try { await queryFulfilled; }
    catch { result.undo(); /* or: dispatch(api.util.invalidateTags([{ type: "Post", id }])) */ }
  },
}),
createPost: build.mutation<Post, NewPost>({
  query: body => ({ url: "posts", method: "POST", body }),
  async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
    // pessimistic: wait for the server, then write its response
    const { data } = await queryFulfilled;
    dispatch(api.util.upsertQueryData("getPost", data.id, data));
  },
}),
```

- `updateQueryData(endpoint, arg, recipe)` runs an Immer recipe on an **existing** entry and returns `{ patches, inversePatches, undo }`. If no entry matches `endpoint + arg`, the recipe is not called and nothing is recorded.
- `upsertQueryData` creates or **replaces** an entry (no access to the previous value).
- For rapid overlapping mutations the docs recommend invalidating on error instead of `undo()`, because undoing one patch can clobber a later optimistic patch.

## Polling

```ts
useGetPricesQuery(symbol, { pollingInterval: 5_000, skipPollingIfUnfocused: true });
// without hooks: dispatch(endpoint.initiate(arg, { subscriptionOptions: { pollingInterval: 5000 } }))
// change later: queryRef.updateSubscriptionOptions({ pollingInterval: 0 })   // 0 stops polling
```

Polling is a **subscription option**, so several components can subscribe to one entry with different intervals. The polling middleware polls the entry at the **lowest non-zero interval** among its current subscribers, and `skipPollingIfUnfocused` applies if **any** polling subscriber sets it (it also needs `setupListeners`). When the fastest subscriber unmounts, the interval falls back to the next lowest.

## Code splitting with injectEndpoints

```ts
// app/api.ts: one empty slice, one middleware, one reducer
export const api = createApi({ baseQuery: fetchBaseQuery({ baseUrl: "/api" }), tagTypes: ["Post"], endpoints: () => ({}) });

// features/posts/api.ts: loaded with the posts route chunk
export const postsApi = api.injectEndpoints({
  endpoints: build => ({ getPosts: build.query<Post[], void>({ query: () => "posts" }) }),
  overrideExisting: false,
});
export const { useGetPostsQuery } = postsApi;
```

`injectEndpoints` mutates the original api object and returns **the same object** with types for the new endpoints, so the store needs no change when a chunk loads. `overrideExisting` decides what happens to a duplicate endpoint name: `false` (default) keeps the original and logs a development warning, `true` replaces it, `"throw"` throws. `enhanceEndpoints` adds tags, `providesTags`/`invalidatesTags` or `keepUnusedDataFor` to existing (often OpenAPI-generated) endpoints. Keep **one** `createApi` per base URL: separate api slices do not share tags, so a mutation in one cannot invalidate queries in another.

## Model

```ts run
// Model of an RTK Query api slice: cache entries, subscriptions, keepUnusedDataFor, invalidation,
// updateQueryData patches and injectEndpoints. Time is virtual (seconds).
type Def = { query: (arg: string) => string[]; provides: (arg: string, data: string[]) => string[]; keepUnusedDataFor?: number };
type Entry = { key: string; data: string[]; tags: string[]; subs: number; fetches: number; removeAt?: number };
let now = 0;
const log: string[] = [];
const server = { posts: ["p1", "p2"] };

function createApi(opts: { keepUnusedDataFor?: number; endpoints: Record<string, Def> }) {
  const endpoints: Record<string, Def> = { ...opts.endpoints };
  const cache = new Map<string, Entry>();
  const keepFor = (ep: string) => endpoints[ep].keepUnusedDataFor ?? opts.keepUnusedDataFor ?? 60;   // endpoint overrides api
  const fetchEntry = (ep: string, arg: string, e: Entry) => {
    e.fetches++; e.data = endpoints[ep].query(arg); e.tags = endpoints[ep].provides(arg, e.data);
    log.push(`t=${now} fetch ${e.key} -> ${JSON.stringify(e.data)}`);
  };
  const api = {
    cache,
    subscribe(ep: string, arg = "") {                   // what a useXQuery hook does on mount
      const key = `${ep}(${arg})`;
      let e = cache.get(key);
      if (!e) { e = { key, data: [], tags: [], subs: 0, fetches: 0 }; cache.set(key, e); fetchEntry(ep, arg, e); }
      else log.push(`t=${now} cache hit ${key}${e.removeAt !== undefined ? " (removal timer cancelled)" : ""}`);
      e.subs++; e.removeAt = undefined;
      return () => { e!.subs--; if (e!.subs === 0) e!.removeAt = now + keepFor(ep); };   // unmount
    },
    tick(to: number) {
      now = to;
      for (const e of [...cache.values()]) if (e.removeAt !== undefined && e.removeAt <= now) { cache.delete(e.key); log.push(`t=${now} expired ${e.key}`); }
    },
    invalidate(tags: string[]) {
      for (const e of [...cache.values()]) {
        if (!e.tags.some(t => tags.includes(t))) continue;
        const [, ep, arg] = e.key.match(/^(\w+)\((.*)\)$/)!;
        if (e.subs > 0) fetchEntry(ep, arg, e); else { cache.delete(e.key); log.push(`t=${now} removed unsubscribed ${e.key}`); }
      }
    },
    updateQueryData(key: string, recipe: (draft: string[]) => void) {
      const e = cache.get(key);
      if (!e) return { undo() {} };                     // no entry: recipe not called, nothing to undo
      const before = e.data;
      const draft = [...before]; recipe(draft); e.data = draft;
      return { undo() { e.data = before; } };           // real RTK applies Immer inversePatches
    },
    injectEndpoints(more: Record<string, Def>, overrideExisting: boolean | "throw" = false) {
      for (const [name, def] of Object.entries(more)) {
        if (name in endpoints) {
          if (overrideExisting === "throw") throw new Error(`endpoint ${name} already exists`);
          if (!overrideExisting) { log.push(`warn: ${name} already defined, injection ignored`); continue; }
        }
        endpoints[name] = def;
      }
      return api;                                       // same object, now with more endpoints
    },
  };
  return api;
}

const api = createApi({ keepUnusedDataFor: 60, endpoints: {
  getPosts: { query: () => [...server.posts], provides: (_a, d) => ["Post:LIST", ...d.map(id => `Post:${id}`)] },
}});
api.injectEndpoints({ getPost: { query: id => server.posts.filter(p => p === id), provides: id => [`Post:${id}`], keepUnusedDataFor: 5 } });
api.injectEndpoints({ getPosts: { query: () => [], provides: () => [] } });          // duplicate name, default: ignored

const unsubList = api.subscribe("getPosts");
const unsubDetail = api.subscribe("getPost", "p1");
unsubDetail();                                   // detail closed at t=0: removal scheduled at t=5
api.tick(3); api.subscribe("getPost", "p1")();   // reopened within 5 s: served from cache, then closed again (t=3 -> 8)
api.tick(10);                                    // detail expired
server.posts.push("p3");
api.invalidate(["Post:LIST"]);                   // addPost: list refetches
const patch = api.updateQueryData("getPosts()", d => { d.splice(d.indexOf("p2"), 1); });   // optimistic delete
log.push(`t=${now} optimistic list ${JSON.stringify(api.cache.get("getPosts()")!.data)}`);
patch.undo();                                    // server said 500
log.push(`t=${now} rolled back ${JSON.stringify(api.cache.get("getPosts()")!.data)}`);
unsubList();
api.tick(69); api.tick(70);
console.log(log.join("\n"));
```

Reading the output: the duplicate `getPosts` injection was ignored with a warning; the detail entry survived being closed and reopened within its 5-second `keepUnusedDataFor` (endpoint override of the api's 60) and expired 5 seconds after the second close; invalidating `Post:LIST` refetched the subscribed list; the optimistic patch was undone; the list expired 60 seconds after its last subscriber left. Simplifications: one virtual clock in seconds, plain array copies instead of Immer patches, synchronous "requests", and no `invalidationBehavior` delay.

## Exercise: effective polling interval

Implement `effectivePolling(subs)` returning `{ interval, skipIfUnfocused }` for one cache entry: the lowest non-zero `pollingInterval` (0 if none) and whether any **polling** subscriber set `skipPollingIfUnfocused`.

```ts exercise id=rtkq-polling
type Sub = { pollingInterval?: number; skipPollingIfUnfocused?: boolean };
function effectivePolling(subs: Sub[]): { interval: number; skipIfUnfocused: boolean } {
  // TODO
  return { interval: subs[0]?.pollingInterval ?? 0, skipIfUnfocused: false };
}
console.log(JSON.stringify(effectivePolling([{ pollingInterval: 30000 }, { pollingInterval: 5000, skipPollingIfUnfocused: true }, {}])));
console.log(JSON.stringify(effectivePolling([{ skipPollingIfUnfocused: true }, { pollingInterval: 0 }])));
console.log(JSON.stringify(effectivePolling([{ pollingInterval: 10000 }, { skipPollingIfUnfocused: true }])));
```

```text expect id=rtkq-polling
{"interval":5000,"skipIfUnfocused":true}
{"interval":0,"skipIfUnfocused":false}
{"interval":10000,"skipIfUnfocused":false}
```

```ts solution id=rtkq-polling
type Sub = { pollingInterval?: number; skipPollingIfUnfocused?: boolean };
function effectivePolling(subs: Sub[]): { interval: number; skipIfUnfocused: boolean } {
  let interval = Infinity;
  let skipIfUnfocused = false;
  for (const s of subs) {
    if (!s.pollingInterval) continue;                       // non-polling subscribers are ignored entirely
    interval = Math.min(interval, s.pollingInterval);
    skipIfUnfocused = skipIfUnfocused || !!s.skipPollingIfUnfocused;
  }
  return { interval: interval === Infinity ? 0 : interval, skipIfUnfocused };
}
console.log(JSON.stringify(effectivePolling([{ pollingInterval: 30000 }, { pollingInterval: 5000, skipPollingIfUnfocused: true }, {}])));
console.log(JSON.stringify(effectivePolling([{ skipPollingIfUnfocused: true }, { pollingInterval: 0 }])));
console.log(JSON.stringify(effectivePolling([{ pollingInterval: 10000 }, { skipPollingIfUnfocused: true }])));
```

## Exercise: when is the entry removed?

Given subscribe (`+`) and unsubscribe (`-`) events with times in seconds, return the time the entry is removed by `keepUnusedDataFor`, or `"kept"` if it still has a subscriber or its timer has not fired by the end.

```ts exercise id=rtkq-keep-unused
type Ev = { t: number; op: "+" | "-" };
function removalTime(events: Ev[], keepFor: number, end = 1000): number | "kept" {
  // TODO: count subscribers; start a timer when the count hits 0, cancel it on a new subscriber
  return "kept";
}
console.log(removalTime([{ t: 0, op: "+" }, { t: 10, op: "-" }, { t: 40, op: "+" }, { t: 45, op: "-" }], 60));
console.log(removalTime([{ t: 0, op: "+" }, { t: 0, op: "+" }, { t: 1, op: "-" }, { t: 3, op: "-" }], 5));
console.log(removalTime([{ t: 0, op: "+" }, { t: 2, op: "-" }, { t: 9, op: "+" }], 5));
console.log(removalTime([{ t: 0, op: "+" }], 60));
```

```text expect id=rtkq-keep-unused
105
8
7
kept
```

```ts solution id=rtkq-keep-unused
type Ev = { t: number; op: "+" | "-" };
function removalTime(events: Ev[], keepFor: number, end = 1000): number | "kept" {
  let subs = 0;
  let removeAt: number | undefined;
  for (const e of events) {
    if (removeAt !== undefined && removeAt <= e.t) return removeAt;   // timer fired before this event
    if (e.op === "+") { subs++; removeAt = undefined; }
    else if (--subs === 0) removeAt = e.t + keepFor;
  }
  return removeAt !== undefined && removeAt <= end ? removeAt : "kept";
}
console.log(removalTime([{ t: 0, op: "+" }, { t: 10, op: "-" }, { t: 40, op: "+" }, { t: 45, op: "-" }], 60));
console.log(removalTime([{ t: 0, op: "+" }, { t: 0, op: "+" }, { t: 1, op: "-" }, { t: 3, op: "-" }], 5));
console.log(removalTime([{ t: 0, op: "+" }, { t: 2, op: "-" }, { t: 9, op: "+" }], 5));
console.log(removalTime([{ t: 0, op: "+" }], 60));
```

In the third case the entry expired at 7 s, so the subscriber at 9 s starts a fresh request.

## Exercise: optimistic update with rollback

Complete `like(ok)`, modelled on `onQueryStarted`: patch the cached count optimistically, await `queryFulfilled`, and undo the patch if it rejects. The mutation's request is simulated by a promise the cell awaits.

```ts exercise id=rtkq-optimistic
const cache = { getPost: { likes: 10 } };
const seen: string[] = [];
function updateQueryData(recipe: (d: { likes: number }) => void) {
  const before = { ...cache.getPost };
  recipe(cache.getPost);
  return { undo: () => { cache.getPost = before; } };
}
async function like(ok: boolean) {
  const queryFulfilled = Promise.resolve().then(() => { if (!ok) throw new Error("500"); });
  // TODO: optimistic patch (+1), record the value while pending, await, undo on failure
  seen.push(`pending: ${cache.getPost.likes}`);
  try { await queryFulfilled; } catch { /* TODO */ }
  seen.push(`${ok ? "after ok" : "after failure"}: ${cache.getPost.likes}`);
}
await like(true);
await like(false);
console.log(seen.join(" | "));
```

```text expect id=rtkq-optimistic
pending: 11 | after ok: 11 | pending: 12 | after failure: 11
```

```ts solution id=rtkq-optimistic
const cache = { getPost: { likes: 10 } };
const seen: string[] = [];
function updateQueryData(recipe: (d: { likes: number }) => void) {
  const before = { ...cache.getPost };
  recipe(cache.getPost);
  return { undo: () => { cache.getPost = before; } };
}
async function like(ok: boolean) {
  const queryFulfilled = Promise.resolve().then(() => { if (!ok) throw new Error("500"); });
  const patch = updateQueryData(d => { d.likes += 1; });
  seen.push(`pending: ${cache.getPost.likes}`);
  try { await queryFulfilled; } catch { patch.undo(); }
  seen.push(`${ok ? "after ok" : "after failure"}: ${cache.getPost.likes}`);
}
await like(true);
await like(false);
console.log(seen.join(" | "));
```

## Interview check

**Q: What does `keepUnusedDataFor` control, and what is the default?**
> How long an entry stays cached after its last subscriber unsubscribes: 60 seconds by default, configurable on `createApi` or per endpoint. A new subscriber within that window gets the cached data and cancels the removal.

**Q: What happens to invalidated queries that nobody is using?**
> They are removed from the cache rather than refetched; only entries with active subscriptions refetch. With the default `invalidationBehavior: "delayed"`, invalidation waits until running requests settle.

**Q: `isLoading` vs `isFetching`?**
> `isLoading` is true only for the first request of an entry with no data yet; `isFetching` is true for any in-flight request, including refetches, polling and invalidation. Show a skeleton on `isLoading` and a subtle spinner on `isFetching`.

**Q: How do you do an optimistic update in RTK Query, and when would you not use `undo()`?**
> In `onQueryStarted`, dispatch `api.util.updateQueryData` to patch the cached data, await `queryFulfilled`, and call `undo()` on the returned patch result if it rejects. With overlapping rapid mutations, invalidate the tags on error instead, because undoing one patch can overwrite another.

**Q: How do you code-split an RTK Query API, and what does `overrideExisting` do?**
> Create one api slice with empty endpoints and call `injectEndpoints` from each feature chunk; it returns the same api object with the new endpoints, so the store setup is unchanged. On a duplicate endpoint name, `overrideExisting: false` (default) keeps the original with a dev warning, `true` replaces it, and `"throw"` throws.
