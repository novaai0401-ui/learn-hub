---
title: RTK Query, React Query, Zustand and Jotai
description: Server state versus client state, RTK Query's cache with tags and invalidation, and when to pick React Query, Zustand, Jotai or plain React.
minutes: 16
objectives:
  - Classify state into server, global client, URL and local UI state
  - Explain RTK Query's cache entries, subscriptions, tags and invalidation with a model
  - Choose between RTK Query, TanStack Query, Zustand, Jotai and Context for a given app
---

## Explain it like I'm 10

Data from a server is different from data the app owns. Server data can go out of date, needs loading and error states, and is often shared. Tools like RTK Query and React Query fetch it, cache it, and refetch it when needed. For app-owned state there are lighter tools like Zustand and Jotai, or plain React state.

Think of a library versus your own notebook. Library books (server data) belong elsewhere, might be updated, and you borrow copies. Your notebook (client data) is yours to scribble in.

Example: two components both call useGetPostsQuery(). RTK Query sends one request and shares the cached list. When the addPost mutation finishes, it invalidates the "Post LIST" tag, so the list is fetched again for anyone still showing it.

**Words to know**
- **Server state**: data owned by a server, cached on the client.
- **Client state**: data owned by the app, like a modal being open.
- **Cache**: stored results reused instead of refetching.
- **Tag invalidation**: marking cached data as stale by label so it refetches.
- **Zustand / Jotai**: small state libraries using stores and atoms.

## Classify state first

| Kind | Examples | Best home |
|---|---|---|
| Server state (remote, shared, can go stale) | users, orders, search results | RTK Query, TanStack Query, SWR, framework loaders / RSC |
| Global client state | auth session UI, theme, cart before checkout, wizard progress | Redux Toolkit, Zustand, Jotai, Context (low frequency) |
| URL state | filters, page, selected tab, search query | the router (`useSearchParams`) |
| Local UI state | open/closed, input text, hover | `useState` / `useReducer` |
| Form state | field values, touched, errors | React Hook Form, form actions |

Most "we need Redux" apps were really caching server data by hand. A server-state library handles caching, deduplication, background refetching, stale-while-revalidate, retries, pagination and optimistic updates.

## RTK Query

```ts
export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({ baseUrl: "/api", prepareHeaders: h => { h.set("authorization", `Bearer ${token()}`); return h; } }),
  tagTypes: ["Post"],
  endpoints: build => ({
    getPosts: build.query<Post[], void>({
      query: () => "posts",
      providesTags: (res = []) => [...res.map(p => ({ type: "Post" as const, id: p.id })), { type: "Post", id: "LIST" }],
    }),
    addPost: build.mutation<Post, Partial<Post>>({
      query: body => ({ url: "posts", method: "POST", body }),
      invalidatesTags: [{ type: "Post", id: "LIST" }],
    }),
    updatePost: build.mutation<Post, Pick<Post, "id"> & Partial<Post>>({
      query: ({ id, ...patch }) => ({ url: `posts/${id}`, method: "PATCH", body: patch }),
      async onQueryStarted({ id, ...patch }, { dispatch, queryFulfilled }) {           // optimistic update
        const undo = dispatch(api.util.updateQueryData("getPosts", undefined, draft => {
          const p = draft.find(p => p.id === id); if (p) Object.assign(p, patch);
        }));
        try { await queryFulfilled; } catch { undo.undo(); }                            // Immer patches
      },
      invalidatesTags: (_r, _e, { id }) => [{ type: "Post", id }],
    }),
  }),
});
export const { useGetPostsQuery, useAddPostMutation } = api;

const { data, isLoading, isFetching, error, refetch } = useGetPostsQuery(undefined, { pollingInterval: 30_000 });
```

Mechanics:
- Each `endpoint + serialised arg` is one **cache entry** in the Redux store. Components using the same entry **share** one request (dedupe).
- Hooks **subscribe**; when the last subscriber unmounts, the entry is removed after `keepUnusedDataFor` (default 60 s).
- `providesTags` labels entries; when a mutation is fulfilled (or rejected with a value, i.e. the server returned an error), its `invalidatesTags` is evaluated: matching entries **with subscribers are refetched**, matching entries **without subscribers are removed** from the cache immediately. With the default `invalidationBehavior: "delayed"` (RTK 2), invalidation waits until in-flight queries and mutations settle. Lesson 08/05 models all of this.
- `refetchOnFocus` / `refetchOnReconnect` need `setupListeners(store.dispatch)`.

## Cache model

```ts run
type Tag = string;
type Entry = { key: string; data?: string; tags: Tag[]; subscribers: number; fetches: number };
const cache = new Map<string, Entry>();
const server: Record<string, string[]> = { posts: ["p1", "p2"] };
const log: string[] = [];

function fetchEntry(e: Entry) {
  e.fetches++;
  e.data = JSON.stringify(e.key === "getPosts()" ? server.posts : server.posts.filter(id => e.key.includes(id)));
  e.tags = e.key === "getPosts()" ? ["Post:LIST", ...server.posts.map(id => `Post:${id}`)] : [`Post:${e.key.slice(8, 10)}`];
  log.push(`fetch ${e.key} -> ${e.data}`);
}
function useQuery(key: string) {
  let e = cache.get(key);
  if (!e) { e = { key, tags: [], subscribers: 0, fetches: 0 }; cache.set(key, e); fetchEntry(e); }
  e.subscribers++;
  return () => { e!.subscribers--; };
}
function mutate(desc: string, change: () => void, invalidates: Tag[]) {
  change();
  log.push(`mutation ${desc} invalidates ${invalidates.join(",")}`);
  for (const e of cache.values()) {
    if (!e.tags.some(t => invalidates.includes(t))) continue;
    if (e.subscribers > 0) fetchEntry(e); else { cache.delete(e.key); log.push(`drop unsubscribed ${e.key}`); }
  }
}

const unsubA = useQuery("getPosts()");
const unsubB = useQuery("getPosts()");                 // dedupe: same entry, no second fetch
const unsubDetail = useQuery("getPost(p1)");
unsubDetail();                                         // detail view closed
mutate("addPost(p3)", () => server.posts.push("p3"), ["Post:LIST"]);
mutate("updatePost(p1)", () => {}, ["Post:p1"]);
console.log(log.join("\n"));
console.log("getPosts fetches:", cache.get("getPosts()")!.fetches);
unsubA(); unsubB();
```

Simplification: real RTK Query also tracks `isFetching` vs `isLoading`, delays invalidation until running requests settle, and stores everything as Redux actions you can see in DevTools. The unsubscribed entry being dropped (not refetched) matches the real middleware, which dispatches `removeQueryResult` for it.

## Choosing a library

| | Redux Toolkit (+ RTK Query) | TanStack Query (React Query v5) | Zustand | Jotai |
|---|---|---|---|---|
| Model | single store, actions, reducers | server-state cache keyed by `queryKey` | small hook-based store, `set`/`get` | atoms (bottom-up), derived atoms |
| Strengths | predictable, DevTools/time-travel, middleware, large teams, RTK Query bundled (incl. infinite queries since 2.6) | best-in-class caching controls, infinite queries, mutations, devtools, framework-agnostic | tiny API, no provider, selector subscriptions, outside-React access | fine-grained updates, derived/async atoms, Suspense-friendly |
| Costs | more ceremony, bigger bundle | server state only | less structure for big teams | many atoms to reason about |
| Pick when | large apps with complex client state and strict conventions | most server-data-heavy apps not already on Redux | modest global client state | lots of interdependent fine-grained state (editors, canvases) |

```ts
// Zustand
const useCart = create<CartState>()(set => ({ items: [], add: item => set(s => ({ items: [...s.items, item] })) }));
const count = useCart(s => s.items.length);                // re-renders only when the count changes

// Jotai
const filterAtom = atom("all");
const visibleTodosAtom = atom(get => get(todosAtom).filter(t => get(filterAtom) === "all" || t.done));

// TanStack Query
const { data } = useQuery({ queryKey: ["posts", page], queryFn: ({ signal }) => getPosts(page, signal), staleTime: 30_000 });
const qc = useQueryClient();
const m = useMutation({ mutationFn: addPost, onSuccess: () => qc.invalidateQueries({ queryKey: ["posts"] }) });
```

Senior framing: "Use the server-state library for server data, the URL for shareable view state, local state by default, and a small global store only for genuinely global client state. Redux is justified when many features share complex client state and you value strict conventions and tooling."

## Exercise: tags to refetch

Write `toRefetch(entries, invalidates)` returning the keys of entries that have at least one invalidated tag **and** at least one subscriber.

```ts exercise id=tags-refetch
type Entry = { key: string; tags: string[]; subscribers: number };
function toRefetch(entries: Entry[], invalidates: string[]): string[] {
  // TODO
  return [];
}
const entries: Entry[] = [
  { key: "getPosts", tags: ["Post:LIST", "Post:1", "Post:2"], subscribers: 2 },
  { key: "getPost(1)", tags: ["Post:1"], subscribers: 1 },
  { key: "getPost(2)", tags: ["Post:2"], subscribers: 0 },
  { key: "getUser(9)", tags: ["User:9"], subscribers: 3 },
];
console.log(toRefetch(entries, ["Post:2"]).join(","), "|", toRefetch(entries, ["Post:1", "User:9"]).join(","));
```

```text expect id=tags-refetch
getPosts | getPosts,getPost(1),getUser(9)
```

```ts solution id=tags-refetch
type Entry = { key: string; tags: string[]; subscribers: number };
function toRefetch(entries: Entry[], invalidates: string[]): string[] {
  return entries.filter(e => e.subscribers > 0 && e.tags.some(t => invalidates.includes(t))).map(e => e.key);
}
const entries: Entry[] = [
  { key: "getPosts", tags: ["Post:LIST", "Post:1", "Post:2"], subscribers: 2 },
  { key: "getPost(1)", tags: ["Post:1"], subscribers: 1 },
  { key: "getPost(2)", tags: ["Post:2"], subscribers: 0 },
  { key: "getUser(9)", tags: ["User:9"], subscribers: 3 },
];
console.log(toRefetch(entries, ["Post:2"]).join(","), "|", toRefetch(entries, ["Post:1", "User:9"]).join(","));
```

## Interview check

**Q: Server state vs client state?**
> Server state is owned remotely, shared, asynchronous and can become stale; it needs caching, refetching and invalidation. Client state is owned by the browser session and is synchronous. Mixing them in one hand-rolled store creates most Redux boilerplate.

**Q: How does RTK Query invalidation work?**
> Queries declare `providesTags`; mutations declare `invalidatesTags`. When a mutation finishes (fulfilled, or rejected with a server error value), entries with matching tags are refetched if they have active subscribers and removed if they have none. Use the function form `invalidatesTags: (result, error, arg) => ...` to invalidate only on success.

**Q: RTK Query vs TanStack Query?**
> Similar capabilities. RTK Query fits apps already on Redux (data lives in the store, DevTools, endpoint definitions, codegen from OpenAPI). TanStack Query is store-agnostic, with finer per-query cache control (`staleTime`, `gcTime`, `select`, query-key prefix invalidation). Both now have infinite queries: RTK Query added `build.infiniteQuery` in RTK 2.6 (2025).

**Q: When would you choose Zustand over Redux Toolkit?**
> Small-to-medium global client state where you want minimal API, no provider, and selector-based subscriptions, without the conventions and tooling a large team might want from Redux.

**Q: How do you do optimistic updates in RTK Query?**
> In `onQueryStarted`, dispatch `api.util.updateQueryData` to patch the cache, await `queryFulfilled`, and call `.undo()` on the returned patch result if it fails.
