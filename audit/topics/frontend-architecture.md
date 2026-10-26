# Topic checklist: Front-end Architecture & Tooling (`frontend-architecture`)

Acceptance test for the track. Each item maps to the lesson that covers it.

## Sources consulted

- webpack docs, Module Federation plugin: https://webpack.js.org/plugins/module-federation-plugin
- webpack guide, Tree Shaking: https://webpack.js.org/guides/tree-shaking/
- Rspack Module Federation plugin (MF 2.0 options): https://rspack.rs/plugins/module-federation-plugin
- Angular Architects, "Getting out of version-mismatch hell with Module Federation": https://www.angulararchitects.io/blog/getting-out-of-version-mismatch-hell-with-module-federation
- web.dev, How the Core Web Vitals thresholds were defined: https://web.dev/articles/defining-core-web-vitals-thresholds
- GreatFrontEnd, Micro-frontends interview questions (2026): https://www.greatfrontend.com/blog/micro-frontends-interview-questions
- techinterview.org, Module Federation and micro-frontends, when and how: https://www.techinterview.org/post/3233475066/module-federation-micro-frontends/
- Senior front-end architect question lists: https://javascript.plainenglish.io/20-senior-frontend-architect-interview-questions-with-answers-for-35-45-lpa-roles-ebda8972e15e , https://peerlist.io/saxenashikhil/articles/20-advanced-frontend-interview-questions-asked-for-25l-roles
- Vite Rolldown guide: https://v7.vite.dev/guide/rolldown ; Vercel Core Web Vitals guide: https://vercel.com/kb/guide/how-to-improve-core-web-vitals

## Core topics

| Topic | Lesson |
|---|---|
| Webpack entry, output, loaders vs plugins, module graph | 02/01 |
| Chunks, dynamic import, splitChunks | 02/02 |
| Tree shaking, ESM static structure, sideEffects, usedExports | 02/03 |
| Webpack runtime, HMR protocol | 02/04 |
| contenthash, long-term caching, runtimeChunk, moduleIds | 02/04 |
| Source maps (devtool kinds, VLQ mappings) | 02/04, 09/03 |
| Babel parse/transform/generate, AST | 03/01 |
| Writing a Babel plugin (visitor) | 03/02 |
| preset-env, browserslist, core-js, useBuiltIns | 03/03 |
| SWC, esbuild, Vite, Turbopack, Rspack: choosing | 03/04 |
| Micro-frontends: why, when not | 04/01 |
| Composition approaches (build-time, server, edge, client, iframe, Web Components, single-spa) | 04/02 |
| Module Federation remotes/exposes/shared | 04/03 |
| Shared singletons and version negotiation | 04/03 |
| Routing and communication across MFEs (custom events, pub/sub) | 04/05 |
| Semver, peer deps | 05/01 |
| Monorepos: Nx/Turborepo task graph, caching, affected | 05/02 |
| Changesets and release flow | 05/03 |
| Design tokens and theming | 06/01 |
| Component API design, Storybook, DS versioning | 06/02 |
| Core Web Vitals (LCP, INP, CLS) with fixes | 07/01 |
| Critical path, resource hints, image strategy | 07/02 |
| Caching headers and service workers | 07/03 |
| Client vs server state, caching (SWR) | 08/03 |

## Senior topics

| Topic | Lesson |
|---|---|
| MF 2.0, runtime remotes, manifest, duplicate React pitfalls | 04/04 |
| Independent deploys, versioning, testing MFEs, Next.js multi-zones | 04/06 |
| Design-system consistency across MFEs | 04/05, 06/02 |
| Bundle budgets in CI | 07/03 |
| RUM vs lab, p75, attribution | 07/04 |
| Event loop and rendering frames, compositing, workers | 08/01, 08/02 |
| Offline-first, background sync, conflict handling | 08/04 |
| Accessibility at scale | 06/03 |
| i18n (ICU, Intl, RTL, bundles per locale) | 06/04 |
| Testing strategy: unit, integration, e2e (Playwright), visual, contract | 09/01, 09/02 |
| Observability: error tracking, RUM, source-map upload | 09/03 |
| Security architecture: CSP rollout, SRI, supply chain | 09/04 |
| ADRs | 10/01 |
| Migrations (Webpack to Vite, CRA to Next.js, monolith to MFEs) | 10/02 |
| DX metrics | 10/03 |

## Top 20 asked questions

1. When would you NOT use micro-frontends? (GreatFrontEnd)
2. Design an MFE architecture where teams deploy independently. (GreatFrontEnd, plainenglish)
3. How does Module Federation share React and avoid two copies? (webpack docs)
4. What do singleton, requiredVersion, strictVersion do? (webpack, Rspack, Angular Architects)
5. How do MFEs communicate without coupling? (GreatFrontEnd)
6. Compare iframe, Web Component, MF and server composition. (GreatFrontEnd)
7. How does tree shaking work, and why does it fail? (webpack tree-shaking guide)
8. Loaders vs plugins? (webpack docs)
9. How do you set up long-term caching (contenthash)? (webpack docs)
10. How does HMR work? (webpack docs)
11. Explain Babel's pipeline; write a plugin. (Babel handbook)
12. preset-env + core-js + browserslist: what does each do? (Babel docs)
13. Why is Vite fast in dev; how does its build differ? (Vite docs)
14. Webpack vs Vite vs Turbopack: which would you choose? (techsy.io comparisons)
15. What are LCP, INP, CLS thresholds and how do you fix each? (web.dev)
16. Lab vs field data; why can't Lighthouse measure INP? (Vercel guide)
17. How do you keep a design system consistent across teams? (plainenglish, peerlist)
18. How do you manage shared dependencies in a monorepo? (GreatFrontEnd)
19. How would you roll out CSP on a large app? (peerlist)
20. How would you migrate a large app from Webpack to Vite / to Next.js? (plainenglish)

## Hands-on tasks (all runnable JS simulations in the track)

1. Mini bundler: module graph, topological order, chunking (02/01, 02/02)
2. Tree-shaking marker (02/03)
3. contenthash cache-busting calculator (02/04)
4. Babel-like AST transform on a hand-built AST (03/01, 03/02)
5. MF shared-dependency version negotiation (04/03)
6. Pub/sub event bus between MFEs (04/05)
7. CLS/LCP scoring calculator (07/01)
8. Monorepo affected-graph calculator (05/02)
9. Source-map VLQ decoder (09/03)
10. CSP evaluator (09/04)

## Auditor additions

Added by the independent audit (2026-10-26) after checking the list against current official docs and interview lists:
webpack docs (Caching / `cache`, `optimization.moduleIds`, Public Path, Writing a Loader, Writing a Plugin, Compiler and Compilation hooks, devtool),
Module Federation docs (runtime API, runtime hooks), single-spa docs (lifecycles, import maps), the HTML import maps spec,
Next.js 16.4 bundled docs (`node_modules/next/dist/docs`: multi-zones, Turbopack), Vite 7 and Vite 8 announcements and the Vite 8 migration guide,
Rspack 2.0 announcement, Turborepo boundaries reference, pnpm 10 settings, Storybook 9 migration guide, GreatFrontEnd micro-frontend questions,
and the Sept 2025 npm incident write-ups (Semgrep, FortiGuard).

Sources added:
- https://webpack.js.org/configuration/cache/ , https://webpack.js.org/guides/public-path/ , https://webpack.js.org/contribute/writing-a-loader/ , https://webpack.js.org/contribute/writing-a-plugin/ , https://webpack.js.org/configuration/devtool/
- https://module-federation.io/guide/runtime/runtime-api.html , https://module-federation.io/guide/runtime/runtime-hooks.html
- https://single-spa.js.org/docs/building-applications , https://html.spec.whatwg.org/multipage/webappapis.html#import-maps
- https://vite.dev/blog/announcing-vite7 , https://vite.dev/blog/announcing-vite8 , https://vite.dev/guide/migration
- https://rspack.rs/blog/announcing-2-0 , https://turborepo.com/docs/reference/boundaries , https://pnpm.io/10.x/settings
- https://storybook.js.org/docs/9/migration-guide , https://react.dev/blog/2025/02/14/sunsetting-create-react-app
- https://semgrep.dev/blog/2025/chalk-debug-and-color-on-npm-compromised-in-new-supply-chain-attack , https://www.fortiguard.com/threat-signal-report/6201/npm-supply-chain-attack

### Core (added)

| Topic | Lesson |
|---|---|
| C25 Webpack 5 persistent caching (`cache.type: "filesystem"`, buildDependencies, version, snapshots) | 02/05 |
| C26 Module and chunk id strategies (natural, named, deterministic, size) and their caching effect | 02/05 |
| C27 `publicPath`, `"auto"`, `__webpack_public_path__`, remotes' chunk URLs | 02/05 |
| C28 Source map devtool grammar and trade-offs (eval, cheap, module, inline, hidden, nosources) | 02/07 |
| C29 Bundle analysis (stats.json, stat/parsed/gzip, duplicates, reasons) | 02/07 |
| C30 Import maps and native-ESM micro-frontends | 04/07 |
| C31 single-spa lifecycle and states | 04/07 |
| C32 Polyfill strategies including differential and UA-based serving | 03/03 |

### Senior (added)

| Topic | Lesson |
|---|---|
| S16 Writing a webpack loader (async, raw, pitching) and a plugin (Tapable hook types, processAssets stages) | 02/06 |
| S17 Babel plugin state (per-file PluginPass, pre/post, Program.exit), scope and bindings, macros | 03/02 |
| S18 Module Federation with Next.js App Router: limits and alternatives | 04/04 |
| S19 Module Federation with Vite (`@module-federation/vite`) | 04/04 |
| S20 Shared-state anti-patterns across MFEs | 04/05 |
| S21 MFE observability (attribution per MFE/version, remote-load SLOs, alert routing) | 04/06 |
| S22 Rspack: compatibility, built-ins, migration | 03/04 |
| S23 Turbopack's incremental computation model (Turbo Tasks, early cutoff) | 03/04 |

### Hands-on (added)

| Task | Lesson |
|---|---|
| H11 Loader chain with pitching (exercise `loader-chain`) | 02/06 |
| H12 Tapable-style staged waterfall hook / plugin (exercise `plugin-order`) | 02/06 |
| H13 Persistent-cache invalidation (exercise `cache-keys`) | 02/05 |
| H14 Chunk URL from publicPath / auto (exercise `chunk-url`) | 02/05 |
| H15 Devtool choice and bundle duplicate analysis (exercises `devtool-pick`, `dupes`) | 02/07 |
| H16 Babel binding rename respecting shadowing (exercise `rename-binding`) | 03/02 |
| H17 Turbopack-style early cutoff (exercise `early-cutoff`) | 03/04 |
| H18 Import-map generation with version checks (exercise `importmap-gen`) | 04/07 |
| H19 single-spa lifecycle transitions (exercise `spa-lifecycle`) | 04/07 |
| H20 Next.js multi-zones routing and link kinds (exercise `zones`) | 04/06 |
| H21 SRI SHA-384 verification (exercise `sri-check`, pure-JS SHA-384 in setup) | 09/04 |
| H22 Differential bundle selection (exercise `serve-bundle`) | 03/03 |
| H23 MFE shared-state lint and per-MFE alert routing (exercises `state-lint`, `mfe-alerts`) | 04/05, 04/06 |
