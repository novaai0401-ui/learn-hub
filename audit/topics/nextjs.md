# Next.js topic checklist (track id `nextjs`)

Baseline: Next.js 16.4.3 (installed in this project). Version-specific facts are tagged 13/14/15/16 in lessons.

## Sources

1. Official docs bundled with next@16.4.3: `node_modules/next/dist/docs/` (upgrading/version-15, version-16, caching, self-hosting, proxy, use-cache, cacheLife).
2. Next.js 16 release blog: https://nextjs.org/blog/next-16
3. GreatFrontEnd, Next.js interview questions for experienced developers (2026): https://www.greatfrontend.com/blog/next-js-interview-questions
4. PracHub, Next.js interview questions for senior engineers: https://prachub.com/resources/next-js-interview-questions-for-senior-engineers-app-router-rsc-caching-and-deployment
5. Hyring, Top 60 Next.js interview questions (2026): https://hyring.com/jobseeker-toolkit/interview-questions/technical/nextjs
6. InterviewBit, Next.js interview questions: https://www.interviewbit.com/next-js-interview-questions/
7. Next.js self-hosting guide: https://nextjs.org/docs/app/guides/self-hosting

## Core topics

- [x] What Next.js adds over React/Vite SPA (routing, rendering, bundling, server) - 01/01
- [x] Pages Router vs App Router; incremental migration - 01/02
- [x] Request lifecycle through proxy, router, RSC render, HTML, hydration - 01/03
- [x] File conventions: page, layout, template, loading, error, global-error, not-found, default, route - 02/01
- [x] Nested layouts and how layouts persist across navigations; template remounts - 02/01
- [x] Dynamic segments [x], catch-all [...x], optional [[...x]], match priority - 02/02
- [x] generateStaticParams and dynamicParams - 02/02
- [x] Route groups (folder), private folders _x - 02/03
- [x] Parallel routes @slot and default.js (required in 16) - 02/03
- [x] Intercepting routes (.), (..), (...) and the modal pattern - 02/03
- [x] Server Components vs Client Components; "use client" boundary - 03/01
- [x] Serialization rules for props crossing the boundary - 03/02
- [x] Composition: server children inside client components, providers, server-only - 03/03
- [x] CSR, SSR, SSG, ISR definitions in App Router terms - 04/01
- [x] Static vs dynamic rendering triggers (cookies, headers, searchParams, connection, uncached fetch) - 04/01
- [x] ISR time-based revalidate and stale-while-revalidate behaviour - 04/02
- [x] Streaming with loading.js and Suspense - 04/03
- [x] Partial Prerendering via cacheComponents (16) - 04/04
- [x] Caching layers: request memoization, data cache, full route cache, router cache - 05/01
- [x] 15 changes: fetch/GET handlers/client router not cached by default; async request APIs - 05/02
- [x] 16: use cache, cacheLife, cacheTag, revalidateTag(tag, profile), updateTag, refresh - 05/02, 05/03
- [x] Server Actions, forms, useActionState, revalidation after mutation - 06/01
- [x] Route handlers - 06/02
- [x] Middleware renamed to proxy in 16, Node runtime - 06/03
- [x] Edge vs Node runtime - 06/03
- [x] next/image, next/font, next/script - 07/01
- [x] Metadata API, generateMetadata, sitemap/robots, OG images - 07/02
- [x] Environment variables and NEXT_PUBLIC_ inlining - 08/02

## Senior topics

- [x] Security of Server Actions (public endpoints, authz inside every action, closure encryption) - 06/01
- [x] Auth patterns: Auth.js, proxy as optimistic check, DAL as real check - 08/01
- [x] Hydration errors: causes, debugging, suppressHydrationWarning - 07/04
- [x] Core Web Vitals (LCP, INP, CLS) and Next.js levers - 07/03
- [x] Bundle analysis, client boundary placement, dynamic import - 07/03
- [x] Standalone output and Docker image - 09/01
- [x] Turbopack default in 16, webpack opt-out - 09/01
- [x] Self-hosting on Kubernetes/OpenShift: shared cache handler, cacheMaxMemorySize 0, encryption key, deploymentId, buildId, streaming through proxies - 09/02
- [x] Multi-instance tag invalidation (refreshTags) - 09/02
- [x] Multi-zones micro-frontends - 09/03
- [x] Internationalization routing - 08/03
- [x] Testing strategy (Vitest/Jest for units, Playwright for async RSC) - 09/04
- [x] Rendering-strategy decisions per page type - 10/02

## Top 20 asked questions

1. Server vs Client Components, what is the boundary? (GreatFrontEnd, PracHub) - 03/01
2. When to use SSR vs SSG vs ISR? (InterviewBit, Hyring) - 04/01, 10/02
3. How does ISR work and what does the first visitor after expiry see? (InterviewBit) - 04/02
4. Explain the Next.js caching layers. (PracHub) - 05/01
5. What changed in caching in Next.js 15? (PracHub, GreatFrontEnd) - 05/02
6. A page shows stale data in production, how do you debug? (GreatFrontEnd) - 10/03
7. What are Server Actions and how do you secure them? (GreatFrontEnd) - 06/01
8. What is middleware / proxy used for? (Hyring, Next 16 blog) - 06/03
9. Edge vs Node runtime trade-offs. (Hyring) - 06/03
10. What causes hydration errors? (GreatFrontEnd) - 07/04
11. What makes a route dynamic? (PracHub) - 04/01
12. Layout vs template. (InterviewBit) - 02/01
13. Parallel and intercepting routes for a modal. (GreatFrontEnd) - 02/03
14. How does next/image improve performance? (InterviewBit, Hyring) - 07/01
15. How do env vars reach the browser? (Hyring) - 08/02
16. How do you protect routes / do auth? (PracHub) - 08/01
17. Streaming and Suspense benefits. (GreatFrontEnd) - 04/03
18. What breaks when running many replicas? (PracHub) - 09/02
19. Pages Router to App Router migration plan. (GreatFrontEnd) - 01/02
20. What is PPR / Cache Components? (Next 16 blog) - 04/04

## Hands-on tasks (simulations)

- [x] Route-matching resolver for app-directory conventions - 02/01, 02/02
- [x] ISR stale-while-revalidate timeline with a virtual clock - 04/02
- [x] Cache-layer decision function - 05/01
- [x] Hydration-mismatch detector - 07/04
- [x] Rendering-strategy chooser - 10/02
- [x] Server Action serialization checker - 03/02, 06/01
- [x] Multi-replica cache with shared handler and tag invalidation - 09/02
- [x] Static vs dynamic classifier for a route - 04/01

## Auditor additions

Additional sources (independent audit, 2026-10-26):

8. Next.js testing guides bundled with 16.4.3: `01-app/02-guides/testing/{vitest,jest,playwright}.md` (async Server Components not supported by Vitest/Jest; E2E recommended) and https://nextjs.org/docs/app/guides/testing
9. Strapi, Next.js testing guide, unit and E2E tests with Vitest and Playwright: https://strapi.io/blog/nextjs-testing-guide-unit-and-e2e-tests-with-vitest-and-playwright
10. next-intl docs, routing setup and App Router getting started: https://next-intl.dev/docs/routing/setup, https://next-intl.dev/docs/getting-started/app-router/with-i18n-routing, https://next-intl.dev/docs/routing/middleware
11. Vercel Community, "Can I use Module Federation with Next.js App Router?": https://community.vercel.com/t/can-i-use-module-federation-with-next-js-app-router/6132 (plus the nextjs-mf end-of-life notice it references)
12. CVE-2025-29927 advisories: Zscaler https://www.zscaler.com/blogs/security-research/cve-2025-29927-next-js-middleware-authorization-bypass-flaw and Wiz https://www.wiz.io/vulnerability-database/cve/cve-2025-29927 (fixed in 12.3.5, 13.5.9, 14.2.25, 15.2.3)
13. Bundled docs: content-security-policy, draft-mode, open-telemetry, instrumentation, after, link (prefetch), staleTimes, redirects/rewrites/headers, package-bundling, migrating/from-create-react-app, next-root-params, cdn-caching.

Added core topics:

- [x] C29 Pages Router data functions in depth: getStaticProps/getServerSideProps/getStaticPaths return shapes, fallback false/true/blocking - 01/04
- [x] C30 `_app` and `_document` (and Pages API routes) and their App Router replacements - 01/04
- [x] C31 next.config `headers`, `redirects`, `rewrites` (has/missing, 307/308, beforeFiles/afterFiles/fallback, evaluation order) - 06/04
- [x] C32 Client router cache and `<Link>` prefetch behaviour (auto/true/false, staleTimes, partial prefetching, invalidation) - 05/04
- [x] C33 `server-only` / `client-only` - 03/04

Added senior topics:

- [x] S14 Streaming internals and the RSC payload / Flight format - 03/04
- [x] S15 `after()` - 06/05
- [x] S16 `instrumentation.ts` (register, onRequestError) and OpenTelemetry - 06/05
- [x] S17 Security headers and CSP nonce setup (and its dynamic-rendering cost, SRI alternative) - 06/04
- [x] S18 Draft Mode - 05/05
- [x] S19 `generateStaticParams` with `dynamicParams` (incl. Cache Components restrictions) - 02/02, 04/04
- [x] S20 Bundle analyzer (`next analyze`, `@next/bundle-analyzer`), budgets - 07/05
- [x] S21 Unit tests for sync and async Server Components - 09/04
- [x] S22 Testing Server Actions and route handlers (and proxy) - 09/04
- [x] S23 Playwright E2E with the App Router - 09/05
- [x] S24 Mocking fetch and the cache in tests - 09/04, 09/05
- [x] S25 next-intl API (and next/root-params) - 08/03
- [x] S26 Module Federation status with the App Router, stated accurately - 09/03
- [x] S27 CVE-2025-29927 with correct patched versions - 06/03
- [x] S28 CRA migration approach per official guide - 10/04

Added hands-on tasks:

- [x] H9 Pages Router fallback simulator and JSON-props checker - 01/04
- [x] H10 CSP nonce header builder and redirect/rewrite chooser - 06/04
- [x] H11 Router cache hit predictor - 05/04
- [x] H12 Route handler unit test with a mocked fetch - 09/04
- [x] H13 Trace self-time analysis (OpenTelemetry) - 06/05
- [x] H14 Flight payload leak check and server-only/client-only build checker - 03/04
- [x] H15 next-intl href/plural behaviour - 08/03
