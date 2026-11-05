---
title: Module Federation in depth
description: Hosts, remotes, exposes, containers and the share scope; how shared dependencies are negotiated (singleton, requiredVersion, strictVersion, eager); and a faithful version-negotiation simulation.
minutes: 20
objectives:
  - Configure a host and a remote with ModuleFederationPlugin (name, filename, remotes, exposes, shared)
  - Explain the container interface (init, get) and the share scope
  - Predict which version of a shared dependency is used for singleton and non-singleton shares
  - Diagnose "Shared module is not available for eager consumption" and version-mismatch warnings
---

## Explain it like I'm 10

Module Federation is a webpack feature that lets one app load code from another app at runtime, and lets them share libraries like React so they are not downloaded twice.

**Picture it:** two houses on a street sharing one lawnmower. Before borrowing, they agree: "we will use whichever mower is newest, as long as it is at least version 2." If one needs a mower that must be exactly version 3, and only version 2 is there, they get a warning or bring their own.

**Tiny example:** the host app needs React 18.2 and a remote offers 18.3. With `singleton: true` and a required range of `^18.0.0`, both use 18.3, one copy. If the remote required `^17`, you would get a warning, or an error with `strictVersion`.

Sharing needs an async start, so the app's real code is loaded after negotiation; that is the "bootstrap" file.

**Words to know:**
- **Host**: the app that loads others.
- **Remote**: the app that exposes modules for others.
- **exposes**: the list of modules a remote shares.
- **Container**: the object a remote provides for loading its modules.
- **Share scope**: the shared registry of library versions.
- **singleton**: only one copy allowed.
- **requiredVersion / strictVersion / eager**: allowed range / error on mismatch / bundle it into the first chunk.

## The model

Module Federation (webpack 5, 2020) lets a build expose modules that **another independently deployed build loads at runtime** as if they were local imports.

- **Remote**: a build that exposes modules through a **container** entry (usually `remoteEntry.js`).
- **Host**: a build that consumes remotes. Any build can be both.
- **Shared**: dependencies (React, the router, the design system) that containers agree to share through a **share scope** instead of each loading its own copy.

```js
// checkout/webpack.config.js (remote)
const { ModuleFederationPlugin } = require("webpack").container;
new ModuleFederationPlugin({
  name: "checkout",
  filename: "remoteEntry.js",
  exposes: { "./CartPage": "./src/CartPage.tsx", "./MiniCart": "./src/MiniCart.tsx" },
  shared: {
    react: { singleton: true, requiredVersion: "^18.2.0" },
    "react-dom": { singleton: true, requiredVersion: "^18.2.0" },
    "@acme/design-system": { singleton: true, requiredVersion: "^4.0.0" },
    "date-fns": { requiredVersion: "^3.0.0" },          // not a singleton: multiple versions allowed
  },
});

// shell/webpack.config.js (host)
new ModuleFederationPlugin({
  name: "shell",
  remotes: { checkout: "checkout@https://cdn.acme.com/checkout/remoteEntry.js" },
  shared: { react: { singleton: true, requiredVersion: "^18.3.0" }, "react-dom": { singleton: true, requiredVersion: "^18.3.0" } },
});

// shell code
const CartPage = React.lazy(() => import("checkout/CartPage"));
```

`requiredVersion` defaults to the range in the build's own `package.json`, so in practice you often write `shared: { react: { singleton: true } }` and the version comes from dependencies.

## What happens at runtime

```text
1. shell's entry starts; bootstrap is async (import("./bootstrap")) so shared deps can be negotiated
2. shell registers its own shared versions into the share scope "default":
     scope.react = { "18.3.1": { from: "shell", get: () => load react from shell's chunks } }
3. import("checkout/CartPage") triggers loading remoteEntry.js -> global container `checkout`
4. await checkout.init(scope)   -> checkout ADDS its versions: scope.react["18.2.0"] = { from: "checkout" }
5. const factory = await checkout.get("./CartPage"); const mod = factory();
6. when CartPage imports react, checkout's consume-shared module picks a version from the scope
```

## The negotiation rules (webpack 5)

For each consumer of a shared module:

- **Non-singleton**: use the **highest version in the scope that satisfies** the consumer's `requiredVersion`. If none satisfies, use the consumer's **own bundled fallback** (so two versions can coexist). With `strictVersion: true` and no fallback (`import: false`), it throws.
- **Singleton**: there can be only one instance. The **highest version registered in the scope** is used by everyone, satisfied or not. If it does not satisfy a consumer's `requiredVersion`, webpack logs a **warning** ("Unsatisfied version ... of shared singleton module ..."), or **throws** if that consumer set `strictVersion: true`.
- `strictVersion` defaults to `true` when there is a local fallback and the share is not a singleton; otherwise `false`.
- `eager: true` puts the shared module into the initial chunk instead of an async one, so it is available synchronously. Without an async bootstrap boundary and without `eager`, you get **"Shared module is not available for eager consumption"**.
- `shareScope` names the scope (default `"default"`); `shareKey` renames the key; `import: false` means "never bundle a fallback, the host must provide it".

```js run
// --- minimal semver ---
const parse = v => v.split(".").map(Number);
const cmp = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
function satisfies(v, range) {
  if (range.startsWith("^")) {           // same leftmost non-zero part, and >= base
    const base = range.slice(1), [M, m] = parse(base), [vM, vm] = parse(v);
    if (cmp(v, base) < 0) return false;
    return M > 0 ? vM === M : vM === 0 && vm === m;
  }
  if (range.startsWith("~")) {           // same major.minor, >= base
    const base = range.slice(1), [M, m] = parse(base), [vM, vm] = parse(v);
    return cmp(v, base) >= 0 && vM === M && vm === m;
  }
  return cmp(v, range) === 0;
}

// --- share scope negotiation, following webpack 5's rules ---
function negotiate(scope, consumer) {
  const { pkg, requiredVersion, singleton, strictVersion = !singleton && consumer.fallback !== undefined } = consumer;
  const versions = Object.keys(scope[pkg] ?? {}).sort(cmp);
  if (singleton) {
    const v = versions.at(-1);
    if (!satisfies(v, requiredVersion)) {
      if (strictVersion) return `${consumer.name}: ERROR unsatisfied singleton ${pkg}@${v} (needs ${requiredVersion})`;
      return `${consumer.name}: uses ${pkg}@${v} from ${scope[pkg][v]}  WARNING needs ${requiredVersion}`;
    }
    return `${consumer.name}: uses ${pkg}@${v} from ${scope[pkg][v]}`;
  }
  const ok = versions.filter(v => satisfies(v, requiredVersion));
  if (ok.length) return `${consumer.name}: uses ${pkg}@${ok.at(-1)} from ${scope[pkg][ok.at(-1)]}`;
  if (consumer.fallback) return `${consumer.name}: uses own fallback ${pkg}@${consumer.fallback}`;
  return `${consumer.name}: ERROR no ${pkg} satisfies ${requiredVersion}`;
}

const scope = {
  react: { "18.3.1": "shell", "18.2.0": "checkout", "17.0.2": "legacy-account" },
  "date-fns": { "3.6.0": "shell", "2.30.0": "legacy-account" },
};
const consumers = [
  { name: "shell", pkg: "react", requiredVersion: "^18.3.0", singleton: true },
  { name: "checkout", pkg: "react", requiredVersion: "^18.2.0", singleton: true },
  { name: "legacy-account", pkg: "react", requiredVersion: "^17.0.0", singleton: true },
  { name: "legacy-account(strict)", pkg: "react", requiredVersion: "^17.0.0", singleton: true, strictVersion: true },
  { name: "checkout", pkg: "date-fns", requiredVersion: "^3.0.0", fallback: "3.3.1" },
  { name: "legacy-account", pkg: "date-fns", requiredVersion: "^2.29.0", fallback: "2.30.0" },
  { name: "search", pkg: "date-fns", requiredVersion: "^4.1.0", fallback: "4.1.0" },
];
consumers.forEach(c => console.log(negotiate(scope, c)));
```

Read the output carefully, it is the interview answer:

- Everyone gets React 18.3.1 because a singleton takes the highest registered version. The legacy app that needs 17 gets a **warning** and runs on 18 anyway (possibly broken), unless it opted into `strictVersion`, in which case loading **fails fast**.
- `date-fns` is not a singleton, so each consumer gets the best satisfying version, and `search` falls back to its own bundled 4.1.0. Two or three copies are downloaded, which is fine for a stateless utility and wrong for React.

> Simplifications: real semver also handles prereleases, `x` ranges, `||`, `>=` and `0.0.x` carets; webpack's tie-breaking between equal versions from different containers prefers an already-loaded one, then compares container names. Also note the scope only contains containers that have **initialised so far**: a remote loaded later can register a higher singleton version too late to win, which is why some teams pin the host as the provider with `import: false` in remotes.

```js exercise id=negotiate
// Implement pickShared(scope, req). scope: { version: provider }. req: { range, singleton, strict, fallback }.
// Return "<version>@<provider>", "fallback@<version>", "warn:<version>@<provider>" (singleton unsatisfied,
// not strict), or "error". Ranges are only caret (^) here; implement satisfiesCaret for majors > 0.
function satisfiesCaret(v, range) {
  // TODO: same major, and v >= base
  return false;
}
function pickShared(scope, req) {
  // TODO
  return "error";
}
const scope = { "18.2.0": "shell", "18.3.1": "cart", "17.0.2": "old" };
console.log(pickShared(scope, { range: "^18.0.0", singleton: true }));
console.log(pickShared(scope, { range: "^17.0.0", singleton: true }));
console.log(pickShared(scope, { range: "^17.0.0", singleton: true, strict: true }));
console.log(pickShared(scope, { range: "^17.0.1", singleton: false, fallback: "17.0.2" }));
console.log(pickShared(scope, { range: "^19.0.0", singleton: false, fallback: "19.1.0" }));
console.log(pickShared(scope, { range: "^19.0.0", singleton: false }));
```

```text expect id=negotiate
18.3.1@cart
warn:18.3.1@cart
error
17.0.2@old
fallback@19.1.0
error
```

```js solution id=negotiate
const cmp = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
function satisfiesCaret(v, range) {
  const base = range.slice(1);
  return v.split(".")[0] === base.split(".")[0] && cmp(v, base) >= 0;
}
function pickShared(scope, req) {
  const versions = Object.keys(scope).sort(cmp);
  if (req.singleton) {
    const v = versions.at(-1);
    if (satisfiesCaret(v, req.range)) return `${v}@${scope[v]}`;
    return req.strict ? "error" : `warn:${v}@${scope[v]}`;
  }
  const ok = versions.filter(v => satisfiesCaret(v, req.range));
  if (ok.length) return `${ok.at(-1)}@${scope[ok.at(-1)]}`;
  return req.fallback ? `fallback@${req.fallback}` : "error";
}
const scope = { "18.2.0": "shell", "18.3.1": "cart", "17.0.2": "old" };
console.log(pickShared(scope, { range: "^18.0.0", singleton: true }));
console.log(pickShared(scope, { range: "^17.0.0", singleton: true }));
console.log(pickShared(scope, { range: "^17.0.0", singleton: true, strict: true }));
console.log(pickShared(scope, { range: "^17.0.1", singleton: false, fallback: "17.0.2" }));
console.log(pickShared(scope, { range: "^19.0.0", singleton: false, fallback: "19.1.0" }));
console.log(pickShared(scope, { range: "^19.0.0", singleton: false }));
```

## The async bootstrap boundary

```js
// src/index.js
import("./bootstrap");          // async boundary: lets webpack init share scopes before React is needed

// src/bootstrap.js
import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
createRoot(document.getElementById("root")).render(<App />);
```

Without it, `react` is needed synchronously at startup, before any negotiation, and you get "Shared module is not available for eager consumption". The alternative, `eager: true`, puts React into the host's initial chunk; that is fine for the host but should not be set in remotes, or each remote ships React in its `remoteEntry`.

## Interview check

**Q: How does Module Federation avoid loading two copies of React?**
> React is declared `shared` with `singleton: true` in every container. Containers register their bundled versions into a shared scope during `init`, and every consumer of a singleton uses the single highest registered version. Version ranges only produce warnings (or errors with `strictVersion`), never a second copy.

**Q: What do `singleton`, `requiredVersion` and `strictVersion` do?**
> `singleton` allows only one instance in the scope. `requiredVersion` is the acceptable range (default from package.json). `strictVersion` turns an unsatisfied range from a warning (or silent fallback) into a runtime error, failing fast instead of running on an incompatible version.

**Q: What does "Shared module is not available for eager consumption" mean?**
> A shared module was needed synchronously in the initial chunk before share scopes were initialised. Add an async boundary (`import("./bootstrap")`) or mark that share `eager: true` in the host.

**Q: Two remotes share `date-fns` with different majors. What happens?**
> Without `singleton`, each consumer gets the highest scope version satisfying its range, otherwise its own fallback, so two versions coexist. That costs bytes but is safe for stateless libraries. For stateful libraries (React, router, styled-components, a store) you need a singleton and a coordinated upgrade.

**Q: What is in `remoteEntry.js`?**
> The container: a small runtime exposing `init(shareScope)` and `get(moduleName)`, the map of exposed modules to their chunk ids, and the list of shared modules the container can provide. Exposed modules and shared fallbacks live in separate chunks loaded on demand.
