---
title: Design questions
description: Senior and lead-level Next.js system design prompts with structured answers, and a capacity model for SSR on Kubernetes.
minutes: 18
objectives:
  - Structure an answer to a front-end platform design question
  - Size an SSR deployment with back-of-envelope maths
  - Defend trade-offs on caching, boundaries, auth and deployment
---

## Explain it like I'm 10

Senior interviews ask you to design a whole Next.js system: an online shop with millions of products and many languages, a migration of a large old app, or an internal dashboard. You structure the answer: requirements, rendering per page, caching, data, deployment and trade-offs. The lesson also estimates how many servers you need for server rendering.

Think of planning a huge school trip. How many pupils, which places, how many buses, what if a bus breaks down, and who is in charge of what.

Example: 2,000 requests per second at peak, with 90% answered from cache, leaves 200 to render. At 60 ms of CPU each, that keeps 12 cores busy. Running pods at only 60% for headroom, you need about 20 one-core pods. With no cache at all, it would be about 200 pods.

**Words to know**
- **System design**: planning the architecture of a whole system.
- **Requirements**: what the system must do and how well.
- **Capacity planning**: estimating servers needed for expected load.
- **Throughput**: requests handled per second.
- **Headroom**: spare capacity for spikes.
- **Migration plan**: steps to move from an old system to a new one safely.

## How to structure the answer

```text
1. Clarify: users, traffic, SEO, personalisation, freshness, teams, hosting (Vercel vs OpenShift)
2. Route map: which pages, their rendering strategy (lesson 02), and the shared layouts
3. Data: where it comes from (BFF? Spring services?), caching layers and invalidation events
4. Boundaries: Server vs Client Components, state (URL, server, client store), bundles
5. Cross-cutting: auth layering, i18n, observability, error boundaries, a11y
6. Delivery: build once, image, pipeline (Tekton/Harness), environments, rollout, skew
7. Risks and what you measure (Web Vitals, cache hit ratio, error rate)
```

## Prompt A: e-commerce storefront, 5M products, 20 locales, self-hosted on OpenShift

- Routes: `app/[locale]/(shop)/p/[slug]`, `c/[...path]`, `search`, `(account)/orders`, `cart`. Multi-zones only if teams need independent deploys (e.g. `/account`).
- Product page: ISR with top 50k per locale prerendered, rest on demand; `use cache` + `cacheTag("product-<id>")` for product data (Next 16 Cache Components) with stock and personalised price as Suspense holes. Catalogue service publishes events -> webhook route handler -> `revalidateTag(..., "max")`.
- Cache: Redis-backed `cacheHandler` / `cacheHandlers.remote`, tag index with `refreshTags`, CDN in front honouring `s-maxage`/SWR for static output and `/_next/static` immutable.
- Client JS: cart drawer, filters, gallery as client islands; everything else server.
- Auth: OIDC (Keycloak) with Auth.js, proxy optimistic gate on `/account`, DAL checks.
- Delivery: one standalone image, `deploymentId` = git SHA, encryption key from a Secret, HPA on CPU, PodDisruptionBudget, readiness probe, unbuffered route.
- Measure: p75 LCP per template, cache hit ratio, regeneration errors, origin QPS.

## Prompt B: migrating a 200-page CRA/Redux app to Next.js

- Follow the official CRA migration guide: install `next`, set `output: 'export'` and `distDir: 'build'` in `next.config` so it still ships as a static SPA, create `app/layout.tsx` from `public/index.html`, then add an **optional catch-all** `app/[[...slug]]/page.tsx` whose `generateStaticParams` returns `[{ slug: [''] }]` and which renders a `"use client"` wrapper that loads the old `<App />` with `next/dynamic(..., { ssr: false })`. The whole app now runs under Next unchanged; then carve real routes out of the catch-all one at a time and drop `output: 'export'` once you need server features.
- Redux: per-request store in a client provider; move server data out of Redux into Server Components / RTK Query progressively.
- Replace react-router with file routes; env vars `REACT_APP_` -> `NEXT_PUBLIC_` (or server-read); static image imports return an object (use `.src` or `next/image`), and `package.json` scripts become `next dev` / `next build`.
- Measure bundle and vitals per migrated route; feature-flag via proxy rewrites.

## Prompt C: internal dashboard, no SEO, 500 users

Challenge the premise: Next.js still gives routing, Server Components close to data and Server Actions, but a
static SPA could be simpler. If chosen: dynamic routes, streaming panels with independent error boundaries
(parallel routes), no shared cache needed, auth in DAL.

## Simulation: SSR capacity

```typescript run
// Back-of-envelope: pods needed = peak dynamic RPS * render CPU seconds / (cores per pod * target utilisation)
function pods(o: { peakRps: number; cacheHitRatio: number; renderCpuMs: number; coresPerPod: number; targetUtil: number }) {
  const dynamicRps = Math.round(o.peakRps * (1 - o.cacheHitRatio));   // round away float noise (2000 * 0.1 = 199.99...)
  const cpuSecondsPerSec = dynamicRps * (o.renderCpuMs / 1000);
  return { dynamicRps, cores: +cpuSecondsPerSec.toFixed(1), pods: Math.ceil(cpuSecondsPerSec / (o.coresPerPod * o.targetUtil)) };
}
console.log("no cache: ", pods({ peakRps: 2000, cacheHitRatio: 0, renderCpuMs: 60, coresPerPod: 1, targetUtil: 0.6 }));
console.log("90% hits: ", pods({ peakRps: 2000, cacheHitRatio: 0.9, renderCpuMs: 60, coresPerPod: 1, targetUtil: 0.6 }));
```

Simplification: Node renders on one main thread per process, so cores per pod beyond 1 need multiple
processes/pods; I/O wait and memory are ignored.

## Exercise: cache hit ratio needed

Given peak RPS, render CPU ms, and a budget of `maxPods` (1 core each, target utilisation `u`), return the
minimum cache hit ratio that fits, as a percentage rounded up to a whole number. Return `"0%"` when the pods
can render every request without caching.

```typescript exercise id=hit-ratio
function neededHitRatio(peakRps: number, renderCpuMs: number, maxPods: number, u: number): string {
  // TODO: capacity = maxPods * u CPU-seconds per second; dynamicRps * cpu <= capacity
  return "0%";
}
console.log(neededHitRatio(2000, 60, 12, 0.6));
console.log(neededHitRatio(100, 50, 4, 0.5));
console.log(neededHitRatio(10, 50, 4, 0.5));
console.log(neededHitRatio(5000, 80, 10, 0.7));
```

```text expect id=hit-ratio
94%
60%
0%
99%
```

```typescript solution id=hit-ratio
function neededHitRatio(peakRps: number, renderCpuMs: number, maxPods: number, u: number): string {
  const capacity = maxPods * u;                       // CPU-seconds per second
  const maxDynamicRps = capacity / (renderCpuMs / 1000);
  if (peakRps <= maxDynamicRps) return "0%";
  const ratio = 1 - maxDynamicRps / peakRps;
  return `${Math.ceil(ratio * 100)}%`;
}
console.log(neededHitRatio(2000, 60, 12, 0.6));
console.log(neededHitRatio(100, 50, 4, 0.5));
console.log(neededHitRatio(10, 50, 4, 0.5));
console.log(neededHitRatio(5000, 80, 10, 0.7));
```

## Interview check

**Q: Design the caching strategy for a news site with breaking news.**
> Article pages static with tag-based on-demand revalidation from the CMS (`revalidateTag(..., "max")` or `{ expire: 0 }` for corrections), home page short `cacheLife` plus webhook invalidation, a live ticker as a client island via SSE, CDN honouring SWR headers, shared cache across pods.

**Q: How do you keep a large App Router codebase's bundle small over time?**
> Lint/review rules on `"use client"` placement, bundle budgets per route in CI (from `next analyze --output` snapshots exported with `next analyze export`, since `next build` stopped printing sizes in 16), `server-only` on data modules, `optimizePackageImports`, and Web Vitals monitoring per route.

**Q: How do you organise a Next.js monorepo for several teams?**
> Turborepo/Nx with apps (zones if needed) and packages (design system, API clients, config); shared ESLint/TS configs; build caching in CI; ownership by route groups or zones.

**Q: What is your rollback plan for a Next.js deploy on OpenShift?**
> Immutable images tagged by SHA, roll back the Deployment; `deploymentId` change forces clients to reload; caches keyed by build id (`use cache`) start fresh, and in the previous model ensure the shared Data Cache is compatible or flush affected tags.

**Q: When would you push back on using Next.js features?**
> When a feature adds operational cost without user value: Edge runtime on a cluster, ISR without a shared cache on many pods, Server Actions for public APIs, Module Federation with the App Router, or `"use client"` at the root to "make it work".
