---
title: Server Components and the React Compiler
description: What Server Components are, how they differ from SSR, the client boundary, and what the React Compiler memoises.
minutes: 14
objectives:
  - Distinguish Server Components, Client Components and SSR
  - Place the "use client" boundary and pass props across it correctly
  - Explain what the React Compiler does and what it requires of your code
---

## Explain it like I'm 10

Server Components are components that run only on the server. They can read databases directly and send finished output to the browser, without sending their code. Components that need clicks and state are marked as client components. Separately, the React Compiler is a build tool that adds memoisation for you automatically.

Think of a restaurant kitchen. Server Components are dishes cooked fully in the kitchen and served ready. Client components are build-your-own tacos you assemble at the table, so the ingredients (code) must come to you.

Example: a Post server component reads the post from the database and turns its Markdown into HTML on the server, so the heavy Markdown library never reaches the browser. Inside it, a LikeButton is a client component (its file starts with "use client"), because it needs state and a click handler.

Where the picture stops working: Server Components are not the same as server-side rendering; SSR produces HTML for any component, while Server Components never run in the browser at all.

**Words to know**
- **Server Component**: runs only on the server; its code is not sent to the browser.
- **Client Component**: runs in the browser and can use state and effects.
- **"use client"**: a directive marking the client boundary.
- **SSR**: rendering HTML on the server for the first page load.
- **React Compiler**: automatically memoises components and values at build time.

## Server Components (concept)

React Server Components (RSC, stable as a React 19 feature; the bundler integration is framework-specific) are components that **run only on the server** (or at build time). Their output is a serialised tree (the "RSC payload"), not HTML; the client merges it into the React tree. Their code never ships to the browser.

```tsx
// app/posts/[id]/page.tsx  (Server Component by default in the Next.js App Router)
import { db } from "@/lib/db";
import LikeButton from "./LikeButton";

export default async function Post({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await db.post.findUnique({ where: { id } });      // direct data access, no API route
  return (
    <article>
      <h1>{post.title}</h1>
      <Markdown source={post.body} />                              {/* heavy lib stays on the server */}
      <LikeButton postId={id} initialLikes={post.likes} />         {/* client island */}
    </article>
  );
}
```

```tsx
// LikeButton.tsx
"use client";                                   // boundary: this module and its imports go to the client bundle
export default function LikeButton({ postId, initialLikes }: { postId: string; initialLikes: number }) {
  const [likes, setLikes] = useState(initialLikes);
  return <button onClick={() => setLikes(l => l + 1)}>{likes}</button>;
}
```

| | Server Component | Client Component |
|---|---|---|
| Runs | server / build | server (SSR pass) **and** browser |
| State, effects, event handlers | no | yes |
| `async` component, direct DB/filesystem access | yes | no |
| Ships JS to the browser | no | yes |
| Can import the other kind | can render Client Components | can only receive Server Components as `children`/props |

**RSC vs SSR**: SSR renders Client Components to HTML for a fast first paint, then hydrates them (their JS still ships). RSC removes components from the client bundle entirely. They are complementary: Next.js renders the RSC payload and uses SSR to turn it plus Client Components into HTML.

Rules at the boundary:
- Props from server to client must be **serialisable** (primitives, plain objects, arrays, Dates, Maps/Sets, promises, JSX, Server Functions). Not ordinary functions or class instances.
- `"use server"` marks **Server Functions** (formerly Server Actions when used in forms) that the client can call over the network. Treat them as public HTTP endpoints: authenticate and validate inside.

```ts run
// Model: can this prop cross the server -> client boundary?
function serialisable(v: unknown, seen = new Set<unknown>()): boolean {
  if (v === null || ["string", "number", "boolean", "undefined", "bigint"].includes(typeof v)) return true;
  if (typeof v === "function") return (v as { $$serverFunction?: boolean }).$$serverFunction === true;
  if (typeof v === "symbol") return false;
  if (seen.has(v)) return true;
  seen.add(v);
  if (v instanceof Date || v instanceof Promise) return true;
  if (Array.isArray(v)) return v.every(x => serialisable(x, seen));
  if (v instanceof Map) return [...v].every(([k, x]) => serialisable(k, seen) && serialisable(x, seen));
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return false;      // class instances
  return Object.values(v as object).every(x => serialisable(x, seen));
}
const saveLike = Object.assign(async () => {}, { $$serverFunction: true });
class User { constructor(public name: string) {} }
console.log({
  plain: serialisable({ id: 1, tags: ["a"], at: new Date(0) }),
  onClick: serialisable({ onClick: () => {} }),
  serverFn: serialisable({ action: saveLike }),
  classInstance: serialisable({ user: new User("ada") }),
});
```

The Next.js track covers the App Router specifics: [the `use client` boundary](/learn/nextjs/03-server-and-client/01-the-use-client-boundary), [serialisation rules](/learn/nextjs/03-server-and-client/02-serialization-rules), [streaming and Suspense](/learn/nextjs/04-rendering/03-streaming-and-suspense), [the caching layers](/learn/nextjs/05-caching/01-the-caching-layers) and [Server Actions and forms](/learn/nextjs/06-server-side/01-server-actions-and-forms). This track stays at the React level.

## The React Compiler

React Compiler **1.0** (stable 7 October 2025) is a build-time compiler (Babel plugin `babel-plugin-react-compiler`, integrated with Next.js, Vite and Expo) that automatically memoises components and hooks. Conceptually, it turns:

```tsx
function Product({ item, onBuy }) {
  const price = format(item.price);
  return <Card title={item.name} footer={<Buy onClick={() => onBuy(item.id)} />}>{price}</Card>;
}
```

into code that caches each derived value and JSX element in a per-component cache array, recomputing only when its inputs change (finer-grained than `useMemo` by hand, and it also memoises across conditionals).

```ts run
// Model of compiler output: a cache slot per reactive input, reused when inputs are identical.
function makeCompiled() {
  const $ = new Array(4).fill(Symbol.for("empty"));
  let computeCount = 0;
  return function Product(item: { name: string; price: number }) {
    let price: string;
    if ($[0] !== item.price) { computeCount++; price = `$${item.price.toFixed(2)}`; $[0] = item.price; $[1] = price; } else price = $[1];
    let card: object;
    if ($[2] !== price) { card = { type: "Card", title: item.name, children: price }; $[2] = price; $[3] = card; } else card = $[3];
    return { card, computeCount };
  };
}
const Product = makeCompiled();
const a = Product({ name: "Pen", price: 2 });
const b = Product({ name: "Pen", price: 2 });     // new object, same price: everything reused
const c = Product({ name: "Pen", price: 3 });
console.log(a.card === b.card, b.card === c.card, c.computeCount);
```

Requirements: components and hooks must follow the **Rules of React** (pure render, no mutation of props/state, no reading refs during render, hooks rules). The compiler-powered ESLint rules report violations. Per the plugin's changelog they first shipped in `eslint-plugin-react-hooks` **6.1.1** as the opt-in `recommended-latest` preset, and **7.0.0** (October 2025) enabled them in the default `recommended` preset, replacing the separate `eslint-plugin-react-compiler`; the compiler skips functions it cannot prove safe. Escape hatch: `"use no memo"` directive.

## Exercise: server or client?

For each component, choose `"server"` or `"client"`. The check prints the score.

```ts exercise id=server-or-client
const answers: Record<string, "server" | "client"> = {
  markdownArticleFromDb: "client",
  searchBoxWithSuggestions: "server",
  likeButton: "server",
  staticFooter: "client",
  chartUsingWindowResize: "server",
};
const truth = { markdownArticleFromDb: "server", searchBoxWithSuggestions: "client", likeButton: "client", staticFooter: "server", chartUsingWindowResize: "client" };
console.log(`${Object.entries(truth).filter(([k, v]) => answers[k] === v).length}/5`);
```

```text expect id=server-or-client
5/5
```

```ts solution id=server-or-client
const answers: Record<string, "server" | "client"> = {
  markdownArticleFromDb: "server",
  searchBoxWithSuggestions: "client",
  likeButton: "client",
  staticFooter: "server",
  chartUsingWindowResize: "client",
};
const truth = { markdownArticleFromDb: "server", searchBoxWithSuggestions: "client", likeButton: "client", staticFooter: "server", chartUsingWindowResize: "client" };
console.log(`${Object.entries(truth).filter(([k, v]) => answers[k] === v).length}/5`);
```

## Interview check

**Q: Server Components vs SSR?**
> SSR renders components to HTML on the server and then hydrates them, so their JS still ships. Server Components never run on the client; they send a serialised tree and keep their code and dependencies off the bundle. Frameworks use both together.

**Q: What does `"use client"` mean?**
> It marks a module as the entry of the client bundle: that component and everything it imports become Client Components. It does not mean "not server-rendered"; Client Components are still SSR'd.

**Q: Can a Client Component render a Server Component?**
> Not by importing it. It can receive one as `children` or another JSX prop from a Server Component parent.

**Q: What does the React Compiler need from your code?**
> Adherence to the Rules of React: pure render, immutable props and state, hooks called unconditionally, no ref reads during render. It skips code it cannot verify.

**Q: Why treat Server Functions as public endpoints?**
> They are exposed as HTTP POST endpoints; anyone can call them with arbitrary arguments, so authentication, authorisation and validation must happen inside them.
