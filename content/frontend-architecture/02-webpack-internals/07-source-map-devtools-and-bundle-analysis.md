---
title: Choosing a devtool and analysing bundles
description: The grammar behind webpack's devtool values (eval, cheap, module, inline, hidden, nosources) and their speed and fidelity trade-offs, then how to read stats.json, find duplicate packages and answer "why is this module in my bundle?".
minutes: 16
objectives:
  - Decode any devtool value into its parts and predict build speed, mapping quality and what ships to users
  - Pick devtools for development, CI and production with reasons
  - Analyse a bundle from stats data (stat vs parsed vs gzip size, duplicates, module reasons) and turn findings into fixes
---

## Explain it like I'm 10

Webpack has many source map styles, each a different balance of build speed and accuracy. Bundle analysis means looking inside your output to find what is making it big.

**Picture it:** maps of a city. A quick sketch is fast to draw but only shows streets (cheap). A detailed map shows every house but takes longer (full). You might keep the detailed map in a locked drawer for your own staff only (hidden). Bundle analysis is tipping out your school bag to see why it is so heavy, and finding three copies of the same book.

**Tiny example:** a production build uses a hidden source map, uploaded to the error tracker but not linked from public files. The analyser shows lodash bundled twice, once at the top level and once nested inside a charts library; aligning versions so the package manager can dedupe removes one copy.

**Words to know:**
- **devtool**: webpack's source map setting.
- **eval / cheap / module / inline / hidden / nosources**: words combined to describe a style's speed and detail.
- **Fidelity**: how precisely errors map back to original lines and columns.
- **stats.json**: webpack's detailed report of the build.
- **Duplicate package**: the same library bundled more than once.
- **Why is this here**: tracing which import pulled a module in.

## The devtool grammar

Every value of `devtool` follows one pattern:

```text
[inline-|hidden-|eval-][nosources-][cheap-[module-]]source-map        (or "eval", or false)
```

Each keyword changes one property:

| Keyword | Effect | Cost or risk |
|---|---|---|
| `eval` | each module is wrapped in `eval("...//# sourceURL=webpack://./src/a.js")`; with `-source-map` the map is a data URL per module | fastest **rebuilds** (only the changed module's string is regenerated); never for production (CSP `unsafe-eval`, size) |
| `cheap` | mappings are **line only**, no columns | faster; column-level stack frames (minified one-line code) become useless |
| `module` | maps go back to the **original source before loaders** (your TSX), not to the loader output (Babel's JS) | slower than plain `cheap`; without it, `cheap` maps to transpiled code |
| `inline` | the map is embedded as a base64 data URL in the bundle | no extra request; bundle grows a lot; ships source to users |
| `hidden` | the `.map` file is produced but **no `//# sourceMappingURL` comment** is added | browsers will not fetch it; upload it to the error tracker |
| `nosources` | the map has no `sourcesContent` | stack traces resolve to file:line, but the source text is not exposed |

Defaults: `mode: "development"` uses `eval`; `mode: "production"` uses `false` (no maps). Full `source-map` is the slowest and most accurate.

Practical choices:

| Situation | devtool | Why |
|---|---|---|
| Local dev, big app | `eval-cheap-module-source-map` | fast rebuilds, original TSX lines; columns rarely matter when code is not minified |
| Local dev, debugging columns/breakpoints inside long lines | `eval-source-map` | full fidelity, slower |
| Production with an error tracker | `hidden-source-map` (or `source-map` and delete `.map` before deploy) | readable stacks after upload, no source published |
| Production where source may be visible but not content | `nosources-source-map` | public maps for stack traces only |
| Library published to npm | `source-map` | consumers' tools can map into your source |

```js run
// Decode a devtool value and derive its properties.
function decodeDevtool(value) {
  if (value === false) return { maps: false };
  const m = /^(inline-|hidden-|eval-)?(nosources-)?(cheap-(module-)?)?source-map$/.exec(value);
  if (!m && value !== "eval") throw new Error("invalid devtool " + value);
  if (value === "eval") return { maps: "sourceURL only", eval: true, rebuild: "fastest", prodSafe: false };
  const p = {
    eval: m[1] === "eval-", inline: m[1] === "inline-", hidden: m[1] === "hidden-",
    sourcesContent: !m[2], columns: !m[3], originalSource: !m[3] || Boolean(m[4]),
  };
  p.rebuild = p.eval ? (p.columns ? "fast" : "fastest with maps") : (p.columns ? "slow" : "medium");
  p.shipsSourceToUsers = (p.inline || (!p.hidden && !p.eval)) && p.sourcesContent;
  p.prodSafe = !p.eval && !p.inline;
  return p;
}
for (const d of ["eval-cheap-module-source-map", "cheap-source-map", "hidden-source-map", "nosources-source-map", "inline-source-map"]) {
  const p = decodeDevtool(d);
  console.log(`${d.padEnd(29)} columns:${p.columns} original:${p.originalSource} rebuild:${p.rebuild} prodSafe:${p.prodSafe} shipsSource:${p.shipsSourceToUsers}`);
}
```

Note `cheap-source-map` reports `original:false`: without `module`, the map points at what the last loader produced, so a TypeScript stack frame lands in Babel output. `source-map` (plain) "ships source" only if you deploy the `.map` file, which is why the deploy step deletes them.

```js exercise id=devtool-pick
// Implement pickDevtool(ctx): ctx = { env: "dev" | "prod", needColumns, errorTracker, exposeSource }.
// dev:  needColumns ? "eval-source-map" : "eval-cheap-module-source-map"
// prod: errorTracker ? "hidden-source-map" : exposeSource ? "source-map" : "nosources-source-map"
// Also implement isProdSafe(devtool): false if it starts with "eval" or "inline-", true otherwise
// (including false). Print both for each case.
function pickDevtool(ctx) {
  // TODO
  return false;
}
function isProdSafe(d) {
  // TODO
  return true;
}
const cases = [
  { env: "dev", needColumns: false },
  { env: "dev", needColumns: true },
  { env: "prod", errorTracker: true },
  { env: "prod", errorTracker: false, exposeSource: false },
];
for (const c of cases) { const d = pickDevtool(c); console.log(`${d} ${isProdSafe(d)}`); }
console.log(isProdSafe("inline-cheap-source-map"), isProdSafe(false));
```

```text expect id=devtool-pick
eval-cheap-module-source-map false
eval-source-map false
hidden-source-map true
nosources-source-map true
false true
```

```js solution id=devtool-pick
function pickDevtool(ctx) {
  if (ctx.env === "dev") return ctx.needColumns ? "eval-source-map" : "eval-cheap-module-source-map";
  if (ctx.errorTracker) return "hidden-source-map";
  return ctx.exposeSource ? "source-map" : "nosources-source-map";
}
function isProdSafe(d) {
  if (d === false) return true;
  return !(d.startsWith("eval") || d.startsWith("inline-"));
}
const cases = [
  { env: "dev", needColumns: false },
  { env: "dev", needColumns: true },
  { env: "prod", errorTracker: true },
  { env: "prod", errorTracker: false, exposeSource: false },
];
for (const c of cases) { const d = pickDevtool(c); console.log(`${d} ${isProdSafe(d)}`); }
console.log(isProdSafe("inline-cheap-source-map"), isProdSafe(false));
```

Vite and Rspack: Vite uses `build.sourcemap: true | "inline" | "hidden"`; Rspack accepts webpack's devtool strings (its Rust implementation makes full `source-map` much cheaper, so many teams just use it everywhere except dev).

## Bundle analysis

You cannot fix what you have not measured. The raw material is the **stats** object:

```bash
npx webpack --profile --json > stats.json          # full module graph with sizes and reasons
npx webpack-bundle-analyzer stats.json dist/       # treemap: stat, parsed and gzip sizes
npx source-map-explorer dist/main.*.js             # attributes final bytes via source maps (any bundler)
# also: Statoscope (stats diffing), Rsdoctor (webpack/Rspack), rollup-plugin-visualizer (Vite/Rolldown)
```

Three sizes, often confused:

| Size | Meaning | Use for |
|---|---|---|
| **stat** | module source size as webpack read it, before minification | rarely; it ignores tree shaking and minification |
| **parsed** | bytes in the emitted file, after minification | JS parse/compile cost on the device |
| **gzip/brotli** | compressed transfer size | network cost, budgets |

The questions to answer, in order:

1. **What is in the initial chunk of each route?** Anything not needed for first render should be behind `import()`.
2. **Are there duplicates?** Two versions of the same package (`node_modules/lodash` and `node_modules/x/node_modules/lodash`), or the same package in CJS and ESM builds. Fix with dedupe (`npm dedupe`, `pnpm dedupe`), `overrides`/`resolutions`, `resolve.alias`, or singletons in Module Federation.
3. **Why is a module included?** stats `reasons` (`--stats-reasons`, or "Issuer" chains in Statoscope/Rsdoctor) show which import pulled it in, often through a barrel file.
4. **Did tree shaking work?** `--stats-optimization-bailout` and the "unused harmony export" markers (lesson 03).

```js run
// From a stats-like module list: per-package parsed size, duplicates, and the import chain for a module.
const modules = [
  { id: "./src/index.tsx", size: 2400, issuer: null },
  { id: "./src/routes/Home.tsx", size: 5100, issuer: "./src/index.tsx" },
  { id: "./src/utils/index.ts", size: 300, issuer: "./src/routes/Home.tsx" },
  { id: "./node_modules/date-fns/index.js", size: 61000, issuer: "./src/utils/index.ts" },
  { id: "./node_modules/react-dom/index.js", size: 130000, issuer: "./src/index.tsx" },
  { id: "./node_modules/lodash/lodash.js", size: 72000, issuer: "./src/utils/index.ts" },
  { id: "./node_modules/charts-lib/node_modules/lodash/lodash.js", size: 70000, issuer: "./node_modules/charts-lib/index.js" },
  { id: "./node_modules/charts-lib/index.js", size: 40000, issuer: "./src/routes/Home.tsx" },
];
const pkgOf = id => { const parts = id.split("node_modules/"); if (parts.length < 2) return null; const rest = parts.at(-1).split("/"); return rest[0].startsWith("@") ? rest.slice(0, 2).join("/") : rest[0]; };
const byPkg = {};
for (const m of modules) { const p = pkgOf(m.id); if (p) (byPkg[p] ??= []).push(m); }
const rows = Object.entries(byPkg).map(([p, ms]) => [p, ms.reduce((s, m) => s + m.size, 0), ms.length]).sort((a, b) => b[1] - a[1]);
for (const [p, size, copies] of rows) console.log(`${p.padEnd(11)} ${(size / 1000).toFixed(1).padStart(6)} kB${copies > 1 ? `  DUPLICATE x${copies}` : ""}`);
const chain = id => { const out = []; let m = modules.find(x => x.id === id); while (m) { out.push(m.id.replace("./node_modules/", "~").replace("./src/", "")); m = modules.find(x => x.id === m.issuer); } return out.reverse().join(" -> "); };
console.log("why date-fns?", chain("./node_modules/date-fns/index.js"));
```

The output tells a typical story: lodash is shipped twice (once nested under `charts-lib`), and all of `date-fns` arrives through a utils barrel file imported by the home route. The fixes are a dedupe/override for lodash (or `lodash-es` everywhere), and a direct `date-fns/format` import or a `sideEffects`-clean barrel.

```js exercise id=dupes
// Implement duplicates(modules): modules are { id, size } with paths like those above. Group by package name
// (scoped packages keep the scope, e.g. "@acme/ui"), find packages that appear under 2+ different
// node_modules install paths, and return lines "<pkg> x<copies> wasted=<bytes>" where wasted is the total
// size minus the largest copy's size. Sort by wasted desc. Return ["no duplicates"] if none.
function duplicates(modules) {
  // TODO
  return ["no duplicates"];
}
const mods = [
  { id: "./node_modules/@acme/ui/dist/index.js", size: 50000 },
  { id: "./node_modules/@acme/ui/dist/button.js", size: 4000 },
  { id: "./node_modules/shell-kit/node_modules/@acme/ui/dist/index.js", size: 48000 },
  { id: "./node_modules/react/index.js", size: 9000 },
  { id: "./node_modules/tslib/tslib.es6.js", size: 6000 },
  { id: "./node_modules/a/node_modules/tslib/tslib.es6.js", size: 6000 },
  { id: "./node_modules/b/node_modules/tslib/tslib.es6.js", size: 6100 },
];
duplicates(mods).forEach(l => console.log(l));
console.log(duplicates([{ id: "./node_modules/react/index.js", size: 1 }]).join(""));
```

```text expect id=dupes
@acme/ui x2 wasted=48000
tslib x3 wasted=12000
no duplicates
```

```js solution id=dupes
function duplicates(modules) {
  const pkgs = {};
  for (const m of modules) {
    const idx = m.id.lastIndexOf("node_modules/");
    if (idx < 0) continue;
    const rest = m.id.slice(idx + "node_modules/".length).split("/");
    const name = rest[0].startsWith("@") ? rest.slice(0, 2).join("/") : rest[0];
    const installPath = m.id.slice(0, idx + "node_modules/".length) + name;
    ((pkgs[name] ??= {})[installPath] ??= 0);
    pkgs[name][installPath] += m.size;
  }
  const out = [];
  for (const [name, copies] of Object.entries(pkgs)) {
    const sizes = Object.values(copies);
    if (sizes.length < 2) continue;
    const wasted = sizes.reduce((a, b) => a + b, 0) - Math.max(...sizes);
    out.push({ line: `${name} x${sizes.length} wasted=${wasted}`, wasted });
  }
  return out.length ? out.sort((a, b) => b.wasted - a.wasted).map(o => o.line) : ["no duplicates"];
}
const mods = [
  { id: "./node_modules/@acme/ui/dist/index.js", size: 50000 },
  { id: "./node_modules/@acme/ui/dist/button.js", size: 4000 },
  { id: "./node_modules/shell-kit/node_modules/@acme/ui/dist/index.js", size: 48000 },
  { id: "./node_modules/react/index.js", size: 9000 },
  { id: "./node_modules/tslib/tslib.es6.js", size: 6000 },
  { id: "./node_modules/a/node_modules/tslib/tslib.es6.js", size: 6000 },
  { id: "./node_modules/b/node_modules/tslib/tslib.es6.js", size: 6100 },
];
duplicates(mods).forEach(l => console.log(l));
console.log(duplicates([{ id: "./node_modules/react/index.js", size: 1 }]).join(""));
```

For `@acme/ui` the top-level copy is 54,000 bytes (two files) and the nested one 48,000, so 48,000 bytes are wasted. Turn this into a CI check: fail or comment on the PR when a new duplicate or a size jump appears, comparing the PR's stats with main's (Statoscope and Rsdoctor can diff two stats files).

## Interview check

**Q: Explain the parts of `eval-cheap-module-source-map`.**
> `eval` wraps each module in eval with a per-module map, so rebuilds only regenerate the changed module; `cheap` keeps line-only mappings for speed; `module` maps back to the original source before loaders, so you see your TSX lines instead of Babel output. It is the usual development choice and is not safe for production.

**Q: What is the difference between `hidden-source-map` and `nosources-source-map`?**
> hidden produces complete maps but omits the `sourceMappingURL` comment, so browsers never fetch them; you upload them to an error tracker. nosources keeps the comment but strips `sourcesContent`, so stack traces map to file and line without exposing the source text.

**Q: How do you find out why a bundle got bigger?**
> Compare the PR's stats with main's: which chunks grew, which new modules appear and through which import (stats reasons or issuer chains), whether a duplicate package version arrived, and whether tree shaking bailed out. Tools: webpack-bundle-analyzer, Statoscope or Rsdoctor for diffs, source-map-explorer for any bundler.

**Q: Stat, parsed and gzip size: which do you budget?**
> Gzip (or brotli) for network budgets and parsed size for CPU cost on devices. Stat size is pre-minification and pre-tree-shaking, so it misleads.

**Q: You find two copies of lodash in the bundle. What do you do?**
> Find who requires each (reasons, `npm ls lodash`), align versions so the package manager can dedupe (`npm dedupe`, `pnpm dedupe`), use `overrides`/`resolutions` or `resolve.alias` to force one copy if compatible, prefer `lodash-es` with direct imports, and add a duplicate check to CI so it does not come back.
