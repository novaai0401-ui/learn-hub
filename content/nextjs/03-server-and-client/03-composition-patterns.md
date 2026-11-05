---
title: Composition patterns
description: Server children in client wrappers, context providers, third-party components and data passing without waterfalls.
minutes: 14
objectives:
  - Pass Server Components into Client Components as children or slots
  - Place context providers without turning the app into a client tree
  - Wrap third-party client-only libraries correctly
---

## Explain it like I'm 10

Patterns for mixing server and client components well. If a client file imports a server component, that component turns into client code (and breaks if it is async or server-only). Instead, a server component can pass another server component into a client one as children. Context providers must be client components. And where you fetch data affects speed: fetches that wait for each other in turn create a slow "waterfall".

Think of a gift box. A client component can be the decorated box with a lid that opens. It cannot make the gift itself, but someone on the server can put a gift inside before shipping.

Example: <Modal><ServerCart /></Modal> in a server page lets the client Modal open and close while ServerCart still renders on the server. And fetches of 100, 300 and 200 ms awaited one after another take 600 ms; started together with Promise.all, they take 300 ms.

**Words to know**
- **Composition**: building UI by putting components inside others.
- **children slot**: passing server-rendered content into a client component.
- **Provider**: a client component supplying context below it.
- **Third-party component**: a library component that may need a "use client" wrapper.
- **Waterfall**: requests that each wait for the previous one.

## Rule: a client module cannot import a Server Component

If `Modal.tsx` is `"use client"` and imports `ServerCart`, then `ServerCart` becomes a client component
(and fails if it is `async` or uses `server-only`). Instead, **pass it as a prop**:

```tsx
// Modal.tsx
"use client";
export function Modal({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return open ? <dialog open>{children}</dialog> : <button onClick={() => setOpen(true)}>Open</button>;
}

// page.tsx (server)
<Modal><ServerCart /></Modal>   // ServerCart renders on the server; Modal receives the rendered output
```

The server renders `ServerCart` first and passes the resulting element through the payload. The client
component owns the "hole" but not its content.

## Providers

React context is client-only. Make a small `providers.tsx` with `"use client"` and render it in the root
layout around `{children}`. Children remain Server Components because they are passed in, not imported.
Render providers as deep as possible (e.g. only around the dashboard) so Next can optimise static parts.

```tsx
// app/providers.tsx
"use client";
export function Providers({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={qc}><ThemeProvider>{children}</ThemeProvider></QueryClientProvider>;
}
```

Redux in the App Router: create the store **per request** inside a client `StoreProvider`
(`useRef(makeStore())`), never a module-level singleton on the server (it would be shared across users).

## Third-party components

A library component using `useState` but missing `"use client"` breaks when rendered from a Server
Component. Re-export it from a client file:

```tsx
// components/carousel.tsx
"use client";
export { Carousel } from "acme-carousel";
```

## Data: fetch high, pass down, or fetch where used

- Fetch in the Server Component that needs the data. Identical `fetch` calls (and functions wrapped in React `cache()`) are **deduplicated within one render**, so you do not need prop drilling to avoid double fetching.
- Avoid **waterfalls**: start independent requests in parallel (`Promise.all`) or in sibling components under separate Suspense boundaries.
- To get server data into a Client Component without blocking: pass a **promise** and `use()` it.

## Simulation: waterfall vs parallel

```typescript run
// virtual clock: each fetch has a latency; sequential awaits add up, parallel takes the max
const latency: Record<string, number> = { user: 100, orders: 300, recs: 200 };
function sequential(keys: string[]) { return keys.reduce((t, k) => t + latency[k], 0); }
function parallel(keys: string[]) { return Math.max(...keys.map((k) => latency[k])); }
function dependent(first: string, rest: string[]) { return latency[first] + parallel(rest); }

console.log("sequential awaits:", sequential(["user", "orders", "recs"]), "ms");
console.log("Promise.all:      ", parallel(["user", "orders", "recs"]), "ms");
console.log("user then both:   ", dependent("user", ["orders", "recs"]), "ms");
// With Suspense, the shell can flush at 0 ms and each section streams when ready.
```

## Exercise: classify the import

For each edge `parent -> child` return `"ok"`, `"becomes client"` (a server-intended module imported from
a client file, harmless if it is sync and has no server-only code) or `"error"` (the child is async or
server-only and is imported from a client file). `server` lists modules written as Server Components.

```typescript exercise id=compose-edge
const client = new Set(["Modal", "Providers"]);
const asyncOrServerOnly = new Set(["ServerCart", "db"]);
function edge(parent: string, child: string): string {
  // TODO
  return "ok";
}
const edges: [string, string][] = [["page", "Modal"], ["Modal", "ServerCart"], ["Modal", "Icon"], ["page", "ServerCart"], ["Providers", "db"]];
for (const [p, c] of edges) console.log(`${p} -> ${c}: ${edge(p, c)}`);
```

```text expect id=compose-edge
page -> Modal: ok
Modal -> ServerCart: error
Modal -> Icon: becomes client
page -> ServerCart: ok
Providers -> db: error
```

```typescript solution id=compose-edge
const client = new Set(["Modal", "Providers"]);
const asyncOrServerOnly = new Set(["ServerCart", "db"]);
function edge(parent: string, child: string): string {
  if (!client.has(parent)) return "ok";
  if (client.has(child)) return "ok";
  return asyncOrServerOnly.has(child) ? "error" : "becomes client";
}
const edges: [string, string][] = [["page", "Modal"], ["Modal", "ServerCart"], ["Modal", "Icon"], ["page", "ServerCart"], ["Providers", "db"]];
for (const [p, c] of edges) console.log(`${p} -> ${c}: ${edge(p, c)}`);
```

## Interview check

**Q: How do you render a Server Component inside a Client Component?**
> Pass it as `children` or another prop from a Server Component parent. Importing it into the client file would turn it into a client component.

**Q: Where do you put context providers?**
> In a `"use client"` providers component rendered by a layout around `children`, as deep in the tree as possible. Children stay Server Components.

**Q: How do you use Redux with the App Router safely?**
> Create the store per request in a client `StoreProvider` (`useRef`), never a module singleton on the server; keep server data in Server Components or RTK Query, and avoid putting data that Server Components render into Redux.

**Q: Do you need to prop-drill data to avoid duplicate fetches?**
> No. `fetch` with the same URL and options is memoized per request, and non-fetch functions can be wrapped in React `cache()`. Fetch where the data is used.

**Q: A third-party slider throws "useState only works in Client Components". Fix?**
> Re-export it from a file with `"use client"` and import that wrapper from server code.
