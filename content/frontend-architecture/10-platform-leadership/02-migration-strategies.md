---
title: Migration strategies
description: Running large front-end migrations safely (strangler fig, incremental adoption, codemods, flags and dual-running), with playbooks for Webpack to Vite or Rspack, CRA to Next.js, and monolith to micro-frontends.
minutes: 18
objectives:
  - Choose between big-bang and incremental migrations and justify it
  - Route traffic between old and new implementations by path and by percentage with stable bucketing
  - Lay out concrete playbooks for Webpack to Vite/Rspack, CRA to Next.js and monolith to MFEs
  - Measure and communicate migration progress
---

## Explain it like I'm 10

A migration moves a large app from an old tool or framework to a new one. Doing it safely means moving gradually, keeping the old one working, and being able to switch back.

**Picture it:** moving house one room at a time while still living there. You move the kitchen first, check the oven works, then the bedroom. A hallway sign tells visitors which rooms are in the new house. If the new kitchen floods, you cook in the old one until it is fixed.

**Tiny example:** moving from Create React App to Next.js. A proxy sends `/blog` to the new Next.js app and everything else to the old app. A feature flag lets 5 percent of users try the new version. A codemod rewrites hundreds of imports automatically.

**Words to know:**
- **Migration**: moving from an old system to a new one.
- **Strangler fig**: gradually replacing a system route by route.
- **Incremental adoption**: introducing the new tool piece by piece.
- **Codemod**: a script that rewrites code automatically.
- **Feature flag**: a switch that turns code on for some users.
- **Dual-running**: old and new running side by side.
- **Rollback**: returning to the old version.

## Principles

1. **Incremental beats big-bang.** Rewrites stall feature work for months and usually ship late with regressions. Prefer migrations where old and new run side by side and every step is releasable.
2. **Strangler fig** (Martin Fowler): put a routing layer in front, move one slice at a time to the new system, and delete the old one when nothing routes to it.
3. **Automate the mechanical part** with codemods (jscodeshift, ts-morph, `@next/codemod`, `npx storybook migrate`), and lint rules that ban the old way in new code ("no new usages").
4. **Measure before and after**: build times, bundle size, Web Vitals, error rates. A migration that does not move a metric someone cares about is hard to fund.
5. **Make progress visible**: a burndown of remaining old usages, published weekly.

## Routing old and new

```js run
// Strangler router: longest-prefix route rules, plus a percentage rollout with stable user bucketing.
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
const rules = [
  { prefix: "/", target: "legacy" },
  { prefix: "/account", target: "next", percent: 100 },
  { prefix: "/search", target: "next", percent: 20 },      // canary: 20 percent of users
];
function route(path, userId) {
  const rule = rules.filter(r => path === r.prefix || path.startsWith(r.prefix.endsWith("/") ? r.prefix : r.prefix + "/") || r.prefix === "/")
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];
  if (rule.percent === undefined || rule.percent === 100) return rule.target;
  const bucket = fnv(`${rule.prefix}:${userId}`) % 100;    // same user always lands in the same bucket
  return bucket < rule.percent ? rule.target : "legacy";
}
const users = Array.from({ length: 1000 }, (_, i) => `user-${i}`);
const share = users.filter(u => route("/search", u) === "next").length / users.length;
console.log(`/account/orders -> ${route("/account/orders", "user-1")}`);
console.log(`/accounting     -> ${route("/accounting", "user-1")}  (prefix match respects segment boundaries)`);
console.log(`/search share on new stack: ${(share * 100).toFixed(1)}%`);
console.log(`stable: ${users.every(u => route("/search", u) === route("/search", u))}`);
```

Stable bucketing matters: a user flipping between old and new on each request sees inconsistent UI and corrupts A/B comparisons. Hash the user (or a cookie id), and salt by rule so different rollouts are independent. In practice this lives in the CDN/edge (rewrites), an ingress (nginx/OpenShift routes), or a feature-flag service.

```js exercise id=strangler
// Implement serve(rules, path): rules map path prefixes to "legacy" or "new". Return the target of the
// longest matching prefix, where a prefix matches if path equals it or starts with prefix + "/".
// "/" matches everything. Also return "new" for "/_next/..." assets regardless of rules.
function serve(rules, path) {
  // TODO
  return "legacy";
}
const rules = { "/": "legacy", "/blog": "new", "/blog/archive": "legacy", "/shop": "new" };
["/", "/blog", "/blog/2026/hello", "/blog/archive/2019", "/blogger", "/shop/cart", "/_next/static/chunk.js"]
  .forEach(p => console.log(`${p} -> ${serve(rules, p)}`));
```

```text expect id=strangler
/ -> legacy
/blog -> new
/blog/2026/hello -> new
/blog/archive/2019 -> legacy
/blogger -> legacy
/shop/cart -> new
/_next/static/chunk.js -> new
```

```js solution id=strangler
function serve(rules, path) {
  if (path.startsWith("/_next/")) return "new";
  const matches = Object.keys(rules).filter(p => p === "/" || path === p || path.startsWith(p + "/"));
  matches.sort((a, b) => b.length - a.length);
  return rules[matches[0]];
}
const rules = { "/": "legacy", "/blog": "new", "/blog/archive": "legacy", "/shop": "new" };
["/", "/blog", "/blog/2026/hello", "/blog/archive/2019", "/blogger", "/shop/cart", "/_next/static/chunk.js"]
  .forEach(p => console.log(`${p} -> ${serve(rules, p)}`));
```

## Playbook: Webpack to Vite (or Rspack)

1. **Decide the target**: Rspack if the config is large, uses many webpack plugins or Module Federation (config mostly carries over); Vite for simpler SPAs wanting the dev-server model.
2. **Inventory** loaders and plugins and map each to an equivalent (SVGR, CSS Modules, env handling, aliases, `DefinePlugin`), and find webpack-only features: `require.context` (Vite: `import.meta.glob`), `process.env` (Vite: `import.meta.env` with `VITE_` prefix), CommonJS in source.
3. **Run both** builds in CI for a while; compare bundle output and run e2e against both.
4. **Switch dev first** (lower risk, immediate DX win), then production after parity checks (bundle size, CWV in canary).
5. **Measure**: cold start, HMR latency, CI build time, bundle size.

## Playbook: Create React App to Next.js

CRA was officially deprecated in February 2025; the React team recommends a framework or a build tool such as Vite.

1. Wrap the CRA app as a single catch-all client route in Next.js (`app/[[...slug]]/page.tsx` rendering the existing router with SSR disabled for that component); ship it. Nothing changed for users.
2. Replace `REACT_APP_*` env vars with `NEXT_PUBLIC_*`, move `public/` assets, and switch to `next/font` and `next/image` gradually.
3. Move routes one at a time from the client router to the App Router, starting with public content pages that benefit from SSR/SSG (SEO, LCP).
4. Introduce Server Components and server-side data fetching per route; delete client-side fetching for those routes.
5. Remove the catch-all when the last route moves.

## Playbook: monolith to micro-frontends

1. Confirm the reason (team autonomy, independent deploys) with an ADR; agree on what stays in the shell.
2. Build the **platform first**: shell, remote registry, shared singletons, design system, auth and event-bus services, CI templates, observability per MFE.
3. Extract the **least coupled, highest-churn** domain first (often account or a self-contained feature), using the strangler router or a Module Federation remote mounted at its route.
4. Define contracts (props, events, routes) and add contract tests and can-i-deploy.
5. Repeat per domain; resist splitting below the team level.

## Communicating

- One-page plan: why, success metrics, phases, what teams must do and by when, support offered (codemods, office hours, pairing).
- Burndown dashboards (remaining webpack-only features, remaining CRA routes, imports of the old DS).
- Celebrate deletions: removing the old path is the actual finish line.

## Interview check

**Q: Would you rewrite our legacy front end from scratch?**
> Rarely. A rewrite freezes features, rediscovers forgotten requirements and lands late. I would use a strangler approach: a routing layer, new slices built on the new stack one by one, each releasable, measured, with the old code deleted as routes move.

**Q: How do you roll out a new implementation of a page to 10 percent of users safely?**
> Route by a stable hash of a user or cookie id salted by the rollout name, at the edge or via a feature flag, with metrics (errors, CWV, conversion) split by variant, automatic rollback thresholds, and a quick kill switch.

**Q: How would you migrate a big webpack app to Vite?**
> Inventory loaders, plugins and webpack-only APIs, map them, run both builds in CI with output comparison and e2e on both, switch the dev server first, then production behind a canary, and measure build time, HMR and bundle size. If the config is very custom or uses Module Federation, consider Rspack for a lower-risk path.

**Q: How do you migrate CRA to Next.js incrementally?**
> Mount the existing SPA inside a Next.js catch-all client route, ship, then move routes to the App Router one at a time starting with SEO-relevant pages, adopt Server Components and server data fetching per route, and remove the catch-all at the end.

**Q: How do you keep a migration from stalling halfway?**
> Clear success metrics and an owner, codemods for the mechanical parts, lint rules preventing new old-style code, a visible burndown, time allocated in team roadmaps, and a dated plan to remove the old path, because the dual-running state is the most expensive one.
