---
title: Writing webpack loaders and plugins
description: The loader API (this.async, pitching, raw, getOptions, cacheability), how Tapable hooks work (sync, waterfall, bail, async series and parallel), the compiler and compilation hooks a real plugin taps, and simulations of both you can extend.
minutes: 20
objectives:
  - Write a synchronous and an asynchronous loader, and explain the normal and pitching phases of a loader chain
  - Explain the Tapable hook types and how tap, tapAsync and tapPromise differ
  - Write a plugin that taps compiler and compilation hooks (thisCompilation, processAssets, emit, done) to inspect or add assets
---

## Explain it like I'm 10

You can extend webpack yourself. A loader changes one file as it is read. A plugin listens for moments in the build and acts, using a hook system called Tapable.

**Picture it:** a factory line. A loader is a worker at the start who reshapes each item, like painting every toy blue. A plugin is a supervisor who has asked to be called at certain moments: "tell me when the line starts", "tell me before boxes are sealed", and does a job then.

**Tiny example:** a loader that turns a `.txt` file into `export default "hello"`. A plugin that, when the build is about to finish, adds a file listing every output and its size. Some hooks run listeners in a row, passing a value along (waterfall); some stop at the first answer (bail); some run in parallel.

**Words to know:**
- **Loader**: a function from file content to new content.
- **this.async()**: lets a loader finish later, for async work.
- **Pitching**: a loader phase that runs before others, left to right.
- **Tapable**: webpack's hook library.
- **Hook**: a named moment where plugins can attach.
- **tap / tapAsync / tapPromise**: ways to attach a listener.
- **Compiler / compilation**: the whole webpack run / one build of the graph.

Lesson 01 showed that a loader transforms one file and a plugin sees the whole build. Interviewers for platform roles go one step further: "have you written one?" This lesson gives you the API surface and two simulations faithful enough to reason about ordering bugs.

## The loader API

```js
// svg-to-component-loader.js
module.exports = function (source, map, meta) {
  const options = this.getOptions({ type: "object", properties: { name: { type: "string" } } }); // validated
  this.cacheable(true);                       // default true; set false only for non-deterministic output
  this.addDependency(this.resourcePath + ".meta.json");   // rebuild (and invalidate the cache) if this changes
  const callback = this.async();              // async loader: return nothing, call callback later
  optimise(source).then(
    svg => callback(null, `export default ${JSON.stringify(svg)};`, map, meta),
    err => callback(err),
  );
};
module.exports.raw = true;                    // receive a Buffer instead of a UTF-8 string (images, fonts)
```

| Loader context member | Use |
|---|---|
| `this.getOptions(schema)` | options from the rule, validated against a JSON schema |
| `this.async()` / `this.callback(err, code, map, meta)` | async result, or several results (code + source map + metadata for the next loader) |
| `this.resourcePath`, `this.resourceQuery` | the file being loaded, and `?query` from the request |
| `this.addDependency(file)`, `this.addContextDependency(dir)` | extra watch and cache inputs |
| `this.emitFile(name, content)` | emit an asset (prefer asset modules instead) |
| `this.importModule(request)` | build and execute another module at build time (used by css extraction) |

A loader **chain** has two phases. Given `use: ["style-loader", "css-loader", "sass-loader"]`:

```text
pitch phase  (left to right):   style.pitch -> css.pitch -> sass.pitch
read file
normal phase (right to left):   sass(source) -> css(result) -> style(result)
```

If a `pitch` function **returns a value**, webpack skips the remaining loaders to its right *and* the file read, and goes straight back through the normal phase of the loaders to its **left**. `style-loader` uses this: its pitch returns code that `require`s the rest of the chain as a separate request (`!!css-loader!sass-loader!./x.scss`), so it can inject the CSS at runtime.

```js run
// A loader-chain runner with pitching, faithful to loader-runner's order.
function runLoaders(loaders, readFile, log) {
  for (let i = 0; i < loaders.length; i++) {          // pitch: left to right
    const l = loaders[i];
    log.push(`pitch ${l.name}`);
    const r = l.pitch?.();
    if (r !== undefined) {                              // short-circuit: back through loaders to the LEFT
      let value = r;
      for (let j = i - 1; j >= 0; j--) { log.push(`normal ${loaders[j].name}`); value = loaders[j].normal(value); }
      return value;
    }
  }
  let value = readFile();
  log.push("read file");
  for (let j = loaders.length - 1; j >= 0; j--) { log.push(`normal ${loaders[j].name}`); value = loaders[j].normal(value); }
  return value;
}
const sass = { name: "sass", normal: s => s.replace("$brand", "#06c") };
const css = { name: "css", normal: s => `export default ${JSON.stringify(s)}` };
const style = { name: "style", normal: s => `inject(${s})` };
let log = [];
console.log(runLoaders([style, css, sass], () => ".a{color:$brand}", log));
console.log(log.join(" > "));
log = [];
const pitchingStyle = { ...style, pitch: () => 'inject(require("!!css!sass!./a.scss"))' };
console.log(runLoaders([pitchingStyle, css, sass], () => ".a{color:$brand}", log));
console.log(log.join(" > "));
```

The second run never reads the file in this request: style-loader's pitch returned early, and the CSS is compiled by the separate `!!css!sass!` request it emitted (`!!` disables all configured loaders for that request so the chain does not loop).

```js exercise id=loader-chain
// Implement runChain(loaders, source): loaders are { name, normal?, pitch? } in config order (left to right).
// Return { result, order } where order lists "p:<name>" for pitches and "n:<name>" for normal calls,
// following the pitch/normal rules above (a pitch that returns a value short-circuits).
// A loader without `normal` passes the value through unchanged (still record "n:<name>").
function runChain(loaders, source) {
  // TODO
  return { result: source, order: [] };
}
const upper = { name: "upper", normal: s => s.toUpperCase() };
const exclaim = { name: "exclaim", normal: s => s + "!" };
const banner = { name: "banner", normal: s => "/*b*/" + s };
console.log(JSON.stringify(runChain([banner, upper, exclaim], "hi")));
const cached = { name: "cache", pitch: () => "from-cache" };
console.log(JSON.stringify(runChain([banner, cached, upper, exclaim], "hi")));
```

```text expect id=loader-chain
{"result":"/*b*/HI!","order":["p:banner","p:upper","p:exclaim","n:exclaim","n:upper","n:banner"]}
{"result":"/*b*/from-cache","order":["p:banner","p:cache","n:banner"]}
```

```js solution id=loader-chain
function runChain(loaders, source) {
  const order = [];
  const normal = (l, v) => { order.push(`n:${l.name}`); return l.normal ? l.normal(v) : v; };
  for (let i = 0; i < loaders.length; i++) {
    order.push(`p:${loaders[i].name}`);
    const r = loaders[i].pitch?.();
    if (r !== undefined) {
      let v = r;
      for (let j = i - 1; j >= 0; j--) v = normal(loaders[j], v);
      return { result: v, order };
    }
  }
  let v = source;
  for (let j = loaders.length - 1; j >= 0; j--) v = normal(loaders[j], v);
  return { result: v, order };
}
const upper = { name: "upper", normal: s => s.toUpperCase() };
const exclaim = { name: "exclaim", normal: s => s + "!" };
const banner = { name: "banner", normal: s => "/*b*/" + s };
console.log(JSON.stringify(runChain([banner, upper, exclaim], "hi")));
const cached = { name: "cache", pitch: () => "from-cache" };
console.log(JSON.stringify(runChain([banner, cached, upper, exclaim], "hi")));
```

This is exactly how `cache-loader` and `thread-loader` worked: a pitch that returns a cached result skips the expensive loaders to its right.

## Tapable: the hook system

Every webpack object with lifecycle events (`compiler`, `compilation`, `normalModuleFactory`, the JavaScript parser) exposes `hooks` built from the **Tapable** library. The hook class decides how taps are called:

| Hook class | Calls taps | Return value |
|---|---|---|
| `SyncHook` | in order | ignored |
| `SyncBailHook` | in order until one returns non-`undefined` | that value (e.g. `shouldEmit`, parser hooks that "handle" an expression) |
| `SyncWaterfallHook` | in order, each gets the previous return value | the final value (e.g. `assetPath` building file names) |
| `AsyncSeriesHook` | one after another, waiting for each | none (e.g. `emit`, `run`, `beforeCompile`) |
| `AsyncParallelHook` | all at once | none (e.g. `make`) |
| `AsyncSeriesBailHook`, `AsyncSeriesWaterfallHook` | async versions of the above | |

Taps are registered with `tap(name, fn)` (sync), `tapAsync(name, (args..., callback) => ...)` or `tapPromise(name, async fn)`. Async taps are only allowed on async hooks. Options like `{ name, stage }` or `{ before: "OtherPlugin" }` change ordering; `processAssets` uses stages such as `PROCESS_ASSETS_STAGE_OPTIMIZE_SIZE` (minifiers) and `PROCESS_ASSETS_STAGE_REPORT` (analysis, after everything).

The compiler lifecycle, as far as plugin authors care:

```text
compiler.hooks:  environment -> afterPlugins -> run / watchRun (async series)
              -> thisCompilation / compilation (sync: get the compilation object, tap its hooks)
              -> make (async parallel: entries are added and the module graph is built)
              -> compilation.hooks: buildModule, succeedModule, finishModules, seal,
                                    optimizeChunks, processAssets (by stage)
              -> emit (async series: last chance to change assets before writing)
              -> afterEmit -> done (stats available) | failed
```

`thisCompilation` fires only for the main compilation, not child compilations (html-webpack-plugin and css extraction create children), which is why asset-emitting plugins use it.

```js run
// A minimal Tapable: enough to see how hook types differ.
class Hook {
  constructor(kind) { this.kind = kind; this.taps = []; }
  tap(opts, fn) { const o = typeof opts === "string" ? { name: opts } : opts; this.taps.push({ ...o, fn, stage: o.stage ?? 0 }); this.taps.sort((a, b) => a.stage - b.stage); }
  tapPromise(opts, fn) { this.tap(opts, fn); }
  call(...args) {
    if (this.kind === "sync") { this.taps.forEach(t => t.fn(...args)); return; }
    if (this.kind === "bail") { for (const t of this.taps) { const r = t.fn(...args); if (r !== undefined) return r; } return; }
    if (this.kind === "waterfall") return this.taps.reduce((acc, t) => { const r = t.fn(acc, ...args.slice(1)); return r === undefined ? acc : r; }, args[0]);
  }
  async promise(...args) {
    if (this.kind === "asyncSeries") { for (const t of this.taps) await t.fn(...args); }
    if (this.kind === "asyncParallel") { await Promise.all(this.taps.map(t => t.fn(...args))); }
  }
}
const assetPath = new Hook("waterfall");
assetPath.tap("Hash", p => p.replace("[contenthash]", "3f9a1c2b"));
assetPath.tap("Cdn", p => "https://cdn.acme.com/" + p);
console.log("waterfall:", assetPath.call("[name].[contenthash].js").replace("[name]", "main"));

const shouldEmit = new Hook("bail");
shouldEmit.tap("NoErrors", c => (c.errors.length ? false : undefined));
shouldEmit.tap("Never", () => { throw new Error("not reached when an earlier tap bails"); });
console.log("bail:", shouldEmit.call({ errors: ["TS2322"] }));

const emit = new Hook("asyncSeries");
const order = [];
emit.tapPromise("Slow", async () => { await null; order.push("slow done"); });
emit.tapPromise("Fast", async () => { order.push("fast"); });
await emit.promise();
console.log("asyncSeries:", order.join(" -> "));
```

## A plugin, end to end

The simulation below models the compiler/compilation objects just enough to run a real-shaped plugin: an **asset manifest** plugin that writes `manifest.json` (logical name to hashed file name, used by server templates and MF registries) and fails the build if an asset exceeds a size budget.

```js run
class Hook {
  constructor(kind) { this.kind = kind; this.taps = []; }
  tap(o, fn) { const t = typeof o === "string" ? { name: o } : o; this.taps.push({ ...t, fn, stage: t.stage ?? 0 }); this.taps.sort((a, b) => a.stage - b.stage); }
  tapPromise(o, fn) { this.tap(o, fn); }
  call(...a) { this.taps.forEach(t => t.fn(...a)); }
  async promise(...a) { for (const t of this.taps) await t.fn(...a); }
}
const STAGE = { OPTIMIZE_SIZE: 400, SUMMARIZE: 1000, REPORT: 5000 };
function createCompiler(plugins) {
  const compiler = { hooks: { thisCompilation: new Hook("sync"), emit: new Hook("asyncSeries"), done: new Hook("sync") } };
  plugins.forEach(p => p.apply(compiler));
  return {
    async run() {
      const compilation = {
        assets: { "main.3f9a1c2b.js": "x".repeat(1200), "vendors.77aa01bc.js": "y".repeat(5200), "main.3f9a1c2b.css": "z".repeat(300) },
        chunks: [{ name: "main", files: ["main.3f9a1c2b.js", "main.3f9a1c2b.css"] }, { name: "vendors", files: ["vendors.77aa01bc.js"] }],
        errors: [], warnings: [],
        hooks: { processAssets: new Hook("sync") },
        emitAsset(name, source) { this.assets[name] = source; },
      };
      compiler.hooks.thisCompilation.call(compilation);
      compilation.hooks.processAssets.call(compilation.assets);
      await compiler.hooks.emit.promise(compilation);
      compiler.hooks.done.call({ compilation, hasErrors: () => compilation.errors.length > 0 });
    },
  };
}

class ManifestPlugin {
  constructor({ budget }) { this.budget = budget; }
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("ManifestPlugin", compilation => {
      compilation.hooks.processAssets.tap({ name: "ManifestPlugin", stage: STAGE.REPORT }, assets => {
        const manifest = {};
        for (const chunk of compilation.chunks) for (const file of chunk.files) manifest[`${chunk.name}${file.slice(file.lastIndexOf("."))}`] = file;
        compilation.emitAsset("manifest.json", JSON.stringify(manifest, null, 2));
        for (const [name, src] of Object.entries(assets))
          if (name.endsWith(".js") && src.length > this.budget) compilation.errors.push(`${name} is ${src.length} B, budget ${this.budget} B`);
      });
    });
    compiler.hooks.done.tap("ManifestPlugin", stats => {
      console.log("emitted:", Object.keys(stats.compilation.assets).sort().join(", "));
      console.log(stats.compilation.assets["manifest.json"]);
      console.log(stats.hasErrors() ? "build FAILED: " + stats.compilation.errors.join("; ") : "build ok");
    });
  }
}
await createCompiler([new ManifestPlugin({ budget: 5000 })]).run();
```

The real plugin is the same shape: `compiler.hooks.thisCompilation.tap(...)`, then `compilation.hooks.processAssets.tap({ name, stage: Compilation.PROCESS_ASSETS_STAGE_REPORT }, ...)`, `compilation.emitAsset(name, new compiler.webpack.sources.RawSource(json))` and `compilation.errors.push(new compiler.webpack.WebpackError(msg))`. Using `compiler.webpack` rather than `require("webpack")` keeps the plugin working when the user's webpack instance differs from yours (and in Rspack, which implements most of these hooks).

```js exercise id=plugin-order
// Implement a SyncWaterfall-style hook with stages, then use it.
// createHook() returns { tap({ name, stage = 0 }, fn), call(initial) } where taps run in ascending stage
// order (equal stages keep registration order) and each tap receives the previous value. A tap that
// returns undefined passes the value through. call() returns the final value and records the tap names
// in hook.calls (array, in call order).
function createHook() {
  // TODO
  return { calls: [], tap() {}, call(v) { return v; } };
}
const h = createHook();
h.tap({ name: "Report", stage: 5000 }, v => v + " | report");
h.tap({ name: "Minify", stage: 400 }, v => v.replace(/\s+/g, " "));
h.tap({ name: "Banner" }, v => "/* (c) acme */ " + v);
h.tap({ name: "Noop", stage: 400 }, () => undefined);
console.log(h.call("const   a =   1;"));
console.log(h.calls.join(" -> "));
```

```text expect id=plugin-order
/* (c) acme */ const a = 1; | report
Banner -> Minify -> Noop -> Report
```

```js solution id=plugin-order
function createHook() {
  const taps = [];
  const hook = {
    calls: [],
    tap(opts, fn) { taps.push({ name: opts.name, stage: opts.stage ?? 0, fn, i: taps.length }); },
    call(v) {
      const ordered = [...taps].sort((a, b) => a.stage - b.stage || a.i - b.i);
      for (const t of ordered) { hook.calls.push(t.name); const r = t.fn(v); if (r !== undefined) v = r; }
      return v;
    },
  };
  return hook;
}
const h = createHook();
h.tap({ name: "Report", stage: 5000 }, v => v + " | report");
h.tap({ name: "Minify", stage: 400 }, v => v.replace(/\s+/g, " "));
h.tap({ name: "Banner" }, v => "/* (c) acme */ " + v);
h.tap({ name: "Noop", stage: 400 }, () => undefined);
console.log(h.call("const   a =   1;"));
console.log(h.calls.join(" -> "));
```

Note the banner ran **before** minification because its stage (0) is lower. In real webpack that is the bug behind "my banner disappeared": add banners at `PROCESS_ASSETS_STAGE_ADDITIONS` and make sure the minifier keeps comments, or use `BannerPlugin`, which taps at the right stage.

## Interview check

**Q: Walk me through writing a loader.**
> Export a function that receives the source (string, or a Buffer with `raw = true`), reads validated options via `this.getOptions`, and returns code, or calls `this.async()` and later the callback with `(err, code, map, meta)`. Declare extra inputs with `addDependency` so watch mode and the persistent cache invalidate correctly, stay deterministic so it remains cacheable, and pass source maps through.

**Q: What is the pitching phase?**
> Before the normal right-to-left pass, webpack calls each loader's `pitch` from left to right. If a pitch returns a value, the remaining loaders and the file read are skipped and the result flows back through the loaders to its left. style-loader uses it to emit a runtime module that requires the rest of the chain; cache-loader used it to return cached output.

**Q: What are Tapable hooks, and how do `SyncBailHook` and `SyncWaterfallHook` differ?**
> Tapable is the event system behind webpack's compiler, compilation, factories and parser. A bail hook stops at the first tap that returns a non-undefined value and returns it; a waterfall hook threads each tap's return value into the next and returns the final value. Async hooks run taps in series or in parallel and accept `tapAsync`/`tapPromise`.

**Q: Which hooks would you use to add a file to the output?**
> `compiler.hooks.thisCompilation` to get the main compilation, then `compilation.hooks.processAssets` at a suitable stage (`PROCESS_ASSETS_STAGE_ADDITIONAL` to add, `..._REPORT` for analysis after optimisation), and `compilation.emitAsset` with a `RawSource`. Mutating `compilation.assets` in `emit` is the webpack 4 style and is deprecated.

**Q: When is a loader the wrong tool?**
> When the logic needs more than one module: dedupe across files, emitting a manifest, changing chunking, reading the final asset list. That needs a plugin. Conversely, per-file source transforms belong in a loader so they are cached per module.
