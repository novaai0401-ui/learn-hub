---
title: The RSC payload, flight format and server-only
description: What the React Server Components wire format looks like, how it is streamed and inlined into HTML, and how server-only and client-only enforce the boundary.
minutes: 17
objectives:
  - Describe the rows of the RSC (flight) payload and how client references and lazy chunks work
  - Explain how HTML streaming and the inlined payload cooperate during first load and soft navigation
  - Use server-only and client-only to make boundary mistakes fail the build
---

## Explain it like I'm 10

When server components render, Next.js sends their result in a special compact format, often called the flight format. It describes what to show and points to client components to load. It arrives in pieces, so the page can start showing before everything is ready. Two marker packages stop code from being imported on the wrong side.

Think of a flat-pack furniture delivery that arrives in several boxes. The first box has the instructions and frame, so you can start building; later boxes fill in the drawers.

Example: the payload has numbered rows like "row 0: a main with an h1 saying Shop", "row 1: client component Cart from app/cart.tsx, load its chunk", and "row 2: the product list", which arrives later to fill a Suspense hole. Importing "server-only" in a database file makes the build fail if a client component imports it.

**Words to know**
- **RSC payload**: the serialized output of Server Components.
- **Flight format**: React's line-based wire format for that payload.
- **Streaming**: sending a response in chunks as they become ready.
- **Inlining**: embedding the payload inside the HTML for the first load.
- **server-only / client-only**: packages that error when imported on the wrong side.

## Two streams, one response

A first load of an App Router page produces **two representations** of the same render:

1. **HTML**, produced by React DOM's server renderer, so the browser can paint before any JS runs.
2. The **RSC payload** (React calls the wire protocol "Flight"), a line-oriented serialization of the Server
   Component tree that React on the client uses to build its component tree, hydrate Client Components and later merge
   soft navigations.

On first load the payload is **inlined into the HTML** as a series of script tags that push chunks onto a global
array (`self.__next_f.push([1, "..."])`), interleaved with the HTML chunks as they stream. On a soft navigation
there is no HTML: the router fetches the payload only, with the `RSC: 1` request header and a `_rsc` cache-busting
query parameter, and the response has the content type `text/x-component`.

> The exact row syntax is a React-internal detail that changes between versions. Interviewers ask about the
> **concepts** below, not exact characters. Treat the samples as illustrative.

## What the payload contains

Conceptually, each line is `<id>:<row>`. Rows reference each other by id, which is what makes streaming possible:
a parent row can point at a child row that has **not arrived yet**.

```text
1:I["app/cart.tsx",["static/chunks/cart-3f2a.js"],"Cart"]        client reference: module id, chunks, export name
0:["$","main",null,{"children":[
     ["$","h1",null,{"children":"Shop"}],
     ["$","$L1",null,{"initialCount":2}],                         render the client component from row 1 with these props
     ["$","$Sreact.suspense",null,{"fallback":"Loading...","children":"$L2"}]
   ]}]
2:["$","ul",null,{"children":[["$","li","a",{"children":"Pen"}]]}]   arrives later: fills the Suspense hole
```

| Concept | Meaning |
|---|---|
| Element rows | the **output** of Server Components: plain host elements (`div`, `ul`) with serialized props. The Server Component's code is not in the payload, only what it rendered. |
| Client references (`I` rows) | "render the Client Component exported as `Cart` from this module, load these chunks". The client resolves the module and renders it with the given props. This is why props must be serializable. |
| Lazy references (`$L<id>`) | a placeholder for a row that will stream later, e.g. the content of a Suspense boundary still waiting for data |
| Promises, Dates, Maps, Server Function references | encoded with special `$` prefixes so the client can revive them (a Promise passed as a prop resolves when its row arrives) |
| Errors | an error row carries a **digest** and, in production, no message, so secrets in error messages do not leak |

Consequences you can state in an interview:

- Server Components **ship no JS**: the browser only gets their output. Moving a markdown renderer to the server removes it from the bundle but its HTML still travels (once in HTML, once in the payload).
- The **payload duplicates the HTML** on first load. Huge server-rendered lists cost bytes twice; paginate or virtualize.
- Every prop passed to a Client Component is **visible** in the payload (view-source shows `self.__next_f`).
- Because rows are independent, React can **flush the shell immediately** and send each Suspense boundary's row when its data resolves, out of order.

## Streaming at the HTML level

React DOM streams HTML in the same order: the shell with fallback markup (each boundary marked with template
comments like `<!--$?-->`), then, when a boundary resolves, a hidden `<div>` with the real markup and a small inline
script that swaps it in place of the fallback. Selective hydration then hydrates each boundary independently,
prioritizing the one the user interacts with.

```text
time  bytes on the wire (one chunked HTTP response)
  0   <html>... <h1>Shop</h1> <!--$?--><template id="B:0"></template>Loading...<!--/$-->
      <script>self.__next_f.push([1,"0:[...] 1:I[...]"])</script>
 400  <div hidden id="S:0"><ul><li>Pen</li></ul></div><script>$RC("B:0","S:0")</script>
      <script>self.__next_f.push([1,"2:[...]"])</script>
      </body></html>
```

## server-only and client-only

A module that is not marked `"use client"` can still be **imported** into a client module, and then it is bundled
for the browser. If that module reads `process.env.API_KEY`, the value is `undefined` in the browser, but the code
and the intent leak, and you get confusing bugs.

```ts
// lib/data.ts
import "server-only";                  // build error if any client module (transitively) imports this file
export async function getSecretData() { /* uses process.env.API_KEY, the DB driver, fs ... */ }

// lib/analytics.ts
import "client-only";                  // build error if a Server Component imports it (uses window/localStorage)
```

- In Next.js installing the packages is optional (Next handles the import specially); install them only if your linter flags extraneous dependencies.
- The error happens at **build/compile time**, which is the point: a runtime `typeof window` check would only fail in production.
- `server-only` is not a security boundary for data you pass as props. Data you hand to a Client Component is in the payload regardless; use DTOs and the taint APIs for that.
- Files importing `next/root-params` or `next/headers` already fail in client code, so they do not need it.

## Simulation: decode a tiny payload

The cell builds a flight-like payload from a tree, then a "client" reconstructs it, resolving client references
and lazy rows that arrive later.

```typescript run
type El = { type: string; props: Record<string, unknown>; children?: (El | string)[] };
const rows: string[] = [];
let nextId = 1;
const clientModules: Record<string, string> = { Cart: "app/cart.tsx#Cart" };

function encode(n: El | string, lazy?: El): unknown {
  if (typeof n === "string") return n;
  if (clientModules[n.type]) {                      // client component: emit a reference row, keep props
    const id = nextId++;
    rows.push(`${id}:I${JSON.stringify(clientModules[n.type])}`);
    return ["$", `$L${id}`, n.props];
  }
  if (n.type === "Suspense") {                     // the hole streams later as its own row
    const id = nextId++;
    return ["$", "Suspense", { fallback: n.props.fallback, children: `$L${id}`, _later: [id, lazy] }];
  }
  return ["$", n.type, { ...n.props, children: (n.children ?? []).map((c) => encode(c)) }];
}
const tree: El = { type: "main", props: {}, children: [
  { type: "h1", props: {}, children: ["Shop"] },
  { type: "Cart", props: { initialCount: 2 } },
  { type: "Suspense", props: { fallback: "Loading..." } },
]};
const root = encode(tree) as any;
const later = root[2].children[2][2]._later; delete root[2].children[2][2]._later;
rows.unshift(`0:${JSON.stringify(root)}`);
const listRow = `${later[0]}:${JSON.stringify(["$", "ul", { children: [["$", "li", { children: ["Pen"] }]] }])}`;
console.log("flush 1:\n" + rows.join("\n"));
console.log("flush 2 (when data resolves):\n" + listRow);
console.log("bytes of client JS for Server Components:", 0);
```

Simplification: real rows also carry element keys (the `null` in the sample above), more type tags, chunk lists and bundler-generated module ids, and reference rows usually arrive before the rows that use them.

## Exercise: what is visible in the payload?

`leaks(props, allowed)` receives the props a Server Component passes to a Client Component and the list of
field names the UI needs. Return the extra top-level field names that would be exposed in the payload, sorted,
or `"none"`.

```typescript exercise id=payload-leak
function leaks(props: Record<string, unknown>, allowed: string[]): string {
  // TODO
  return "none";
}
console.log(leaks({ id: 1, name: "Ann", passwordHash: "x", email: "a@x", role: "admin" }, ["id", "name"]));
console.log(leaks({ id: 1, name: "Ann" }, ["id", "name"]));
```

```text expect id=payload-leak
email,passwordHash,role
none
```

```typescript solution id=payload-leak
function leaks(props: Record<string, unknown>, allowed: string[]): string {
  const extra = Object.keys(props).filter((k) => !allowed.includes(k)).sort();
  return extra.length ? extra.join(",") : "none";
}
console.log(leaks({ id: 1, name: "Ann", passwordHash: "x", email: "a@x", role: "admin" }, ["id", "name"]));
console.log(leaks({ id: 1, name: "Ann" }, ["id", "name"]));
```

## Exercise: does the build fail?

Each module has an optional `marker` (`"use client"`, `"server-only"`, `"client-only"`) and imports. A module is
in the client graph if it is marked `"use client"` or imported (transitively) from one; otherwise it is server.
Return the build errors, in traversal order from `page` (depth-first, imports in order, each module checked once
per environment): `"<mod>: server-only in client"` or `"<mod>: client-only in server"`; `"ok"` when none.

```typescript exercise id=only-markers
type M = { marker?: "use client" | "server-only" | "client-only"; imports: string[] };
function check(g: Record<string, M>, entry: string): string {
  // TODO
  return "ok";
}
const g1: Record<string, M> = {
  page: { imports: ["db", "Chart", "track"] },
  db: { marker: "server-only", imports: [] },
  Chart: { marker: "use client", imports: ["format", "db"] },
  format: { imports: [] },
  track: { marker: "client-only", imports: [] },
};
const g2: Record<string, M> = {
  page: { imports: ["db", "Chart"] },
  db: { marker: "server-only", imports: [] },
  Chart: { marker: "use client", imports: ["track"] },
  track: { marker: "client-only", imports: [] },
};
console.log(check(g1, "page"));
console.log(check(g2, "page"));
```

```text expect id=only-markers
db: server-only in client, track: client-only in server
ok
```

```typescript solution id=only-markers
type M = { marker?: "use client" | "server-only" | "client-only"; imports: string[] };
function check(g: Record<string, M>, entry: string): string {
  const errs: string[] = [];
  const seen = new Set<string>();
  const walk = (n: string, client: boolean) => {
    const m = g[n];
    const isClient = client || m.marker === "use client";
    const key = `${n}:${isClient}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (isClient && m.marker === "server-only") errs.push(`${n}: server-only in client`);
    if (!isClient && m.marker === "client-only") errs.push(`${n}: client-only in server`);
    for (const i of m.imports) walk(i, isClient);
  };
  walk(entry, false);
  return errs.length ? errs.join(", ") : "ok";
}
const g1: Record<string, M> = {
  page: { imports: ["db", "Chart", "track"] },
  db: { marker: "server-only", imports: [] },
  Chart: { marker: "use client", imports: ["format", "db"] },
  format: { imports: [] },
  track: { marker: "client-only", imports: [] },
};
const g2: Record<string, M> = {
  page: { imports: ["db", "Chart"] },
  db: { marker: "server-only", imports: [] },
  Chart: { marker: "use client", imports: ["track"] },
  track: { marker: "client-only", imports: [] },
};
console.log(check(g1, "page"));
console.log(check(g2, "page"));
```

## Interview check

**Q: What is the RSC payload and why does Next send it as well as HTML?**
> A streamed, line-oriented serialization (React's Flight protocol) of the rendered Server Component tree: host elements with props, references to Client Component modules plus their props, and lazy placeholders for content that streams later. HTML gives the first paint; the payload lets React build the client tree, hydrate Client Components and merge later navigations without HTML.

**Q: How does a Suspense boundary stream in the payload and in HTML?**
> The parent row contains a lazy reference to a row id that does not exist yet; when the data resolves, the server emits that row. In HTML, the fallback is sent first inside boundary markers, and later a hidden div with the content plus an inline script swaps it in. Both arrive in the same chunked response.

**Q: What does a soft navigation request look like?**
> A fetch of the same URL with the `RSC: 1` header (and router-state/prefetch headers), plus an `_rsc` query parameter so CDNs key the variant separately. The response is `text/x-component` flight data for the changed segments only.

**Q: What does `import "server-only"` protect against, and what does it not?**
> It turns "a client module imported my DB/secret module" into a build error instead of a silent bundle leak. It does not protect data you deliberately pass as props to Client Components: that data is in the payload; use DTOs and taint.

**Q: Why can a big server-rendered table hurt even though Server Components ship no JS?**
> Its markup travels twice on first load, once as HTML and once in the inlined payload, and the browser must parse both. Paginate, virtualize or stream it behind Suspense.
