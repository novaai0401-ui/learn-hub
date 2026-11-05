---
title: Module Federation 2.0, runtime remotes and pitfalls
description: The MF 2.0 runtime and manifest, choosing remote URLs at runtime, resilience when a remote is down, type sharing, and the classic failures (duplicate React, invalid hook call, CSS leaks, publicPath).
minutes: 17
objectives:
  - Describe what Module Federation 2.0 adds (runtime package, manifest, runtime plugins, type hints, bundler-agnostic support)
  - Resolve remotes at runtime from a registry, with canary overrides and a last-known-good fallback
  - Explain and fix duplicate React ("Invalid hook call"), CSS leakage and publicPath issues
---

## Explain it like I'm 10

Module Federation 2.0 adds a runtime library and a manifest file, so apps can decide which remotes to load while running. This lesson also covers the classic ways federation goes wrong.

**Picture it:** a TV that reads a channel guide each morning instead of having channels fixed at the factory. If a channel is off air, the TV shows a "back soon" card instead of going blank. But if two remote controls fight over the same TV, things go haywire, like two Reacts on one page.

**Tiny example:** a registry says checkout lives at `checkout/4.2.1/mf-manifest.json`. To roll back, you change the registry to `4.2.0` without rebuilding the host. If 4.2.1 fails to load, the loader retries, then tries the last-known-good version, and finally an error boundary shows a fallback. If the remote bundles its own React, hooks break with "invalid hook call".

**Words to know:**
- **MF 2.0**: the newer federation runtime and tooling.
- **Manifest**: a file describing a remote's modules and shared libraries.
- **Runtime remote**: a remote URL chosen while the app runs.
- **Registry**: a service mapping remote names to versions and URLs.
- **Error boundary**: a React component that catches rendering errors and shows a fallback.
- **Invalid hook call**: React's error, often from two copies of React.
- **CSS leak**: one MFE's styles affecting another.

## Module Federation 2.0

Module Federation 2.0 (2024, the `@module-federation/*` packages maintained by the original author and ByteDance's web infra team) decouples federation from webpack internals:

- **`@module-federation/enhanced`**: a drop-in `ModuleFederationPlugin` for webpack, with the same plugin for **Rspack** (built-in), plus `@module-federation/vite`, and integrations for Rsbuild and Modern.js (Next.js is a special case, see below).
- **`@module-federation/runtime`**: register and load remotes **from code** rather than only from build config.
- **`mf-manifest.json`**: a manifest describing exposes, shared deps and asset lists, so a host can preload a remote's chunks and CSS, and devtools can inspect it.
- **Runtime plugins**: hooks around loading (`beforeInit`, `beforeRequest`, `afterResolve`, `onLoad`, `errorLoadRemote`, `beforeLoadShare`, `resolveShare`, `createScript`, `fetch`...) for retries, fallbacks, auth headers and custom share resolution.
- **Type hints (`dts`)**: remotes publish generated `.d.ts` archives that hosts download in dev, so `import("checkout/CartPage")` is typed.

```js
import { createInstance } from "@module-federation/runtime";
// createInstance() is the recommended entry point. The older global init()/loadRemote() exports still exist,
// but init() is documented as "use with caution": it may reuse and merge into an existing instance.

const mf = createInstance({
  name: "shell",
  remotes: [{ name: "checkout", entry: "https://cdn.acme.com/checkout/4.2.1/mf-manifest.json" }],
  shared: { react: { version: "18.3.1", scope: "default", lib: () => React, shareConfig: { singleton: true, requiredVersion: "^18.3.0" } } },
  plugins: [RetryPlugin({ retryTimes: 2 })],   // from @module-federation/retry-plugin (see its docs for options)
});
const { default: CartPage } = await mf.loadRemote("checkout/CartPage");
mf.registerRemotes([{ name: "search", entry: "https://cdn.acme.com/search/2.9.0/mf-manifest.json" }]);   // add remotes later
await mf.preloadRemote([{ nameOrAlias: "search" }]);                                                       // warm chunks and CSS
```

## Next.js App Router and Vite

**Next.js.** `@module-federation/nextjs-mf` was built for the **Pages Router** and webpack. It does not support the App Router (React Server Components, streaming and the server/client module graph do not fit MF's client-side container model), and Turbopack, the default bundler since Next.js 16, has no Module Federation support. In November 2024 the Module Federation team announced the plugin's end of active development (Pages Router fixes and community PRs only), and by 2026 it is being phased out. Practical consequences for an App Router platform:

- Compose Next.js apps by **path** with multi-zones (lesson 06) or edge rewrites; federate only **client components** loaded inside a client boundary at runtime from a remote built with Rspack/webpack (`@module-federation/runtime` with `createInstance`, in a `"use client"` component, `ssr: false`).
- Or let a non-Next host (Rsbuild/Modern.js, Vite, plain webpack) own the federated shell and treat Next.js apps as zones.
- Never assume a federated remote can be a Server Component: the remote's code arrives in the browser at runtime, after the server render.

**Vite.** `@module-federation/vite` implements MF 2.0 for Vite (it generates `remoteEntry.js` and a manifest, and interoperates with webpack and Rspack remotes through the shared runtime):

```ts
// vite.config.ts of a remote
import { federation } from "@module-federation/vite";
export default defineConfig({
  plugins: [react(), federation({
    name: "checkout",
    filename: "remoteEntry.js",
    exposes: { "./CartPage": "./src/CartPage.tsx" },
    shared: { react: { singleton: true }, "react-dom": { singleton: true } },
  })],
  build: { target: "esnext" },          // top-level await in the generated entry
});
```

Caveats: Vite's dev server serves unbundled ESM, so remotes in dev behave differently from the production build (test federation against `vite build && vite preview`), and the `base`/public path must be absolute or `"auto"`-equivalent so a host on another origin can load the remote's chunks. Older community plugins (`@originjs/vite-plugin-federation`) predate MF 2.0 and do not interoperate with webpack containers as fully.

## Runtime remotes and a registry

Hard-coding `checkout@https://.../remoteEntry.js` in the host's build couples the host build to remote locations. Most large platforms use a **remote registry**: a JSON document per environment, served by a config service, that maps remote names to **immutable, versioned URLs**. Deploying a remote is: upload its assets, then flip its entry in the registry. Rollback is flipping it back.

```json
{ "env": "prod",
  "remotes": {
    "checkout": { "url": "https://cdn.acme.com/checkout/4.2.1/mf-manifest.json", "lastGood": "https://cdn.acme.com/checkout/4.2.0/mf-manifest.json" },
    "search":   { "url": "https://cdn.acme.com/search/2.9.0/mf-manifest.json" } } }
```

```js run
// Load remotes from a registry with canary overrides, retries and a last-known-good fallback.
const registry = {
  checkout: { url: "cdn/checkout/4.2.1", lastGood: "cdn/checkout/4.2.0" },
  search: { url: "cdn/search/2.9.0" },
  reviews: { url: "cdn/reviews/1.4.0", lastGood: "cdn/reviews/1.3.9" },
};
const network = {                     // simulated CDN: url -> attempts that fail before success
  "cdn/checkout/4.2.1": 0, "cdn/checkout/4.2.0": 0, "cdn/checkout/4.3.0-canary": 1,
  "cdn/search/2.9.0": 0, "cdn/reviews/1.4.0": Infinity, "cdn/reviews/1.3.9": 0,
};
const attempts = {};
async function fetchEntry(url) {
  attempts[url] = (attempts[url] || 0) + 1;
  if (!(url in network) || attempts[url] <= network[url]) throw new Error("ScriptExternalLoadError " + url);
  return { url, get: m => `${m} from ${url}` };
}
async function loadRemote(name, module, { overrides = {}, retries = 1 } = {}) {
  const candidates = [overrides[name] ?? registry[name].url, registry[name].lastGood].filter(Boolean);
  for (const url of candidates) {
    for (let i = 0; i <= retries; i++) {
      try { return (await fetchEntry(url)).get(module); } catch {}
    }
  }
  return `${name}/${module}: fallback UI (remote unavailable)`;
}
console.log(await loadRemote("checkout", "./CartPage"));
console.log(await loadRemote("checkout", "./CartPage", { overrides: { checkout: "cdn/checkout/4.3.0-canary" } }));
console.log(await loadRemote("reviews", "./Stars"));
console.log(await loadRemote("search", "./Box", { overrides: { search: "cdn/search/9.9.9" }, retries: 0 }));
```

In React, the last line of defence is an **error boundary around each remote** plus `Suspense`, so a failing remote shows a fallback instead of unmounting the whole shell.

```js exercise id=registry
// Implement resolveUrl(registry, name, ctx): ctx = { env, query } where query may contain
// "mf-override=<name>@<url>" pairs separated by "&". Overrides are honoured ONLY when env !== "prod".
// Otherwise return registry[env][name], or "missing" if absent.
function resolveUrl(registry, name, ctx) {
  // TODO
  return "missing";
}
const registry = {
  prod: { checkout: "cdn/checkout/4.2.1" },
  staging: { checkout: "cdn/checkout/4.3.0", search: "cdn/search/3.0.0" },
};
console.log(resolveUrl(registry, "checkout", { env: "prod", query: "mf-override=checkout@http://localhost:3001" }));
console.log(resolveUrl(registry, "checkout", { env: "staging", query: "a=1&mf-override=checkout@http://localhost:3001" }));
console.log(resolveUrl(registry, "search", { env: "staging", query: "mf-override=checkout@x" }));
console.log(resolveUrl(registry, "search", { env: "prod", query: "" }));
```

```text expect id=registry
cdn/checkout/4.2.1
http://localhost:3001
cdn/search/3.0.0
missing
```

```js solution id=registry
function resolveUrl(registry, name, ctx) {
  if (ctx.env !== "prod") {
    for (const pair of ctx.query.split("&")) {
      const [k, v] = pair.split("=");
      if (k === "mf-override" && v) {
        const at = v.indexOf("@");
        if (v.slice(0, at) === name) return v.slice(at + 1);
      }
    }
  }
  return registry[ctx.env]?.[name] ?? "missing";
}
const registry = {
  prod: { checkout: "cdn/checkout/4.2.1" },
  staging: { checkout: "cdn/checkout/4.3.0", search: "cdn/search/3.0.0" },
};
console.log(resolveUrl(registry, "checkout", { env: "prod", query: "mf-override=checkout@http://localhost:3001" }));
console.log(resolveUrl(registry, "checkout", { env: "staging", query: "a=1&mf-override=checkout@http://localhost:3001" }));
console.log(resolveUrl(registry, "search", { env: "staging", query: "mf-override=checkout@x" }));
console.log(resolveUrl(registry, "search", { env: "prod", query: "" }));
```

Why not in prod: a URL override that loads arbitrary script is an XSS vector. Gate it to non-prod or to authenticated staff with an allow-listed origin.

## Pitfalls

**Duplicate React / "Invalid hook call".** Hooks read the current dispatcher from the React module instance that rendered the component. If a remote's component imports its *own* React copy while the host's `react-dom` renders it, the remote's `useState` sees no dispatcher and throws "Invalid hook call". Causes: React not listed in `shared` in one container, `singleton` missing, a remote with `eager: true` React, a design-system package that bundles React instead of making it a `peerDependency`, or `react` and `react-dom` versions negotiated separately. Detect it in the browser with `window.__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers.size > 1`, or by checking the network panel for two React chunks.

**Singleton too late.** The scope only knows containers that have initialised. If the host loads React before a remote with a higher version initialises, the host's React wins and the remote gets a warning.

**CSS leakage and ordering.** Global CSS from one MFE restyles another; two copies of the design system's CSS fight on specificity. Use CSS Modules or a prefix per MFE, a shared singleton design system, and CSS layers (`@layer reset, ds, app`).

**publicPath.** A remote's chunks must load from the remote's origin, not the host's. Use `publicPath: "auto"` in remotes (derived from the `remoteEntry.js` script URL).

**Cache-busting remoteEntry.** `remoteEntry.js` must not be cached for long (it is the mutable pointer); its chunks are hashed and immutable. With a registry of versioned URLs, each remote entry URL is itself immutable.

**Global singletons other than React.** Routers, styled-components, React Query clients, i18n instances and stores also need `singleton` or a host-provided instance.

## Interview check

**Q: What does Module Federation 2.0 add over webpack 5's built-in plugin?**
> A standalone runtime (`@module-federation/runtime`) to register and load remotes from code, a manifest with assets for preloading and devtools, runtime plugin hooks for retries and custom share resolution, generated type hints for remotes, and support across webpack, Rspack, Vite and others.

**Q: Why use a remote registry instead of hard-coded remote URLs?**
> Remote deploys and rollbacks become a config flip without rebuilding the host, environments get different remote versions, canaries can target a subset of users, and URLs point to immutable versioned assets that cache forever.

**Q: A remote throws "Invalid hook call" only when loaded in the shell. Diagnose.**
> Two Reacts: the remote's components use a different React instance than the `react-dom` rendering them. Check `shared` config in both containers (singleton for react and react-dom), check no package bundles React instead of peer-depending on it, check `eager` settings, and inspect the network panel or the devtools hook's renderer count.

**Q: How do you keep the shell alive when a remote is down?**
> Retry the entry load, fall back to a last-known-good version from the registry, then render a fallback via an error boundary around the remote (with Suspense for loading). Alert on remote load failure rates per remote and version.

**Q: How do you get TypeScript types for a federated module?**
> MF 2.0's `dts` option generates and serves type archives from the remote and downloads them in the host's dev build. Alternatives are publishing a small `@acme/checkout-types` package or declaring `declare module "checkout/CartPage"` by hand, which drifts.
