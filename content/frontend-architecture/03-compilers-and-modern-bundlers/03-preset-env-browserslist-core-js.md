---
title: preset-env, browserslist and core-js
description: How @babel/preset-env picks syntax transforms from browserslist targets, how useBuiltIns with core-js 3 injects polyfills, and the trade-offs of differential and modern-only builds.
minutes: 14
objectives:
  - Explain the split between syntax transforms (Babel) and API polyfills (core-js)
  - Configure browserslist, preset-env targets, useBuiltIns usage vs entry, and corejs version
  - Compute the transforms and polyfills a target set needs
  - Argue for or against shipping legacy bundles
---

## Explain it like I'm 10

preset-env is a Babel setting that converts only the new JavaScript your target browsers do not understand. Browserslist is the list of those browsers. core-js adds missing built-in features, called polyfills.

**Picture it:** writing letters to grandparents and cousins. For grandparents, you avoid new slang and spell things out. For cousins, you write normally. Browserslist is your list of who will read it. Some things cannot be rephrased, like a new word with no old equivalent; for those you include a little dictionary page, a polyfill.

**Tiny example:** targets include an old browser without `?.`. preset-env rewrites `a?.b` into older code. Your code uses `Array.prototype.at`, which is a new built-in, not new syntax; with `useBuiltIns: "usage"`, core-js adds just that polyfill.

**Words to know:**
- **Syntax**: grammar, like arrow functions or `?.`, which can be rewritten.
- **API / built-in**: functions like `Promise` or `Array.at`, which need polyfills.
- **preset-env**: picks transforms based on targets.
- **Browserslist**: a shared list of supported browsers.
- **Polyfill**: code that adds a missing built-in.
- **core-js**: a large library of polyfills.
- **Differential build**: separate bundles for modern and old browsers.

## Syntax vs APIs

Two different gaps between your code and old browsers:

| Gap | Example | Fixed by |
|---|---|---|
| **Syntax** the parser does not know | `a?.b`, `x ?? y`, class fields, `async`/`await` | **transform plugins** that rewrite code (`@babel/preset-env`) |
| **APIs** that do not exist at runtime | `Array.prototype.at`, `Object.hasOwn`, `Promise.withResolvers`, `structuredClone` | **polyfills** that add the missing globals/methods (`core-js` 3) |

`preset-env` is a list of transform plugins plus compat data (`@babel/compat-data`). Given targets, it enables only the plugins some target needs. With `useBuiltIns`, it also rewrites polyfill imports.

## browserslist

One shared target definition is read by Babel, Autoprefixer/PostCSS, SWC (`env.targets`), Lightning CSS and others:

```text
# .browserslistrc
[production]
>0.5%, last 2 versions, Firefox ESR, not dead

[development]
last 1 chrome version
```

```bash
npx browserslist "> 0.5%, last 2 versions, not dead"   # print the resolved list
npx update-browserslist-db@latest                     # refresh caniuse-lite data (stale data = wrong targets)
```

`defaults` means `> 0.5%, last 2 versions, Firefox ESR, not dead`. Usage-based queries can drift as data changes; a fixed baseline (recent browserslist 4.x releases accept `baseline widely available` queries) or explicit minimum versions are more predictable for an enterprise SLA.

## useBuiltIns

```json
{
  "presets": [["@babel/preset-env", {
    "targets": "defaults",          // or omit to read browserslist
    "useBuiltIns": "usage",         // "entry" | "usage" | false
    "corejs": "3.38",               // pin the MINOR you installed so newer polyfills are known
    "bugfixes": true,               // transpile around specific engine bugs instead of whole features
    "modules": false                // leave ESM for the bundler (auto does this under babel-loader)
  }]]
}
```

| Mode | Behaviour |
|---|---|
| `false` | no polyfill handling |
| `"entry"` | you write `import "core-js/stable"` once; Babel replaces it with only the modules the **targets** need (regardless of usage) |
| `"usage"` | Babel adds `import "core-js/modules/es.array.at"` in each file that **uses** a feature some target lacks |

Library authors should not pollute globals: use `@babel/plugin-transform-runtime` with `corejs: 3` (ponyfills imported as local bindings) and helper deduplication, and leave global polyfilling to the application.

## Compute what the targets need

The compat numbers below are approximate first-supporting versions; real data lives in `@babel/compat-data` and `core-js-compat`.

```js run
const support = {           // feature -> first version per browser
  "transform-optional-chaining":       { chrome: 80, firefox: 74, safari: 13.1, kind: "syntax" },
  "transform-nullish-coalescing":      { chrome: 80, firefox: 72, safari: 13.1, kind: "syntax" },
  "transform-class-properties":        { chrome: 72, firefox: 69, safari: 14,   kind: "syntax" },
  "transform-async-to-generator":      { chrome: 55, firefox: 52, safari: 11,   kind: "syntax" },
  "es.array.at":                       { chrome: 92, firefox: 90, safari: 15.4, kind: "api" },
  "es.object.has-own":                 { chrome: 93, firefox: 92, safari: 15.4, kind: "api" },
  "es.promise.with-resolvers":         { chrome: 119, firefox: 121, safari: 17.4, kind: "api" },
};
function needed(targets, usedApis) {
  const plugins = [], polyfills = [];
  for (const [f, s] of Object.entries(support)) {
    const missing = Object.entries(targets).some(([b, v]) => v < s[b]);
    if (!missing) continue;
    if (s.kind === "syntax") plugins.push(f);
    else if (!usedApis || usedApis.includes(f)) polyfills.push(f);
  }
  return { plugins, polyfills };
}
const used = ["es.array.at"];     // what this codebase actually calls
console.log("legacy  ", needed({ chrome: 79, firefox: 78, safari: 13 }, used));
console.log("evergreen", needed({ chrome: 120, firefox: 121, safari: 17.4 }, used));
console.log("entry mode (all for targets)", needed({ chrome: 100, firefox: 100, safari: 16 }, null).polyfills);
```

```js exercise id=targets
// Implement minTargets(list): given browserslist-like strings "chrome 109", "safari 15.6",
// "chrome 120"... return an object with the LOWEST version per browser (what preset-env
// effectively compiles for). Then print which of the `support` features need transforming.
const support = {
  "optional-chaining": { chrome: 80, safari: 13.1 },
  "class-static-block": { chrome: 94, safari: 16.4 },
  "regexp-v-flag": { chrome: 112, safari: 17 },
};
function minTargets(list) {
  // TODO
  return {};
}
const t = minTargets(["chrome 120", "chrome 109", "safari 17.2", "safari 15.6"]);
console.log(t);
console.log(Object.keys(support).filter(f => Object.entries(t).some(([b, v]) => v < support[f][b])).join(", "));
```

```text expect id=targets
{
  "chrome": 109,
  "safari": 15.6
}
class-static-block, regexp-v-flag
```

```js solution id=targets
const support = {
  "optional-chaining": { chrome: 80, safari: 13.1 },
  "class-static-block": { chrome: 94, safari: 16.4 },
  "regexp-v-flag": { chrome: 112, safari: 17 },
};
function minTargets(list) {
  const out = {};
  for (const s of list) {
    const [b, v] = s.split(" ");
    const n = Number(v);
    if (out[b] === undefined || n < out[b]) out[b] = n;
  }
  return out;
}
const t = minTargets(["chrome 120", "chrome 109", "safari 17.2", "safari 15.6"]);
console.log(t);
console.log(Object.keys(support).filter(f => Object.entries(t).some(([b, v]) => v < support[f][b])).join(", "));
```

(Real browserslist versions are compared as semver-like tuples; `Number("15.10")` would be wrong. Browsers have not shipped such versions in these lists, which is why the shortcut works here.)

## Differential and modern-only builds

- **module/nomodule**: ship `<script type="module" src="modern.js">` plus `<script nomodule src="legacy.js">`. Modern browsers ignore `nomodule`. Vite's `@vitejs/plugin-legacy` automates this. Cost: two builds, double CI time, and two sets of bugs.
- **Modern-only**: most enterprise apps with evergreen browser policies now target ES2020+ and skip the legacy bundle; Vite's default build target is a Baseline "widely available" set since Vite 7 (`'baseline-widely-available'`, Chrome 107 / Edge 107 / Firefox 104 / Safari 16).
- **Measure first**: decide from your own RUM browser share, not global stats.

## Polyfill strategies compared

| Strategy | How it decides | Pros | Cons |
|---|---|---|---|
| **Bundle everything** (`useBuiltIns: "entry"` for the oldest target) | build time, oldest browser | simple, deterministic | every modern user pays for legacy polyfills |
| **Per-usage** (`useBuiltIns: "usage"`) | build time, features used x targets | smaller | still sized for the oldest target; misses untranspiled dependencies |
| **module/nomodule differential build** | the browser: `type="module"` support as a capability gate | no server logic, cache-friendly (same HTML for all) | ESM support is a coarse proxy (Safari 10.1 / Chrome 61 era); double build |
| **Feature-detect and load** | runtime checks before boot (`if (!("at" in Array.prototype)) await import("./polyfills/array-at")`) | exact, per device | an extra request (a waterfall) for old browsers; the boot code itself must be old-syntax |
| **Server-side UA-based serving** | the server or edge parses `User-Agent` and returns a matching bundle or polyfill set | smallest for each user | the response varies by UA, so caching needs `Vary: User-Agent` or a normalised UA key at the CDN; UA sniffing is fragile (UA reduction in Chromium) |

The last model was popularised by the **polyfill.io** service. In June 2024 the domain, by then owned by a new operator, served malicious code to sites that embedded `cdn.polyfill.io`, a supply-chain lesson in itself (module 09). If you want UA-based polyfills, **self-host** the polyfill service (or use a reputable mirror you pin) and treat its script like first-party code under your CSP.

```html
<!-- module/nomodule: modern browsers run modern.js; legacy browsers ignore type=module and run legacy.js -->
<script type="module" src="/assets/modern.3f9a.js"></script>
<script nomodule defer src="/assets/legacy.77aa.js"></script>
```

```js exercise id=serve-bundle
// Implement chooseBundle(caps): caps describes a browser { esm, features: [...] } from feature detection.
// Bundles (checked in this order):
//   "modern"       requires esm and all of MODERN_FEATURES
//   "modern+poly"  requires esm; returns "modern+poly:<missing features sorted, comma separated>"
//   "legacy"       otherwise
const MODERN_FEATURES = ["array-at", "object-hasown", "structured-clone"];
function chooseBundle(caps) {
  // TODO
  return "legacy";
}
console.log(chooseBundle({ esm: true, features: ["array-at", "object-hasown", "structured-clone", "x"] }));
console.log(chooseBundle({ esm: true, features: ["object-hasown"] }));
console.log(chooseBundle({ esm: false, features: ["array-at"] }));
```

```text expect id=serve-bundle
modern
modern+poly:array-at,structured-clone
legacy
```

```js solution id=serve-bundle
const MODERN_FEATURES = ["array-at", "object-hasown", "structured-clone"];
function chooseBundle(caps) {
  if (!caps.esm) return "legacy";
  const missing = MODERN_FEATURES.filter(f => !caps.features.includes(f)).sort();
  return missing.length ? `modern+poly:${missing.join(",")}` : "modern";
}
console.log(chooseBundle({ esm: true, features: ["array-at", "object-hasown", "structured-clone", "x"] }));
console.log(chooseBundle({ esm: true, features: ["object-hasown"] }));
console.log(chooseBundle({ esm: false, features: ["array-at"] }));
```

The middle case is the "feature-detect and load" strategy: modern syntax, plus a small polyfill chunk only for what this browser lacks.

## Interview check

**Q: What does `@babel/preset-env` do, and what does it not do?**
> It enables the syntax transforms your targets need, based on browserslist and compat data, and with `useBuiltIns` it manages core-js polyfill imports. It does not polyfill APIs by itself and does not touch types or JSX.

**Q: `useBuiltIns: "usage"` vs `"entry"`?**
> `entry` replaces one `import "core-js/stable"` with every polyfill the targets need, used or not, which is predictable and covers third-party code. `usage` injects per-file imports only for features your code uses, which is smaller but can miss features used by dependencies you do not transpile.

**Q: Why should libraries not use `useBuiltIns`?**
> It mutates globals, which can clash with the host app's polyfills and duplicates code. Libraries use `@babel/plugin-transform-runtime` with `corejs: 3` for non-polluting ponyfills, and declare their target in docs.

**Q: Why pin `corejs` to a minor like "3.38"?**
> If you write just `3`, Babel assumes 3.0 and will not inject polyfills added in later minors (for example newer Promise or Set methods). Pin the installed minor and keep it updated.

**Q: How would you decide whether to keep a legacy bundle?**
> Look at RUM: which browsers and versions your users actually have, and the revenue they represent. If under a threshold agreed with the business, go modern-only and show an upgrade message; otherwise use module/nomodule with a separate legacy build, budgeted in CI.
