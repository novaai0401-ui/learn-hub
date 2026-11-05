---
title: Chunks and code splitting
description: Entry chunks, async chunks from dynamic import(), SplitChunksPlugin rules, vendor and runtime chunks, prefetch/preload hints, and a chunk-graph simulation.
minutes: 15
objectives:
  - Explain how dynamic import() creates async chunks and how the runtime loads them
  - Configure splitChunks (chunks, minSize, minChunks, cacheGroups) and runtimeChunk
  - Compute chunk membership for a graph with static and dynamic edges
  - Choose route-level vs component-level splitting and avoid over-splitting
---

## Explain it like I'm 10

Code splitting means not sending the whole app at once. Webpack cuts the bundle into pieces, called chunks, so the browser loads only what the current page needs, and the rest later.

**Picture it:** a big picture book delivered in parts. You get the first chapter now. The chapter about dinosaurs comes only when you turn to it. Pictures used in every chapter are put in one shared envelope so they are not posted again and again.

**Tiny example:** a settings page imported with `import()` becomes its own chunk, loaded only when someone opens settings. React, used everywhere, goes in a vendor chunk that rarely changes, so browsers can keep it cached.

A preload hint says "you will need this right now"; prefetch says "you might need this soon, fetch it when idle".

**Words to know:**
- **Chunk**: one output file holding some modules.
- **Entry chunk**: the chunk loaded first for an entry.
- **Async chunk**: a chunk loaded later via dynamic `import()`.
- **SplitChunksPlugin**: rules for pulling shared code into separate chunks.
- **Vendor chunk**: third-party libraries.
- **Runtime chunk**: webpack's small loader code.
- **Prefetch / preload**: hints to fetch a chunk soon / right away.

## Three kinds of chunk

- **Entry (initial) chunk**: the modules statically reachable from an entry. Loaded by `<script>` tags.
- **Async chunk**: created at every `import()` boundary. Loaded on demand by the runtime (`__webpack_require__.e`), which appends a `<script>` (or uses `fetch` for workers), and resolves a promise when the chunk registers itself on the `self.webpackChunk<name>` JSONP array.
- **Split chunks**: extracted by `SplitChunksPlugin` because several chunks share modules (vendors, common code). Also the optional **runtime chunk**.

```js
// Route-level splitting in React
const Settings = React.lazy(() => import(/* webpackChunkName: "settings" */ "./routes/Settings"));

// Hints the runtime turns into <link rel="prefetch"> / <link rel="preload">
import(/* webpackPrefetch: true */ "./charts");   // idle-time fetch for a likely next navigation
import(/* webpackPreload: true */ "./critical");   // fetched in parallel with the parent chunk
```

## splitChunks

Webpack 5 production defaults (abridged): `chunks: "async"`, `minSize: 20000` bytes, `minChunks: 1`, `maxAsyncRequests: 30`, `maxInitialRequests: 30`, and two cache groups: `defaultVendors` (`/[\\/]node_modules[\\/]/`, priority -10) and `default` (`minChunks: 2`, priority -20, `reuseExistingChunk: true`).

```js
optimization: {
  runtimeChunk: "single",              // one runtime for all entries; its hash changes, vendors' don't
  splitChunks: {
    chunks: "all",                     // also split initial chunks, not just async
    cacheGroups: {
      react: { test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/, name: "react", priority: 20 },
      vendors: { test: /[\\/]node_modules[\\/]/, name: "vendors", priority: 10, reuseExistingChunk: true },
    },
  },
},
```

Trade-off: a single `vendors` chunk caches well but every dependency bump invalidates it, and every route downloads all vendors. Many small chunks cache precisely but add requests, and HTTP/2 does not make requests free (each has headers, priority and scheduling cost). Typical sweet spot: route-level async chunks, a stable framework chunk, and the defaults for the rest.

## Simulating the chunk graph

Rules modelled below (a simplification of webpack's algorithm):

1. The entry chunk contains all modules statically reachable from the entry.
2. Each `import()` target starts an async chunk with its static closure **minus modules already available in a parent chunk**.
3. A module that ends up in two or more async chunks is moved into a shared chunk (like `default` with `minChunks: 2`, ignoring `minSize`).

```js run
const graph = {
  index:    { static: ["app", "react"], dynamic: ["settings", "reports"] },
  app:      { static: ["react"], dynamic: [] },
  react:    { static: [], dynamic: [] },
  settings: { static: ["form", "dates"], dynamic: [] },
  reports:  { static: ["chart", "dates"], dynamic: [] },
  form:     { static: [], dynamic: [] },
  chart:    { static: ["dates"], dynamic: [] },
  dates:    { static: [], dynamic: [] },
};
function closure(start, skip) {
  const out = new Set();
  const visit = m => { if (out.has(m) || skip.has(m)) return; out.add(m); graph[m].static.forEach(visit); };
  visit(start);
  return out;
}
const entry = closure("index", new Set());
const asyncChunks = {};
for (const m of entry) for (const d of graph[m].dynamic) asyncChunks[d] = closure(d, entry);
// splitChunks: modules in >= 2 async chunks move to a shared chunk
const count = {};
for (const mods of Object.values(asyncChunks)) for (const m of mods) count[m] = (count[m] || 0) + 1;
const shared = Object.keys(count).filter(m => count[m] >= 2).sort();
for (const mods of Object.values(asyncChunks)) shared.forEach(m => mods.delete(m));
console.log("entry:   ", [...entry].sort().join(", "));
for (const [name, mods] of Object.entries(asyncChunks)) console.log(`${name.padEnd(9)}`, [...mods].sort().join(", "));
console.log("shared:  ", shared.join(", "));
```

`dates` is pulled out so a user visiting both routes downloads it once. `react` is not duplicated into async chunks because the parent entry chunk already provides it.

```js exercise id=chunks
// Implement chunkOf(graph, entry): return an object mapping each module to its chunk name:
// "main" for the entry closure, the dynamic target's name for async chunks, and "shared"
// for modules that would appear in 2+ async chunks. Dynamic imports can appear in any
// module of the entry chunk. (No nested dynamic imports in this exercise.)
const graph = {
  main:  { static: ["ui"], dynamic: ["a", "b"] },
  ui:    { static: [], dynamic: [] },
  a:     { static: ["ui", "lodash"], dynamic: [] },
  b:     { static: ["lodash", "x"], dynamic: [] },
  lodash:{ static: [], dynamic: [] },
  x:     { static: [], dynamic: [] },
};
function chunkOf(graph, entry) {
  // TODO
  return {};
}
const res = chunkOf(graph, "main");
console.log(Object.keys(res).sort().map(k => `${k}:${res[k]}`).join(" "));
```

```text expect id=chunks
a:a b:b lodash:shared main:main ui:main x:b
```

```js solution id=chunks
const graph = {
  main:  { static: ["ui"], dynamic: ["a", "b"] },
  ui:    { static: [], dynamic: [] },
  a:     { static: ["ui", "lodash"], dynamic: [] },
  b:     { static: ["lodash", "x"], dynamic: [] },
  lodash:{ static: [], dynamic: [] },
  x:     { static: [], dynamic: [] },
};
function chunkOf(graph, entry) {
  const closure = (start, skip) => {
    const out = new Set();
    const visit = m => { if (out.has(m) || skip.has(m)) return; out.add(m); graph[m].static.forEach(visit); };
    visit(start);
    return out;
  };
  const res = {};
  const main = closure(entry, new Set());
  main.forEach(m => (res[m] = "main"));
  const asyncs = {};
  for (const m of main) for (const d of graph[m].dynamic) asyncs[d] = closure(d, main);
  const count = {};
  for (const mods of Object.values(asyncs)) for (const m of mods) count[m] = (count[m] || 0) + 1;
  for (const [name, mods] of Object.entries(asyncs)) for (const m of mods) res[m] = count[m] >= 2 ? "shared" : name;
  return res;
}
const res = chunkOf(graph, "main");
console.log(Object.keys(res).sort().map(k => `${k}:${res[k]}`).join(" "));
```

## Failure modes to know

- **ChunkLoadError** after a deploy: a user on old HTML requests an old async chunk that was deleted. Keep previous builds' assets on the CDN for days, and catch the error to prompt a reload.
- **Waterfalls**: an async chunk that itself imports another async chunk only on render creates a chain. Preload or hoist the second `import()`.
- **Barrel files** (`index.ts` re-exporting everything) pull whole libraries into a chunk when tree shaking cannot prove the re-exports are side-effect free (next lesson).
- **Over-splitting**: hundreds of tiny chunks increase request overhead and compression gets worse on small files.

## Interview check

**Q: How does webpack load an async chunk?**
> `import()` compiles to `__webpack_require__.e(chunkId).then(__webpack_require__.bind(...))`. The runtime builds the URL from `publicPath` and the chunk filename map, injects a script tag, and the chunk pushes `[chunkIds, modules]` onto `self.webpackChunk<name>`, which the runtime intercepts to install the modules and resolve the promise.

**Q: Why set `runtimeChunk: "single"`?**
> The runtime contains the chunk-id-to-hash map, so it changes whenever any chunk changes. Inlining it into the entry would change the entry's hash on every build. Isolating it (and often inlining that small file into the HTML) keeps vendor and app chunks cache-stable, and with multiple entries on one page it guarantees one module cache.

**Q: What does `chunks: "all"` change?**
> By default only async chunks are split. `"all"` lets SplitChunksPlugin also extract shared modules from initial chunks, for example a vendors chunk shared across multiple entries.

**Q: Route-level or component-level splitting?**
> Route-level first: it matches user navigation and gives big wins with few chunks. Component-level for heavy, rarely used widgets (rich editor, charts, maps) behind interaction. Prefetch likely next routes on idle or hover.

**Q: Users report a white screen right after each deploy. Cause?**
> Typically ChunkLoadError: old HTML/runtime requesting deleted hashed chunks, or HTML cached too long pointing at missing files. Keep old assets, give HTML `no-cache`, handle chunk load failures with a retry/reload, and monitor the error rate per release.
