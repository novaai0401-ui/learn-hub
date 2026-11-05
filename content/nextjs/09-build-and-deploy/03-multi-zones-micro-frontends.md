---
title: Micro-frontends with multi-zones
description: Splitting one domain across independently deployed Next.js apps, the routing and asset rules, and how it compares to Module Federation.
minutes: 14
objectives:
  - Configure zones with assetPrefix and rewrites
  - Explain soft vs hard navigation across zones and its UX cost
  - Compare multi-zones with Module Federation and package-based sharing
---

## Explain it like I'm 10

Multi-zones let several separate Next.js apps share one website address. Each app owns certain paths and is built and deployed by its own team. Moving between zones is a full page load. This is one way to do micro-frontends; Module Federation is another, which shares code at runtime instead, but its Next.js plugin only supports the older Pages Router.

Think of a shopping centre under one roof. The shoe shop and the toy shop are run by different owners, but customers walk in through the same entrance and just change shops.

Example: example.com/blog is served by the blog app, and example.com/shop by the shop app. Each uses its own assetPrefix so their files do not clash.

**Words to know**
- **Zone**: an independently deployed Next.js app owning some paths.
- **Micro-frontend**: splitting a front end into separately built parts.
- **assetPrefix / basePath**: settings that keep each zone's files and routes separate.
- **Rewrite**: routing a path to another zone's server.
- **Module Federation**: sharing JavaScript modules between apps at runtime.

## What a zone is

A **zone** is a normal Next.js app that owns a set of paths on a shared domain: e.g. `/` (marketing, default
zone), `/blog/*`, `/dashboard/*`. Each team builds and deploys its zone independently. To the user it is one site.

```js
// blog zone next.config.js
module.exports = { assetPrefix: "/blog-static" };   // its /_next assets live under /blog-static/_next/...
// (before Next 15 an extra beforeFiles rewrite for the assets was also needed)

// default (main) zone next.config.js - routes other zones' paths
async rewrites() {
  return [
    { source: "/blog", destination: `${process.env.BLOG_DOMAIN}/blog` },
    { source: "/blog/:path+", destination: `${process.env.BLOG_DOMAIN}/blog/:path+` },
    { source: "/blog-static/:path+", destination: `${process.env.BLOG_DOMAIN}/blog-static/:path+` },
  ];
}
```

Routing can instead live in an ingress/OpenShift route or API gateway (path-based routing), or in `proxy.ts`
for dynamic decisions (feature-flagged migrations).

Rules and consequences:
- A path belongs to exactly one zone (two zones serving `/blog` conflict).
- Navigation **within** a zone is soft; **across** zones it is a **hard** navigation (full load). Use a plain `<a>` for cross-zone links (`<Link>` would try a soft navigation and prefetch the wrong app). Group pages users move between often into the same zone.
- Shared header/footer: a shared package (design system) versioned in each zone; changes need redeploys of every zone, or accept drift.
- Server Actions across zones: add the main domain to `serverActions.allowedOrigins` in the zone.
- Cookies and auth: same domain, so a session cookie works across zones; validate it in each zone.

## Comparison

| Approach | Integration | Pros | Cons |
|---|---|---|---|
| **Multi-zones** | at the URL / HTTP level | independent deploys and Next versions, simple, officially documented | hard navigations between zones, duplicated shared UI, separate bundles |
| Module Federation (Webpack 5) | at runtime, in the browser | share components and singleton React across apps | `@module-federation/nextjs-mf` **never supported the App Router**: it is Pages Router only, and since its maintainers' end-of-life notice (GitHub issue, Nov 2024) it gets only small Pages Router fixes, with its CI tests planned to be removed around the end of 2026. It needs webpack, so it does not work with Turbopack (16 default); complex version coupling |
| Monorepo packages (Turborepo/Nx) | at build time | type safety, one bundle, soft navigation everywhere | coupled releases unless you version packages |
| iframes / Web Components | runtime isolation | strongest isolation | SEO, styling, a11y and performance costs |

A senior answer: multi-zones for team/deploy autonomy along URL boundaries; a monorepo with shared packages
for shared UI; avoid runtime federation with the App Router unless there is a very strong reason.

## Simulation: zone router

```typescript run
const zones = [
  { name: "blog", prefixes: ["/blog", "/blog-static"] },
  { name: "dashboard", prefixes: ["/dashboard", "/dash-static"] },
];
function zoneOf(path: string) {
  for (const z of zones) if (z.prefixes.some((p) => path === p || path.startsWith(p + "/"))) return z.name;
  return "main";
}
function nav(from: string, to: string) { return zoneOf(from) === zoneOf(to) ? "soft" : "hard"; }
for (const p of ["/", "/pricing", "/blog", "/blog/a", "/blog-static/_next/x.js", "/blogger", "/dashboard/settings"]) console.log(p.padEnd(26), zoneOf(p));
console.log("/blog/a -> /blog/b:", nav("/blog/a", "/blog/b"), "| /blog/a -> /pricing:", nav("/blog/a", "/pricing"));
```

## Exercise: detect conflicting zones

`conflicts(zones)` returns the prefixes claimed by more than one zone, sorted, or `"none"`.

```typescript exercise id=zone-conflicts
type Z = { name: string; prefixes: string[] };
function conflicts(zs: Z[]): string {
  // TODO
  return "none";
}
console.log(conflicts([{ name: "a", prefixes: ["/blog", "/docs"] }, { name: "b", prefixes: ["/docs", "/shop"] }, { name: "c", prefixes: ["/shop"] }]));
console.log(conflicts([{ name: "a", prefixes: ["/blog"] }, { name: "b", prefixes: ["/shop"] }]));
```

```text expect id=zone-conflicts
/docs,/shop
none
```

```typescript solution id=zone-conflicts
type Z = { name: string; prefixes: string[] };
function conflicts(zs: Z[]): string {
  const owners = new Map<string, Set<string>>();
  for (const z of zs) for (const p of z.prefixes) (owners.get(p) ?? owners.set(p, new Set()).get(p)!).add(z.name);
  const bad = [...owners].filter(([, s]) => s.size > 1).map(([p]) => p).sort();
  return bad.length ? bad.join(",") : "none";
}
console.log(conflicts([{ name: "a", prefixes: ["/blog", "/docs"] }, { name: "b", prefixes: ["/docs", "/shop"] }, { name: "c", prefixes: ["/shop"] }]));
console.log(conflicts([{ name: "a", prefixes: ["/blog"] }, { name: "b", prefixes: ["/shop"] }]));
```

## Interview check

**Q: How do multi-zones work?**
> Separate Next.js apps each own path prefixes on one domain; each sets an `assetPrefix`; a router (main app rewrites, ingress, or proxy) forwards each path to its zone. Navigation inside a zone is soft, across zones hard.

**Q: Why use `<a>` instead of `<Link>` for cross-zone links?**
> `<Link>` assumes the target is in the same app and would attempt client navigation and prefetch RSC from the wrong app; a plain anchor does a full navigation.

**Q: Multi-zones or Module Federation for the App Router?**
> Multi-zones: officially supported, works with Turbopack, independent deploys. Module Federation via `@module-federation/nextjs-mf` is Pages-Router-only (no App Router/RSC support at all), webpack-only, and in end-of-life maintenance since late 2024; it also couples React versions at runtime. Vercel points App Router users to multi-zones or its own microfrontends tooling instead.

**Q: How do you share the header across zones?**
> A versioned design-system package consumed by each zone (or a shared remote fragment fetched server-side). Accept that a header change needs each zone to redeploy, or keep it in the main zone.

**Q: What about auth and Server Actions across zones?**
> Same-domain cookies work for all zones; each zone still verifies the session. Server Actions invoked through the main domain need that origin in `serverActions.allowedOrigins`.
