---
title: Pages Router vs App Router
description: The two routers side by side, how data fetching maps between them, and how to migrate incrementally.
minutes: 14
objectives:
  - Contrast pages/ and app/ data fetching and rendering models
  - Map getStaticProps, getServerSideProps and getStaticPaths to App Router equivalents
  - Plan an incremental migration where both routers coexist
---

## Explain it like I'm 10

Next.js has two ways to organise pages. The older Pages Router uses a pages folder and special data functions. The newer App Router uses an app folder, Server Components, and nested layouts. Both can live in one project while you move pages over one by one.

Think of a school moving from an old building to a new one. For a while, some classes are in the old building and some in the new, but each class has exactly one room.

Example: pages/blog.tsx and app/shop/page.tsx can both exist. /blog is handled by the old router, /shop by the new one. You cannot have the same path in both.

**Words to know**
- **Pages Router**: the original router, using the pages directory.
- **App Router**: the newer router, using the app directory and Server Components.
- **getServerSideProps / getStaticProps**: Pages Router functions for loading data.
- **Incremental migration**: moving routes gradually.
- **Route ownership**: which router serves a given path.

## Two routers, one framework

The **Pages Router** (`pages/`) is the original model (Next 9-12 era, still supported in 16). The
**App Router** (`app/`, stable since 13.4) is built on React Server Components.

| | Pages Router | App Router |
|---|---|---|
| Default component | Client component (all code ships to browser) | Server Component |
| Data fetching | `getStaticProps`, `getServerSideProps`, `getStaticPaths` per page | `async` components, `fetch`, any server code |
| Layouts | `_app.tsx` + manual per-page layout pattern | Nested `layout.tsx` that persist across navigation |
| Loading / error | Manual | `loading.tsx`, `error.tsx` per segment |
| Streaming | No (whole page HTML at once) | Yes, Suspense boundaries stream |
| API | `pages/api/*.ts` (`req`, `res`) | `route.ts` with Web `Request`/`Response` |
| Mutations | API route + client fetch | Server Actions |
| Head / SEO | `next/head` | Metadata API (`metadata`, `generateMetadata`) |
| Router hooks | `next/router` | `next/navigation` (`useRouter`, `usePathname`, `useSearchParams`) |

## Mapping the data functions

```tsx
// Pages Router
export async function getStaticProps() {
  const posts = await getPosts();
  return { props: { posts }, revalidate: 60 };   // ISR every 60 s
}
export default function Blog({ posts }) { /* ... */ }

// App Router (no Cache Components, Next 15/16 previous model)
export const revalidate = 60;                     // route segment config
export default async function Blog() {
  const posts = await getPosts();                 // runs on the server only
  return <PostList posts={posts} />;
}
```

| Pages Router | App Router equivalent |
|---|---|
| `getStaticProps` | async Server Component; static by default when nothing dynamic is used |
| `getStaticProps` + `revalidate` | `export const revalidate = N` or `fetch(url, { next: { revalidate: N } })`; in 16 with Cache Components, `use cache` + `cacheLife` |
| `getServerSideProps` | read `cookies()` / `headers()` / `searchParams`, or `await connection()`; route becomes dynamic |
| `getStaticPaths` | `generateStaticParams` |
| `fallback: 'blocking'` | `dynamicParams = true` (default) |
| `fallback: false` | `export const dynamicParams = false` (unknown params 404) |
| `res.revalidate()` | `revalidatePath` / `revalidateTag` |

## Incremental migration

Both directories can live in one app. Rules:

- A route must exist in only one router. Neither router "wins": the same path in both is a build error.
- Navigating between a `pages/` route and an `app/` route is a **hard navigation** (full document load), because they use different routers.
- Move the root first: create `app/layout.tsx` replacing `_app` and `_document` (it must render `<html>` and `<body>`).
- Migrate leaf pages one at a time, starting with static marketing pages, then dynamic ones.
- Replace `next/router` with `next/navigation` hooks; `useRouter().query` is gone, use `useParams()` and `useSearchParams()`.

```text
Week 1  app/layout.tsx, globals, fonts, metadata   (pages/ still serves everything)
Week 2  static pages: /about, /pricing             (hard nav between routers is accepted)
Week 3  blog with generateStaticParams + revalidate
Week 4  authenticated dashboard: Server Components + Server Actions
Week 5  delete pages/api routes in favour of route handlers / actions; remove pages/
```

## Simulation: who owns a path

```typescript run
const pagesRoutes = new Set(["/", "/about", "/dashboard"]);
const appRoutes = new Set(["/about", "/blog"]);

function owner(path: string): string {
  const inPages = pagesRoutes.has(path), inApp = appRoutes.has(path);
  if (inPages && inApp) return "BUILD ERROR: conflicting route";
  if (inApp) return "app router";
  if (inPages) return "pages router";
  return "404";
}
for (const p of ["/", "/about", "/blog", "/nope"]) console.log(p, "->", owner(p));

// navigation type between two paths
function navType(from: string, to: string) {
  return owner(from) === owner(to) ? "soft (client-side)" : "hard (full reload)";
}
console.log(navType("/", "/dashboard"), "|", navType("/", "/blog"));
```

## Exercise: map the old API

Complete `migrate(fn)` returning the App Router replacement for each Pages Router feature.

```typescript exercise id=pvsa-map
function migrate(fn: string): string {
  // TODO: getStaticPaths, getServerSideProps, fallback:false, next/head, pages/api
  return "?";
}
for (const f of ["getStaticPaths", "getServerSideProps", "fallback:false", "next/head", "pages/api"]) console.log(f, "=>", migrate(f));
```

```text expect id=pvsa-map
getStaticPaths => generateStaticParams
getServerSideProps => dynamic Server Component
fallback:false => dynamicParams = false
next/head => Metadata API
pages/api => route.ts
```

```typescript solution id=pvsa-map
function migrate(fn: string): string {
  const m: Record<string, string> = {
    getStaticPaths: "generateStaticParams",
    getServerSideProps: "dynamic Server Component",
    "fallback:false": "dynamicParams = false",
    "next/head": "Metadata API",
    "pages/api": "route.ts",
  };
  return m[fn] ?? "?";
}
for (const f of ["getStaticPaths", "getServerSideProps", "fallback:false", "next/head", "pages/api"]) console.log(f, "=>", migrate(f));
```

## Interview check

**Q: Can Pages and App Router coexist? What is the cost?**
> Yes, in the same project. A given path can exist in only one. Navigations crossing routers are hard navigations, and shared UI (header, providers) must be duplicated in `_app` and `app/layout.tsx` during the transition.

**Q: What replaces getServerSideProps?**
> Nothing named: an async Server Component that reads request data (`await cookies()`, `await headers()`, `await searchParams`) or calls `await connection()` is rendered per request.

**Q: Why are App Router layouts better than the `_app` pattern?**
> They nest per segment, are Server Components, and persist across navigations without remounting, so state in a layout survives and only the changed segment is fetched and rendered.

**Q: What happens to `useRouter().query`?**
> It does not exist in `next/navigation`. Use `useParams()` for dynamic segments and `useSearchParams()` for the query string (client components), or the `params` / `searchParams` props in pages (Promises since 15).

**Q: How would you sequence a migration for a large e-commerce app?**
> Root layout first, then low-risk static pages, then catalogue pages with `generateStaticParams` + revalidation, then cart/checkout with Server Actions, measuring Web Vitals and error rates at each step, and keeping both routers until the last `pages/` route is gone.
