---
title: Persistent caching, module and chunk ids, and publicPath
description: How webpack 5's filesystem cache decides what to reuse, why deterministic ids keep hashes stable, and how publicPath "auto" works out where chunks live (and why that matters for Module Federation remotes).
minutes: 18
objectives:
  - Configure cache type filesystem with buildDependencies, version and name, and explain how the cache is invalidated
  - Compare the moduleIds and chunkIds strategies (natural, named, deterministic, size) and predict their effect on long-term caching
  - Explain how publicPath "auto" and __webpack_public_path__ resolve chunk URLs, and why remotes need them
---

## Explain it like I'm 10

Three webpack details that matter at scale. A persistent cache lets builds reuse earlier work. Stable ids keep file names from changing when nothing important changed. publicPath tells the app where to download its chunks from.

**Picture it:** a homework folder where you keep last week's worked answers, so you only redo the questions that changed (persistent cache). Numbering your pages by topic rather than by order means adding one page does not renumber all the others (deterministic ids). And writing your home address on every envelope means the post always knows where to return things (publicPath).

**Tiny example:** a remote micro-frontend is hosted at `cdn.b.com`, but loaded into a page on `a.com`. If its chunks look for files relative to `a.com`, they fail. With publicPath set to "auto", the remote works out its own address from where its script was loaded.

**Words to know:**
- **Persistent cache**: build results saved to disk between runs.
- **Cache invalidation**: deciding when saved results are out of date.
- **Module id / chunk id**: the names webpack gives modules and chunks.
- **Deterministic ids**: short ids made from each module's path, so they stay the same across builds.
- **publicPath**: the base URL for loading chunks and assets.
- **Remote**: a separately deployed app loaded by another, as in Module Federation.

## Persistent caching (webpack 5)

Webpack 4 rebuilt everything on every cold start unless you added `cache-loader` or `hard-source-webpack-plugin`. Webpack 5 has a first-class cache:

```js
// webpack.config.js
module.exports = {
  cache: {
    type: "filesystem",                    // default in dev is { type: "memory" }; production has no cache unless you set this
    cacheDirectory: path.resolve(__dirname, "node_modules/.cache/webpack"),   // the default location
    name: `${process.env.NODE_ENV}-${process.env.TARGET ?? "web"}`,           // separate caches per config variant
    version: process.env.API_URL ?? "",    // anything that changes output but is not a file webpack can see
    buildDependencies: {
      config: [__filename],                // invalidate everything when this config (or what it requires) changes
    },
  },
};
```

What gets cached: resolved paths, module build results (loader output, parsed dependencies), and code generation results, stored as serialised packs on disk.

How it knows an entry is still valid:

| Input | Mechanism |
|---|---|
| A source file | a **snapshot** of the file: timestamps, content hashes, or both (`snapshot.module`, `snapshot.resolve`). Files inside `node_modules` are assumed immutable and checked by the package's version (`snapshot.managedPaths`). |
| The loaders and webpack itself | `buildDependencies.defaultWebpack` (on by default) plus `buildDependencies.config` |
| Your config file | only if you list it in `buildDependencies.config`. Forget this and a config change silently reuses stale results. |
| Environment values baked into output (`DefinePlugin`) | not visible to webpack: put them into `cache.version` or `cache.name` |

The trap interviewers like: **the cache is only as correct as its keys**. It is the same lesson as Turborepo's env hashing in module 05. In CI, persist `node_modules/.cache/webpack` between runs keyed by lockfile hash; a warm cache commonly cuts rebuilds by an order of magnitude, while a key that is too broad replays stale output.

```js run
// A model of webpack's filesystem cache: an entry is reusable only if every recorded dependency
// snapshot still matches. Global invalidation comes from buildDependencies and cache.version.
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); }
function makeCache() {
  const store = new Map();             // module id -> { snapshot: {file: hash}, output }
  let globalKey = null;
  return {
    build(fs, modules, { configSource, version }) {
      const key = fnv(configSource + "|" + version);
      if (key !== globalKey) { store.clear(); globalKey = key; }       // buildDependencies or version changed
      const report = [];
      for (const [id, deps] of Object.entries(modules)) {
        const snap = Object.fromEntries(deps.map(f => [f, fnv(fs[f])]));
        const hit = store.get(id);
        if (hit && deps.every(f => hit.snapshot[f] === snap[f])) { report.push(`${id}:hit`); continue; }
        store.set(id, { snapshot: snap, output: "compiled " + id });
        report.push(`${id}:build`);
      }
      return report.join(" ");
    },
  };
}
const fs = { "a.ts": "export const a = 1", "b.ts": "export const b = 2", "theme.css": ".x{}" };
const modules = { "a.ts": ["a.ts"], "b.ts": ["b.ts", "theme.css"] };     // b imports the css
const cache = makeCache();
const cfg = { configSource: "module.exports = {mode:'production'}", version: "api=prod" };
console.log("cold      ", cache.build(fs, modules, cfg));
console.log("no change ", cache.build(fs, modules, cfg));
fs["theme.css"] = ".x{color:red}";
console.log("css edit  ", cache.build(fs, modules, cfg));
console.log("new API   ", cache.build(fs, modules, { ...cfg, version: "api=staging" }));
```

```js exercise id=cache-keys
// Implement staleReason(prev, next): both are { config, version, files: {path: hash} } descriptions of a
// build. Return the list of reasons webpack would NOT reuse the cache, in this order:
//   "buildDependencies" if config differs, "version" if version differs,
//   then "changed:<path>" for each file whose hash differs or that was removed/added (sorted by path).
// If nothing differs return ["reuse"].
function staleReason(prev, next) {
  // TODO
  return ["reuse"];
}
const base = { config: "c1", version: "v1", files: { "src/a.ts": "11", "src/b.ts": "22" } };
console.log(staleReason(base, base).join(" "));
console.log(staleReason(base, { ...base, files: { "src/a.ts": "11", "src/b.ts": "23", "src/c.ts": "33" } }).join(" "));
console.log(staleReason(base, { ...base, config: "c2", version: "v2" }).join(" "));
```

```text expect id=cache-keys
reuse
changed:src/b.ts changed:src/c.ts
buildDependencies version
```

```js solution id=cache-keys
function staleReason(prev, next) {
  const out = [];
  if (prev.config !== next.config) out.push("buildDependencies");
  if (prev.version !== next.version) out.push("version");
  const paths = [...new Set([...Object.keys(prev.files), ...Object.keys(next.files)])].sort();
  for (const p of paths) if (prev.files[p] !== next.files[p]) out.push(`changed:${p}`);
  return out.length ? out : ["reuse"];
}
const base = { config: "c1", version: "v1", files: { "src/a.ts": "11", "src/b.ts": "22" } };
console.log(staleReason(base, base).join(" "));
console.log(staleReason(base, { ...base, files: { "src/a.ts": "11", "src/b.ts": "23", "src/c.ts": "33" } }).join(" "));
console.log(staleReason(base, { ...base, config: "c2", version: "v2" }).join(" "));
```

## Module and chunk ids

Every module and chunk in the output is referred to by an id. The id appears inside **other** files (the importer calls `__webpack_require__(id)`, the runtime's manifest lists chunk ids), so if an id changes, files that did not otherwise change get a new contenthash.

| `optimization.moduleIds` / `chunkIds` | Id is | Stable when you add a module? | Default |
|---|---|---|---|
| `natural` | order of use (0, 1, 2...) | no: everything after the insertion point renumbers | webpack 4 production behaviour without `HashedModuleIdsPlugin` |
| `named` | the readable path (`./src/a.js`) | yes, but long and leaks paths | development |
| `deterministic` | a short numeric hash of the path (3 to 5 digits, collisions resolved) | yes | **production** since webpack 5 |
| `size` | ordered by size, fewest bytes first | no | for minimum size, ignoring caching |
| `false` | none: you supply a plugin | | |

`chunkIds: "named"` in dev also gives readable async chunk names, as does a `/* webpackChunkName */` comment in any mode.

```js run
// Why natural ids hurt caching: insert one module and compare which files' content changes.
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; }
function ids(paths, strategy) {
  if (strategy === "natural") return Object.fromEntries(paths.map((p, i) => [p, i]));
  return Object.fromEntries(paths.map(p => [p, fnv(p) % 1000]));    // deterministic: from the path only
}
// file -> the modules whose ids it embeds (its own modules plus what they require)
const files = { "vendors.js": ["react", "lodash"], "main.js": ["app", "react"], "settings.js": ["settings", "lodash"] };
function emitted(paths, strategy) {
  const id = ids(paths, strategy);
  return Object.fromEntries(Object.entries(files).map(([f, mods]) => [f, mods.map(m => id[m]).join(",")]));
}
const before = ["app", "lodash", "react", "settings"];
const after = ["app", "chart", "lodash", "react", "settings"];      // a new module "chart", sorted in by name
for (const s of ["natural", "deterministic"]) {
  const a = emitted(before, s), b = emitted(after, s);
  const changed = Object.keys(files).filter(f => a[f] !== b[f]);
  console.log(`${s.padEnd(13)} files whose content changed: ${changed.length ? changed.join(", ") : "none"}`);
}
```

With natural ids, adding `chart` renumbers `lodash`, `react` and `settings`, so all three files change although none of their code did. With deterministic ids, nothing that does not import `chart` changes.

## publicPath and the auto public path

`output.publicPath` is the URL prefix the runtime (`__webpack_require__.p`) puts in front of every chunk, asset and CSS file it loads at runtime. Three ways to set it:

1. **Static**: `publicPath: "https://cdn.acme.com/shop/"`. Fine when you know the CDN URL at build time; wrong if the same artifact is promoted through dev, staging and prod on different hosts ("build once, deploy many").
2. **`"auto"`**: the runtime works out the directory of the **script that is running** from `import.meta.url` (ESM output), `document.currentScript.src`, the last `<script>` tag, or `self.location` in workers. This is the default for `target: "web"` in webpack 5 and in Rspack.
3. **At runtime**: assign the free variable `__webpack_public_path__ = window.__CDN__ + "/shop/"` as the **first** statement of the entry (in its own module imported first, because imports are hoisted).

Why it matters most for **Module Federation**: a remote's `remoteEntry.js` is executed on the **host's** page. If the remote used `publicPath: "/"`, its chunks would be requested from the host origin (`https://shell.acme.com/123.js`) and 404. With `"auto"`, the remote's runtime reads its own script URL (`https://cdn.acme.com/checkout/4.2.1/remoteEntry.js`) and loads chunks from that directory. MF 2.0 can also take the path from the manifest's `publicPath` / `getPublicPath`.

Edge cases a senior should know:

- `document.currentScript` is only set while a classic script is first executing; code that computes the path later (in a callback) gets `null`, which is why webpack captures it at startup.
- Workers have no `document`: their path comes from `self.location` or must be set explicitly.
- **CVE-2024-43788**: the auto public path runtime could be fooled by **DOM clobbering** (`<img name="currentScript" src="https://evil/">` shadowing `document.currentScript`), so chunks loaded from the attacker's origin. Fixed in webpack 5.94.0; a strict CSP also blocks the load.

```js run
// Model of the "auto" resolution order used by webpack's AutoPublicPathRuntimeModule.
function autoPublicPath(env) {
  let url = env.importMetaUrl
    ?? env.currentScriptSrc
    ?? env.scripts?.at(-1)
    ?? env.selfLocation;
  if (!url) throw new Error("Automatic publicPath is not supported in this browser");
  url = url.replace(/#.*$/, "").replace(/\?.*$/, "");     // drop hash and query
  return url.slice(0, url.lastIndexOf("/") + 1);           // the directory, with trailing slash
}
const cases = {
  "remote on host page": { currentScriptSrc: "https://cdn.acme.com/checkout/4.2.1/remoteEntry.js?v=3" },
  "ESM output":          { importMetaUrl: "https://cdn.acme.com/search/2.0.0/remoteEntry.mjs" },
  "worker":              { selfLocation: "https://shop.acme.com/assets/worker.8a1f.js" },
};
for (const [name, env] of Object.entries(cases)) console.log(`${name.padEnd(20)} -> ${autoPublicPath(env)}`);
try { autoPublicPath({}); } catch (e) { console.log(`${"no clues".padEnd(20)} -> Error: ${e.message}`); }
```

```js exercise id=chunk-url
// Implement chunkUrl(publicPath, scriptSrc, chunkId, hashes): build the URL the runtime would request
// for an async chunk named "<chunkId>.<hash>.js".
// - publicPath "auto": use the directory of scriptSrc (strip query/hash, keep trailing slash)
// - otherwise: use publicPath as given, adding a trailing "/" if missing
function chunkUrl(publicPath, scriptSrc, chunkId, hashes) {
  // TODO
  return "";
}
const hashes = { 512: "a1b2c3d4", 77: "ffee0011" };
console.log(chunkUrl("auto", "https://cdn.acme.com/checkout/4.2.1/remoteEntry.js?t=1", 512, hashes));
console.log(chunkUrl("/", "https://cdn.acme.com/checkout/4.2.1/remoteEntry.js", 512, hashes));
console.log(chunkUrl("https://static.acme.com/shell", "https://shell.acme.com/main.js", 77, hashes));
```

```text expect id=chunk-url
https://cdn.acme.com/checkout/4.2.1/512.a1b2c3d4.js
/512.a1b2c3d4.js
https://static.acme.com/shell/77.ffee0011.js
```

```js solution id=chunk-url
function chunkUrl(publicPath, scriptSrc, chunkId, hashes) {
  let base;
  if (publicPath === "auto") {
    const clean = scriptSrc.replace(/#.*$/, "").replace(/\?.*$/, "");
    base = clean.slice(0, clean.lastIndexOf("/") + 1);
  } else base = publicPath.endsWith("/") ? publicPath : publicPath + "/";
  return `${base}${chunkId}.${hashes[chunkId]}.js`;
}
const hashes = { 512: "a1b2c3d4", 77: "ffee0011" };
console.log(chunkUrl("auto", "https://cdn.acme.com/checkout/4.2.1/remoteEntry.js?t=1", 512, hashes));
console.log(chunkUrl("/", "https://cdn.acme.com/checkout/4.2.1/remoteEntry.js", 512, hashes));
console.log(chunkUrl("https://static.acme.com/shell", "https://shell.acme.com/main.js", 77, hashes));
```

The second line is the classic remote bug: with `publicPath: "/"` on the host page, the browser resolves `/512...js` against the **host** origin.

## Interview check

**Q: How does webpack 5's persistent cache know when to throw results away?**
> Each cached module carries a snapshot of the files and resolutions it depended on (timestamps and/or content hashes; `node_modules` checked by package version). Globally, the cache is invalidated when webpack, loaders or anything in `buildDependencies.config` changes, or when `cache.version`/`cache.name` differ. Values not visible as files, such as env vars baked in by `DefinePlugin`, must be added to `version` or `name`, or stale output is replayed.

**Q: Why did webpack 5 make `moduleIds: "deterministic"` the production default?**
> Natural ids depend on module order, so adding one import renumbers later modules and changes the content of unrelated files, breaking long-term caching. Deterministic ids are short hashes of the module path, so they only change when the module itself is added or moved, and they are shorter than named ids, which also leak paths.

**Q: What does `publicPath: "auto"` do?**
> The runtime derives the chunk base URL from the currently executing script: `import.meta.url`, `document.currentScript.src`, the last script tag, or `self.location` in workers. It lets one artifact be deployed to any host or sub-path and lets a federated remote load its chunks from its own CDN directory instead of the host's origin.

**Q: A remote works standalone but its lazy chunks 404 inside the shell. Why?**
> Its publicPath is relative to the page (`/` or a static path for its own host), so on the shell's page the chunks resolve against the shell origin. Use `publicPath: "auto"` in the remote, set `__webpack_public_path__` at runtime, or provide the public path through the MF 2.0 manifest.

**Q: Is `cache.type: "filesystem"` safe in CI?**
> Yes if the cache directory is restored with a key that includes the lockfile and config, `buildDependencies.config` lists the config, and environment-dependent values are part of `version`/`name`. Otherwise a cache built for one environment can be replayed in another. Measure the speedup and periodically build cold to catch cache-only bugs.
