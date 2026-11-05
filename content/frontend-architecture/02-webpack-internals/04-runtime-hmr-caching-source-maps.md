---
title: The runtime, HMR, contenthash caching and source maps
description: What the webpack runtime contains, how Hot Module Replacement propagates updates, how to get stable long-term caching with contenthash, and which devtool to use where.
minutes: 18
objectives:
  - Describe the webpack runtime and the chunk manifest
  - Explain HMR update propagation and when it falls back to a full reload
  - Configure contenthash, runtimeChunk and deterministic ids for cache-stable output, and compute which files change
  - Choose a source map setting for development and production
---

## Explain it like I'm 10

Four things that make bundles work well. The runtime is the small piece of code that loads modules. HMR swaps changed code into a running page during development. Content hashes let browsers cache files for a long time. Source maps link built code back to the original.

**Picture it:** a library card catalogue (runtime) that knows where every book is. HMR is replacing one page of a book while someone is still reading the rest. Content hashes are like putting the date of printing on each book's spine: if the book changes, the spine changes, so the reader knows to get the new one. A source map is the translation key back to the author's handwriting.

**Tiny example:** `main.a1b2.js` is cached for a year. You fix a bug; the file becomes `main.c3d4.js`, so browsers fetch it fresh, while untouched files keep their old names and stay cached.

**Words to know:**
- **Runtime**: webpack's module loading and chunk fetching code.
- **HMR**: Hot Module Replacement, updating modules without a full reload.
- **contenthash**: a hash of a file's content placed in its name.
- **Long-term caching**: letting browsers keep files for a long time.
- **Source map**: a file mapping built code to original source.
- **devtool**: webpack's setting for the source map style.

## The runtime

Every bundle ships a small runtime: `__webpack_require__`, the module cache, helpers for ESM interop (`.d`, `.r`, `.n`), the chunk loader (`.e`, JSONP or `import()`), `publicPath` (`.p`), and a **manifest** mapping chunk ids to their hashed filenames. That manifest is why the runtime's content changes whenever any async chunk changes.

## Hot Module Replacement

```text
 file saved -> compiler rebuilds the changed modules (incremental)
 -> dev server sends "hash" + "ok" over WebSocket
 -> HMR runtime downloads  <hash>.hot-update.json  (which chunks changed)
                           <chunk>.<hash>.hot-update.js (new module factories)
 -> for each changed module: walk UP the importers until a module that called
    module.hot.accept() (or import.meta.webpackHot.accept()) for it is found
 -> dispose old module (module.hot.dispose), re-execute new factory, call accept handler
 -> if propagation reaches an entry with no acceptor: full page reload
```

React Fast Refresh (`@pmmmwh/react-refresh-webpack-plugin` + `react-refresh/babel`) makes every module that **only exports components** self-accepting and preserves hook state. Editing a module that exports a non-component (a constant, a context) bubbles to its importers, so state may reset.

```js run
// HMR propagation: find accept boundaries for a changed module.
const importers = {          // module -> modules that import it
  "Button.tsx": ["Form.tsx", "Header.tsx"],
  "Form.tsx": ["App.tsx"],
  "Header.tsx": ["App.tsx"],
  "theme.ts": ["Button.tsx", "App.tsx"],
  "App.tsx": ["index.tsx"],
  "index.tsx": [],
};
const selfAccepting = new Set(["Button.tsx", "Form.tsx", "Header.tsx", "App.tsx"]); // components only
function propagate(changed) {
  const boundaries = new Set(), queue = [changed], seen = new Set();
  while (queue.length) {
    const m = queue.shift();
    if (seen.has(m)) continue;
    seen.add(m);
    if (selfAccepting.has(m)) { boundaries.add(m); continue; }
    if (importers[m].length === 0) return "full reload (reached entry " + m + ")";
    queue.push(...importers[m]);
  }
  return "hot update at " + [...boundaries].sort().join(", ");
}
console.log("Button.tsx:", propagate("Button.tsx"));
console.log("theme.ts:  ", propagate("theme.ts"));
selfAccepting.delete("App.tsx");
console.log("theme.ts (App not accepting):", propagate("theme.ts"));
```

## Long-term caching

| Placeholder | Changes when |
|---|---|
| `[fullhash]` (was `[hash]`) | anything in the whole compilation changes |
| `[chunkhash]` | anything in that chunk changes (including its CSS in webpack 4 days) |
| `[contenthash]` | the **emitted content** of that specific file changes (JS and extracted CSS hashed separately) |

The recipe:

```js
output: { filename: "[name].[contenthash].js", chunkFilename: "[name].[contenthash].js" },
optimization: {
  runtimeChunk: "single",          // manifest churn is isolated in a tiny file
  moduleIds: "deterministic",      // default in production since webpack 5: ids from paths, not order
  chunkIds: "deterministic",
  splitChunks: { cacheGroups: { vendors: { test: /node_modules/, name: "vendors", chunks: "all" } } },
},
```

Serve hashed files with `Cache-Control: public, max-age=31536000, immutable` and the HTML with `no-cache` (module 07). Before webpack 5, numeric module ids assigned by order meant adding one import renumbered modules and changed hashes everywhere; `deterministic` ids fixed that.

```js run
// A contenthash calculator: FNV-1a 32-bit over the emitted file content.
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0").slice(0, 8);
}
// Emit: vendors, app, an async chunk, and the runtime that embeds the async chunk's hash.
function emit(src, inlineRuntime) {
  const files = {};
  files["vendors"] = src.vendors;
  files["settings"] = src.settings;
  const manifest = `{settings:"${fnv1a(files.settings)}"}`;
  if (inlineRuntime) files["main"] = manifest + src.app;
  else { files["runtime"] = manifest; files["main"] = src.app; }
  return Object.fromEntries(Object.entries(files).map(([n, c]) => [n, `${n}.${fnv1a(c)}.js`]));
}
const v1 = { vendors: "react@18.3.1", app: "render(App)", settings: "Settings v1" };
const v2 = { ...v1, settings: "Settings v2" };          // only the lazy route changed
for (const inline of [true, false]) {
  const a = emit(v1, inline), b = emit(v2, inline);
  const changed = Object.keys(b).filter(k => a[k] !== b[k]).sort();
  console.log(`${inline ? "runtime inlined in main" : "runtimeChunk: single "} -> changed: ${changed.join(", ")}`);
}
```

With the runtime inlined, editing a lazy route invalidates `main` for every user. With a separate runtime only the tiny runtime and the route change.

```js exercise id=changed
// Implement changedFiles(before, after): both map output names to content.
// Name each file "<name>.<hash>.js" using the provided fnv1a, then return the sorted
// list of names whose filename differs (including files added in `after`).
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
function changedFiles(before, after) {
  // TODO
  return [];
}
console.log(changedFiles(
  { main: "a", vendors: "react", runtime: "m1" },
  { main: "a", vendors: "react+lodash", runtime: "m1", chart: "c" },
));
```

```text expect id=changed
[
  "chart",
  "vendors"
]
```

```js solution id=changed
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
function changedFiles(before, after) {
  const name = (n, c) => (c === undefined ? null : `${n}.${fnv1a(c)}.js`);
  return Object.keys(after).filter(n => name(n, before[n]) !== name(n, after[n])).sort();
}
console.log(changedFiles(
  { main: "a", vendors: "react", runtime: "m1" },
  { main: "a", vendors: "react+lodash", runtime: "m1", chart: "c" },
));
```

## Source maps

A source map is JSON with `sources`, `names` and a `mappings` string of Base64 VLQ segments mapping generated line/column to original positions (decoded in module 09).

| `devtool` | Use | Notes |
|---|---|---|
| `eval-cheap-module-source-map` | dev | fast rebuilds, line-level original source |
| `eval-source-map` | dev | column accuracy, slower |
| `source-map` | prod | separate `.map` + `//# sourceMappingURL` comment |
| `hidden-source-map` | prod | `.map` produced but no comment: upload to Sentry etc., do not expose source |
| `nosources-source-map` | prod | stack traces map, but no source content embedded |
| `false` | prod | no maps |

For production, the common senior answer is `hidden-source-map` (or `source-map` with the `.map` files not deployed), upload maps to the error tracker in CI keyed by release, then delete them from the public artifact.

## Interview check

**Q: Difference between `[fullhash]`, `[chunkhash]` and `[contenthash]`?**
> fullhash changes for any change in the compilation; chunkhash per chunk; contenthash per emitted file's content, so JS and its extracted CSS hash independently. Use contenthash for production filenames.

**Q: I changed one lazy route and every user re-downloaded main.js. Why?**
> The runtime's chunk manifest (chunk id to hash) is inside main. Any async chunk hash change changes main. Use `runtimeChunk: "single"` and deterministic module/chunk ids.

**Q: How does HMR decide between a hot update and a full reload?**
> It walks from the changed module up through its importers looking for modules that accept the update. If every path ends at an accepting boundary it re-executes from there; if any path reaches an entry without an acceptor, it reloads the page.

**Q: Why does editing a context file reset React state under Fast Refresh?**
> Fast Refresh only treats modules exporting only React components as boundaries. A module exporting a context or constant is not a boundary, so the update bubbles to importers, which re-mount and lose state.

**Q: Which source map would you ship to production?**
> `hidden-source-map`: full maps generated, no `sourceMappingURL` comment, uploaded to the error tracker tagged with the release and removed from the public deploy. That gives readable stack traces without publishing source.
