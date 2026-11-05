---
title: "SSR vs SSG vs ISR for page X"
description: A decision framework for the most common design question, encoded as a chooser you complete and apply to real page types.
minutes: 16
objectives:
  - Ask the four questions that decide a rendering strategy
  - Justify a choice for typical pages with trade-offs and invalidation
  - Express the same choice in the previous model and with Cache Components
---

## Explain it like I'm 10

A common design question is "how would you render page X?" The answer comes from a few questions: is the content the same for everyone, how often does it change, how fresh must it be, and does search matter? The lesson turns those into a simple chooser you apply to real pages.

Think of choosing how to make lunch for a class. Same sandwich for everyone, made the night before (static). Refreshed every hour (ISR). Made to order with your name on it (server-rendered per request). Assembled at your desk (client-rendered).

Example: a blog post (same for all, changes rarely) is static with on-demand revalidation. A shopping cart (per user) is dynamic. A stock price ticker may stream or update on the client.

**Words to know**
- **SSR**: rendering on each request.
- **SSG**: rendering at build time.
- **ISR**: static pages refreshed after deploy.
- **Personalised**: content that differs per user.
- **Freshness**: how up to date the data must be.

## The four questions

1. **Is the content the same for every visitor?** (personalisation -> request-time, at least for that part)
2. **How fresh must it be?** (never changes / minutes / seconds / per request)
3. **Is there a change event?** (CMS webhook, admin action -> on-demand revalidation beats short timers)
4. **How many pages and how much traffic?** (millions of long-tail pages -> do not prerender all at build)

Then: does it need **SEO** (server HTML) and how **interactive** is it (client islands)?

## Typical answers

| Page | Choice | Why / invalidation |
|---|---|---|
| Marketing, docs, about | SSG | same for all, changes on deploy; `dynamic = "error"` to keep it static |
| Blog post | SSG + on-demand ISR | CMS webhook -> `revalidateTag("post-slug", "max")`; time fallback of hours |
| Product detail (10M SKUs) | ISR: top N in `generateStaticParams`, rest on demand | price/stock via tag on change; stock badge could be a dynamic Suspense hole (PPR) |
| Category listing with filters | static shell + dynamic results (searchParams) or CSR for facets | searchParams make it dynamic; cache the underlying queries |
| Search results | SSR (dynamic) with streaming | per query, long tail; cache upstream calls briefly |
| Cart, checkout | dynamic, no shared cache | per user, correctness over speed |
| Logged-in dashboard | dynamic shell + streamed panels, or PPR (static chrome, user data in holes) | per user; no SEO |
| Live scores / stock ticker | static/ISR page + CSR or SSE for live values | server render the frame; push updates on the client |
| Home page with "Hi, Ann" | PPR: cached page, greeting in a Suspense hole (or client-side) | avoid making the whole page dynamic for one cookie |

## Simulation: the chooser

```typescript run
type Page = { name: string; personalised: boolean; freshness: "deploy" | "hours" | "minutes" | "seconds" | "request"; changeEvent: boolean; pages: number; seo: boolean };
function choose(p: Page): string {
  if (p.personalised && p.seo) return "PPR: cached shell + personalised Suspense holes";
  if (p.personalised) return "dynamic SSR with streaming";
  if (p.freshness === "request") return p.seo ? "dynamic SSR" : "static shell + CSR";
  if (p.freshness === "seconds") return "ISR shell + client polling/SSE for live data";
  const prerender = p.pages > 100000 ? "top-N generateStaticParams + on-demand" : "generateStaticParams for all";
  if (p.freshness === "deploy" && !p.changeEvent) return "SSG";
  return `ISR (${prerender}${p.changeEvent ? ", revalidateTag on change" : `, revalidate ~${p.freshness}`})`;
}
const pages: Page[] = [
  { name: "about", personalised: false, freshness: "deploy", changeEvent: false, pages: 1, seo: true },
  { name: "blog post", personalised: false, freshness: "hours", changeEvent: true, pages: 2000, seo: true },
  { name: "product", personalised: false, freshness: "minutes", changeEvent: true, pages: 5000000, seo: true },
  { name: "dashboard", personalised: true, freshness: "request", changeEvent: false, pages: 1, seo: false },
  { name: "home with greeting", personalised: true, freshness: "hours", changeEvent: true, pages: 1, seo: true },
  { name: "scores", personalised: false, freshness: "seconds", changeEvent: false, pages: 50, seo: true },
];
for (const p of pages) console.log(p.name.padEnd(20), choose(p));
```

Simplification: real decisions also weigh infrastructure (a shared cache on K8s), cost and team skills.

## Exercise: express it in config

For a chosen strategy return the App Router code you would write, for both models:
`{ previous, cacheComponents }`. Strategies: `"ssg"`, `"isr-60"`, `"dynamic"`.

```typescript exercise id=strategy-config
function config(strategy: string): { previous: string; cacheComponents: string } {
  // TODO
  return { previous: "", cacheComponents: "" };
}
for (const s of ["ssg", "isr-60", "dynamic"]) { const c = config(s); console.log(`${s} | ${c.previous} | ${c.cacheComponents}`); }
```

```text expect id=strategy-config
ssg | export const dynamic = "error" | "use cache" + cacheLife("max")
isr-60 | export const revalidate = 60 | "use cache" + cacheLife({ revalidate: 60 })
dynamic | await connection() | <Suspense> around request-time data
```

```typescript solution id=strategy-config
function config(strategy: string): { previous: string; cacheComponents: string } {
  switch (strategy) {
    case "ssg": return { previous: 'export const dynamic = "error"', cacheComponents: '"use cache" + cacheLife("max")' };
    case "isr-60": return { previous: "export const revalidate = 60", cacheComponents: '"use cache" + cacheLife({ revalidate: 60 })' };
    default: return { previous: "await connection()", cacheComponents: "<Suspense> around request-time data" };
  }
}
for (const s of ["ssg", "isr-60", "dynamic"]) { const c = config(s); console.log(`${s} | ${c.previous} | ${c.cacheComponents}`); }
```

## Interview check

**Q: SSR, SSG or ISR for a product detail page with 5 million SKUs?**
> ISR: prerender the top sellers via `generateStaticParams`, render the long tail on first request and cache it, invalidate by product tag on price/stock change; put volatile stock or personalised pricing in a streamed Suspense hole (PPR in 16). Requires a shared cache when self-hosted.

**Q: A page needs a user's name in the header. Does that make it SSR?**
> Only if you let it. Read the cookie in a small component inside Suspense (PPR) or render the greeting client-side, keeping the rest static/cached.

**Q: When is pure SSR the right call?**
> Content that is per request and SEO-relevant with low cache-hit potential: search results, per-query pages, authenticated server-rendered views where correctness matters.

**Q: Why prefer on-demand revalidation over a 10-second timer?**
> A timer regenerates constantly even when nothing changed and still serves stale content up to the window; an event-driven tag invalidation is both fresher and cheaper.

**Q: How does the answer change when self-hosting on Kubernetes?**
> ISR and tag invalidation need a shared cache handler and tag coordination across pods; otherwise pods diverge. If you cannot run Redis, lean on a CDN with `s-maxage`/SWR headers or keep pages dynamic with cached data calls.
