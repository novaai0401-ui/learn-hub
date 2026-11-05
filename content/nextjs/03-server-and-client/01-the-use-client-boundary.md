---
title: Server Components and the "use client" boundary
description: What runs where, what the directive actually marks, and how the module graph splits into server and client bundles.
minutes: 15
objectives:
  - State what Server and Client Components can and cannot do
  - Explain that "use client" marks an entry point into the client module graph
  - Predict which modules end up in the browser bundle
---

## Explain it like I'm 10

In the App Router, components run on the server by default. They can read data directly and send only their result to the browser. When a component needs clicks, state or browser features, you mark its file with "use client". That marks a doorway: that file and everything it imports are also sent to the browser.

Think of a restaurant kitchen with a serving hatch. Food cooked in the kitchen (server) comes out ready. "use client" marks the hatch: anything handed through it, plus all its parts, goes out to the dining room (browser).

Example: page.tsx (server) renders <LikeButton />, whose file starts with "use client". The page's code stays on the server; LikeButton and its imports go in the browser bundle.

**Words to know**
- **Server Component**: the default; runs only on the server.
- **Client Component**: runs in the browser too; can use state and events.
- **"use client"**: a directive marking a client entry point.
- **Boundary**: where the module graph switches from server to client.
- **Client bundle**: the JavaScript downloaded by the browser.

## Defaults

In `app/`, every component is a **Server Component** unless it is imported (directly or transitively) from
a file marked `"use client"`.

| | Server Component | Client Component |
|---|---|---|
| Runs | Server, at build or request time | Server for the initial HTML (SSR) **and** the browser (hydration) |
| `async` component / `await` data | Yes | No (use `use()` with a passed promise, or a client data lib) |
| DB, secrets, filesystem | Yes | Never |
| `useState`, `useEffect`, event handlers | No | Yes |
| Browser APIs (`window`, `localStorage`) | No | Yes (in effects/handlers) |
| JS shipped to browser | None | Its code and its imports |

A common misconception: Client Components **are** rendered on the server for the first HTML. "Client" means
"also hydrated in the browser", not "CSR only".

## What `"use client"` really does

It is placed at the top of a **file** and declares a **boundary**: this module and everything it imports
become part of the client bundle. You do not need it in every interactive file, only at the entry points
imported from server code. Children of the boundary imported from client files are client too.

```text
app/page.tsx (server)
  ├─ import Header (server)            -> not in bundle
  ├─ import db from "@/lib/db"         -> server only
  └─ import Cart  ("use client")       -> client entry
         ├─ import Button              -> client (imported from client file)
         └─ import formatPrice         -> client (shipped, even if pure)
```

`"use server"` is **not** the opposite: it marks **Server Functions** (actions) callable from the client,
not Server Components. Server Components need no directive.

Use `import "server-only"` at the top of modules that must never reach the client (DB access, secrets);
the build fails if a client module imports them. `"client-only"` is the mirror.

## Simulation: compute the client bundle

```typescript run
type Mod = { name: string; useClient?: boolean; imports: string[] };
const graph: Record<string, Mod> = {
  page: { name: "page", imports: ["Header", "db", "Cart"] },
  Header: { name: "Header", imports: ["Logo"] },
  Logo: { name: "Logo", imports: [] },
  db: { name: "db", imports: [] },
  Cart: { name: "Cart", useClient: true, imports: ["Button", "formatPrice"] },
  Button: { name: "Button", imports: [] },
  formatPrice: { name: "formatPrice", imports: [] },
};
function clientBundle(entry: string) {
  const out = new Set<string>();
  const walk = (n: string, client: boolean) => {
    const m = graph[n];
    const isClient = client || !!m.useClient;
    if (isClient) out.add(n);
    for (const i of m.imports) walk(i, isClient);
  };
  walk(entry, false);
  return [...out].sort();
}
console.log("client bundle:", clientBundle("page").join(", "));
```

Simplification: real bundlers also split per route and tree-shake; the boundary rule is faithful.

## Exercise: misplaced boundary

The team put `"use client"` on `page` because one button needs `onClick`. Compute the bundle with that
mistake, then with the boundary moved to just `LikeButton`. Print both sizes (count of modules).

```typescript exercise id=boundary-size
type Mod = { useClient?: boolean; imports: string[] };
function size(graph: Record<string, Mod>, entry: string): number {
  // TODO: count modules that end up client side (same rule as the lesson)
  return 0;
}
const bad: Record<string, Mod> = {
  page: { useClient: true, imports: ["Article", "Markdown", "LikeButton"] },
  Article: { imports: ["Markdown"] }, Markdown: { imports: ["highlighter"] }, highlighter: { imports: [] },
  LikeButton: { imports: [] },
};
const good: Record<string, Mod> = { ...bad, page: { imports: ["Article", "Markdown", "LikeButton"] }, LikeButton: { useClient: true, imports: [] } };
console.log("bad", size(bad, "page"), "good", size(good, "page"));
```

```text expect id=boundary-size
bad 5 good 1
```

```typescript solution id=boundary-size
type Mod = { useClient?: boolean; imports: string[] };
function size(graph: Record<string, Mod>, entry: string): number {
  const out = new Set<string>();
  const walk = (n: string, client: boolean) => {
    const c = client || !!graph[n].useClient;
    if (c) out.add(n);
    for (const i of graph[n].imports) walk(i, c);
  };
  walk(entry, false);
  return out.size;
}
const bad: Record<string, Mod> = {
  page: { useClient: true, imports: ["Article", "Markdown", "LikeButton"] },
  Article: { imports: ["Markdown"] }, Markdown: { imports: ["highlighter"] }, highlighter: { imports: [] },
  LikeButton: { imports: [] },
};
const good: Record<string, Mod> = { ...bad, page: { imports: ["Article", "Markdown", "LikeButton"] }, LikeButton: { useClient: true, imports: [] } };
console.log("bad", size(bad, "page"), "good", size(good, "page"));
```

## Interview check

**Q: Are Client Components rendered on the server?**
> Yes, for the initial HTML (SSR) unless you opt out with `dynamic(() => import(...), { ssr: false })` inside a Client Component. They are then hydrated in the browser.

**Q: Do you need `"use client"` in every file that uses state?**
> No. Only at the boundary: files imported from server code. Anything imported by a client module is already client.

**Q: Is `"use server"` for Server Components?**
> No. It marks Server Functions (Server Actions) that the client can invoke via POST. Server Components need no directive.

**Q: How do you stop a DB module from leaking into the client bundle?**
> `import "server-only"` at its top makes any client import a build error; keep secrets in non-`NEXT_PUBLIC_` env vars.

**Q: Why move the boundary down the tree?**
> Everything below the boundary ships as JS and hydrates. Keeping big libraries (markdown, syntax highlighting, date libraries) in Server Components removes them from the bundle and reduces INP/TTI.
