---
title: Front-end design questions
description: How to run a front-end system design round, with worked designs for a data-heavy dashboard, a news feed and a shared component platform.
minutes: 18
objectives:
  - Follow a repeatable framework for front-end system design rounds
  - Make and defend decisions on rendering strategy, state, data fetching and performance
  - Discuss trade-offs at a senior/lead level, including team and delivery concerns
---

## Explain it like I'm 10

In a front-end design interview you are asked to plan a whole feature or app, not write one function. You clarify requirements, sketch the parts, decide where data comes from and lives, and talk about speed, errors, accessibility and how teams work on it. The lesson gives a timed framework and three worked designs.

Think of planning a school fair. First ask how many people come and what stalls are needed, then draw a map, plan the money flow, and plan for rain.

Example: a live operations dashboard. Questions: how many widgets, how fresh must data be? Plan: filters kept in the URL, server data in a query cache that live WebSocket messages patch, virtualized tables, and a Suspense and error boundary around each widget so one slow or broken widget does not blank the page.

**Words to know**
- **Requirements**: what the system must do and how well.
- **Component tree**: how the UI breaks into parts.
- **Data flow**: how data moves from the server to the screen and back.
- **Real-time**: updates pushed immediately, often over WebSockets.
- **Trade-off**: choosing one benefit at the cost of another.
- **Component platform**: a shared library many teams build on.

## A framework (45 minutes)

```text
1 Requirements (5)    functional, non-functional (perf budgets, a11y, i18n, offline, devices), scale, users
2 Architecture (10)   rendering strategy (CSR/SSR/SSG/ISR/RSC), component tree, boundaries, routing
3 Data & state (10)   API shape (REST/GraphQL), server-state cache, client state, URL state, normalisation
4 Interface (5)       component APIs, props, events, loading/error/empty states
5 Optimisations (10)  performance, accessibility, security, observability, testing, rollout
6 Wrap-up (5)         trade-offs, what you would do next, risks
```

## Design 1: an operations dashboard (real-time, data-heavy)

Requirements: 20 widgets, filters shared across widgets, live updates via WebSocket, tables of 50k rows, role-based access, < 2.5 s LCP on a corporate laptop.

Decisions:
- **Rendering**: SSR/RSC shell for fast first paint and auth gating; widgets are client components (interactive, live). Code-split each widget with `lazy` and Suspense boundaries per widget so one slow widget does not block the rest; error boundary per widget.
- **State**: filters in the **URL** (shareable, back button works); server data in RTK Query/TanStack Query keyed by filters; live updates patch the cache (`updateQueryData` / `setQueryData`) rather than living in a separate store; local UI state in components.
- **Live data**: one WebSocket connection in a module-level client exposed via `useSyncExternalStore`; throttle UI updates (e.g. coalesce messages per animation frame); backpressure when the tab is hidden.
- **Tables**: virtualization, server-side sorting/filtering/pagination for 50k rows, memoised rows, column definitions stable.
- **Filters typing**: `useDeferredValue`/transitions for local filtering; debounce for server queries.
- **Perf budget**: per-route JS budget enforced in CI (size-limit), Web Vitals RUM reporting.

```ts run
// Coalescing live updates: apply many socket messages in one render per frame.
type Msg = { id: string; value: number };
const frames: Array<Record<string, number>> = [];
let pending = new Map<string, number>();
function onMessage(m: Msg) { pending.set(m.id, m.value); }           // last write wins per id
function onAnimationFrame() { if (pending.size) { frames.push(Object.fromEntries(pending)); pending = new Map(); } }

const stream: Msg[] = [{ id: "cpu", value: 40 }, { id: "cpu", value: 42 }, { id: "mem", value: 70 }, { id: "cpu", value: 45 }];
stream.slice(0, 3).forEach(onMessage); onAnimationFrame();
stream.slice(3).forEach(onMessage); onAnimationFrame();
onAnimationFrame();                                                  // nothing pending: no render
console.log(`${stream.length} messages -> ${frames.length} renders`, JSON.stringify(frames));
```

## Design 2: a news feed

- Cursor-paginated infinite scroll with `IntersectionObserver`, virtualization for long sessions, scroll restoration on back.
- Normalised entities (posts, users) so a like updates everywhere; optimistic likes with rollback.
- Media: responsive images, lazy loading, reserved aspect ratios (CLS).
- New-posts banner instead of inserting at the top while the user reads.
- SSR the first page for SEO/LCP, hydrate, then client pagination.
- Accessibility: feed pattern (`role="feed"`, `aria-busy` while loading), keyboard navigation between posts.

## Design 3: a shared component platform for 10 teams

- Design tokens (CSS variables) → headless primitives (Radix/React Aria) → styled components; theming via tokens, not overrides.
- Package in a monorepo, published with semver and changesets, React as a peer dependency, ESM, tree-shakeable, `"sideEffects"` declared.
- Storybook as the documentation and test bed: interaction tests, axe checks, visual regression.
- API guidelines: controlled/uncontrolled support, compound components, ref forwarding (ref as prop in React 19), polymorphism, typed variants.
- Adoption: codemods for breaking changes, deprecation warnings in development, usage telemetry, an RFC process.
- Micro-frontends consuming it share React and the design system as singletons.

## Exercise: pick a rendering strategy

Choose one of `"ssg"`, `"ssr"`, `"csr"`, `"isr"` for each page. The check prints the score. (ISR means statically generated and revalidated periodically or on demand.)

```ts exercise id=rendering-strategy
const answers: Record<string, string> = {
  marketingLandingPage: "csr",          // same for everyone, changes on deploy
  productPageMillionsOfSkus: "ssg",     // SEO, prices change hourly
  personalisedAccountDashboard: "isr",  // per-user, behind login, not indexed
  searchResultsForSeo: "csr",           // per query, must be fresh and indexable
  internalAdminTool: "ssr",             // behind VPN, highly interactive
};
const truth = ["ssg", "isr", "ssr", "ssr", "csr"];
console.log(`${Object.values(answers).filter((a, i) => a === truth[i]).length}/5`);
```

```text expect id=rendering-strategy
5/5
```

```ts solution id=rendering-strategy
const answers: Record<string, string> = {
  marketingLandingPage: "ssg",
  productPageMillionsOfSkus: "isr",
  personalisedAccountDashboard: "ssr",
  searchResultsForSeo: "ssr",
  internalAdminTool: "csr",
};
const truth = ["ssg", "isr", "ssr", "ssr", "csr"];
console.log(`${Object.values(answers).filter((a, i) => a === truth[i]).length}/5`);
```

Reasonable alternatives exist (a personalised dashboard can be a static shell plus client fetching, or RSC with streaming); what matters is the justification: SEO needs, freshness, personalisation, cost and time to first byte. The Next.js track covers the App Router implementations of each: [strategies and dynamic triggers](/learn/nextjs/04-rendering/01-strategies-and-dynamic-triggers), [ISR](/learn/nextjs/04-rendering/02-isr), [PPR and Cache Components](/learn/nextjs/04-rendering/04-ppr-and-cache-components) and the [rendering-strategy decisions drill](/learn/nextjs/10-interview-prep/02-rendering-strategy-decisions).

## Exercise: estimate the bundle budget

A route's budget is 170 KB of compressed JavaScript. Given the chunk sizes (KB, compressed), return the chunks that should be lazy-loaded, largest first, until the eager total fits. Only chunks marked `lazyOk` may be deferred.

```ts exercise id=bundle-budget
type Chunk = { name: string; kb: number; lazyOk: boolean };
function toDefer(chunks: Chunk[], budget: number): string[] {
  // TODO: greedily defer the largest lazyOk chunks until total <= budget
  return [];
}
const chunks: Chunk[] = [
  { name: "react-dom", kb: 45, lazyOk: false }, { name: "app-shell", kb: 30, lazyOk: false },
  { name: "chart-lib", kb: 90, lazyOk: true }, { name: "date-lib", kb: 20, lazyOk: true },
  { name: "rich-editor", kb: 60, lazyOk: true }, { name: "table", kb: 25, lazyOk: true },
];
console.log(toDefer(chunks, 170).join(","));
```

```text expect id=bundle-budget
chart-lib,rich-editor
```

```ts solution id=bundle-budget
type Chunk = { name: string; kb: number; lazyOk: boolean };
function toDefer(chunks: Chunk[], budget: number): string[] {
  let total = chunks.reduce((t, c) => t + c.kb, 0);
  const out: string[] = [];
  for (const c of chunks.filter(c => c.lazyOk).sort((a, b) => b.kb - a.kb)) {
    if (total <= budget) break;
    out.push(c.name);
    total -= c.kb;
  }
  return out;
}
const chunks: Chunk[] = [
  { name: "react-dom", kb: 45, lazyOk: false }, { name: "app-shell", kb: 30, lazyOk: false },
  { name: "chart-lib", kb: 90, lazyOk: true }, { name: "date-lib", kb: 20, lazyOk: true },
  { name: "rich-editor", kb: 60, lazyOk: true }, { name: "table", kb: 25, lazyOk: true },
];
console.log(toDefer(chunks, 170).join(","));
```

## Interview check

**Q: How do you choose between CSR, SSR, SSG and RSC for a page?**
> By SEO needs, personalisation, data freshness, interactivity and cost: static and shared content is SSG/ISR, personalised or fresh indexed content is SSR (streamed), app-like private screens can be CSR, and RSC reduces client JS wherever components need no interactivity.

**Q: Where does each kind of state live in your design?**
> Server data in a query cache keyed by inputs, shareable view state in the URL, global client state in a small store, local UI state in components, form state in a form library or form actions.

**Q: How do you keep a real-time dashboard responsive?**
> Coalesce socket messages per frame, patch the query cache, isolate widgets with Suspense/error boundaries and memo, virtualise tables, use transitions for heavy re-renders, and pause updates for hidden tabs.

**Q: How do you enforce performance over time?**
> Budgets in CI (bundle size per route, Lighthouse CI), RUM Web Vitals with alerts, profiling in reviews of hot paths, and ownership of each budget by a team.

**Q: What would you say about team and delivery concerns as a lead?**
> Module boundaries matching team ownership, a shared design system and lint rules, feature flags and incremental rollout, observability (error and performance monitoring), and an ADR trail for decisions such as Redux vs a server-state library.
