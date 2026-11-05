---
title: Modules - ESM vs CommonJS
description: Static vs dynamic module systems, live bindings, interop, tree shaking, dynamic import and circular dependencies.
minutes: 13
objectives:
  - Contrast ESM and CommonJS loading, binding and evaluation semantics
  - Explain why ESM enables tree shaking and top-level await
  - Simulate the module pattern and CJS caching to understand live vs copied bindings
---

## Explain it like I'm 10

Big programs are split into files called modules, which share code with each other. JavaScript has two module systems. CommonJS (the older Node way) loads files while the program runs and hands over a copy of what was exported. ES modules (the modern standard) are planned out before running and share live links to the exported names.

Think of sharing a scoreboard. CommonJS is like taking a photo of the scoreboard: you keep the score as it was. ES modules are like a live screen on your wall showing the real scoreboard, always current.

Example: module A exports count = 0 and a function to add one. With ES modules, after calling it, importers see 1. With CommonJS, a count you copied out with const { count } = require(...) still shows 0.

**Words to know**
- **Module**: a file that keeps its own scope and exports what others may use.
- **CommonJS (require / module.exports)**: Node's original, dynamic module system.
- **ESM (import / export)**: the standard, static module system.
- **Live binding**: an imported name that always reflects the exporter's current value.
- **Tree shaking**: removing unused exports at build time, possible because ESM is static.
- **Circular dependency**: two modules that import each other.

> The cells in this app run in an isolated worker and **cannot** `import` or `require`. The module syntax below is static; the runnable cells simulate the semantics.

## Side by side

```js
// ESM: math.mjs
export const PI = 3.14159;
export function area(r) { return PI * r * r; }
export default class Circle {}
// consumer
import Circle, { area, PI as pi } from "./math.mjs";
const { heavy } = await import("./heavy.mjs");     // dynamic, returns a promise

// CommonJS: math.cjs
const PI = 3.14159;
module.exports = { PI, area: r => PI * r * r };
// consumer
const { area } = require("./math.cjs");           // synchronous
```

| | ESM | CommonJS |
|---|---|---|
| Syntax | `import` / `export`, static, top level only | `require()` / `module.exports`, anywhere |
| Resolution | parsed ahead of time; graph known before running | at runtime, as `require` executes |
| Loading | async-capable (browser, top-level await) | synchronous (file system) |
| Bindings | **live** read-only views of the exporter's variables | a **copy** of whatever `module.exports` held |
| `this` at top | `undefined`, always strict | `module.exports`, sloppy unless `"use strict"` |
| Tree shaking | yes (static shape) | hard (dynamic) |
| Node selection | `.mjs` or `"type": "module"` | `.cjs` or default |

## Live bindings vs copies

```js run
// Simulating an ESM live binding with a getter, and CJS with a value copy
function makeCounterModule() {
  let count = 0;
  const increment = () => { count++; };
  return { esm: { get count() { return count; }, increment }, cjs: { count, increment } };
}
const mod = makeCounterModule();
const { cjs } = mod;
mod.esm.increment(); mod.esm.increment();
console.log(`ESM import sees ${mod.esm.count}; CJS destructured copy sees ${cjs.count}`);
```

## Caching and circular dependencies

Both systems evaluate a module once and cache it. In a cycle, CJS hands back the **partially filled** `module.exports` of the module still executing; ESM hoists declarations so functions are available, but `let`/`const`/`class` exports are in the TDZ until evaluated (ReferenceError).

```js run
// a tiny CommonJS-style loader to show caching and partial exports in a cycle
const sources = {
  a: (module, require) => { module.exports.fromA = "a-early"; const b = require("b"); module.exports.seenB = b.fromB; module.exports.fromA = "a-done"; },
  b: (module, require) => { const a = require("a"); module.exports.fromB = `b saw ${a.fromA}`; },
};
const cache = {};
function require(name) {
  if (cache[name]) return cache[name].exports;
  const module = { exports: {} };
  cache[name] = module;               // cached BEFORE executing: this is what makes cycles terminate
  sources[name](module, require);
  return module.exports;
}
console.log(require("a"));
console.log(require("a") === require("a"));
```

## Interop and bundlers

* ESM can `import` CJS (the default import is `module.exports`); CJS can only `require` ESM in newer Node (unflagged since 22.12 and 20.19, synchronous graphs only: no top-level await) or use `await import()`.
* Bundlers (webpack, Rollup, Rolldown in Vite 8, esbuild) tree-shake ESM by marking unused exports; `"sideEffects": false` in package.json lets them drop whole files.
* Dual packages publish both via `"exports": { "import": "./index.mjs", "require": "./index.cjs" }` (watch for the dual-package hazard: two copies of state).
* `import()` is the code-splitting point: `React.lazy(() => import("./Page"))`.

## Exercise: build a module registry

Implement `define(name, deps, factory)` and `load(name)` (AMD-style): `load` resolves deps recursively, calls the factory once with the dependency exports, caches the result, and logs `init <name>` the first time a module is evaluated.

```js exercise id=module-registry
const registry = {};
const cache = {};
function define(name, deps, factory) { registry[name] = { deps, factory }; }
function load(name) {
  // TODO
}
define("config", [], () => ({ base: 10 }));
define("math", ["config"], cfg => ({ add: x => x + cfg.base }));
define("app", ["math", "config"], (m, cfg) => m.add(cfg.base));
console.log(load("app"));
console.log(load("math").add(1));
```

```text expect id=module-registry
init config
init math
init app
20
11
```

```js solution id=module-registry
const registry = {};
const cache = {};
function define(name, deps, factory) { registry[name] = { deps, factory }; }
function load(name) {
  if (name in cache) return cache[name];
  const { deps, factory } = registry[name];
  const args = deps.map(load);
  console.log(`init ${name}`);
  cache[name] = factory(...args);
  return cache[name];
}
define("config", [], () => ({ base: 10 }));
define("math", ["config"], cfg => ({ add: x => x + cfg.base }));
define("app", ["math", "config"], (m, cfg) => m.add(cfg.base));
console.log(load("app"));
console.log(load("math").add(1));
```

## Interview check

**Q: Main differences between ESM and CommonJS?**
> ESM is static (analyzable, tree-shakable), async-capable, strict, with live read-only bindings and top-level await. CJS is dynamic, synchronous, returns a copy of `module.exports`, and resolves at runtime.

**Q: Why can bundlers tree-shake ESM but not CJS reliably?**
> ESM imports/exports are fixed at parse time, so the bundler knows which exports are used. `require` can be conditional or computed, and `module.exports` can be mutated at runtime.

**Q: What is a live binding?**
> An imported name is a view of the exporting module's variable. If the exporter reassigns it, importers see the new value; importers cannot reassign it themselves.

**Q: How does `import()` help performance?**
> It loads a module on demand and returns a promise, creating a separate chunk. Used for route-level code splitting, lazy components and heavy libraries loaded on interaction.
