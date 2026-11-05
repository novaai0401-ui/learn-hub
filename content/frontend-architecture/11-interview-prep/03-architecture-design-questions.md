---
title: Architecture design questions
description: How to run a front-end system design interview, with worked designs for a micro-frontend e-commerce platform, a design system for twenty teams, and a performance programme, plus back-of-envelope maths for bundles and CDN traffic.
minutes: 22
objectives:
  - Run a front-end design interview with a repeatable structure (requirements, constraints, architecture, deep dives, trade-offs, rollout)
  - Present worked designs for an MFE platform, a design system and a performance programme
  - Do back-of-envelope estimates for JS budgets, CDN egress and cache hit ratios
---

## Explain it like I'm 10

In a front-end system design interview, you are asked to design something big, like an online shop for ten teams, and talk through the structure, the trade-offs and the numbers.

**Picture it:** planning a theme park on paper. First you ask how many visitors and what rides. Then you sketch zones, paths and who runs each zone. Then you zoom into the trickiest ride. Then you check the maths: can the car park hold Saturday's crowd?

**Tiny example:** 1 million page views a day with 300 KB of JavaScript each, if nothing were cached, is 300 GB a day from the CDN. If 80 percent of visits use cached files, that drops to about 60 GB. Splitting by route so each page loads 150 KB halves it again.

**Words to know:**
- **System design interview**: an open design discussion about a large system.
- **Requirements**: what it must do and how well.
- **Back-of-envelope maths**: quick rough estimates.
- **CDN traffic**: data served by the content delivery network.
- **Design system**: shared components and tokens across teams.
- **Performance programme**: an ongoing effort with goals, budgets and owners.
- **Trade-off**: what each choice gains and costs.

## A structure that works

1. **Clarify requirements**: users, devices, SEO needs, logged-in vs public, scale (teams, routes, traffic), release cadence, compliance (accessibility, data residency), existing stack.
2. **Constraints and non-functional goals**: Core Web Vitals targets, availability, browser support policy, security (CSP, PCI for payments).
3. **High-level architecture**: rendering model per route (SSG, SSR/streaming, CSR), composition model, data flow (BFF, caching), delivery (CDN, edge), ownership boundaries.
4. **Deep dives** chosen with the interviewer: shared dependencies, routing, state, performance, testing, observability.
5. **Trade-offs and alternatives** you rejected and why.
6. **Rollout and migration** from today's system, and how you would measure success.

## Design 1: e-commerce platform for 10 teams

```text
                      CDN / edge (cache HTML for anonymous pages, route by path, A/B buckets)
                                         |
            +----------------------------+------------------------------+
            | /, /c/*, /p/*  (public, SEO)          | /account/*, /checkout/* (logged in)
            v                                        v
   Next.js app (SSG/ISR + streaming SSR,       Shell SPA (React) + Module Federation remotes
   Server Components) owned by browse teams    checkout, account, returns (MF 2.0, remote registry)
            |                                        |
            +------------- shared: design system (tokens as CSS variables, singleton),
                           auth SDK, analytics, event bus, i18n, feature flags
                                         |
                    BFFs per domain (GraphQL or REST) -> microservices
```

Key decisions and reasons:

- **Public pages server-rendered** for LCP and SEO; **logged-in areas** as federated remotes for team autonomy where SEO does not matter. Multi-zones (or edge rewrites) join them by path; cross-area navigation is a full page load, acceptable at the browse/checkout boundary.
- **Shared singletons**: React, router, DS, auth client. Others duplicated if needed. Upgrade windows quarterly.
- **Contracts**: exposed modules, events (versioned topics), routes in the registry; can-i-deploy in each pipeline.
- **Performance**: per-route JS budgets (for example 170 kB gzipped initial for product pages), image CDN, RUM per MFE.
- **Resilience**: error boundaries per remote, last-known-good registry entries, fragment timeouts for server composition.
- **Delivery on the platform**: each MFE has a Tekton/Harness pipeline producing immutable assets to object storage behind the CDN; an nginx or Next.js container on OpenShift/Kubernetes for SSR with HPA; the registry flip is a pipeline step with canary analysis.

## Design 2: a design system for 20 teams

- **Layers**: tokens (DTCG, Style Dictionary, CSS variables) -> headless behaviour (React Aria/Radix) -> styled components -> patterns/templates.
- **Distribution**: `@acme/tokens`, `@acme/react` packages with semver and changesets; as a MF singleton for MFEs.
- **Quality**: Storybook as the source of truth, interaction + axe + visual tests on every PR, contrast checks in the token build.
- **Governance**: core team, contribution model, RFCs for new components, two supported majors, codemods with every major, adoption metrics.
- **Theming**: semantic tokens remapped per brand and dark mode; runtime switching through attributes.

## Design 3: a performance programme

- Baseline CrUX and RUM by route and device; pick the top revenue routes.
- Set SLOs (p75 LCP 2.5 s, INP 200 ms, CLS 0.1 on mobile), budgets in CI, regression alerts per release.
- Platform levers: image component and CDN, font strategy, third-party governance (a tag review board, Partytown or deferred loading), SSR/streaming for LCP routes, route-level splitting, `scheduler.yield` patterns for INP.
- Report the business link (conversion by LCP bucket) quarterly.

## Back-of-envelope maths

```js run
// CDN egress and origin load for static assets.
const dailyUsers = 2_000_000, visitsPerUser = 1.6, newVisitorShare = 0.35;
const initialJsGz = 180e3, cssGz = 40e3, imagesPerVisit = 900e3;
const visits = dailyUsers * visitsPerUser;
const coldVisits = visits * newVisitorShare;            // empty cache: download JS + CSS
const assetBytes = coldVisits * (initialJsGz + cssGz) + visits * imagesPerVisit * 0.6;   // 40% of images cached
console.log(`visits/day: ${(visits / 1e6).toFixed(2)} M`);
console.log(`CDN egress/day: ${(assetBytes / 1e12).toFixed(2)} TB, per month ${(assetBytes * 30 / 1e12).toFixed(1)} TB`);
const cdnHitRatio = 0.97;
const peakRps = (visits * 25 / 86400) * 3;              // 25 requests per visit, peak = 3x average
console.log(`peak requests/s at edge: ${Math.round(peakRps)}, at origin: ${Math.round(peakRps * (1 - cdnHitRatio))}`);
// JS parse cost on a mid-range phone, assuming ~1 ms per 10 kB of uncompressed JS and 3.5x gzip ratio:
const parseMs = (initialJsGz * 3.5) / 10e3;
console.log(`approx parse/compile cost of initial JS on mid-range mobile: ${Math.round(parseMs)} ms`);
```

The constants are assumptions you state out loud; the interviewer cares that you know which variables matter (cache hit ratio, cold-visit share, compression, device CPU).

```js exercise id=budget
// Implement routeBudget(targetMs, rttMs, kbPerSecond, overheadMs): given a time budget for downloading the
// initial JS of a route over a slow connection (one new connection: 3 RTTs, then the transfer at kbPerSecond),
// minus a fixed overheadMs for HTML/CSS, return the maximum gzipped JS size in whole kB (floor).
// If nothing fits, return 0.
function routeBudget(targetMs, rttMs, kbPerSecond, overheadMs) {
  // TODO
  return 0;
}
console.log(routeBudget(3000, 150, 200, 800));
console.log(routeBudget(2000, 300, 100, 1200));
console.log(routeBudget(5000, 100, 400, 1000));
```

```text expect id=budget
350
0
1480
```

```js solution id=budget
function routeBudget(targetMs, rttMs, kbPerSecond, overheadMs) {
  const transferMs = targetMs - overheadMs - 3 * rttMs;
  if (transferMs <= 0) return 0;
  return Math.floor((transferMs / 1000) * kbPerSecond);
}
console.log(routeBudget(3000, 150, 200, 800));
console.log(routeBudget(2000, 300, 100, 1200));
console.log(routeBudget(5000, 100, 400, 1000));
```

## Interview check

**Q: Design the front end for an e-commerce site with ten teams. What do you clarify first?**
> Which pages need SEO and fast LCP (public browse pages) vs which are behind login, team and domain boundaries, release cadence and independence needs, traffic and device mix, browser support, compliance (accessibility, payments), and the existing stack and its pain points.

**Q: Why mix server rendering and Module Federation in one platform?**
> Public pages benefit from server-rendered HTML for LCP and SEO, where runtime federation adds cost; logged-in, highly interactive areas benefit from team-owned remotes and independent deploys. Path-based composition at the edge joins them.

**Q: How do you choose a JS budget for a route?**
> Work back from the LCP/INP target on the target device and network: available transfer time after connection setup and critical HTML/CSS, multiplied by throughput, then sanity-check parse and execution cost on a mid-range phone. Enforce it in CI and revisit with RUM.

**Q: What would you put in the shell versus in remotes?**
> Shell: routing of top-level prefixes, authentication, global chrome (header, navigation, toasts), shared services (flags, analytics, i18n, event bus), error boundaries and the remote registry. Remotes: domain features end to end, including their data fetching through their own BFF.

**Q: How would you present the rollout of your design?**
> As phases with measurable exits: platform foundations (shell, registry, DS, pipelines, observability), the first extracted domain behind a strangler route with canary, then the remaining domains in order of coupling and churn, with ADRs for key decisions and metrics (deploy frequency, lead time, CWV, error rates) reported throughout.
