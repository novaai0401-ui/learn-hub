# Front-end Architecture & Tooling track audit

Auditor: independent pass, 2026-10-26. Checklist: `audit/topics/frontend-architecture.md` (author: 24 core, 15 senior, 20 top questions, 10 hands-on; auditor added 8 core, 8 senior, 13 hands-on).

## Final scores

| Area | Round 1 (after checklist strengthening) | Round 2 (final) |
|---|---|---|
| Core (32) | 23 Covered, 8 Partial, 1 Missing = 71.9% | 32 Covered, 0 Partial, 0 Missing = **100%** |
| Senior (23) | 14 Covered, 9 Partial, 0 Missing = 60.9% | 23 Covered = **100%** |
| Top-20 (20) | 20 Covered = 100% | 20 Covered = **100%** |
| Hands-on (23) | 10 Covered, 0 Partial, 13 Missing = 43.5% | 23 Covered = **100%** |

Two rounds. Against the author's original checklist, round 1 was core 23/24 (source maps Partial: the devtool table had no grammar or trade-off reasoning), senior 14/15 (multi-zones static only), top-20 20/20, hands-on 10/10.

Final verify line: `46 lessons, 58 exercises, 58 passed, 0 failed, 0 structural problems, 0 run-cell warnings` (before: 42 lessons, 43 exercises).

## Per-item grades (final; R1 grade noted where it differed)

Core
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | entry/output/loaders/plugins/graph | Covered | 02/01 all sections |
| 2 | chunks, import(), splitChunks | Covered | 02/02 "splitChunks", chunk simulation |
| 3 | tree shaking, sideEffects | Covered | 02/03 "Two mechanisms", "Why tree shaking fails" |
| 4 | runtime, HMR | Covered | 02/04 "The runtime", "Hot Module Replacement" |
| 5 | contenthash, runtimeChunk, moduleIds | Covered | 02/04 "Long-term caching" |
| 6 | source maps, devtool kinds, VLQ | Covered (R1 Partial) | 02/07 "The devtool grammar", 09/03 "How a frame is mapped back" |
| 7 | Babel pipeline, AST | Covered | 03/01 |
| 8 | Babel plugin visitor | Covered | 03/02 "Anatomy", mini traverse |
| 9 | preset-env, browserslist, core-js | Covered | 03/03 |
| 10 | SWC/esbuild/Vite/Turbopack/Rspack choice | Covered | 03/04 table, "Choosing" |
| 11 | MFE why / when not | Covered | 04/01 |
| 12 | composition approaches | Covered | 04/02 spectrum table |
| 13 | MF remotes/exposes/shared | Covered | 04/03 "The model", runtime steps |
| 14 | singletons, version negotiation | Covered | 04/03 "negotiation rules" |
| 15 | routing and communication | Covered | 04/05 |
| 16 | semver, peers | Covered | 05/01 |
| 17 | Nx/Turborepo graph, cache, affected | Covered | 05/02 |
| 18 | changesets | Covered | 05/03 |
| 19 | tokens, theming | Covered | 06/01 |
| 20 | component APIs, Storybook, DS versioning | Covered | 06/02 |
| 21 | CWV with fixes | Covered | 07/01 |
| 22 | critical path, hints, images | Covered | 07/02 |
| 23 | caching headers, service workers | Covered | 07/03 |
| 24 | client vs server state | Covered | 08/03 |
| C25 | webpack persistent cache | Covered (R1 Missing: one parenthetical in 03/04) | 02/05 "Persistent caching" |
| C26 | module/chunk id strategies | Covered (R1 Partial: one config line in 02/04) | 02/05 "Module and chunk ids" + simulation |
| C27 | publicPath, auto, remotes | Covered (R1 Partial: one Q in 02/01, one bullet in 04/04) | 02/05 "publicPath and the auto public path" (incl. CVE-2024-43788) |
| C28 | devtool grammar and trade-offs | Covered (R1 Partial) | 02/07 tables and decoder cell |
| C29 | bundle analysis | Covered (R1 Partial: tool names only) | 02/07 "Bundle analysis" |
| C30 | import maps, native-ESM MFEs | Covered (R1 Partial: one snippet in 04/02) | 04/07 "Native ES modules as the integration layer", resolver |
| C31 | single-spa lifecycle | Covered (R1 Partial: three function names in 04/02) | 04/07 "single-spa: the application lifecycle" |
| C32 | polyfill strategies, differential serving | Covered (R1 Partial: three bullets) | 03/03 "Polyfill strategies compared" |

Senior
| # | Item | Grade | Evidence |
|---|---|---|---|
| 1 | MF 2.0, runtime, manifest, duplicate React | Covered | 04/04 |
| 2 | deploys, versioning, testing, multi-zones | Covered (R1 Partial: multi-zones static only) | 04/06 "Simulating zone routing" |
| 3 | DS consistency across MFEs | Covered | 04/05, 06/02 |
| 4 | bundle budgets in CI | Covered | 07/03 "Budgets" |
| 5 | RUM vs lab | Covered | 07/04 |
| 6 | event loop, compositing, workers | Covered | 08/01, 08/02 |
| 7 | offline-first, sync | Covered | 08/04 |
| 8 | a11y at scale | Covered | 06/03 |
| 9 | i18n | Covered | 06/04 |
| 10 | testing strategy | Covered | 09/01, 09/02 |
| 11 | observability | Covered | 09/03 |
| 12 | CSP, SRI, supply chain | Covered | 09/04 (SRI now computed in a cell) |
| 13 | ADRs | Covered | 10/01 |
| 14 | migrations | Covered | 10/02 |
| 15 | DX metrics | Covered | 10/03 |
| S16 | writing loaders and plugins (Tapable) | Covered (R1 Partial: two snippets, no hooks theory) | 02/06 |
| S17 | Babel state, scope/binding, macros | Covered (R1 Partial: one bullet each) | 03/02 "Plugin state", "Scope and bindings", "Macros" |
| S18 | MF + Next.js App Router limits | Covered (R1 Partial: a parenthetical) | 04/04 "Next.js App Router and Vite" |
| S19 | MF + Vite | Covered (R1 Partial: named only) | 04/04 same section |
| S20 | shared-state anti-patterns | Covered (R1 Partial: one table row) | 04/05 "Shared-state anti-patterns" |
| S21 | MFE observability | Covered (R1 Partial: scattered bullets) | 04/06 "Observability for micro-frontends" |
| S22 | Rspack | Covered (R1 Partial: a table row) | 03/04 "Rspack in more depth" |
| S23 | Turbopack model | Covered (R1 Partial: described, not simulated) | 03/04 "How Turbopack is incremental" + simulation |

Top-20: all 20 Covered in both rounds (Q1-6: 04/01-04/03, 04/05; Q7-10: 02/01-02/04; Q11-12: 03/01-03/03; Q13-14: 03/04; Q15-16: 07/01, 07/04; Q17: 04/05, 06/02; Q18: 05/01-05/02; Q19: 09/04; Q20: 10/02).

Hands-on: H1-H10 Covered in both rounds (exercises `postorder`, `missing`, `chunks`, `shake`, `changed`, `fold`, `define`, `negotiate`, `bus`, `cls-windows`, `affected`, `vlq`, `csp-report`). H11-H23 Missing in R1, Covered in R2 by the exercises listed in the checklist.

## Fact corrections

1. 03/04: Vite config used `build.rollupOptions.output.manualChunks` (object form). Vite 8 renamed `rollupOptions` to `rolldownOptions`, removed the object form of `manualChunks` and deprecated the function form; replaced with `rolldownOptions.output.codeSplitting.groups` (Vite 8 migration guide).
2. 03/04: "Vite 8 (2026)" made precise: stable 12 March 2026.
3. 03/04: Rspack "(1.0 in 2024)" stale; Rspack 2.0 released April 2026 (pure-ESM core, Node 20.19+).
4. 04/04: MF runtime example used global `init`/`loadRemote`; docs now recommend `createInstance` and mark `init` "use with caution". Rewritten with `createInstance`, `registerRemotes`, `preloadRemote`; runtime hook list checked against the runtime-hooks page.
5. 04/04: "nextjs-mf App Router support is limited" understated it: the plugin is Pages Router only, end of active development was announced in Nov 2024, and Turbopack (Next.js 16 default) has no MF support.
6. 06/02: Storybook example imported `@storybook/test` and `@storybook/react`; Storybook 9 moved helpers to `storybook/test` and types come from the framework package; test runner wording updated to addon-vitest; Storybook 10 noted as ESM-only.
7. 05/02: Turborepo boundaries made precise: `turbo boundaries` added in 2.4 (Jan 2025), still experimental.
8. 09/04: pnpm `minimumReleaseAge` units (minutes), version (10.16) and `minimumReleaseAgeExclude`; `onlyBuiltDependencies` with `pnpm approve-builds`; the Sept 2025 incidents given precise dates, scope and mechanism (8 Sept chalk/debug phishing via a fake npm support domain, wallet-hijack payload; Shai-Hulud from 15 Sept, token-stealing self-propagating worm).
9. 04/06: multi-zones brought in line with the bundled Next.js 16.4 docs (no zone asset rewrite needed since Next.js 15, `proxy.js` for dynamic routing, `serverActions.allowedOrigins`).

Confirmed correct, unchanged: Vite 7 default target `baseline-widely-available` = Chrome 107, Edge 107, Firefox 104, Safari 16; Turbopack default for `next dev` and `next build` in Next.js 16 (`node_modules/next/dist/docs`, `--webpack` opt-out); CRA deprecated 14 Feb 2025; INP replaced FID on 12 March 2024; webpack 5 production defaults for `moduleIds`/`chunkIds`.

## Expected outputs checked by hand

`postorder`, `missing`, `chunks`, `shake`, `changed`, `fold`, `targets` (also against real compat data for class static blocks and the regexp v flag), `negotiate` (against webpack's singleton/strictVersion rules), `cls-windows`, `p75`, `contrast` (#777 on white = 4.48), `max-satisfying`, `combine`, `long-tasks`, `pool`, `vlq` (digit by digit), `waterfall`, `budget`. All 18 encode correct behaviour; none needed changing. New exercises were worked by hand before running; the SHA-384 helper was checked against the FIPS 180-4 "abc" vector and Node's `crypto` for five inputs.

## Example cells checked against prose

Ran with node and compared to the surrounding text: 01/01, 01/02, 02/01, 02/02, 02/03, 02/04 (both cells), 03/01, 03/03, 04/01, 04/02, 04/03, 04/04, 04/05, 05/01, 05/02, 05/03, 06/01, 06/02, 06/03 (both), 07/01, 07/03 (all three), plus every cell in changed or new lessons (02/05, 02/06, 02/07, 03/02, 03/04, 04/06, 04/07, 09/04). No mismatches in the existing cells. One label in the new Turbopack cell was reworded so its output says what re-ran during invalidation.

## Checklist additions

See "## Auditor additions" in `audit/topics/frontend-architecture.md`: C25-C32, S16-S23, H11-H23.
