---
title: Entry, output, loaders, plugins and the module graph
description: How webpack turns an entry point into a dependency graph and emits bundles, the difference between loaders and plugins, and a working mini bundler.
minutes: 16
objectives:
  - Explain entry, output, mode, loaders, plugins and resolve in a webpack config
  - Distinguish loaders (per-file transforms) from plugins (hooks into the compilation lifecycle)
  - Build a module graph from an entry, order it, wrap modules and emit a runnable bundle
---

## Explain it like I'm 10

Webpack is a bundler: it starts at one file, follows every import to find all the files the app needs, and packs them into a few files the browser can load.

**Picture it:** packing for a trip from a single list that says "see also the beach list" and "see also the medicine list". You follow every "see also" until you have everything, then pack it into a few suitcases. Some items need preparing first, like folding clothes (loaders). Others are jobs on the whole packing, like weighing every suitcase (plugins).

**Tiny example:** `index.js` imports `app.js`, which imports `button.js` and `styles.css`. Webpack builds a map of these four, uses a CSS loader to turn the stylesheet into something JavaScript can import, and writes `main.js`.

**Words to know:**
- **Entry**: the starting file.
- **Output**: where bundles are written and how they are named.
- **Module graph**: the map of files and their imports.
- **Loader**: transforms one file type, such as TypeScript or CSS, before it joins the graph.
- **Plugin**: hooks into the whole build to do wider jobs, such as writing HTML or minifying.
- **Mode**: development or production settings.

## The five core concepts

```js
// webpack.config.js (webpack 5)
const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");

module.exports = {
  mode: "production",                       // enables minification, tree shaking, scope hoisting
  entry: { main: "./src/index.tsx" },       // where graph traversal starts
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "[name].[contenthash].js",    // long-term caching (lesson 04)
    chunkFilename: "[name].[contenthash].js",
    publicPath: "/static/",                 // URL prefix the runtime uses to load chunks
    clean: true,
  },
  resolve: { extensions: [".tsx", ".ts", ".js"], alias: { "@": path.resolve(__dirname, "src") } },
  module: {
    rules: [
      { test: /\.[jt]sx?$/, exclude: /node_modules/, use: "babel-loader" },
      { test: /\.css$/, use: [MiniCssExtractPlugin.loader, "css-loader"] },  // right-to-left
      { test: /\.(png|svg)$/, type: "asset" },  // asset modules replace file-loader/url-loader
    ],
  },
  plugins: [new HtmlWebpackPlugin({ template: "public/index.html" }), new MiniCssExtractPlugin()],
};
```

| Concept | Role |
|---|---|
| **entry** | Starting module(s). Each entry produces an entry chunk. |
| **output** | Where and how files are written: path, filename templates, `publicPath`. |
| **loaders** | Functions `source -> source` applied **per module** matching a rule. They let webpack understand non-JS (TS, CSS, images). Chains run **right to left** (last loader first). |
| **plugins** | Objects with `apply(compiler)` that tap **compiler and compilation hooks** (Tapable). They do everything that is not "transform one file": emit HTML, extract CSS, define env vars, analyse bundles, Module Federation. |
| **mode** | `development` / `production` / `none` presets for optimisation defaults. |

> A loader sees one file and returns code. A plugin sees the whole build. If you need to know about other modules, chunks or the output, it is a plugin.

A loader is just a function:

```js
// my-loader.js: replaces __VERSION__ in every matched module
module.exports = function (source) {
  const { version } = this.getOptions();   // `this` is the loader context
  return source.replaceAll("__VERSION__", JSON.stringify(version));
};
```

A plugin taps hooks:

```js
class ListAssetsPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("ListAssets", compilation => {
      compilation.hooks.processAssets.tap({ name: "ListAssets", stage: compilation.constructor.PROCESS_ASSETS_STAGE_REPORT }, assets => {
        const list = Object.keys(assets).join("\n");
        compilation.emitAsset("assets.txt", new compiler.webpack.sources.RawSource(list));
      });
    });
  }
}
```

## How a build works

```text
entry ./src/index.js
  -> resolve path (resolve.extensions, alias, node_modules, package "exports")
  -> run matching loaders -> JS source
  -> parse to AST, collect import/require/import() -> dependencies
  -> recurse for each dependency                      (the MODULE GRAPH)
  -> seal: group modules into CHUNKS (entry chunks + async chunks from import())
  -> optimise: tree shaking, splitChunks, concatenation (scope hoisting), minify
  -> emit: render chunks with the webpack runtime, write assets
```

The output of a classic (non-hoisted) bundle is a map from module id to a **function wrapper**, plus a tiny runtime `__webpack_require__` that executes a module once and caches its exports. We can build exactly that.

## A mini bundler

```js run
// In-memory "filesystem". Supported syntax (a simplification):
//   import { a, b } from "./x.js";   export const n = ...;   export function f() {}
const files = {
  "/src/index.js": `import { greet } from "./greet.js";\nimport { VERSION } from "./config.js";\nconsole.log(greet("team") + " v" + VERSION);`,
  "/src/greet.js": `import { punct } from "./util.js";\nexport function greet(n) { return "hello " + n + punct(); }`,
  "/src/util.js": `export function punct() { return "!"; }`,
  "/src/config.js": `export const VERSION = "1.2.0";`,
};
const resolve = (from, spec) => {
  const dir = from.slice(0, from.lastIndexOf("/"));
  const parts = (dir + "/" + spec).split("/");
  const out = [];
  for (const p of parts) { if (p === "..") out.pop(); else if (p !== "." && p !== "") out.push(p); }
  return "/" + out.join("/");
};
const IMPORT = /import\s*\{([^}]*)\}\s*from\s*"([^"]+)";?/g;

function buildGraph(entry) {
  const graph = new Map();
  const visit = file => {
    if (graph.has(file)) return;
    const src = files[file];
    if (src === undefined) throw new Error(`Module not found: ${file}`);
    const deps = [...src.matchAll(IMPORT)].map(m => resolve(file, m[2]));
    graph.set(file, { src, deps });
    deps.forEach(visit);
  };
  visit(entry);
  return graph;
}

function transform(file, src) {           // ESM -> wrapper-friendly code
  const exported = [];
  let code = src.replace(IMPORT, (_, names, spec) => `const {${names}} = __require(${JSON.stringify(resolve(file, spec))});`);
  code = code.replace(/export\s+(const|let|function)\s+(\w+)/g, (_, kw, name) => { exported.push(name); return `${kw} ${name}`; });
  return code + "\n" + exported.map(n => `exports.${n} = ${n};`).join("\n");
}

function bundle(entry) {
  const graph = buildGraph(entry);
  const modules = [...graph].map(([id, m]) =>
    `${JSON.stringify(id)}: function (exports, __require) {\n${transform(id, m.src)}\n}`).join(",\n");
  return `const modules = {\n${modules}\n};
const cache = {};
function __require(id) {
  if (cache[id]) return cache[id].exports;
  const module = (cache[id] = { exports: {} });
  modules[id](module.exports, __require);
  return module.exports;
}
__require(${JSON.stringify(entry)});`;
}

const graph = buildGraph("/src/index.js");
for (const [id, m] of graph) console.log(`${id} -> [${m.deps.join(", ")}]`);
const out = bundle("/src/index.js");
console.log(`bundle is ${out.length} chars; running it:`);
new Function("console", out)(console);
```

What the simulation simplifies: it handles one import form, copies values instead of keeping **live bindings** (webpack uses getters via `__webpack_require__.d`), has no loaders, and ignores `node_modules` resolution. The shape (graph, wrappers, cached require) is the real one.

Webpack 5 in production goes further with **module concatenation** (scope hoisting): modules that are only imported via ESM are inlined into one function scope so the wrappers disappear. It bails out for CommonJS modules, modules used by several chunks, or `eval`.

```js exercise id=postorder
// Webpack evaluates dependencies before dependents (depth-first post-order).
// Implement evalOrder(graph, entry) returning the order modules FINISH evaluating,
// visiting deps in listed order and each module once.
const graph = {
  "index": ["a", "b"],
  "a": ["c"],
  "b": ["c", "d"],
  "c": [],
  "d": [],
};
function evalOrder(graph, entry) {
  // TODO
  return [];
}
console.log(evalOrder(graph, "index").join(" "));
```

```text expect id=postorder
c a d b index
```

```js solution id=postorder
const graph = {
  "index": ["a", "b"],
  "a": ["c"],
  "b": ["c", "d"],
  "c": [],
  "d": [],
};
function evalOrder(graph, entry) {
  const seen = new Set(), order = [];
  const visit = n => {
    if (seen.has(n)) return;
    seen.add(n);
    graph[n].forEach(visit);
    order.push(n);
  };
  visit(entry);
  return order;
}
console.log(evalOrder(graph, "index").join(" "));
```

```js exercise id=missing
// Real bundlers fail the build on unresolved imports. Implement unresolved(files, entry):
// walk imports (same regex style as above, specifiers are absolute here) and return a sorted
// list of "importer -> missing" strings. Do not recurse into missing files.
const files = {
  "/index.js": `import { a } from "/a.js";\nimport { x } from "/x.js";`,
  "/a.js": `import { b } from "/b.js";\nimport { y } from "/y.js";`,
  "/b.js": `export const b = 1;`,
};
function unresolved(files, entry) {
  // TODO
  return [];
}
console.log(unresolved(files, "/index.js"));
```

```text expect id=missing
[
  "/a.js -> /y.js",
  "/index.js -> /x.js"
]
```

```js solution id=missing
const files = {
  "/index.js": `import { a } from "/a.js";\nimport { x } from "/x.js";`,
  "/a.js": `import { b } from "/b.js";\nimport { y } from "/y.js";`,
  "/b.js": `export const b = 1;`,
};
function unresolved(files, entry) {
  const RE = /import\s*\{[^}]*\}\s*from\s*"([^"]+)"/g;
  const seen = new Set(), missing = [];
  const visit = f => {
    if (seen.has(f)) return;
    seen.add(f);
    for (const m of files[f].matchAll(RE)) {
      if (files[m[1]] === undefined) missing.push(`${f} -> ${m[1]}`);
      else visit(m[1]);
    }
  };
  visit(entry);
  return missing.sort();
}
console.log(unresolved(files, "/index.js"));
```

## Interview check

**Q: Loaders vs plugins?**
> Loaders transform individual module sources matching a rule (TS to JS, CSS to JS module, images to URLs), applied right to left in a chain. Plugins tap Tapable hooks on the compiler and compilation and can see and change the whole build: chunks, assets, the HTML, environment definitions. Module Federation, HtmlWebpackPlugin and MiniCssExtractPlugin are plugins.

**Q: What is the module graph and how is it built?**
> Starting at each entry, webpack resolves the path, runs loaders, parses the result to an AST, records every static import, `require` and dynamic `import()` as a dependency, and recurses. The graph is the input to chunking, tree shaking and code generation.

**Q: What does `__webpack_require__` do?**
> It looks up a module function by id, runs it once with `module`, `exports` and the require function, caches the exports and returns them. It also has helpers: `.d` to define getter-based live exports, `.e` to load async chunks, `.p` for publicPath.

**Q: What is scope hoisting and when does it bail out?**
> `ModuleConcatenationPlugin` (on in production) inlines ESM modules into a single scope, removing wrapper functions and enabling better minification. It bails out for CommonJS, modules shared between chunks, modules using `eval`, or when exports are accessed dynamically. `--stats-optimization-bailout` shows why.

**Q: Why might `publicPath` break a deployed app?**
> The runtime prefixes async chunk URLs with it. If assets are served from a CDN or a sub-path but `publicPath` is `/`, lazy chunks 404 (ChunkLoadError). Use `"auto"` (webpack 5 infers from `document.currentScript`) or set it to the CDN URL, which matters especially for Module Federation remotes.
