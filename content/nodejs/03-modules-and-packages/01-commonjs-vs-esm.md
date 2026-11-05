---
title: "CommonJS vs ES modules"
description: How require and import differ in loading, binding semantics, caching and interop, how Node decides which one a file is, and require(esm).
minutes: 15
objectives:
  - Explain how Node decides whether a file is CJS or ESM
  - Contrast synchronous copy-on-require with asynchronous live bindings
  - Handle interop both ways, including require(esm) in Node 22+
  - Explain circular dependency behaviour in each system
---

## Explain it like I'm 10

Node has two module systems. CommonJS uses require, which loads the file right there, as the code runs, and returns its exports object; a value you pull out into your own variable is a copy. ES modules use import and export, are linked before any code runs, and give live, read-only links. Node picks the system from the file extension and package.json.

Think of sharing a class timetable. Copying one lesson time into your own notebook (destructuring from require) is a photocopy: later changes are not on it. ESM is a shared online calendar everyone sees updated, but only the owner can edit. Where the picture stops working: in CommonJS, if you keep the whole exports object and read a property later, you do see changes the module made to that object.

Example: a file app.mjs is always ESM, app.cjs is always CommonJS, and app.js follows the "type" field in package.json. From Node 22.12 and 20.19, require() can load an ES module too, as long as that module uses no top-level await.

**Words to know**
- **CommonJS (CJS)**: require and module.exports.
- **ES modules (ESM)**: import and export.
- **"type" field**: package.json setting "module" or "commonjs" for .js files.
- **Live binding**: an imported name that reflects later changes in the exporter.
- **Circular dependency**: modules importing each other.
- **require(esm)**: loading an ES module from CommonJS, supported in recent Node.

## How Node decides

| File | Treated as |
|---|---|
| `.cjs` | CommonJS, always |
| `.mjs` | ESM, always |
| `.js` | the nearest `package.json` `"type"`: `"module"` → ESM, `"commonjs"` or absent → CJS |
| `.js` with no `type` but ESM syntax | Node 22.7+ detects the syntax and reloads as ESM (with a warning hinting to set `type`) |

Set `"type"` explicitly. Detection costs a re-parse and surprises tools.

## The semantic differences

| | CommonJS | ESM |
|---|---|---|
| Syntax | `require()`, `module.exports` | `import`, `export` |
| Loading | synchronous, at the call site, can be conditional | parsed and linked **before** running; static imports hoisted; `import()` is async |
| Bindings | `require` returns the `exports` **object**; destructured values are copies | **live bindings**: an importer sees later reassignments of `export let` |
| Top-level `await` | no | yes |
| `this` at top level | `module.exports` | `undefined` |
| `__dirname`, `__filename`, `require` | provided by the module wrapper | not defined; use `import.meta.dirname` / `import.meta.filename` (20.11+), `import.meta.url` |
| File extensions in specifiers | optional (`./util`) | **mandatory** for relative paths (`./util.js`) |
| JSON | `require("./x.json")` | `import x from "./x.json" with { type: "json" }` |
| Strict mode | opt-in | always |

CJS works by wrapping your file:

```js
(function (exports, require, module, __filename, __dirname) {
  // your file
});
```

and caching `module.exports` in `require.cache` by resolved filename. Requiring the same file twice returns the same object, which is why a module is a natural singleton (until two copies of a package are installed at different paths).

## Live bindings vs copies

```js run
// Model: CJS gives you whatever exports held at require time; ESM bindings are getters.
function cjsModule() { const exports = {}; let count = 0; exports.count = count; exports.inc = () => { count++; exports.count = count; }; return exports; }
const { count, inc } = cjsModule();       // destructuring copies the value
inc(); inc();
console.log("CJS destructured count:", count);

function esmModule() { let count = 0; return Object.freeze({ get count() { return count; }, inc: () => count++ }); }
const ns = esmModule();                    // a module namespace object: read-only live bindings
ns.inc(); ns.inc();
console.log("ESM live binding count:", ns.count);
try { (function () { "use strict"; ns.count = 99; })(); } catch (e) { console.log("assigning an import:", e.constructor.name); }
```

(In real ESM, `count = 99` on an imported binding is a `TypeError: Assignment to constant variable` at runtime, and namespace objects are sealed exotic objects. The getter model captures the observable behaviour.)

## Circular dependencies

* **CJS:** `a` requires `b`; `b` requires `a` and gets `a`'s **partially filled** `exports` (whatever `a` assigned before its `require("b")` line). Code that reassigns `module.exports = {...}` later makes `b` hold a stale empty object.
* **ESM:** bindings are linked before evaluation, so `b` can reference `a`'s exports, but touching a `let`/`const`/`class` before `a` has evaluated throws `ReferenceError` (TDZ). Function declarations are hoisted and work.

```js exercise id=cjs-cycle
// Model CJS require with a cache. a.js: exports.early = "a-early"; require("b"); exports.late = "a-late"
// b.js: const a = require("a"); records what it saw: Object.keys(a)
// Implement requireMod so that the cache entry is created BEFORE the module body runs.
const sources = {
  a: (exports, require) => { exports.early = "a-early"; require("b"); exports.late = "a-late"; },
  b: (exports, require, seen) => { const a = require("a"); seen.push(`b saw a: ${Object.keys(a).join(",")}`); exports.done = true; },
};
const cache = {}; const seen = [];
function requireMod(name) {
  // TODO: return cached exports if present; otherwise create, cache, then run the body
  const module = { exports: {} };
  sources[name](module.exports, requireMod, seen);
  return module.exports;
}
const a = requireMod("a");
seen.push(`main saw a: ${Object.keys(a).join(",")}`);
console.log(seen.join("\n"));
```

```text expect id=cjs-cycle
b saw a: early
main saw a: early,late
```

```js solution id=cjs-cycle
const sources = {
  a: (exports, require) => { exports.early = "a-early"; require("b"); exports.late = "a-late"; },
  b: (exports, require, seen) => { const a = require("a"); seen.push(`b saw a: ${Object.keys(a).join(",")}`); exports.done = true; },
};
const cache = {}; const seen = [];
function requireMod(name) {
  if (cache[name]) return cache[name].exports;
  const module = { exports: {} };
  cache[name] = module;               // cached before running: this is what makes cycles terminate
  sources[name](module.exports, requireMod, seen);
  return module.exports;
}
const a = requireMod("a");
seen.push(`main saw a: ${Object.keys(a).join(",")}`);
console.log(seen.join("\n"));
```

(Without the cache the starter code recurses forever and hits a stack overflow, which is the point.)

## Interop

* **ESM importing CJS** always works. `import pkg from "cjs-pkg"` gives `module.exports` as the default; named imports work when Node's static analysis (cjs-module-lexer) can detect `exports.foo = ...` patterns.
* **CJS requiring ESM**: historically impossible (`ERR_REQUIRE_ESM`), you had to `await import()`. **`require(esm)`** is enabled by default from **Node 22.12** and **20.19**: `require()` of an ES module returns its namespace object, provided the ESM graph has **no top-level await** (otherwise `ERR_REQUIRE_ASYNC_MODULE`).

```js
// CJS file, Node 22.12+
const { z } = require("zod");               // fine even if zod were ESM-only
const config = require("./config.mjs");     // namespace object; default export at config.default
```

## Interview check

**Q: How does Node know whether `foo.js` is CommonJS or ESM?**
> Extension first (`.cjs`/`.mjs`), else the nearest package.json `"type"`. Newer Node also detects ESM syntax in ambiguous `.js` files, but you should set `"type"` explicitly.

**Q: Main difference between `require` and `import` semantics?**
> `require` is synchronous, dynamic and returns the exports object (values copied on destructure). ESM is statically linked before execution, asynchronous to load, and exposes read-only live bindings. ESM supports top-level await; CJS does not.

**Q: What happens with circular dependencies in CommonJS?**
> The second module receives the first one's partially populated exports, because the cache entry is created before the body runs. Keys assigned after the cyclic `require` are missing at that point; `module.exports = {}` reassignment makes it permanently stale.

**Q: Can CommonJS require an ES module?**
> Yes since Node 22.12 / 20.19 (`require(esm)` on by default), as long as the module graph has no top-level await. Before that, only `await import()`.

**Q: What replaces `__dirname` in ESM?**
> `import.meta.dirname` and `import.meta.filename` (Node 20.11+), or `fileURLToPath(new URL(".", import.meta.url))` on older versions.
