---
title: State management at scale and micro-frontends
description: Classifying front-end state, server-state caches vs client stores, normalization, and micro-frontend composition, sharing and governance.
minutes: 17
objectives:
  - Classify state (server, client/UI, URL, form) and put each in the right tool
  - Normalize entities and explain selectors and memoization
  - Choose a micro-frontend composition approach and manage shared dependencies
---

## Kinds of state

| Kind | Examples | Tool |
|---|---|---|
| Server state (cached remote data) | feed, product, user | TanStack Query, RTK Query, SWR, Apollo, Next.js server fetch cache |
| Global client state | auth session view, theme, cart draft | Redux Toolkit, Zustand, Context (low-frequency only) |
| Local UI state | open/closed, input text | `useState`/`useReducer` |
| URL state | filters, tab, page | search params (shareable, back button) |
| Form state | values, validation | React Hook Form, server actions |

Most "Redux at scale" pain comes from storing server state in a client store and hand-writing caching, dedupe, invalidation and loading flags. Server-state libraries do that: stale-while-revalidate, request dedupe, cache keys, optimistic updates and retries.

## Normalization

Store entities by id once and reference them by id, so an update (a user renames) appears everywhere and lists stay cheap. Redux Toolkit's `createEntityAdapter` and Apollo's normalized cache do this.

```js run
// Normalize a nested API response and select with memoization.
const api = [
  { id: "p1", text: "hi", author: { id: "u1", name: "Ada" } },
  { id: "p2", text: "yo", author: { id: "u2", name: "Linus" } },
  { id: "p3", text: "ok", author: { id: "u1", name: "Ada" } },
];
const state = { posts: { byId: {}, ids: [] }, users: { byId: {} } };
for (const p of api) {
  state.users.byId[p.author.id] = p.author;
  state.posts.byId[p.id] = { id: p.id, text: p.text, authorId: p.author.id };
  state.posts.ids.push(p.id);
}
state.users.byId.u1 = { ...state.users.byId.u1, name: "Ada L." }; // one update
let computeCount = 0;
function memo(fn) { let lastArgs, last; return (...a) => { if (lastArgs && a.every((x, i) => x === lastArgs[i])) return last; lastArgs = a; computeCount++; return (last = fn(...a)); }; }
const selectFeed = memo((posts, users) => posts.ids.map(id => `${users.byId[posts.byId[id].authorId].name}: ${posts.byId[id].text}`));
console.log(selectFeed(state.posts, state.users));
selectFeed(state.posts, state.users);
console.log("selector computed", computeCount, "time(s)");
```

## Micro-frontends at architecture level

Independent teams own vertical slices (search, checkout, account) end to end, deploying their front-end independently.

| Composition | How | Pros | Cons |
|---|---|---|---|
| Build-time packages | npm packages composed in one app | simple, type-safe | not independent deploys |
| Server-side / edge composition | SSI/ESI, Next.js multi-zones, fragments | fast first paint, SEO | coordination of layout, caching |
| Run-time JS (Module Federation, import maps / single-spa) | host loads remotes at runtime | independent deploy | shared deps versioning, runtime failures |
| iframes | full isolation | security isolation | UX, a11y, performance |

```js
// webpack 5 Module Federation (host)
new ModuleFederationPlugin({
  name: "shell",
  remotes: { checkout: "checkout@https://cdn.example.com/checkout/remoteEntry.js" },
  shared: { react: { singleton: true, requiredVersion: "^18.3.0" }, "react-dom": { singleton: true, requiredVersion: "^18.3.0" } },
});
```

Design rules: split by business domain, not by technical layer; communicate through URLs, custom events or a tiny shared contract, not a shared global store; own the design system centrally and version it; budget performance per MFE (duplicated React copies are a common regression); handle a remote failing to load with an error boundary and fallback.

## Exercise: shared dependency resolution

Module Federation with `singleton: true` loads one copy; it picks the highest version offered and warns if a consumer's `requiredVersion` (caret range, same major) is not satisfied. Implement `resolve` for `react` and print the chosen version and the apps whose requirement is unsatisfied.

```js exercise id=sd-mf-shared
const offers = { shell: "18.3.1", search: "18.2.0", checkout: "17.0.2" };
const required = { shell: "^18.2.0", search: "^18.0.0", checkout: "^17.0.0" };
const parse = v => v.replace("^", "").split(".").map(Number);
function satisfies(version, range) {
  // TODO caret: same major, and version >= range
  return true;
}
function resolve() {
  // TODO pick highest offered version, list unsatisfied apps (sorted)
  return { chosen: "?", unsatisfied: [] };
}
console.log(resolve());
```

```text expect id=sd-mf-shared
{
  "chosen": "18.3.1",
  "unsatisfied": [
    "checkout"
  ]
}
```

```js solution id=sd-mf-shared
const offers = { shell: "18.3.1", search: "18.2.0", checkout: "17.0.2" };
const required = { shell: "^18.2.0", search: "^18.0.0", checkout: "^17.0.0" };
const parse = v => v.replace("^", "").split(".").map(Number);
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
function satisfies(version, range) {
  const v = parse(version), r = parse(range);
  return v[0] === r[0] && cmp(v, r) >= 0;
}
function resolve() {
  const chosen = Object.values(offers).sort((a, b) => cmp(parse(b), parse(a)))[0];
  const unsatisfied = Object.keys(required).filter(app => !satisfies(chosen, required[app])).sort();
  return { chosen, unsatisfied };
}
console.log(resolve());
```

## Interview check

**Q: Where does server data belong in a React app?**
> In a server-state cache (TanStack Query, RTK Query, Apollo, or RSC/server fetch caching), keyed by query, with stale-while-revalidate, dedupe and invalidation on mutation. Client stores are for client-owned state.

**Q: Why normalize client state?**
> Single source of truth per entity, cheap updates that propagate everywhere, and lists as id arrays that make memoized selectors and referential equality work.

**Q: When are micro-frontends worth it?**
> When several teams must ship independently on one product surface and the coordination cost of one front-end is the bottleneck. Not for a single team: you would pay runtime, consistency and performance costs for nothing.

**Q: How do micro-frontends communicate?**
> Through the URL, DOM custom events or a small typed pub/sub contract, and through the backend. Avoid a shared mutable global store, which recreates coupling.

**Q: What are common micro-frontend performance problems?**
> Duplicate framework copies, waterfalls loading remote entries, inconsistent caching of remotes, large shared design-system bundles. Fix with singleton shared deps, preloading remotes, per-MFE budgets and server composition for first paint.
