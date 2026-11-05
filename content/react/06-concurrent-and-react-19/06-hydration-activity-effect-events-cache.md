---
title: Hydration, Activity, useEffectEvent and cache
description: How hydrateRoot attaches to server HTML and what happens on a mismatch in React 18 and 19, plus the 19.x APIs interviewers now ask about - Activity, useEffectEvent and cache.
minutes: 16
objectives:
  - Explain hydration, selective hydration and the recovery path for mismatches in React 18 and 19
  - Use the hydrateRoot error callbacks and suppressHydrationWarning correctly
  - Describe what Activity hides and keeps, the stability of useEffectEvent, and the scope of cache()
---

## Explain it like I'm 10

Hydration is when React in the browser takes HTML that the server already made and attaches behaviour to it, without redrawing it. If the browser's render does not match the server's HTML, that is a mismatch. The lesson also covers three newer tools: Activity hides parts of the screen while keeping their state, useEffectEvent lets an effect read the latest values without re-running, and cache shares results within one server request.

Think of a printed colouring page (server HTML). Hydration is adding stickers that make the buttons actually work, without reprinting the page. If the picture you expected differs from the printed one, something is off.

Example: the server prints a time "10:00" and the browser renders "10:01". React reports a hydration mismatch.

**Words to know**
- **Hydration**: attaching React to server-rendered HTML.
- **hydrateRoot**: the API that starts hydration.
- **Hydration mismatch**: client render differs from server HTML.
- **Activity**: a component to hide content while preserving its state.
- **useEffectEvent**: a function called from effects that always sees fresh values without being a dependency.
- **cache**: memoises a function per server request in Server Components.

## Hydration

Server rendering sends HTML. **Hydration** makes it interactive: the client renders the same tree, and instead of creating DOM nodes React **adopts** the existing ones, attaching event listeners and fibers.

```tsx
// client entry for a server-rendered app (frameworks write this for you)
import { hydrateRoot } from "react-dom/client";
hydrateRoot(document.getElementById("root")!, <App />, {
  onRecoverableError(error, info) { report("hydration-recovered", error, info.componentStack); },
  onCaughtError(error, info) { report("boundary", error, info.componentStack); },     // React 19
  onUncaughtError(error, info) { report("fatal", error, info.componentStack); },      // React 19
  identifierPrefix: "app1-",                                                          // must match the server
});
```

`hydrateRoot` replaced `ReactDOM.hydrate` in React 18 (and `hydrate` was removed in 19). `createRoot` on server HTML throws the markup away and re-renders; `hydrateRoot` reuses it.

**Selective hydration (18+)**: with streaming SSR, each `<Suspense>` boundary hydrates independently. React hydrates boundaries as their code and data arrive, and if the user clicks inside a boundary that is not hydrated yet, React **prioritises that boundary**, then replays the event.

### When the client render does not match

| | React 18 | React 19 |
|---|---|---|
| Detection | first client render differs from the server HTML (text, element type, missing node) | same |
| Recovery | throws away the server HTML **up to the nearest `<Suspense>` boundary** (or the whole root) and client-renders that part | same recovery |
| Reporting | several console errors ("Text content does not match", "Hydration failed because the initial UI does not match…"), reported to `onRecoverableError` | **one** error with a diff of the mismatched content; caught/uncaught/recoverable callbacks on the root |
| Third-party scripts and extensions | unexpected nodes in `<head>`/`<body>` caused mismatches | unexpected tags inserted in `<head>` and `<body>` are skipped |

Costs of a mismatch: the client re-renders that subtree from scratch (slower, and visible flicker), and attribute differences are **not patched** in production, so the DOM can stay wrong. Treat every hydration warning as a bug.

Fixes, again: make the first client render identical to the server (move `Date.now()`, `Math.random()`, `window`, `localStorage` reads into an effect or `useSyncExternalStore` with `getServerSnapshot`), use `useId`, fix invalid nesting (`<div>` inside `<p>`), and reserve `suppressHydrationWarning` for one element whose own text or attribute legitimately differs (a timestamp). It works **one level deep** only and does not fix the DOM.

```ts run
// Model: compare server HTML with the first client render; on mismatch, client-render
// from the nearest Suspense boundary above the mismatching node.
type N = { name: string; suspense?: boolean; server: string; client: string; children?: N[] };
const log: string[] = [];
function hydrate(n: N, boundary: string): string | null {   // returns the boundary to re-render, if any
  if (n.server !== n.client) { log.push(`mismatch at ${n.name}: "${n.server}" vs "${n.client}"`); return boundary; }
  for (const c of n.children ?? []) {
    const hit = hydrate(c, c.suspense ? c.name : boundary);
    if (hit) return hit;
  }
  return null;
}
const app: N = { name: "App", server: "", client: "", children: [
  { name: "Header", server: "Shop", client: "Shop" },
  { name: "PriceSuspense", suspense: true, server: "", client: "", children: [
    { name: "Price", server: "£10.00", client: "$10.00" },        // locale differs on the server
  ]},
  { name: "Footer", server: "2026", client: "2026" },
]};
const redo = hydrate(app, "root");
log.push(redo ? `client-render subtree under <${redo}>, keep the rest hydrated` : "hydrated cleanly");
console.log(log.join("\n"));
```

Without the `PriceSuspense` boundary the whole root would be client-rendered. Suspense boundaries are therefore also **hydration error containment**.

## Exercise: where does recovery start?

Write `recoveryRoot(path)`: given the path from the root to the mismatching node (each entry says whether it is a Suspense boundary), return the name of the nearest Suspense boundary at or above the node, or `"root"`.

```ts exercise id=hydration-boundary
type Step = { name: string; suspense?: boolean };
function recoveryRoot(path: Step[]): string {
  // TODO: walk from the mismatching node (last) back up to the root (first)
  return "root";
}
console.log(recoveryRoot([{ name: "App" }, { name: "Page", suspense: true }, { name: "Sidebar" }, { name: "Clock" }]));
console.log(recoveryRoot([{ name: "App" }, { name: "Layout", suspense: true }, { name: "Feed", suspense: true }, { name: "Post" }]));
console.log(recoveryRoot([{ name: "App" }, { name: "Nav" }]));
```

```text expect id=hydration-boundary
Page
Feed
root
```

```ts solution id=hydration-boundary
type Step = { name: string; suspense?: boolean };
function recoveryRoot(path: Step[]): string {
  for (let i = path.length - 1; i >= 0; i--) if (path[i].suspense) return path[i].name;
  return "root";
}
console.log(recoveryRoot([{ name: "App" }, { name: "Page", suspense: true }, { name: "Sidebar" }, { name: "Clock" }]));
console.log(recoveryRoot([{ name: "App" }, { name: "Layout", suspense: true }, { name: "Feed", suspense: true }, { name: "Post" }]));
console.log(recoveryRoot([{ name: "App" }, { name: "Nav" }]));
```

## `<Activity>` (React 19.2)

```tsx
import { Activity } from "react";
<Activity mode={tab === "inbox" ? "visible" : "hidden"}><Inbox /></Activity>
```

| | Conditional render `{show && <Inbox/>}` | CSS `hidden` | `<Activity mode="hidden">` |
|---|---|---|---|
| State and DOM kept | no (unmounted) | yes | yes |
| Effects | cleaned up | keep running (timers, subscriptions) | **cleaned up**, re-created on show |
| Re-renders while hidden | none | normal priority | deferred to idle (offscreen) priority |
| Hidden DOM | removed | `hidden` | `display: none` |

Use it for tabs, back-navigation caches and pre-rendering the likely next screen: hidden content can render and load data in the background at low priority, so revealing it is instant. Because effects are destroyed and re-created when the mode flips, effects must be symmetric, which is exactly what StrictMode's double mount tests.

```ts run
// Model: toggling Activity runs effect cleanups/setups but keeps state.
const log: string[] = [];
const inbox = { state: { draft: "" }, effectActive: false };
function setMode(mode: "visible" | "hidden") {
  if (mode === "hidden" && inbox.effectActive) { log.push("cleanup: unsubscribe inbox socket"); inbox.effectActive = false; }
  if (mode === "visible" && !inbox.effectActive) { log.push("effect: subscribe inbox socket"); inbox.effectActive = true; }
  log.push(`mode=${mode} draft=${JSON.stringify(inbox.state.draft)}`);
}
setMode("visible");
inbox.state.draft = "Hi Ada";
setMode("hidden");
setMode("visible");
console.log(log.join("\n"));
```

## Exercise: Activity or conditional?

For each screen, answer what survives after hiding and showing it again under `<Activity>`: return the three booleans `[stateKept, intervalKeptRunningWhileHidden, domKept]`.

```ts exercise id=activity-semantics
function afterHideShow(): [boolean, boolean, boolean] {
  // TODO: under <Activity mode="hidden"> then "visible"
  return [false, true, false];
}
const [state, interval, dom] = afterHideShow();
console.log(`state kept: ${state} | interval ran while hidden: ${interval} | DOM kept: ${dom}`);
```

```text expect id=activity-semantics
state kept: true | interval ran while hidden: false | DOM kept: true
```

```ts solution id=activity-semantics
function afterHideShow(): [boolean, boolean, boolean] {
  return [true, false, true];   // state and DOM preserved; effects (the interval) cleaned up while hidden
}
const [state, interval, dom] = afterHideShow();
console.log(`state kept: ${state} | interval ran while hidden: ${interval} | DOM kept: ${dom}`);
```

## useEffectEvent: status and rules

`useEffectEvent` is **stable since React 19.2** (October 2025). It was experimental from 2022 until then, so older answers that call it "experimental" are out of date. It returns a function that always reads the latest props and state but is **not reactive**: it is not a dependency and does not cause the effect to re-run.

```tsx
function ChatRoom({ roomId, theme }: Props) {
  const onConnected = useEffectEvent(() => showToast(`Connected to ${roomId}`, theme));   // latest theme
  useEffect(() => {
    const c = connect(roomId);
    c.on("connected", onConnected);
    return () => c.disconnect();
  }, [roomId]);            // theme changes do not reconnect
}
```

Rules: call it only from inside effects (or other effect events), never during render; do not pass it to other components or hooks; do not list it in dependency arrays (current `eslint-plugin-react-hooks` understands it). It is a replacement for the "latest ref" pattern, not a way to silence `exhaustive-deps` for values that should re-run the effect.

## cache() (Server Components)

`cache(fn)` from `react` memoises a function **for the duration of one server request** in React Server Components. Several components that call `getUser(id)` in the same render share one call; the next request starts empty.

```tsx
import { cache } from "react";
export const getUser = cache(async (id: string) => db.user.findUnique({ where: { id } }));   // module scope
// Layout and Page both call getUser(params.id): one database query per request
```

Facts to state precisely:
- Server Components only. In Client Components use a data library or `useMemo`.
- Call `cache` at **module level**; calling it inside a component creates a new cache each render.
- Arguments are compared like a cache key: primitives by value, objects **by identity**, so `getUser({ id })` with a new object misses.
- Cache access only exists while React is rendering; calling the memoised function outside a component runs `fn` without reading or writing the cache.
- `cacheSignal()` (19.2) gives an `AbortSignal` that fires when the request's cache lifetime ends, to cancel unfinished work.
- `cache` dedupes **within** a request; it is not a cross-request data cache. Next.js's `fetch` cache and `"use cache"` are separate layers, covered in the Next.js track's [caching layers](/learn/nextjs/05-caching/01-the-caching-layers) and [`use cache`](/learn/nextjs/05-caching/02-use-cache-and-cachelife) lessons.

## Exercise: a per-request cache

Implement `cache(fn)` so calls with the same argument during one request share one computation, objects are keyed by identity, and `startRequest()` clears everything.

```ts exercise id=request-cache
let calls = 0;
let requestStore = new Map<unknown, unknown>();
const startRequest = () => { requestStore = new Map(); };
function cache<A, R>(fn: (a: A) => R): (a: A) => R {
  // TODO: look up `a` in the current request's store (a Map keys objects by identity)
  return fn;
}
const getUser = cache((id: unknown) => { calls++; return { id }; });

startRequest();
getUser("u1"); getUser("u1");                 // same primitive: one call
const filter = { id: "u2" };
getUser(filter); getUser(filter);             // same object: one call
getUser({ id: "u2" });                        // new object: miss
startRequest();
getUser("u1");                                // new request: miss
console.log("calls:", calls);
```

```text expect id=request-cache
calls: 4
```

```ts solution id=request-cache
let calls = 0;
let requestStore = new Map<unknown, unknown>();
const startRequest = () => { requestStore = new Map(); };
function cache<A, R>(fn: (a: A) => R): (a: A) => R {
  const id = Symbol("cache");                 // each cache() call gets its own slot in the request store
  return (a: A) => {
    let entries = requestStore.get(id) as Map<A, R> | undefined;
    if (!entries) { entries = new Map(); requestStore.set(id, entries); }
    if (!entries.has(a)) entries.set(a, fn(a));
    return entries.get(a)!;
  };
}
const getUser = cache((id: unknown) => { calls++; return { id }; });

startRequest();
getUser("u1"); getUser("u1");
const filter = { id: "u2" };
getUser(filter); getUser(filter);
getUser({ id: "u2" });
startRequest();
getUser("u1");
console.log("calls:", calls);
```

## Interview check

**Q: What does `hydrateRoot` do differently from `createRoot`?**
> It expects the container to already hold server-rendered HTML for the same tree and adopts those DOM nodes, attaching listeners and fibers, instead of creating new nodes. `createRoot` would discard the HTML and render from scratch.

**Q: What happens on a hydration mismatch in React 18 and 19?**
> React discards the server HTML up to the nearest Suspense boundary (or the root) and client-renders it, reporting through `onRecoverableError`. React 19 reports one error with a diff and ignores unexpected tags injected into head and body; attribute mismatches are never patched, so they must be fixed.

**Q: How does `<Activity mode="hidden">` differ from unmounting?**
> State and DOM are preserved (DOM hidden with display: none), effects are cleaned up and re-created on show, and hidden content renders at low priority so it can be pre-rendered. Unmounting loses state and DOM.

**Q: Is `useEffectEvent` production-ready?**
> Yes, it is stable since React 19.2. Use it for non-reactive logic inside effects; never call it during render, pass it around or list it as a dependency.

**Q: What is React's `cache()` and what is it not?**
> A per-request memoiser for Server Components that dedupes calls with the same arguments (objects by identity) during one render. It is not a cross-request cache and does nothing in Client Components.
