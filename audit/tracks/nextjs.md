# Next.js track audit

Auditor: independent pass, 2026-10-26. Baseline: next@16.4.3 (facts checked against `node_modules/next/dist/docs/`).
Checklist: `audit/topics/nextjs.md` (28 core + 5 added, 13 senior + 15 added, 20 top questions, 8 hands-on + 7 added).

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (33) | 28 Covered, 5 Partial, 0 Missing = 84.8% | 33 Covered = **100%** |
| Senior (28) | 13 Covered, 11 Partial, 4 Missing = 46.4% | 28 Covered = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (15) | 8 Covered, 0 Partial, 7 Missing = 53.3% | 15 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was: core 28/28; senior 10/13 (S5 bundle analysis, S11 i18n and S12 testing Partial); top-20 20/20; hands-on 8/8.

Final verify line: `42 lessons, 49 exercises, 49 passed, 0 failed, 0 structural problems, 0 run-cell warnings`

## Per-item grades (final)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | What Next adds over React SPA | Covered | 01/01 "React is a UI library" |
| 2 | Pages vs App Router, migration | Covered | 01/02 all sections |
| 3 | Request lifecycle | Covered | 01/03 "First load", "Soft navigation" |
| 4 | File conventions | Covered | 02/01 table + nesting order |
| 5 | Layout persistence vs template | Covered | 02/01 "Layout vs template" |
| 6 | Dynamic/catch-all/optional, priority | Covered | 02/02 |
| 7 | generateStaticParams/dynamicParams | Covered | 02/02 "generateStaticParams" |
| 8 | Route groups, private folders | Covered | 02/03 |
| 9 | Parallel routes, default.js (16) | Covered | 02/03 "Parallel routes" |
| 10 | Intercepting routes, modal | Covered | 02/03 |
| 11 | Server vs Client, "use client" | Covered | 03/01 |
| 12 | Serialization rules | Covered | 03/02 |
| 13 | Composition, providers | Covered | 03/03 |
| 14 | CSR/SSR/SSG/ISR | Covered | 04/01 strategies table |
| 15 | Dynamic triggers | Covered | 04/01 "Dynamic triggers" |
| 16 | ISR SWR | Covered | 04/02 |
| 17 | Streaming, loading.js | Covered | 04/03 |
| 18 | PPR / cacheComponents | Covered | 04/04 |
| 19 | Four caching layers | Covered | 05/01 |
| 20 | 15 caching changes, async APIs | Covered | 05/01 "Defaults by version", 02/02 |
| 21 | use cache, cacheLife, cacheTag, revalidateTag/updateTag/refresh | Covered | 05/02, 05/03, 04/02 |
| 22 | Server Actions, forms | Covered | 06/01 |
| 23 | Route handlers | Covered | 06/02 |
| 24 | proxy rename | Covered | 06/03 |
| 25 | Edge vs Node | Covered | 06/03 |
| 26 | image/font/script | Covered | 07/01 |
| 27 | Metadata, sitemap, OG | Covered | 07/02 |
| 28 | Env vars, NEXT_PUBLIC_ | Covered | 08/02 |
| 29 | (added) Pages data functions, fallback modes | Covered (R1 Partial: a mapping table in 01/02 only) | 01/04 "The three data functions", "getStaticPaths fallback modes" |
| 30 | (added) _app, _document | Covered (R1 Partial: one bullet in 01/02) | 01/04 "`_app` and `_document`" |
| 31 | (added) next.config headers/redirects/rewrites | Covered (R1 Partial: rewrites only in 09/03, order line in 06/03) | 06/04 "The three config hooks", "Order of evaluation" |
| 32 | (added) Router cache and prefetch | Covered (R1 Partial: staleTimes row in 05/01) | 05/04 all sections |
| 33 | (added) server-only/client-only | Covered (R1 Partial: two sentences in 03/01) | 03/04 "server-only and client-only" |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | Server Action security | Covered | 06/01 "Security model" |
| 2 | Auth patterns, DAL | Covered | 08/01 |
| 3 | Hydration errors | Covered | 07/04 |
| 4 | Core Web Vitals | Covered | 07/03 |
| 5 | Bundle analysis, boundary placement, dynamic import | Covered (R1 Partial: one line in 07/03, with an outdated command) | 07/05, 07/03 "Reducing client JS" |
| 6 | Standalone, Docker | Covered | 09/01 |
| 7 | Turbopack default | Covered | 09/01 |
| 8 | Self-hosting on K8s/OpenShift | Covered | 09/02 |
| 9 | Multi-instance tags | Covered | 09/02, 05/03 |
| 10 | Multi-zones | Covered | 09/03 |
| 11 | i18n routing | Covered (R1 Partial: no next-intl or root params) | 08/03 "next/root-params", "next-intl" |
| 12 | Testing strategy | Covered (R1 Partial: one shallow lesson) | 09/04, 09/05 |
| 13 | Rendering strategy decisions | Covered | 10/02 |
| 14 | (added) RSC payload/flight, streaming internals | Covered (R1 Partial: paragraph in 01/03, HTTP Q in 04/03) | 03/04 "What the payload contains", "Streaming at the HTML level" |
| 15 | (added) after() | Covered (R1 Partial: one rapid-fire answer in 10/01) | 06/05 "`after()`" |
| 16 | (added) instrumentation.ts, OpenTelemetry | Covered (R1 Missing: one line in 07/03) | 06/05 "`instrumentation.ts`", "OpenTelemetry" |
| 17 | (added) security headers, CSP nonce | Covered (R1 Missing) | 06/04 "Security headers", "Content Security Policy with a nonce" |
| 18 | (added) Draft Mode | Covered (R1 Partial: one bullet in 05/02) | 05/05 |
| 19 | (added) generateStaticParams + dynamicParams | Covered | 02/02, 04/04 migration table |
| 20 | (added) bundle analyzer tools | Covered (R1 Partial) | 07/05 "The tools in 16" |
| 21 | (added) unit tests for sync/async Server Components | Covered (R1 Partial: one table row in 09/04) | 09/04 "Server Components", "What is different when Next is not running" |
| 22 | (added) testing Server Actions and route handlers | Covered (R1 Partial: a short snippet) | 09/04 "Server Actions", "Route handlers", "Proxy" |
| 23 | (added) Playwright E2E with the App Router | Covered (R1 Partial: one test snippet) | 09/05 |
| 24 | (added) mocking fetch and the cache | Covered (R1 Missing: only "Mock external HTTP with MSW") | 09/04 "Mocking fetch and the cache", 09/05 "Mocking" |
| 25 | (added) next-intl API | Covered (R1 Missing: name only) | 08/03 "next-intl" |
| 26 | (added) Module Federation status | Covered (R1 Partial: "limited/ended", not accurate) | 09/03 comparison table and Q3 |
| 27 | (added) CVE-2025-29927 patched versions | Covered (versions confirmed correct) | 06/03 "What belongs in proxy" |
| 28 | (added) CRA migration per official guide | Covered (R1 Partial: vague "catch-all") | 10/04 Prompt B |

Top-20: all 20 Covered at the locations listed in the checklist (each passage read in full: 03/01, 04/01 + 10/02, 04/02, 05/01, 05/01, 10/03, 06/01, 06/03, 06/03, 07/04, 04/01, 02/01, 02/03, 07/01, 08/02, 08/01, 04/03, 09/02, 01/02, 04/04).

Hands-on
| # | Task | Grade | Evidence |
|---|---|---|---|
| 1-8 | original tasks | Covered | as listed in the checklist (exercises error-catcher, gsp-status, isr-on-demand, invalidate-layers, hydration-cause, strategy-config, to-dto/action-authz, k8s-preflight, effective-revalidate) |
| 9 | (added) Pages fallback + JSON props | Covered (R1 Missing) | 01/04 pages-fallback, gsp-json |
| 10 | (added) CSP nonce, redirect/rewrite | Covered (R1 Missing) | 06/04 csp-nonce, redirect-or-rewrite |
| 11 | (added) router cache hit | Covered (R1 Missing) | 05/04 router-cache-hit |
| 12 | (added) handler with mocked fetch | Covered (R1 Missing) | 09/04 handler-mock-fetch |
| 13 | (added) trace self-time | Covered (R1 Missing) | 06/05 otel-self-time, after-rules |
| 14 | (added) payload leak, only-markers | Covered (R1 Missing) | 03/04 payload-leak, only-markers |
| 15 | (added) next-intl href/plural | Covered (R1 Missing) | 08/03 next-intl-basics |

## Fact corrections

1. 04/02: the ISR `Cache-Control` was given as `s-maxage=<revalidate>, stale-while-revalidate`. It is now `s-maxage=N, stale-while-revalidate=<expireTime - N>`, with the docs' example `s-maxage=900, stale-while-revalidate=2700` (expireTime docs).
2. 05/03: "128 tags per entry" became "one `cacheTag()` call accepts up to 128 tags, 256 chars each; extras dropped with a warning" (cacheTag docs).
3. 04/01: the sample `next build` output showed per-route Size columns, which were removed in 16.0 (CLI docs version history).
4. 07/03: `next experimental-analyze` became `next analyze` (introduced as experimental-analyze in 16.1, documented as `next analyze` in 16.4). The claim about "`next build` route sizes" was removed.
5. 10/04: bundle budgets "from `next build` sizes" now come from `next analyze` snapshots (the sizes were removed in 16).
6. 10/04 Prompt B: the CRA migration was restated per the official guide: `output: 'export'` + `distDir: 'build'`, an **optional** catch-all `[[...slug]]` whose `generateStaticParams` returns `[{ slug: [''] }]`, and a client wrapper loading `App` with `next/dynamic({ ssr: false })`.
7. 09/03: Module Federation. "App Router support limited/ended" became: `@module-federation/nextjs-mf` never supported the App Router (Pages Router only), is webpack-only, and has been in end-of-life maintenance since the Nov 2024 notice.
8. 10/04 run cell: `dynamicRps` printed `199.99999999999994`. It is now rounded.
9. Corrected in new material before publishing it (caught against the docs): `draftMode().isEnabled` **can** be read inside `use cache`; `after()` request APIs are allowed in route handlers and Server Functions (proxy uses the request object); the SRI limitations are App Router only and build-time only.

Confirmed correct, no change: CVE-2025-29927 fixed versions 12.3.5 / 13.5.9 / 14.2.25 / 15.2.3; `retry` in error.tsx (16.2 unstable, 16.3 stable); `default.js` required in 16; cacheLife presets; `revalidateTag` one-arg deprecation; Cache Components forbidding `dynamicParams` and empty `generateStaticParams`; `priority` deprecated for `preload`; `publicRuntimeConfig` removed; `after` stable in 15.1; proxy Node-only; image defaults in 16.

## Expected outputs checked by hand (17)

I derived each one from the real behaviour, not from the solution: error-catcher, gsp-status, isr-on-demand, effective-revalidate, invalidate-layers, cachelife-state, slot-defaults, env-resolve, hit-ratio (all four values computed), pages-fallback, gsp-json, only-markers, router-cache-hit, otel-self-time, bundle-budget, next-intl-basics, csp-nonce. No wrong `expect` was found in the author's exercises.

## Run-cell output vs prose (coordinator step)

I extracted all 42 run cells (every lesson, changed or not) to `.mts` files and ran them with `node --experimental-transform-types` (Node 24.13). Then I compared each output with the claims in the surrounding text, for example: 04/02 "t=130 stale again", 06/03 "/apiary is skipped", 07/02 "lost siteName", 07/01 "3840 without sizes", 09/02 "per-pod pods never learn", 09/05 "passed after 3 tries" and 05/04 timeline.

Mismatches:
- 10/04: the cell printed `dynamicRps: 199.99999999999994` beside prose implying 200. Fixed by rounding.
- 03/04 (new): the payload sample showed element keys (`null`) and the reference row first, but the cell omits both. The simplification note now says so.

All others matched.

## Checklist additions

See "## Auditor additions" in `audit/topics/nextjs.md`: 6 more sources, 5 core, 15 senior and 7 hands-on items.
New lessons: 01/04, 03/04, 05/04, 05/05, 06/04, 06/05, 07/05, 09/05. Rewritten: 09/04. Extended: 08/03.
