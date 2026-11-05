---
title: Pages Router essentials still asked in interviews
description: getStaticProps, getServerSideProps, getStaticPaths and fallback modes, _app, _document and API routes, with a fallback simulator.
minutes: 16
objectives:
  - Explain what each Pages Router data function returns and when it runs
  - Predict the behaviour of getStaticPaths fallback false, true and blocking
  - Describe what _app and _document are for and what replaces them in the App Router
---

## Explain it like I'm 10

Many interviews still ask about the older Pages Router. Pages there can load data at build time, on every request, or work out at build time which dynamic pages to prebuild. Special files wrap every page and shape the HTML document, and API routes let you write small server endpoints.

Think of a bakery. Build-time pages are bread baked before opening. Request-time pages are made to order. Fallback modes decide what to do when someone asks for a bread that was not baked: say "not found", make them wait while you bake it, or show an empty tray and fill it in.

Example: a blog prebuilds its 10 most popular posts. With fallback "blocking", post 11 is built on its first request and then saved.

**Words to know**
- **getStaticProps**: loads data at build time.
- **getServerSideProps**: loads data on every request.
- **getStaticPaths**: lists dynamic paths to prebuild.
- **fallback**: false, true or "blocking", for paths not prebuilt.
- **_app / _document**: wrap every page / customise the HTML document.
- **API route**: a server endpoint in pages/api.

Most companies with a Next.js codebase older than 2023 still run the Pages Router (`pages/`) for some or all
routes. It is fully supported in 16. Interviewers still ask about it, often as "how does this map to the App Router?".

## The three data functions

All three are exported from a **page** file in `pages/` (not from components), run **only on the server**, and
are removed from the client bundle. Their return value becomes the page component's props.

| Function | Runs | Returns | Typical use |
|---|---|---|---|
| `getStaticProps(ctx)` | at `next build`; again in the background when `revalidate` expires (ISR); on demand with `res.revalidate(path)` | `{ props, revalidate? }`, `{ notFound: true }` or `{ redirect: { destination, permanent } }` | marketing pages, blog posts, product pages |
| `getStaticPaths()` | at `next build`, for a dynamic page that uses `getStaticProps` | `{ paths: [{ params: { slug } }], fallback }` | which `[slug]` values to prerender |
| `getServerSideProps(ctx)` | on **every request** | the same shapes as `getStaticProps`, but no `revalidate` | per-user or per-request pages |

```tsx
// pages/posts/[slug].tsx
import type { GetStaticPaths, GetStaticProps } from "next";

export const getStaticPaths: GetStaticPaths = async () => {
  const top = await getTopPosts(100);
  return { paths: top.map((p) => ({ params: { slug: p.slug } })), fallback: "blocking" };
};

export const getStaticProps: GetStaticProps = async ({ params, preview, draftMode }) => {
  const post = await getPost(params!.slug as string);
  if (!post) return { notFound: true, revalidate: 60 };     // a 404 page, retried after 60 s
  return { props: { post }, revalidate: 300 };               // ISR: regenerate at most every 5 minutes
};

export default function Post({ post }: { post: Post }) { return <article>{post.title}</article>; }
```

```tsx
// pages/account.tsx
export const getServerSideProps: GetServerSideProps = async ({ req, res, query, params, locale }) => {
  const session = await getSession(req);                     // ctx.req / ctx.res are Node objects
  if (!session) return { redirect: { destination: "/login", permanent: false } };
  res.setHeader("Cache-Control", "private, no-store");
  return { props: { user: toDTO(session.user) } };           // props must be JSON-serializable
};
```

Facts interviewers probe:

- **Props must be JSON-serializable**: a `Date` or `undefined` value throws "Error serializing `.x`". Convert dates to strings and use `null` instead of `undefined`. (The App Router's RSC serializer is richer: it supports `Date`, `Map`, `Set` and Promises.)
- `getServerSideProps` **blocks** the whole HTML response until it resolves: no streaming in the Pages Router.
- On client-side navigation with `next/link`, Next calls these functions through a JSON endpoint (`/_next/data/<buildId>/posts/a.json`); the page does not re-download HTML.
- You can call your database directly; do **not** `fetch` your own `/api` route from them (an extra hop, and no server exists during `next build`).
- `getInitialProps` is the legacy API; it also runs on the client during navigation and disables automatic static optimisation. Avoid it in new code.

## getStaticPaths fallback modes

| `fallback` | Path returned by `getStaticPaths` | Path **not** returned |
|---|---|---|
| `false` | prerendered at build | **404** |
| `true` | prerendered at build | the first request gets a **fallback version** of the page right away (`router.isFallback === true`, empty props); `getStaticProps` runs in the background, then the page renders with data and the result is cached for later visitors |
| `"blocking"` | prerendered at build | the first request **waits** for `getStaticProps` like SSR (no fallback UI), then the HTML is cached |

Crawlers and `next export` matter: `fallback: true` shows bots a loading skeleton unless they wait for the
JS, so SEO-sensitive long-tail pages usually use `"blocking"`. App Router mapping: `dynamicParams = false` is
`fallback: false`; the default `dynamicParams = true` behaves like `"blocking"`, and `loading.tsx` gives you the
`fallback: true` user experience with streaming.

## `_app` and `_document`

| File | Runs | Purpose | App Router replacement |
|---|---|---|---|
| `pages/_app.tsx` | server and client, wraps **every page** | global CSS imports, providers (Redux, theme), persistent layout, `pageProps` plumbing | root `app/layout.tsx` + a client `providers.tsx` |
| `pages/_document.tsx` | **server only**, once per HTML document | customise `<Html lang>`, `<Head>` for fonts/meta that apply to all pages, `<body>` attributes; must render `<Main />` and `<NextScript />` | the `<html>` and `<body>` you render in the root layout, plus the Metadata API |
| `pages/_error.tsx`, `404.tsx`, `500.tsx` | | error pages | `error.tsx`, `not-found.tsx`, `global-error.tsx` |
| `pages/api/*.ts` | server | API routes with Node-style `(req, res)` | `app/**/route.ts` with Web `Request`/`Response` |

```tsx
// pages/_app.tsx
import "../styles/globals.css";                              // global CSS can only be imported here in pages/
export default function App({ Component, pageProps }: AppProps) {
  const getLayout = (Component as any).getLayout ?? ((p: React.ReactNode) => p);   // per-page layout pattern
  return <Providers>{getLayout(<Component {...pageProps} />)}</Providers>;
}

// pages/_document.tsx
import { Html, Head, Main, NextScript } from "next/document";
export default function Document() {
  return (
    <Html lang="en">
      <Head />                                               {/* not next/head; no <title> here */}
      <body className="antialiased"><Main /><NextScript /></body>
    </Html>
  );
}
```

`_document` has no event handlers and no data fetching (it is never hydrated). `_app` remounts nothing between
pages, so its state persists across navigations, but a layout returned by `getLayout` is per page.

## Simulation: fallback behaviour

```typescript run
type Mode = false | true | "blocking";
function request(slug: string, built: Set<string>, cache: Set<string>, mode: Mode): string {
  if (built.has(slug) || cache.has(slug)) return `${slug}: cached HTML`;
  if (mode === false) return `${slug}: 404`;
  cache.add(slug);
  return mode === true
    ? `${slug}: fallback shell now (isFallback), data swaps in, then cached`
    : `${slug}: waits for getStaticProps (SSR-like), then cached`;
}
for (const mode of [false, true, "blocking"] as Mode[]) {
  const built = new Set(["a"]), cache = new Set<string>();
  console.log(`fallback=${String(mode)}:`, [request("a", built, cache, mode), request("z", built, cache, mode), request("z", built, cache, mode)].join(" | "));
}
```

Simplification: with `revalidate`, a cached path also goes stale and regenerates in the background (ISR), as in module 04.

## Exercise: what does the visitor get?

`visit(slug, mode, prerendered, generated)` returns `"html"` for a prerendered or already generated path,
`"404"`, `"fallback-ui"` (first visit with `fallback: true`) or `"wait"` (first visit with `"blocking"`).
Record generated paths so the second visit returns `"html"`.

```typescript exercise id=pages-fallback
type Mode = false | true | "blocking";
function visit(slug: string, mode: Mode, prerendered: string[], generated: Set<string>): string {
  // TODO
  return "html";
}
const pre = ["a", "b"];
for (const mode of [false, true, "blocking"] as Mode[]) {
  const gen = new Set<string>();
  console.log(String(mode), visit("a", mode, pre, gen), visit("c", mode, pre, gen), visit("c", mode, pre, gen));
}
```

```text expect id=pages-fallback
false html 404 404
true html fallback-ui html
blocking html wait html
```

```typescript solution id=pages-fallback
type Mode = false | true | "blocking";
function visit(slug: string, mode: Mode, prerendered: string[], generated: Set<string>): string {
  if (prerendered.includes(slug) || generated.has(slug)) return "html";
  if (mode === false) return "404";
  generated.add(slug);
  return mode === true ? "fallback-ui" : "wait";
}
const pre = ["a", "b"];
for (const mode of [false, true, "blocking"] as Mode[]) {
  const gen = new Set<string>();
  console.log(String(mode), visit("a", mode, pre, gen), visit("c", mode, pre, gen), visit("c", mode, pre, gen));
}
```

## Exercise: is it serializable for getStaticProps?

Pages Router props go through JSON. `jsonSafe(v)` returns the list of paths that would throw: `undefined`
values, functions, `Date` objects and class instances (anything that is not a plain object, i.e. whose prototype's prototype is not `null`, and not an
array). Arrays are walked by index. Return `"ok"` when clean.

```typescript exercise id=gsp-json
function jsonSafe(v: unknown, path = "props"): string[] | string {
  // TODO: collect bad paths; the top-level call returns "ok" when there are none
  return "ok";
}
class Money { constructor(public c: number) {} }
console.log(jsonSafe({ title: "x", tags: ["a", "b"], author: null }));
console.log(jsonSafe({ title: "x", date: new Date(0), price: new Money(1), sub: { note: undefined, list: [1, () => 2] } }));
```

```text expect id=gsp-json
ok
[
  "props.date",
  "props.price",
  "props.sub.note",
  "props.sub.list[1]"
]
```

```typescript solution id=gsp-json
function jsonSafe(v: unknown, path = "props"): string[] | string {
  const bad: string[] = [];
  const walk = (x: unknown, p: string) => {
    if (x === undefined || typeof x === "function") { bad.push(p); return; }
    if (x === null || typeof x !== "object") return;
    if (Array.isArray(x)) { x.forEach((y, i) => walk(y, `${p}[${i}]`)); return; }
    const proto = Object.getPrototypeOf(x);
    if (proto === null || Object.getPrototypeOf(proto) !== null) { bad.push(p); return; }   // not a plain object
    for (const [k, y] of Object.entries(x)) walk(y, `${p}.${k}`);
  };
  walk(v, path);
  return bad.length ? bad : "ok";
}
class Money { constructor(public c: number) {} }
console.log(jsonSafe({ title: "x", tags: ["a", "b"], author: null }));
console.log(jsonSafe({ title: "x", date: new Date(0), price: new Money(1), sub: { note: undefined, list: [1, () => 2] } }));
```

## Interview check

**Q: getStaticProps vs getServerSideProps?**
> `getStaticProps` runs at build (and in the background on ISR revalidation), so the HTML is cached and served from a CDN; `getServerSideProps` runs on every request and blocks the HTML until it resolves. Use the static one unless the page needs per-request data such as cookies or the current user.

**Q: Explain getStaticPaths fallback false, true and blocking.**
> `false`: only listed paths exist, everything else 404s. `true`: unlisted paths serve a fallback UI immediately (`router.isFallback`) while props are generated, then the result is cached. `blocking`: unlisted paths wait for `getStaticProps` on the first request, like SSR, then get cached. Use blocking for SEO-sensitive long tails.

**Q: Why does returning a Date from getServerSideProps fail?**
> Pages Router props are serialized as JSON, and Next refuses values JSON cannot round-trip (`Date`, `undefined`, class instances). Convert to ISO strings and `null`. The App Router's RSC payload does support `Date`.

**Q: What goes in `_document` vs `_app`?**
> `_document` is server-only HTML scaffolding (the `<html lang>`, global `<Head>` tags, body attributes) and is never hydrated. `_app` wraps every page on both server and client: global CSS, providers, persistent layout. In the App Router both become the root layout plus a client providers component.

**Q: How do you do ISR on demand in the Pages Router?**
> Return `revalidate` from `getStaticProps` for time-based ISR, and call `res.revalidate('/path')` from an API route (secured by a secret) for on-demand regeneration. The App Router equivalents are `revalidatePath` and `revalidateTag`.
