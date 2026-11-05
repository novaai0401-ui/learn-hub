---
title: "V8 internals and the build pipeline: JIT tiers, hidden classes, transpilers and polyfills"
description: How V8 tiers code through Ignition, Sparkplug, Maglev and TurboFan, why object shapes and inline caches matter, and what Babel, bundlers, core-js, browserslist and source maps each do.
minutes: 15
objectives:
  - Describe V8's tiers and what triggers optimization and deoptimization
  - Explain hidden classes (maps) and monomorphic vs megamorphic inline caches
  - Write shape-stable code and recognize patterns that cause deopts
  - Separate syntax transforms from runtime polyfills and configure targets with browserslist
  - Explain what source maps contain and the risks of shipping them
---

## Explain it like I'm 10

Two stories about how your JavaScript reaches users. First, the V8 engine runs code quickly by starting with a simple interpreter and upgrading frequently used code to faster compiled versions, as long as your objects keep predictable shapes. Second, before code ships, build tools translate modern syntax for older browsers, add missing features, bundle files, and create maps back to your original code.

Think of a new worker in a factory. At first they follow the manual step by step. Jobs they do often, they learn by heart and do much faster. If a job suddenly changes shape, they go back to the manual.

Example: a function that always receives points shaped like x then y gets optimized. Feed it objects shaped y then x and it may slow down again.

**Words to know**
- **JIT (just-in-time) compiler**: turns hot code into fast machine code while the program runs.
- **Tiers (Ignition, Sparkplug, Maglev, TurboFan)**: V8's steps from interpreter to most optimized.
- **Deoptimization**: falling back to slower code when assumptions break.
- **Transpiler (Babel)**: rewrites new syntax into older syntax.
- **Polyfill (core-js)**: code that adds a missing built-in feature at runtime.
- **browserslist**: a list of target browsers that tools use to decide what to transform.
- **Source map**: a file mapping shipped code back to original source.

## The tiers

V8 does not compile JavaScript once. It starts cheap and spends more effort only on hot code:

| Tier | Kind | What it does |
|---|---|---|
| **Ignition** | bytecode interpreter | Parses to AST, emits bytecode, runs it, records **type feedback** in feedback vectors |
| **Sparkplug** | baseline compiler | Translates bytecode to machine code without optimizing; very fast to compile |
| **Maglev** | mid-tier optimizer | Uses feedback for quick SSA-based optimization (since Chrome 117) |
| **TurboFan** | top-tier optimizer | Speculative inlining, escape analysis, specialized machine code |

Optimizing tiers **speculate**: "this `+` has always seen two small integers", "`p.x` has always seen objects of shape M1". They insert cheap checks; if a check fails, the function **deoptimizes** back to the interpreter, which is expensive, and may be reoptimized later with more general assumptions.

Lazy parsing also matters: functions are only pre-parsed until first call, which is why huge bundles cost parse/compile time even for code that never runs (a reason to code-split).

## Hidden classes (maps) and inline caches

Objects with the same properties **added in the same order** share a hidden class (V8 calls it a *map*). A property access site keeps an **inline cache** (IC) of shapes it has seen:

* **monomorphic**: one shape, the fastest (a direct offset load)
* **polymorphic**: 2 to 4 shapes, a short linear check
* **megamorphic**: more, falls back to a global hash-table lookup; much slower

```js
function Point(x, y) { this.x = x; this.y = y; }   // every Point: same map
const a = new Point(1, 2), b = new Point(3, 4);    // getX(a), getX(b) stay monomorphic

const c = { y: 1 }; c.x = 2;                         // different insertion order -> different map
const d = { x: 1 }; d.z = 3; d.y = 2;                // yet another map
delete a.y;                                          // switches `a` to slow "dictionary mode"
```

Practical rules:

* Initialize all fields in the constructor (or as class fields), in the same order, even if `null`.
* Do not `delete` properties on hot objects; set them to `undefined`.
* Keep arrays homogeneous (V8 tracks *elements kinds*: SMI, double, generic) and avoid holes (`new Array(1000)` creates a holey array; `arr[999] = x` on an empty array too).
* Do not change a function's argument types across calls on hot paths (a function that sees numbers and strings becomes polymorphic).

You can inspect this in Node with `node --allow-natives-syntax` and `%HaveSameMap(a, b)`, or `--trace-deopt`. In the browser worker we can only reason about it, so the exercise below models shapes explicitly.

```js run
// A model of hidden-class transitions: a shape is identified by its ordered key list.
const shapeOf = o => Object.keys(o).join(",");
const fromConstructor = [1, 2, 3].map(i => ({ id: i, name: `n${i}`, active: true }));
const adHoc = [1, 2, 3].map(i => {
  const o = {};
  if (i % 2) o.active = true;
  o.id = i;
  if (i !== 2) o.name = `n${i}`;
  return o;
});
console.log(`constructor-built shapes: ${new Set(fromConstructor.map(shapeOf)).size}`);
console.log(`ad-hoc shapes: ${new Set(adHoc.map(shapeOf)).size}`);
```

```js exercise id=shape-stable
// classifyIC(objects) returns "monomorphic" (1 shape), "polymorphic" (2-4) or "megamorphic" (5+),
// where shape = ordered list of own keys. Then fix makeUser so every user has ONE shape
// regardless of which optional fields are present (missing ones become null).
function classifyIC(objects) {
  // TODO
  return "?";
}
function makeUser(input) {
  const u = {};
  for (const k of Object.keys(input)) u[k] = input[k];   // TODO: shape depends on input order
  return u;
}
const inputs = [
  { id: 1, name: "a" },
  { name: "b", id: 2, email: "b@x" },
  { id: 3, email: "c@x", name: "c" },
  { email: "d@x", id: 4 },
  { id: 5, name: "e", admin: true },
];
console.log(classifyIC(inputs));
console.log(classifyIC(inputs.map(makeUser)));
console.log(JSON.stringify(makeUser(inputs[3])));
```

```text expect id=shape-stable
megamorphic
monomorphic
{"id":4,"name":null,"email":"d@x","admin":null}
```

```js solution id=shape-stable
function classifyIC(objects) {
  const n = new Set(objects.map(o => Object.keys(o).join(","))).size;
  return n === 1 ? "monomorphic" : n <= 4 ? "polymorphic" : "megamorphic";
}
function makeUser(input) {
  return { id: input.id ?? null, name: input.name ?? null, email: input.email ?? null, admin: input.admin ?? null };
}
const inputs = [
  { id: 1, name: "a" },
  { name: "b", id: 2, email: "b@x" },
  { id: 3, email: "c@x", name: "c" },
  { email: "d@x", id: 4 },
  { id: 5, name: "e", admin: true },
];
console.log(classifyIC(inputs));
console.log(classifyIC(inputs.map(makeUser)));
console.log(JSON.stringify(makeUser(inputs[3])));
```

## The build pipeline

Modern front-end builds do several independent jobs, often in one tool:

| Job | Tools | What it changes |
|---|---|---|
| **Syntax transform** (transpile) | Babel, SWC, esbuild, TypeScript | Rewrites syntax old engines cannot parse: `?.`, class fields, `async` to generators, JSX, TS types removed |
| **Polyfill** | core-js, regenerator-runtime | Adds missing *runtime APIs*: `Array.prototype.at`, `Promise.allSettled`, `structuredClone` |
| **Bundling** | Webpack, Rollup, Vite (Rolldown since Vite 8, March 2026; Rollup plus esbuild before), esbuild | Resolves `import` graph, tree-shakes unused ESM exports, splits chunks, hashes filenames |
| **Minify** | Terser, esbuild, SWC | Renames locals, drops dead code, compresses |

The key distinction: **a transform cannot add an API and a polyfill cannot add syntax.** `a?.b` is rewritten to `a == null ? void 0 : a.b`; `[1,2].at(-1)` is still a method call that fails on old engines unless core-js patches `Array.prototype.at`.

`@babel/preset-env` with `useBuiltIns: "usage"` and `corejs: 3` injects only the polyfills your code uses for your targets. Libraries should *not* polyfill globals; leave that to the application.

### browserslist

One shared target list, read by Babel, Autoprefixer, SWC, Lightning CSS and others:

```text
# .browserslistrc
> 0.5%, last 2 versions, not dead, Firefox ESR
```

A narrower target means less transpiled code and fewer polyfills. A common pattern is a "module/nomodule" or differential build: modern browsers get an ES2020+ bundle via `<script type="module">`, legacy ones get the heavy one.

### Source maps

A source map is JSON mapping each generated position back to original file, line, column and name (`mappings` is a VLQ-encoded string; `sources`/`sourcesContent` hold the originals). The bundle points to it with `//# sourceMappingURL=app.js.map`.

* `devtool: "source-map"` (separate full map, production-grade) vs `"eval-cheap-module-source-map"` (fast rebuilds in dev).
* Public maps expose your original source, including comments. Common practice: generate `hidden-source-map`, upload to the error tracker (Sentry), and do not serve them publicly.

## Interview check

**Q: What is a deoptimization and what commonly causes one?**
> Optimized code is specialized on speculative assumptions from type feedback (shapes, number types, call targets). When a guard fails, V8 discards that code and returns to the interpreter. Causes: a new object shape at a hot site, int to double or to string changes, `delete`, holey or mixed arrays, `arguments` tricks.

**Q: Explain hidden classes and why property order matters.**
> V8 assigns objects a map describing their layout; adding properties creates map transitions. Same keys in the same order share a map, so access sites stay monomorphic and become a fixed-offset load. Different orders produce different maps and polymorphic or megamorphic ICs.

**Q: Babel transpiled my code but it still crashes on an old Safari with "at is not a function". Why?**
> Babel transforms syntax only; `Array.prototype.at` is a runtime API that needs a polyfill (core-js via preset-env `useBuiltIns: "usage"`) for those targets.

**Q: What does browserslist control?**
> The target environments shared by Babel, Autoprefixer and other tools, which decide what syntax to downlevel, which polyfills to inject, and which CSS prefixes to add.

**Q: Should production serve source maps?**
> Generate them, but usually upload them privately to error monitoring (hidden source maps) rather than serving them, since public maps reveal original source. If served, it is a deliberate trade-off for debuggability.
