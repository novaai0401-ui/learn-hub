---
title: Partial Prerendering and Cache Components
description: The Next 16 model where every route has a static shell, cached parts join it and runtime parts stream into Suspense holes.
minutes: 16
objectives:
  - Explain PPR and how cacheComponents enables it in Next 16
  - Classify each component as static, cached or runtime and predict the shell
  - Migrate route segment configs to the Cache Components model
---

## Explain it like I'm 10

Partial Prerendering mixes static and dynamic in one page. The parts that are the same for everyone form a static shell prepared ahead of time, sent instantly. Parts that depend on the visitor stream into holes in that shell. Cache Components is the newer Next.js setting that makes this the default model.

Think of a birthday card printed in bulk, with a blank space for the name. The card is ready on the shelf; only the name is written in when you buy it.

Example: a product page's layout and description are in the shell. The "Hi Ana, 2 items in your cart" part reads cookies, so it sits in a Suspense hole and streams in.

**Words to know**
- **PPR (Partial Prerendering)**: a static shell plus streamed dynamic holes.
- **Static shell**: the prerendered part of a page.
- **Cache Components (cacheComponents)**: the Next 16 option enabling this model with use cache.
- **Suspense hole**: a place in the shell filled at request time.
- **Segment config**: older per-route settings like dynamic or revalidate.

## History in one table

| Version | State |
|---|---|
| 14 | PPR experimental (`experimental.ppr`) |
| 15 canary | `experimental.ppr: 'incremental'` + `experimental_ppr` per route, `dynamicIO`, `useCache` flags |
| **16.0** | flags removed; **`cacheComponents: true`** enables PPR + `use cache`; `cacheLife`/`cacheTag` stable |
| 16.x | `partialPrefetching` option added; new `create-next-app` apps have both on. Both planned to be default in the next major |

## The model (with `cacheComponents: true`)

Every component falls into one of three buckets at build time:

1. **Static**: synchronous code, imports, pure computation. Goes into the static shell.
2. **Cached**: async work inside `"use cache"` (function, component or file). Executed at build, its output is **part of the shell**, revalidated per its `cacheLife`.
3. **Runtime**: uncached I/O (`fetch`, DB without `use cache`) or request APIs (`cookies()`, `headers()`, `searchParams`, `await connection()`). Must sit **inside a `<Suspense>`**; its fallback goes into the shell and the content streams per request.

If runtime work is **not** inside Suspense, the build fails (dev overlay "blocking-route" insight) so you cannot
accidentally make the whole route dynamic. That is the inversion vs the previous model: **dynamic by default
for data, but you must be explicit about what is cached and where the holes are**.

```tsx
export default function Product({ params }: PageProps<"/p/[id]">) {
  return (
    <>
      <Nav />                                          {/* static */}
      <ProductInfo params={params} />                  {/* use cache + cacheTag(`p-${id}`) -> in shell */}
      <Suspense fallback={<CartSkeleton />}>
        <CartBadge />                                  {/* cookies() -> streams */}
      </Suspense>
    </>
  );
}
```

Response: the CDN/server sends the prerendered shell instantly (static TTFB), then the same response
continues with the streamed holes. That is "static and dynamic in one route" without choosing per route.

## Migrating segment configs

| Previous model | With Cache Components |
|---|---|
| `dynamic = "force-dynamic"` | remove; runtime data already runs per request |
| `dynamic = "force-static"` | `use cache` around the data/UI |
| `revalidate = 3600` | `use cache` + `cacheLife("hours")` |
| `fetchCache`, `fetch({ cache: "force-cache" })` | `use cache` |
| `unstable_cache` | `use cache` |
| `unstable_noStore()` | `await connection()` |
| `runtime = "edge"` | remove (Cache Components needs Node; the `edge` segment config is deprecated in 16.x) |
| `generateStaticParams` returning `[]` | must return at least one param |
| `dynamicParams` | not supported |

Also new: routes are kept alive with React `<Activity mode="hidden">` instead of unmounting, so
`useState` and form inputs **persist** when navigating back.

## Simulation: compute the static shell

```typescript run
type Node = { name: string; kind: "static" | "cached" | "runtime"; suspense?: string; children?: Node[] };

function prerender(n: Node, insideSuspense: string | null, out: { shell: string[]; streamed: string[]; errors: string[] }) {
  const boundary = n.suspense ?? insideSuspense;
  if (n.suspense) out.shell.push(`fallback(${n.suspense})`);
  if (n.kind === "runtime") {
    if (!boundary) out.errors.push(`${n.name}: runtime data outside <Suspense>`);
    else out.streamed.push(`${n.name} -> ${boundary}`);
  } else if (!boundary) out.shell.push(n.name);
  else out.streamed.push(`${n.name} -> ${boundary}`);   // static content under a hole still renders with the hole
  for (const c of n.children ?? []) prerender(c, boundary, out);
  return out;
}
const page: Node = { name: "Page", kind: "static", children: [
  { name: "Nav", kind: "static" },
  { name: "ProductInfo", kind: "cached" },
  { name: "CartBadge", kind: "runtime", suspense: "CartSkeleton" },
  { name: "Recs", kind: "runtime" },
]};
console.log(prerender(page, null, { shell: [], streamed: [], errors: [] }));
```

Simplification: a static component nested inside a Suspense boundary whose sibling suspends is revealed
with that boundary, which is what the model shows. Real PPR also handles `use cache: private` and per-segment prefetch.

## Exercise: fix the build

`fix(nodes)` returns the names of runtime components that need a Suspense boundary (no `suspense` on
themselves or any ancestor), sorted. Return `"ok"` when the route builds.

```typescript exercise id=ppr-fix
type N = { name: string; kind: "static" | "cached" | "runtime"; suspense?: boolean; children?: N[] };
function fix(n: N, covered = false): string {
  // TODO: collect offenders recursively
  return "ok";
}
const a: N = { name: "Page", kind: "static", children: [{ name: "User", kind: "runtime" }, { name: "Box", kind: "static", suspense: true, children: [{ name: "Feed", kind: "runtime" }] }, { name: "Ads", kind: "runtime" }] };
const b: N = { name: "Page", kind: "static", children: [{ name: "Posts", kind: "cached" }, { name: "Me", kind: "runtime", suspense: true }] };
console.log(fix(a));
console.log(fix(b));
```

```text expect id=ppr-fix
Ads,User
ok
```

```typescript solution id=ppr-fix
type N = { name: string; kind: "static" | "cached" | "runtime"; suspense?: boolean; children?: N[] };
function fix(n: N, covered = false): string {
  const bad: string[] = [];
  const walk = (x: N, c: boolean) => {
    const cov = c || !!x.suspense;
    if (x.kind === "runtime" && !cov) bad.push(x.name);
    for (const ch of x.children ?? []) walk(ch, cov);
  };
  walk(n, covered);
  return bad.length ? bad.sort().join(",") : "ok";
}
const a: N = { name: "Page", kind: "static", children: [{ name: "User", kind: "runtime" }, { name: "Box", kind: "static", suspense: true, children: [{ name: "Feed", kind: "runtime" }] }, { name: "Ads", kind: "runtime" }] };
const b: N = { name: "Page", kind: "static", children: [{ name: "Posts", kind: "cached" }, { name: "Me", kind: "runtime", suspense: true }] };
console.log(fix(a));
console.log(fix(b));
```

## Interview check

**Q: What is Partial Prerendering?**
> A route renders a static shell at build time (static and cached components plus Suspense fallbacks), served instantly, while runtime parts stream into the Suspense holes in the same response. In Next 16 it is enabled through `cacheComponents: true`.

**Q: How do you enable it in 15 vs 16?**
> 15 (canary only): `experimental.ppr: 'incremental'` and `export const experimental_ppr = true` per route. 16: those are removed; set `cacheComponents: true` in `next.config.ts`.

**Q: What error do you get when you read cookies outside Suspense with Cache Components?**
> A build/prerender error (blocking-route insight in dev): runtime data must be inside `<Suspense>` or cached with `use cache` so Next can produce a static shell.

**Q: How does `revalidate = 60` translate under Cache Components?**
> Remove the segment config, wrap the data or component in `"use cache"` and call `cacheLife` with a profile or `{ revalidate: 60 }`; add `cacheTag` for on-demand invalidation.

**Q: A user complains a dropdown stays open after navigating back. Why, after enabling Cache Components?**
> Routes are now preserved with React `<Activity>` in hidden mode instead of unmounting, so component state persists; reset it explicitly or derive it from the URL.
