---
title: SWC, esbuild, Vite, Rolldown, Turbopack and Rspack
description: Why native-language tools are fast, how Vite's unbundled ESM dev server and dependency pre-bundling work, what changed with Rolldown, and how to choose a build tool for a given organisation.
minutes: 16
objectives:
  - Explain why SWC and esbuild are much faster than Babel and Terser
  - Describe Vite's dev server (native ESM, on-demand transforms, dependency pre-bundling) and its production build
  - Place Turbopack, Rspack and Rolldown in the landscape with correct versions
  - Choose a tool for a given set of constraints
---

## Explain it like I'm 10

New build tools are written in fast languages like Rust and Go, and some change how development works by not bundling at all in dev. This lesson compares them and how to choose.

**Picture it:** delivering parcels. The old way packs everything into one big van before leaving, so you wait for the packing (classic bundling). Vite's dev server instead sends each parcel the moment the browser asks for it, so you start instantly, and only bundles for the final delivery. Tools written in Rust or Go are like faster vans with many drivers working at once.

**Tiny example:** an app has a home page and a lazy admin page with a big charts library. A classic bundler dev server works through every file, admin and charts included, before it serves anything. Vite pre-bundles third-party packages once (so `lodash-es`, with 600+ files, becomes one request) and transforms only the files the home page actually imports, as the browser asks for them.

**Words to know:**
- **SWC / esbuild**: very fast compilers written in Rust / Go.
- **Vite**: a dev server serving native ES modules, plus a production bundler.
- **Dependency pre-bundling**: combining node_modules packages once for dev.
- **Rolldown**: a Rust bundler designed to power Vite.
- **Turbopack**: an incremental Rust bundler from the Next.js team.
- **Rspack**: a Rust bundler compatible with most webpack config and plugins.
- **Incremental**: redoing only work affected by a change.

## Compilers: SWC and esbuild

- **SWC** (Rust): a Babel-compatible-ish transformer and minifier. Next.js uses it by default since Next.js 12 (replacing Babel unless you add a `.babelrc`) and for minification since 13. Plugins are Wasm, so the Babel plugin ecosystem does not carry over.
- **esbuild** (Go): transformer, bundler and minifier in one, extremely fast, intentionally limited (no type checking, limited plugin hooks, down-levels only to ES2015 for some syntax).
- **Why fast**: compiled native code with parallelism across cores, few passes over the AST (esbuild does parse, link and print in roughly three passes), shared memory instead of serialising ASTs between plugins, and doing less (no type checking).

Babel remains relevant for custom transforms (macros, codemods, unusual syntax). The usual modern pattern is SWC or esbuild for speed plus `tsc --noEmit` for types.

## Vite

```text
 DEV                                               BUILD
 browser requests /src/main.tsx                    Rollup (Vite <= 7) / Rolldown (Vite 8+)
   -> dev server transforms THAT file on demand     -> full module graph, tree shaking,
      (esbuild; Oxc in Vite 8) and serves ESM         code splitting, minify, hashed assets
   -> browser parses imports, requests each one
 node_modules: pre-bundled once into
   node_modules/.vite/deps (CJS -> ESM, many files -> one)
 HMR: only the edited module is re-transformed;
   update propagates over the ESM import graph
```

Why the dev server starts fast: it does not bundle your source. Work is proportional to the modules the **current page** imports, not the whole app. Two catches:

1. Very large apps make the browser request thousands of modules on first load (network waterfall over localhost), which is why Vite **pre-bundles dependencies** (`lodash-es` is 600+ files) and why huge apps sometimes feel slower in Vite than expected.
2. Dev (unbundled, esbuild/Oxc) and prod (Rollup) used different pipelines until Rolldown, so a few bugs appeared only in production builds. Vite 8 (stable 12 March 2026) makes **Rolldown** (Rust, Rollup-compatible plugin API) the single bundler for dependency optimisation and the build, which narrows that gap.

```ts
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  // Vite 8: build.rolldownOptions (build.rollupOptions is a deprecated alias). The object form of
  // output.manualChunks is no longer supported and the function form is deprecated: use codeSplitting groups.
  build: { sourcemap: "hidden", rolldownOptions: { output: { codeSplitting: { groups: [{ name: "react", test: /node_modules[\/]react(-dom)?[\/]/ }] } } } },
  optimizeDeps: { include: ["some-cjs-dep"] },
  server: { port: 5173 },
});
```

```js run
// Model a cold page load in dev: unbundled (Vite) vs bundled (webpack-style).
const graph = {
  "main.tsx": ["App.tsx", "react", "lodash-es"],
  "App.tsx": ["routes/Home.tsx", "router"],
  "routes/Home.tsx": ["ui/Button.tsx"],
  "routes/Admin.tsx": ["ui/Table.tsx", "charts"],   // lazy route, not visited
  "ui/Button.tsx": [], "ui/Table.tsx": [],
};
const deps = { react: 20, router: 15, "lodash-es": 640, charts: 300 };   // files inside each package
const reach = (start, out = new Set()) => {
  if (out.has(start)) return out;
  out.add(start);
  (graph[start] ?? []).forEach(d => reach(d, out));
  return out;
};
const visited = reach("main.tsx");
const srcTransforms = [...visited].filter(m => !deps[m]).length;
const depFiles = [...visited].filter(m => deps[m]).reduce((s, d) => s + deps[d], 0);
const allSrc = Object.keys(graph).length;
const allDeps = Object.values(deps).reduce((a, b) => a + b, 0);
console.log(`bundler dev server: transform ${allSrc} source + ${allDeps} dependency files before serving`);
console.log(`vite, no pre-bundling: ${srcTransforms} source transforms, ${srcTransforms + depFiles} browser requests`);
const preBundled = [...visited].filter(m => deps[m]).length;
console.log(`vite, pre-bundled deps: ${srcTransforms} source transforms, ${srcTransforms + preBundled} browser requests`);
```

(Simplification: webpack also has persistent caching and lazy compilation, `experiments.lazyCompilation`, which narrows the cold-start gap.)

## Turbopack, Rspack and the rest

| Tool | Language | What it is | Notes |
|---|---|---|---|
| **webpack 5** | JS | the reference bundler | biggest plugin ecosystem, native Module Federation |
| **Rspack** | Rust | webpack-compatible bundler (1.0 in August 2024, 2.0 in April 2026 with a pure-ESM core and Node 20.19+) | most webpack loaders/plugins work, built-in SWC, Module Federation support; the low-risk migration path for big webpack configs |
| **Vite** | JS + Rust/Go tools | dev server + build | framework-agnostic default for new SPAs and many meta-frameworks |
| **Rolldown** | Rust | Rollup-compatible bundler | default bundler in Vite 8 |
| **Turbopack** | Rust | incremental bundler built for Next.js | default for `next dev` and `next build` in Next.js 16; not a general-purpose standalone tool |
| **esbuild** | Go | bundler/transformer | great for libraries, scripts, Lambdas, and inside other tools |
| **tsup / tsdown** | | library bundling wrappers over esbuild / Rolldown | ESM + CJS outputs and `.d.ts` |

## Rspack in more depth

Rspack (ByteDance web infra, the team behind Rsbuild, Rsdoctor and MF 2.0) reimplements webpack's architecture in Rust: the same config schema, the same module and chunk graph concepts, and a Tapable-compatible JavaScript hook layer so plugins can run.

- **What carries over**: most config (`entry`, `output`, `module.rules`, `resolve`, `optimization.splitChunks`, `devtool`), most loaders (they run in JS via the loader-runner protocol, including pitching), and plugins that use public hooks (html-webpack-plugin works; many popular plugins are listed as compatible in the Rspack docs). `ModuleFederationPlugin` is built in, with the MF 2.0 runtime.
- **What is built in natively** for speed: `builtin:swc-loader` (instead of babel-loader/ts-loader), `builtin:lightningcss-loader`, CSS extraction (`CssExtractRspackPlugin`), HTML (`HtmlRspackPlugin`), minification (SWC and Lightning CSS), `DefinePlugin`, `CopyRspackPlugin`.
- **What does not carry over**: plugins reaching into webpack internals (private classes, `compilation.moduleGraph` details not mirrored, hooks Rspack has not implemented), and Babel-only transforms unless you keep babel-loader for those files (slower, but it works).
- **Migration recipe**: swap `webpack`/`webpack-cli` for `@rspack/core`/`@rspack/cli`, replace babel-loader and css plugins with the built-ins, keep the rest, diff the bundle (Rsdoctor can compare builds), and run both pipelines in CI until outputs and e2e match. Typical results are several-fold faster builds with most of the config untouched.
- **Rsbuild** is the batteries-included layer on top (like CRA/Vite's ergonomics on an Rspack core).

## How Turbopack is incremental

Turbopack is built on **Turbo Tasks**, an incremental computation engine. Every step (read a file, parse it, resolve an import, transform, build a chunk) is a **memoised function** of its inputs. While running, each task records which other tasks' outputs it read, producing a dependency graph of tasks rather than just of modules. When a file changes:

1. Only the task that read that file is marked dirty.
2. Dirty-ness propagates to tasks that **read** its output.
3. A re-executed task whose output is **equal** to its previous output stops the propagation ("early cutoff"). Editing a comment changes the file but may leave the parsed exports unchanged, so the chunking and other downstream tasks do not re-run.

Other properties: it is lazy in dev (only computes what the browser requested, like Vite, but bundled), it caches task results to disk (persistent caching for `next dev` and `next build` was rolled out across Next.js 15.x and 16.x releases; check your version's docs), and it is not a standalone general-purpose bundler: it is configured through `next.config.ts` (`turbopack: { rules, resolveAlias }`), supports a subset of webpack loaders via `turbopack.rules`, and does not run webpack plugins. `next dev --webpack` / `next build --webpack` opt out.

```js run
// A tiny incremental engine with dependency tracking and early cutoff, Turbo-Tasks style.
function createEngine(fs) {
  const tasks = new Map();     // key -> { fn, value, deps:Set, dirty }
  const readers = new Map();   // key -> Set of keys that read it
  let running = null, executed = [];
  function read(key) {
    if (running) { (readers.get(key) ?? readers.set(key, new Set()).get(key)).add(running); tasks.get(running).deps.add(key); }
    if (key.startsWith("file:")) return fs[key.slice(5)];
    const t = tasks.get(key);
    if (t.dirty || t.value === undefined) {
      const prev = running; running = key; t.deps = new Set(); executed.push(key);
      const v = t.fn(read); running = prev;
      const changed = JSON.stringify(v) !== JSON.stringify(t.value);
      t.value = v; t.dirty = false;
      t.changed = changed;
    }
    return t.value;
  }
  return {
    define(key, fn) { tasks.set(key, { fn, deps: new Set(), dirty: true }); },
    get(key) { executed = []; const v = read(key); return { v, executed: [...executed] }; },
    invalidateFile(name) {
      // mark direct readers dirty; dependents are re-checked lazily: a re-run with an unchanged value stops there
      const queue = [...(readers.get("file:" + name) ?? [])];
      const markUp = k => { const t = tasks.get(k); if (t.dirty) return; t.dirty = true; };
      queue.forEach(markUp);
      // dependents of a dirty task must re-validate; we model early cutoff by re-running dirty tasks first
      for (const k of queue) {
        read(k);
        if (tasks.get(k).changed) for (const r of readers.get(k) ?? []) markUp(r);
      }
    },
  };
}
const fs = { "a.ts": "// v1\nexport const a = 1", "b.ts": "export const b = 2" };
const e = createEngine(fs);
const exportsOf = src => [...src.matchAll(/export const (\w+)/g)].map(m => m[1]);
e.define("parse:a", read => exportsOf(read("file:a.ts")));
e.define("parse:b", read => exportsOf(read("file:b.ts")));
e.define("chunk:main", read => ({ exports: [...read("parse:a"), ...read("parse:b")] }));
console.log("cold:          ", e.get("chunk:main").executed.join(", "));
fs["a.ts"] = "// v2 comment only\nexport const a = 1";
e.invalidateFile("a.ts");
console.log("comment edit:  ", e.get("chunk:main").executed.join(", ") || "(nothing re-ran; parse:a re-ran during invalidation, output equal -> cutoff)");
fs["a.ts"] = "export const a = 1\nexport const a2 = 3";
e.invalidateFile("a.ts");
const r = e.get("chunk:main");
console.log("new export:     parse:a (during invalidation, output changed), then", r.executed.join(", "), "->", JSON.stringify(r.v));
```

Compare with webpack's model: webpack's cache is per module and per build step, and an edited module invalidates the chunk and hash computations it belongs to on the next compilation pass. Turbo Tasks tracks finer-grained functions and stops at the first unchanged output, which is why HMR latency stays flat as apps grow.

```js exercise id=early-cutoff
// Implement recompute(graph, values, changedTask, newValue): graph maps task -> list of tasks that READ it
// (dependents). values holds each task's current output. The changed task gets newValue. Then walk
// dependents breadth-first: a dependent re-runs only if at least one of its inputs changed; its new value is
// given by values[task + "'"] if present (simulating the re-run's output), else it is unchanged.
// A task whose output did not change does not propagate further (early cutoff).
// Return the list of tasks that re-ran (excluding changedTask), in BFS order without duplicates.
function recompute(graph, values, changedTask, newValue) {
  // TODO
  return [];
}
const graph = { "file:a": ["parse:a"], "parse:a": ["chunk:main", "types:a"], "chunk:main": ["html"], "types:a": [], html: [] };
const values = { "file:a": "v1", "parse:a": "[a]", "chunk:main": "c1", "types:a": "t1", html: "h1" };
// 1) comment edit: parse output is the same, so nothing past parse:a runs
console.log(recompute(graph, { ...values }, "file:a", "v2").join(" ") || "none");
// 2) new export: parse changes, chunk changes, types unchanged, html re-runs
console.log(recompute(graph, { ...values, "parse:a'": "[a,a2]", "chunk:main'": "c2" }, "file:a", "v3").join(" "));
```

```text expect id=early-cutoff
parse:a
parse:a chunk:main types:a html
```

```js solution id=early-cutoff
function recompute(graph, values, changedTask, newValue) {
  const changed = new Set();
  if (values[changedTask] !== newValue) { values[changedTask] = newValue; changed.add(changedTask); }
  const ran = [], queue = [...(changed.size ? graph[changedTask] : [])], seen = new Set();
  const inputsOf = t => Object.keys(graph).filter(k => graph[k].includes(t));
  while (queue.length) {
    const t = queue.shift();
    if (seen.has(t)) continue;
    if (!inputsOf(t).some(i => changed.has(i))) continue;
    seen.add(t); ran.push(t);
    const next = values[t + "'"];
    if (next !== undefined && next !== values[t]) { values[t] = next; changed.add(t); queue.push(...graph[t]); }
  }
  return ran;
}
const graph = { "file:a": ["parse:a"], "parse:a": ["chunk:main", "types:a"], "chunk:main": ["html"], "types:a": [], html: [] };
const values = { "file:a": "v1", "parse:a": "[a]", "chunk:main": "c1", "types:a": "t1", html: "h1" };
console.log(recompute(graph, { ...values }, "file:a", "v2").join(" ") || "none");
console.log(recompute(graph, { ...values, "parse:a'": "[a,a2]", "chunk:main'": "c2" }, "file:a", "v3").join(" "));
```

## Choosing

```js exercise id=choose
// Encode a decision procedure. Return the tool name for a project description:
// - framework "next"                                   -> "turbopack"
// - existing webpack config with custom plugins or MF  -> "rspack"   (keep config, gain speed)
// - library package                                    -> "tsdown"
// - otherwise                                          -> "vite"
function chooseTool(p) {
  // TODO
  return "webpack";
}
console.log(chooseTool({ framework: "next" }));
console.log(chooseTool({ framework: "react", webpackConfig: true, customPlugins: 7 }));
console.log(chooseTool({ framework: "react", webpackConfig: true, customPlugins: 0, moduleFederation: true }));
console.log(chooseTool({ framework: "vue", library: true }));
console.log(chooseTool({ framework: "react", webpackConfig: true, customPlugins: 0 }));
```

```text expect id=choose
turbopack
rspack
rspack
tsdown
vite
```

```js solution id=choose
function chooseTool(p) {
  if (p.framework === "next") return "turbopack";
  if (p.webpackConfig && (p.customPlugins > 0 || p.moduleFederation)) return "rspack";
  if (p.library) return "tsdown";
  return "vite";
}
console.log(chooseTool({ framework: "next" }));
console.log(chooseTool({ framework: "react", webpackConfig: true, customPlugins: 7 }));
console.log(chooseTool({ framework: "react", webpackConfig: true, customPlugins: 0, moduleFederation: true }));
console.log(chooseTool({ framework: "vue", library: true }));
console.log(chooseTool({ framework: "react", webpackConfig: true, customPlugins: 0 }));
```

A procedure like this is a starting point, not a rule. Module Federation also works in Vite (`@module-federation/vite`) and in Rspack natively; a mature webpack setup with good caching may not need migrating at all. Module 10 covers how to run the migration.

## Interview check

**Q: Why is Vite's dev server fast to start?**
> It does not bundle application source. It pre-bundles dependencies once, then transforms only the files the browser requests, as native ES modules. HMR re-transforms only the changed module and walks the ESM graph to the nearest boundary, so speed does not degrade with app size the way full rebundling does.

**Q: What is dependency pre-bundling and why does Vite need it?**
> Converting CommonJS/UMD dependencies to ESM and collapsing packages with many internal modules into one file, so the browser does not issue hundreds of requests per dependency and named imports from CJS work. It runs on first start and is cached in `node_modules/.vite`.

**Q: Why were there "works in dev, breaks in prod" bugs with Vite, and what changed?**
> Dev used esbuild transforms and unbundled ESM; production used Rollup with different CJS interop, chunking and plugin behaviour. Vite 8 uses Rolldown for both dependency optimisation and the production build, so behaviour is much closer.

**Q: Why are SWC and esbuild faster than Babel?**
> Native code, multi-threaded, fewer AST passes, no serialisation between plugins, no type checking, and a fixed feature set rather than an arbitrary JS plugin pipeline.

**Q: We have a 3,000-line webpack config with Module Federation. Vite or Rspack?**
> Rspack first: it keeps the webpack config model and most plugins, supports Module Federation, and usually gives large build-time wins with little rewrite. Moving to Vite means rewriting plugins and the federation setup; do that only if the wider benefits justify it.
