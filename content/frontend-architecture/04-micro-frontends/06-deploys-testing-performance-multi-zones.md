---
title: Independent deploys, testing, performance and Next.js multi-zones
description: Versioning contracts between host and remotes, a can-i-deploy check, testing layers for MFEs, performance pitfalls and budgets, and composing Next.js apps with multi-zones.
minutes: 18
objectives:
  - Version the contracts between shell and MFEs and gate deploys with a compatibility check
  - Lay out a test strategy for MFEs (in isolation, contract, integrated e2e in an environment)
  - Measure and budget MFE performance (duplicate dependencies, request counts, waterfalls)
  - Configure Next.js multi-zones and explain hard vs soft navigation between zones
---

## Explain it like I'm 10

Independent releases are the point of micro-frontends, but they bring new risks: a new version might break what another piece expects, extra libraries slow pages, and errors become harder to trace. This lesson covers checks for all of that, plus Next.js multi-zones.

**Picture it:** a relay race where each runner trains alone. Before race day, each runner checks the baton handover matches what the next runner expects (contract). The coach weighs everyone's kit so nobody carries extra (performance budget). Multi-zones are like separate race tracks joined by one entrance gate, each route sent to the right track.

**Tiny example:** the checkout remote wants to release 5.0.0, which changes `CartPage` to version 3.0.0. A can-i-deploy check asks every live consumer what it expects. The shell still needs `CartPage` `^2.0.0`, so the deploy is blocked. The fix is expand and contract: offer the new page alongside the old one, move the shell over, then remove the old one later.

**Words to know:**
- **Contract**: the agreed interface between host and remote.
- **Can-i-deploy**: a check that a version is compatible with what is live.
- **Performance budget**: a size or speed limit enforced in CI.
- **Multi-zones**: Next.js's way of serving several apps under one domain by path.
- **Observability**: being able to see errors and performance per MFE.
- **Release tag**: labelling errors with the version that caused them.

## Deploy pipeline per MFE

```text
 PR -> lint, unit, component tests, build, contract tests (provider side)
 main -> build once -> upload immutable assets to cdn/<mfe>/<version>/
      -> deploy to staging registry -> integrated smoke e2e in staging shell
      -> can-i-deploy (contracts vs what prod consumers expect)
      -> prod registry flip (canary %: 5 -> 25 -> 100) with error-rate and Web Vitals gates
      -> rollback = flip registry to lastGood (seconds, no rebuild)
```

On a Kubernetes/OpenShift platform the remote assets are usually static files on a CDN or an nginx container per MFE; the "deploy" that matters is the registry change, which a Tekton or Harness pipeline step performs after checks.

## Contracts and compatibility

The contracts between a shell and a remote are: exposed module names and their props, events published/consumed with payload versions, shared dependency ranges, and routes. Version each contract with semver and record which version each consumer expects.

```js run
// can-i-deploy: is a new remote version compatible with every consumer currently in prod?
const prod = {
  shell:   { consumes: { "checkout/CartPage": "^2.0.0", "event:cart:updated": "^1.0.0" } },
  account: { consumes: { "event:cart:updated": "^1.2.0" } },
};
const candidate = { name: "checkout", version: "5.0.0",
  provides: { "checkout/CartPage": "3.0.0", "event:cart:updated": "1.3.0" } };

const major = v => Number(v.split(".")[0]);
const gte = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return true; };
const caret = (v, r) => major(v) === major(r.slice(1)) && gte(v, r.slice(1));

const problems = [];
for (const [consumer, { consumes }] of Object.entries(prod))
  for (const [contract, range] of Object.entries(consumes))
    if (contract in candidate.provides && !caret(candidate.provides[contract], range))
      problems.push(`${consumer} needs ${contract} ${range}, candidate provides ${candidate.provides[contract]}`);
console.log(problems.length ? "BLOCKED\n" + problems.join("\n") : "OK to deploy");
```

The fix for a breaking change is **expand and contract**: expose `./CartPageV3` alongside `./CartPage`, deploy, migrate the shell, then remove the old export in a later release.

```js exercise id=can-deploy
// Implement canIDeploy(prod, candidate) returning "OK" or the sorted list of blocking consumer names
// joined by ",". A consumer blocks if it consumes a contract the candidate provides with an
// incompatible caret range, OR consumes a contract that the candidate used to provide
// (present in candidate.removed) and no longer does.
const major = v => Number(v.split(".")[0]);
const gte = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return true; };
const caret = (v, r) => major(v) === major(r.slice(1)) && gte(v, r.slice(1));
function canIDeploy(prod, candidate) {
  // TODO
  return "OK";
}
const prod = {
  shell: { consumes: { "search/Box": "^1.0.0" } },
  home: { consumes: { "search/Suggest": "^1.1.0" } },
  admin: { consumes: { "search/Box": "^1.2.0" } },
};
console.log(canIDeploy(prod, { provides: { "search/Box": "1.4.0", "search/Suggest": "1.1.5" }, removed: [] }));
console.log(canIDeploy(prod, { provides: { "search/Box": "1.1.0" }, removed: ["search/Suggest"] }));
```

```text expect id=can-deploy
OK
admin,home
```

```js solution id=can-deploy
const major = v => Number(v.split(".")[0]);
const gte = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return true; };
const caret = (v, r) => major(v) === major(r.slice(1)) && gte(v, r.slice(1));
function canIDeploy(prod, candidate) {
  const blocked = new Set();
  for (const [consumer, { consumes }] of Object.entries(prod))
    for (const [contract, range] of Object.entries(consumes)) {
      if (candidate.removed.includes(contract)) blocked.add(consumer);
      else if (contract in candidate.provides && !caret(candidate.provides[contract], range)) blocked.add(consumer);
    }
  return blocked.size ? [...blocked].sort().join(",") : "OK";
}
const prod = {
  shell: { consumes: { "search/Box": "^1.0.0" } },
  home: { consumes: { "search/Suggest": "^1.1.0" } },
  admin: { consumes: { "search/Box": "^1.2.0" } },
};
console.log(canIDeploy(prod, { provides: { "search/Box": "1.4.0", "search/Suggest": "1.1.5" }, removed: [] }));
console.log(canIDeploy(prod, { provides: { "search/Box": "1.1.0" }, removed: ["search/Suggest"] }));
```

## Testing MFEs

| Layer | What | Where |
|---|---|---|
| Unit and component | the MFE's own logic and components, shared deps real | MFE pipeline |
| **Standalone dev/test harness** | the MFE mounted in a minimal fake shell (mock auth, mock bus) | MFE pipeline, Storybook |
| **Contract tests** | exposed module props/exports, event payload schemas, BFF APIs (Pact or JSON Schema) | both provider and consumer pipelines, results in a broker |
| **Integrated e2e** | a few critical journeys across MFEs (search, add to cart, pay) with Playwright | against the staging shell + registry, after deploy, and as synthetic checks in prod |
| Visual regression | DS consistency | MFE pipeline |

Avoid the trap of a huge cross-team e2e suite that every deploy must pass: it re-creates the release train. Keep integrated e2e to a handful of journeys and rely on contracts.

## Performance pitfalls

- **Duplicate dependencies**: check every remote's shared config and the network panel; budget "bytes of duplicated packages" in CI by analysing each remote's stats file.
- **Waterfalls**: shell JS -> registry JSON -> remoteEntry -> exposed chunk -> its CSS -> data fetch. Preload the registry inline in the HTML, use MF 2.0 manifests to preload chunks and CSS, and start data fetches in parallel with code.
- **Too many remotes on one page**: each adds a container runtime, requests and negotiation. Page-level slices are cheaper than ten widget remotes.
- **Per-MFE budgets**: each team owns a JS budget for its route and a Web Vitals SLO measured by RUM with the MFE name as an attribute.

## Next.js multi-zones

Multi-zones compose several Next.js apps under one domain by path. The main app rewrites paths to the other zones; each zone serves its own assets under a distinct `assetPrefix`.

```js
// main app: next.config.js
module.exports = {
  async rewrites() {
    return [
      { source: "/blog", destination: `${process.env.BLOG_DOMAIN}/blog` },
      { source: "/blog/:path+", destination: `${process.env.BLOG_DOMAIN}/blog/:path+` },
      { source: "/blog-static/:path+", destination: `${process.env.BLOG_DOMAIN}/blog-static/:path+` },
    ];
  },
};
// blog zone: next.config.js
module.exports = { assetPrefix: "/blog-static" };   // so its /_next assets do not collide with main's
```

- Navigation **within** a zone is a soft (client-side) navigation. Navigation **between** zones is a **hard navigation** (full page load): use `<a href>` rather than `next/link` across zones (Next.js docs recommend plain anchors for cross-zone links).
- Each zone deploys independently and uses its own Next.js version, but shared chrome (header, footer) must come from a shared package, so changing it means redeploying every zone.
- It is server/edge composition at the route level: excellent for SEO and LCP, no runtime dependency sharing, and the cost is a full page load between zones.
- Since Next.js 15 a zone no longer needs its own `beforeFiles` rewrite for `/<assetPrefix>/_next/*`; older versions did. For dynamic routing decisions (a migration behind a feature flag) use `proxy.js` (the Next.js 16 name for middleware) returning `NextResponse.rewrite(...)`; static `rewrites` are cheaper. Paths must be unique per zone: two zones serving `/blog` is a routing conflict.
- Server Actions across zones: the main domain differs from the zone's own host, so list it in `experimental.serverActions.allowedOrigins` in the zone.

### Simulating zone routing

How a request travels: the browser asks the main app's origin; the main app's rewrites (checked in order) proxy matching paths, **including the zone's asset prefix**, to the zone's deployment; everything else is served by the main app. Inside a zone, `next/link` soft-navigates; a link to another zone must be a plain `<a>`, which triggers a full document load.

```js run
const zones = {
  main: { domain: "https://main.internal", assetPrefix: "" },
  blog: { domain: "https://blog.internal", assetPrefix: "/blog-static", paths: ["/blog"] },
  dashboard: { domain: "https://dash.internal", assetPrefix: "/dash-static", paths: ["/dashboard"] },
};
// rewrites in the main app, generated from the zone table (same shape as next.config.js rewrites)
const rewrites = Object.entries(zones).filter(([, z]) => z.paths).flatMap(([, z]) => [
  ...z.paths.flatMap(p => [{ source: p, destination: z.domain + p }, { source: p + "/:path+", destination: z.domain + p + "/:path+" }]),
  { source: z.assetPrefix + "/:path+", destination: z.domain + z.assetPrefix + "/:path+" },
]);
function matchRewrite(path) {
  for (const r of rewrites) {
    if (r.source.endsWith("/:path+")) {
      const base = r.source.slice(0, -"/:path+".length);
      if (path.startsWith(base + "/") && path.length > base.length + 1)
        return r.destination.replace(":path+", path.slice(base.length + 1));
    } else if (path === r.source) return r.destination;
  }
  return zones.main.domain + path;            // no rewrite: the main zone serves it
}
const zoneOf = path => Object.entries(zones).find(([, z]) => z.paths?.some(p => path === p || path.startsWith(p + "/")))?.[0] ?? "main";
function navigate(from, to) { return zoneOf(from) === zoneOf(to) ? "soft (client-side, next/link)" : "HARD (full page load, use <a>)"; }

for (const p of ["/", "/pricing", "/blog", "/blog/2026/zones", "/blog-static/_next/static/chunks/app.js", "/_next/static/chunks/main.js", "/dashboard/settings", "/blogger"])
  console.log(`${p.padEnd(42)} -> ${matchRewrite(p)}`);
console.log("/blog/a -> /blog/b:       ", navigate("/blog/a", "/blog/b"));
console.log("/pricing -> /blog:        ", navigate("/pricing", "/blog"));
console.log("/dashboard -> /dashboard/x:", navigate("/dashboard", "/dashboard/x"));
```

Note `/blogger` stays on the main zone (segment boundaries matter) and the blog's JavaScript is fetched from `/blog-static/_next/...` on the **main** origin, which proxies it; without the asset prefix, the blog's `/_next/static/...` requests would hit the main app and 404.

```js exercise id=zones
// Implement routeRequest(zones, path) returning "<zone> <url>":
// zones: { name: { domain, assetPrefix, paths } } where the zone named "main" has no paths and catches everything.
// A path belongs to a zone if it equals one of its paths or starts with path + "/", OR it starts with
// the zone's assetPrefix + "/". The URL is zone.domain + path. Also implement linkKind(zones, from, to):
// "Link" when both paths belong to the same zone (by page paths, not asset prefixes), otherwise "a".
function routeRequest(zones, path) {
  // TODO
  return "";
}
function linkKind(zones, from, to) {
  // TODO
  return "Link";
}
const zones = {
  main: { domain: "https://www.acme.com", assetPrefix: "" },
  shop: { domain: "https://shop.vercel.app", assetPrefix: "/shop-static", paths: ["/shop", "/cart"] },
  docs: { domain: "https://docs.internal", assetPrefix: "/docs-static", paths: ["/docs"] },
};
["/", "/shop/shoes", "/cart", "/shop-static/_next/static/x.js", "/docs", "/docsearch", "/_next/static/y.js"]
  .forEach(p => console.log(routeRequest(zones, p)));
console.log(linkKind(zones, "/shop/a", "/cart"), linkKind(zones, "/", "/docs/intro"), linkKind(zones, "/about", "/pricing"));
```

```text expect id=zones
main https://www.acme.com/
shop https://shop.vercel.app/shop/shoes
shop https://shop.vercel.app/cart
shop https://shop.vercel.app/shop-static/_next/static/x.js
docs https://docs.internal/docs
main https://www.acme.com/docsearch
main https://www.acme.com/_next/static/y.js
Link a Link
```

```js solution id=zones
const pageZone = (zones, path) => Object.keys(zones).find(n => zones[n].paths?.some(p => path === p || path.startsWith(p + "/"))) ?? "main";
function routeRequest(zones, path) {
  const byAsset = Object.keys(zones).find(n => zones[n].assetPrefix && path.startsWith(zones[n].assetPrefix + "/"));
  const zone = byAsset ?? pageZone(zones, path);
  return `${zone} ${zones[zone].domain}${path}`;
}
function linkKind(zones, from, to) {
  return pageZone(zones, from) === pageZone(zones, to) ? "Link" : "a";
}
const zones = {
  main: { domain: "https://www.acme.com", assetPrefix: "" },
  shop: { domain: "https://shop.vercel.app", assetPrefix: "/shop-static", paths: ["/shop", "/cart"] },
  docs: { domain: "https://docs.internal", assetPrefix: "/docs-static", paths: ["/docs"] },
};
["/", "/shop/shoes", "/cart", "/shop-static/_next/static/x.js", "/docs", "/docsearch", "/_next/static/y.js"]
  .forEach(p => console.log(routeRequest(zones, p)));
console.log(linkKind(zones, "/shop/a", "/cart"), linkKind(zones, "/", "/docs/intro"), linkKind(zones, "/about", "/pricing"));
```

## Observability for micro-frontends

With one deployable, "the error rate went up after the deploy" points to one team. With twelve MFEs on a page, every signal must say **which MFE and which version** produced it, or alerts page the wrong team.

- **Attribute every event**: errors, RUM beacons, logs and traces carry `mfe` and `mfeVersion` (from the registry entry that was loaded, or a build-time constant), plus the shell version. Sentry: one project per MFE, or `scope.setTag("mfe", ...)` inside each remote's error boundary; for errors thrown outside a boundary, map stack frame URLs (`cdn.acme.com/checkout/4.2.1/...`) to the owning MFE.
- **Error boundaries per remote** report with the remote's tags and render a fallback, so one MFE's crash is counted against it and does not blank the page.
- **Remote load telemetry**: time and outcome of every remote/registry load (MF runtime hooks `errorLoadRemote`, `afterResolve`, `onLoad`), alerted as an SLO per remote ("remote load success over 99.9%").
- **Web Vitals attributed to an MFE**: INP attribution (`interactionTarget`) and LoAF script URLs tell you whose code made an interaction slow; LCP element ownership tells you whose region painted last.
- **Release markers per MFE** on dashboards, so a regression lines up with the deploy that caused it, and canary analysis compares the new version's error and vitals rates against the old one.
- **Trace propagation**: each MFE calls its own BFF with `traceparent`, so front-end spans join back-end traces per team.

```js exercise id=mfe-alerts
// Attribute errors to MFEs and decide whom to page. errors: { url, count } where url is the top stack frame's
// script URL like "https://cdn.acme.com/<mfe>/<version>/<file>"; URLs not on cdn.acme.com belong to "third-party";
// anything else on the CDN that does not have that shape belongs to "shell".
// baseline: { "<mfe>": errorsPerHourBefore }. Implement alerts(errors, baseline, factor): sum counts per
// "<mfe>@<version>", then report "<mfe>@<version> <count> (baseline <b>)" for each MFE whose total count is
// more than factor x its baseline (missing baseline = 0, so any errors alert). Never page "third-party".
// Sort by count desc.
function alerts(errors, baseline, factor) {
  // TODO
  return [];
}
const errors = [
  { url: "https://cdn.acme.com/checkout/4.3.0/512.a1.js", count: 120 },
  { url: "https://cdn.acme.com/checkout/4.3.0/main.js", count: 30 },
  { url: "https://cdn.acme.com/search/2.9.0/main.js", count: 8 },
  { url: "https://cdn.acme.com/shell.77aa.js", count: 5 },
  { url: "https://tags.vendor.com/t.js", count: 400 },
  { url: "https://cdn.acme.com/reviews/1.4.0/main.js", count: 3 },
];
alerts(errors, { checkout: 20, search: 10, shell: 10 }, 2).forEach(l => console.log(l));
```

```text expect id=mfe-alerts
checkout@4.3.0 150 (baseline 20)
reviews@1.4.0 3 (baseline 0)
```

```js solution id=mfe-alerts
function alerts(errors, baseline, factor) {
  const totals = {};
  for (const { url, count } of errors) {
    const u = new URL(url);
    let key;
    if (u.hostname !== "cdn.acme.com") key = "third-party";
    else {
      const [mfe, version, file] = u.pathname.slice(1).split("/");
      key = file ? `${mfe}@${version}` : "shell";
    }
    totals[key] = (totals[key] ?? 0) + count;
  }
  return Object.entries(totals)
    .filter(([k]) => k !== "third-party")
    .map(([k, n]) => ({ k, n, b: baseline[k.split("@")[0]] ?? 0 }))
    .filter(({ n, b }) => n > factor * b)
    .sort((a, b) => b.n - a.n)
    .map(({ k, n, b }) => `${k} ${n} (baseline ${b})`);
}
const errors = [
  { url: "https://cdn.acme.com/checkout/4.3.0/512.a1.js", count: 120 },
  { url: "https://cdn.acme.com/checkout/4.3.0/main.js", count: 30 },
  { url: "https://cdn.acme.com/search/2.9.0/main.js", count: 8 },
  { url: "https://cdn.acme.com/shell.77aa.js", count: 5 },
  { url: "https://tags.vendor.com/t.js", count: 400 },
  { url: "https://cdn.acme.com/reviews/1.4.0/main.js", count: 3 },
];
alerts(errors, { checkout: 20, search: 10, shell: 10 }, 2).forEach(l => console.log(l));
```

The noisiest source (400 third-party errors) pages nobody, which is right: it goes to a triage queue for the team that owns the tag, while the checkout regression after version 4.3.0 pages checkout.

## Interview check

**Q: How do you deploy one MFE without breaking the others?**
> Version its contracts (exports, props, events, shared ranges), run a can-i-deploy check against what production consumers expect, upload immutable versioned assets, flip a registry entry with a canary and automatic rollback on error-rate or Web Vitals regressions, and use expand-and-contract for breaking changes.

**Q: What tests do you run for an MFE, and where?**
> Unit and component tests plus a standalone harness in the MFE's own pipeline, contract tests for exposed modules, events and APIs on both sides, visual regression against the design system, and only a few integrated cross-MFE e2e journeys in staging and as synthetic monitors in prod.

**Q: Your MFE platform's LCP regressed by 800 ms. Where do you look?**
> The request chain (shell, registry, remoteEntry, exposed chunk, CSS, data), duplicate shared dependencies, eager loading of remotes not needed above the fold, and whether data fetching waits for code. Fix with inline registry, manifest-driven preloading, parallel data fetching, and route-level composition.

**Q: What are Next.js multi-zones and their main trade-off?**
> Several Next.js apps served under one domain by path, joined by rewrites in a main app, each with its own `assetPrefix` and independent deploys. The trade-off is that navigation between zones is a full page load and shared UI must be duplicated via packages.

**Q: What is expand and contract for a front-end contract?**
> Add the new version of an export, event or prop alongside the old one, deploy the provider, migrate consumers at their own pace, verify through telemetry that the old one is unused, then remove it. It turns a breaking change into a sequence of compatible deploys.
