---
title: Release management for micro-frontends
description: Independent deployability, runtime composition with Module Federation and import maps, version manifests, shared dependency compatibility, caching, and per-MFE rollback.
minutes: 17
objectives:
  - Design a pipeline where each micro-frontend deploys independently
  - Manage runtime version manifests, cache headers and rollback per micro-frontend
  - Check shared dependency compatibility before release
---

## Explain it like I'm 10

Micro-frontends split one website into pieces owned by different teams, such as the header, the cart and the product page. The goal is that each team can release its piece independently, while the pieces are put together in the browser at runtime.

Think of a school noticeboard where each class owns one section. Each class can swap its own poster any time without asking the others. A master list says which poster version each section currently shows, so if one class puts up a bad poster, you just change that line on the list back.

Tiny example: a version manifest says {cart: 3.2.0, header: 1.9.1}. The shell app reads it and loads each piece with Module Federation or an import map. The cart team promotes 3.3.0 by updating the manifest. It breaks, so they roll back by setting cart to 3.2.0 again, with no rebuild of anything else. Shared libraries like React must stay compatible versions.

Words to know:
- **Micro-frontend (MFE)**: an independently deployed part of a web UI.
- **Shell / host**: the app that loads the pieces.
- **Runtime composition**: combining pieces in the browser when the page loads.
- **Module Federation / import maps**: ways to load remote code at runtime.
- **Version manifest**: a file listing the current version of each piece.
- **Shared dependency**: a library like React used by many pieces.

## The goal: independent deploys

A micro-frontend (MFE) architecture is only worth its cost if each team can **build, test and release its MFE without a coordinated release** of the shell. That requires **runtime composition**: the shell discovers which version of each MFE to load at runtime, not at build time.

| Composition | Mechanism | Independent deploy? |
|---|---|---|
| Build-time (npm packages) | Shell depends on `@acme/checkout@1.4.0` | No - shell must rebuild |
| Runtime: Module Federation (webpack 5, Rspack, `@module-federation/enhanced`) | Shell loads `remoteEntry.js` of each remote | Yes |
| Runtime: import maps / SystemJS (single-spa) | Map module names to URLs | Yes |
| Server/edge composition | ESI, Next.js multi-zones, rewrites | Yes, per route/zone |

## The version manifest

Never hard-code remote URLs in the shell build. Serve a manifest that the shell fetches at startup:

```json
{
  "checkout": "https://cdn.example.com/checkout/2.3.1/remoteEntry.js",
  "search":   "https://cdn.example.com/search/5.0.0/remoteEntry.js",
  "account":  "https://cdn.example.com/account/1.9.4/remoteEntry.js"
}
```

Release of an MFE = upload versioned immutable assets to `/<mfe>/<version>/`, run contract and smoke tests of the shell with the new remote, then **update the manifest entry**. Rollback = point the entry back. Per environment manifests (dev/qa/prod) give promotion, and you can canary by serving a different manifest to a cohort (cookie or header at the edge).

Caching rules:

| Asset | Cache-Control |
|---|---|
| Versioned bundles `/checkout/2.3.1/*.js` (content-hashed) | `public, max-age=31536000, immutable` |
| `remoteEntry.js` at a versioned path | long cache is fine (immutable path) |
| `remoteEntry.js` at an unversioned "latest" path | `no-cache` (revalidate) - avoid this pattern |
| The manifest | `no-cache` or very short max-age |
| Shell HTML | `no-cache` |

## Shared dependencies

Module Federation `shared` with `singleton: true` for React, React DOM, the router and the design system ensures one copy at runtime. With `requiredVersion` (`^18.2.0`) the runtime warns (or errors with `strictVersion: true`) when the loaded version does not satisfy a remote. A React major upgrade therefore **is** a coordinated release: plan it as a platform event, or allow a period where the shell provides both.

```js
// webpack.config.js of the checkout remote (static, for reference)
new ModuleFederationPlugin({
  name: "checkout",
  filename: "remoteEntry.js",
  exposes: { "./CheckoutPage": "./src/CheckoutPage" },
  shared: {
    react: { singleton: true, requiredVersion: "^18.2.0" },
    "react-dom": { singleton: true, requiredVersion: "^18.2.0" },
    "@acme/design-system": { singleton: true, requiredVersion: "^4.0.0" },
  },
});
```

Pipeline per MFE:

```text
PR:   lint/test/build -> contract tests against shell API (props/events) -> deploy to preview URL -> shell e2e with manifest override
main: build once -> upload /checkout/<version>/ -> update dev manifest -> e2e -> promote: update qa then prod manifest (canary cohort first)
```

## Simulation: manifest promotion and rollback

```js run
const history = { prod: [] };
let prod = { checkout: "2.3.0", search: "5.0.0" };
function release(mfe, version) { history.prod.push({ ...prod }); prod = { ...prod, [mfe]: version }; console.log(`release ${mfe}@${version}:`, JSON.stringify(prod)); }
function rollback() { prod = history.prod.pop(); console.log("rollback:", JSON.stringify(prod)); }
release("checkout", "2.3.1");
release("search", "5.1.0");
rollback(); // only search reverts; checkout keeps 2.3.1
```

## Exercise: shared singleton compatibility

The shell provides `provided` versions. Each remote declares `requiredVersion` caret ranges. Implement `check(provided, remotes)` returning lines `"<remote>: ok"` or `"<remote>: <pkg> needs <range>, shell has <version>"` (one line per conflict, packages in declaration order). Caret rules: `^X.Y.Z` with X>0 allows `>=X.Y.Z <(X+1).0.0`; with X=0 allows `>=0.Y.Z <0.(Y+1).0`.

```js exercise id=mf-shared
function satisfiesCaret(version, range) {
  // TODO
  return true;
}
function check(provided, remotes) {
  // TODO
  return [];
}
const provided = { react: "18.3.1", "react-dom": "18.3.1", "@acme/design-system": "4.2.0", "@acme/flags": "0.4.2" };
const remotes = {
  checkout: { react: "^18.2.0", "@acme/design-system": "^4.0.0" },
  search: { react: "^19.0.0", "react-dom": "^19.0.0" },
  account: { "@acme/design-system": "^4.3.0", "@acme/flags": "^0.4.0" },
  promo: { "@acme/flags": "^0.5.0" },
};
console.log(check(provided, remotes));
```

```text expect id=mf-shared
[
  "checkout: ok",
  "search: react needs ^19.0.0, shell has 18.3.1",
  "search: react-dom needs ^19.0.0, shell has 18.3.1",
  "account: @acme/design-system needs ^4.3.0, shell has 4.2.0",
  "promo: @acme/flags needs ^0.5.0, shell has 0.4.2"
]
```

```js solution id=mf-shared
function satisfiesCaret(version, range) {
  const [a, b, c] = version.split(".").map(Number);
  const [x, y, z] = range.slice(1).split(".").map(Number);
  const gte = a > x || (a === x && (b > y || (b === y && c >= z)));
  if (!gte) return false;
  return x > 0 ? a === x : a === 0 && b === y;
}
function check(provided, remotes) {
  const out = [];
  for (const [remote, reqs] of Object.entries(remotes)) {
    const bad = Object.entries(reqs).filter(([pkg, range]) => !satisfiesCaret(provided[pkg], range));
    if (!bad.length) out.push(`${remote}: ok`);
    else bad.forEach(([pkg, range]) => out.push(`${remote}: ${pkg} needs ${range}, shell has ${provided[pkg]}`));
  }
  return out;
}
const provided = { react: "18.3.1", "react-dom": "18.3.1", "@acme/design-system": "4.2.0", "@acme/flags": "0.4.2" };
const remotes = {
  checkout: { react: "^18.2.0", "@acme/design-system": "^4.0.0" },
  search: { react: "^19.0.0", "react-dom": "^19.0.0" },
  account: { "@acme/design-system": "^4.3.0", "@acme/flags": "^0.4.0" },
  promo: { "@acme/flags": "^0.5.0" },
};
console.log(check(provided, remotes));
```

Run this check in each MFE's pipeline against the **prod** shell's provided versions before promotion; it is cheaper than discovering a duplicate React or a runtime "Invalid hook call" in production.

## Interview check

**Q: How do micro-frontends deploy independently?**
> Runtime composition: each MFE uploads versioned immutable assets and the shell loads them via a runtime manifest or import map, so releasing or rolling back one MFE is a manifest change, not a shell rebuild.

**Q: What should never be cached long in an MFE setup?**
> The manifest/import map, shell HTML and any unversioned entry file. Versioned, content-hashed bundles can be cached for a year with `immutable`.

**Q: How do you upgrade React across 12 MFEs?**
> It is a coordinated change because React is a shared singleton: align on a version, have remotes widen their ranges, release the shell providing the new version, then remotes adopt it; check compatibility in every pipeline.

**Q: How do you canary a micro-frontend?**
> Serve a manifest pointing to the new version to a cohort (cookie, header or percentage at the edge), monitor RUM errors and business metrics tagged by MFE version, then update the main manifest.

**Q: What tests run in an MFE's pipeline that would not exist in a monolith?**
> Contract tests for the shell-to-MFE interface (props, events, routes), shared dependency compatibility checks, and shell integration e2e with a manifest override pointing at the candidate version.
