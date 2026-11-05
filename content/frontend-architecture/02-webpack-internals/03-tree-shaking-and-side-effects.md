---
title: Tree shaking and sideEffects
description: How usedExports marking, the sideEffects flag and the minifier cooperate to remove dead code, why tree shaking silently fails, and a used-export marker simulation.
minutes: 15
objectives:
  - Explain the two mechanisms, usedExports (statement-level, minifier-driven) and sideEffects (module-level skipping)
  - Mark used exports transitively from an entry and decide which modules can be dropped
  - Diagnose common failures (CommonJS, barrel files, side-effectful top-level code, Babel converting modules)
---

## Explain it like I'm 10

Tree shaking removes code that is imported into the project but never used, so users do not download it. It works only when the tools can be sure removing it is safe.

**Picture it:** shaking an apple tree so the dead leaves fall off and only the living branches remain. But if a branch has a bird's nest, a side effect, you must not shake it off even if no apple grows there, because something depends on it being there.

**Tiny example:** a maths library exports `add`, `subtract` and `divide`. You import only `add`. With ES modules, webpack marks the others as unused and the minifier deletes them. If the library says it has no side effects, whole unused files can be skipped too. If it uses old `require` style, tools cannot be sure and keep everything.

**Words to know:**
- **Tree shaking**: removing unused exports.
- **ESM**: ES modules, `import` and `export`, which can be analysed without running code.
- **usedExports**: webpack marking which exports are actually used.
- **Side effect**: code that does something just by being loaded, like adding a global style.
- **sideEffects flag**: a `package.json` field telling bundlers which files are safe to skip.
- **Minifier**: a tool, like Terser, that shrinks code and deletes dead parts.

## Why ESM makes it possible

Tree shaking relies on ES module syntax being **static**: `import`/`export` appear only at top level with string-literal specifiers, so the bundler knows every edge and every imported name without running code. `require(x)` can be computed, `module.exports` can be mutated, so CommonJS is mostly opaque (webpack 5 handles a few simple CommonJS patterns, but do not rely on it).

## Two mechanisms

| | `optimization.usedExports` | `sideEffects` |
|---|---|---|
| Granularity | individual exports / statements | whole modules (and their subtree) |
| What happens | webpack marks unused exports (`/* unused harmony export foo */`) and stops exporting them; **Terser** then deletes the now-unreferenced code if it can prove it has no side effects | webpack **skips the module entirely** when none of its exports are used |
| Configured by | on by default in production | `"sideEffects": false` or a glob list in the library's `package.json`, or `module.rules[].sideEffects` |

```json
{
  "name": "@acme/ui",
  "sideEffects": ["*.css", "./src/polyfills.js"]
}
```

`"sideEffects": false` is a **promise** by the package author: "importing a module without using its exports has no observable effect". Lie, and imports like `import "./register-element"` vanish in production. CSS imports are the classic victim, hence `"*.css"` in the list (a pattern without `/` matches at any depth).

Code annotations help the minifier with expressions it cannot prove pure:

```js
export const Button = /*#__PURE__*/ styled.button`color: red;`;   // the call may be dropped if Button is unused
```

## The marker

The algorithm: start from what the entry uses, follow each used export to the bindings it references, transitively. Then a module is included if any of its exports is used **or** it has side effects and is imported at all.

```js run
const modules = {
  "index.js": { sideEffects: true, imports: { "lib/index.js": ["formatDate"] }, exports: {} },
  // barrel file: re-exports everything
  "lib/index.js": { sideEffects: false, imports: {}, reexports: { formatDate: "lib/date.js", Chart: "lib/chart.js" }, exports: {} },
  "lib/date.js": { sideEffects: false, imports: { "lib/pad.js": ["pad"] },
                   exports: { formatDate: ["pad"], parseDate: [] } },     // export -> local bindings it references
  "lib/pad.js": { sideEffects: false, imports: {}, exports: { pad: [], padEnd: [] } },
  "lib/chart.js": { sideEffects: false, imports: { "lib/d3.js": ["scale"] }, exports: { Chart: ["scale"] } },
  "lib/d3.js": { sideEffects: true, imports: {}, exports: { scale: [] } },
};
function shake(entry) {
  const used = {};                       // module -> Set of used export names
  const imported = new Set([entry]);
  const work = [];
  const use = (mod, name) => {
    used[mod] ??= new Set();
    if (used[mod].has(name)) return;
    used[mod].add(name);
    work.push([mod, name]);
  };
  for (const [dep, names] of Object.entries(modules[entry].imports)) { imported.add(dep); names.forEach(n => use(dep, n)); }
  while (work.length) {
    const [mod, name] = work.pop();
    const m = modules[mod];
    if (m.reexports?.[name]) { imported.add(m.reexports[name]); use(m.reexports[name], name); continue; }
    for (const ref of m.exports[name] ?? []) {
      for (const [dep, names] of Object.entries(m.imports)) if (names.includes(ref)) { imported.add(dep); use(dep, ref); }
    }
  }
  return Object.keys(modules).map(id => {
    const u = [...(used[id] ?? [])].sort();
    const keep = id === entry || u.length > 0 || (modules[id].sideEffects && imported.has(id));
    const dead = Object.keys(modules[id].exports).filter(e => !u.includes(e));
    return `${keep ? "KEEP" : "DROP"} ${id.padEnd(13)} used=[${u}] unused=[${dead}]`;
  });
}
shake("index.js").forEach(l => console.log(l));
```

`lib/chart.js` and `lib/d3.js` are dropped because no used export reached them, and `parseDate`/`padEnd` are marked unused for the minifier. This models webpack's behaviour when the barrel is `sideEffects: false`: `import { formatDate } from "lib"` is redirected straight to `lib/date.js`, so the other re-exported modules are never even evaluated. If the barrel (or its package) is not marked side-effect free, webpack must keep every module the barrel imports, because evaluating them might matter, and `d3.js` (which really has side effects) would ship.

```js exercise id=shake
// Implement liveModules(modules, entry): return the sorted list of module ids that survive.
// A module survives if it is the entry, if any of its exports is used, or if it has
// sideEffects: true and is imported (even only for side effects: imports with []).
// Used exports propagate through `exports: { name: [refs] }` like above (no re-exports here).
const modules = {
  "main.js": { sideEffects: true, imports: { "a.js": ["x"], "polyfill.js": [] }, exports: {} },
  "a.js": { sideEffects: false, imports: { "b.js": ["y"], "c.js": ["z"] }, exports: { x: ["y"], w: ["z"] } },
  "b.js": { sideEffects: false, imports: {}, exports: { y: [] } },
  "c.js": { sideEffects: false, imports: {}, exports: { z: [] } },
  "polyfill.js": { sideEffects: true, imports: {}, exports: {} },
};
function liveModules(modules, entry) {
  // TODO
  return [];
}
console.log(liveModules(modules, "main.js").join(" "));
```

```text expect id=shake
a.js b.js main.js polyfill.js
```

```js solution id=shake
const modules = {
  "main.js": { sideEffects: true, imports: { "a.js": ["x"], "polyfill.js": [] }, exports: {} },
  "a.js": { sideEffects: false, imports: { "b.js": ["y"], "c.js": ["z"] }, exports: { x: ["y"], w: ["z"] } },
  "b.js": { sideEffects: false, imports: {}, exports: { y: [] } },
  "c.js": { sideEffects: false, imports: {}, exports: { z: [] } },
  "polyfill.js": { sideEffects: true, imports: {}, exports: {} },
};
function liveModules(modules, entry) {
  const used = {}, imported = new Set([entry]), work = [];
  const use = (m, n) => { used[m] ??= new Set(); if (!used[m].has(n)) { used[m].add(n); work.push([m, n]); } };
  for (const [dep, names] of Object.entries(modules[entry].imports)) { imported.add(dep); names.forEach(n => use(dep, n)); }
  while (work.length) {
    const [m, n] = work.pop();
    for (const ref of modules[m].exports[n] ?? [])
      for (const [dep, names] of Object.entries(modules[m].imports))
        if (names.includes(ref)) { imported.add(dep); use(dep, ref); }
  }
  return Object.keys(modules)
    .filter(id => id === entry || used[id]?.size > 0 || (modules[id].sideEffects && imported.has(id)))
    .sort();
}
console.log(liveModules(modules, "main.js").join(" "));
```

Note `c.js` dies even though `a.js` imports it: only `w` references `z`, and `w` is unused. That is exactly the case where webpack needs `sideEffects: false` on `c.js` (or Terser proving purity) to remove it; with side effects assumed, the import statement keeps `c.js` alive.

## Why tree shaking fails in practice

1. **Babel converts ESM to CommonJS.** `@babel/preset-env` with `modules: "auto"` leaves ESM alone under babel-loader (it detects bundler support), but a hand-set `modules: "commonjs"` or a library published only as CJS kills shaking. Publish ESM (`"module"` / `"exports"` with an `import` condition).
2. **Top-level side effects**: `export const theme = createTheme()` or class static blocks the minifier cannot prove pure. Annotate with `/*#__PURE__*/`.
3. **Barrel files without `sideEffects: false`**: the bundler must evaluate every re-exported module.
4. **Namespace or dynamic access**: `import * as utils` then `utils[name]` forces all exports to be kept.
5. **Dev mode**: marking happens, removal does not (no minifier). Check production output with `webpack-bundle-analyzer` or `source-map-explorer`.

## Interview check

**Q: Explain how tree shaking works in webpack.**
> In production webpack marks which exports of each ESM module are used (usedExports), stops exporting the rest and leaves them as dead code for Terser to remove when it can prove they are pure. Separately, `sideEffects: false` lets webpack skip whole modules whose exports are unused, which is more powerful because it prunes subtrees.

**Q: What does `"sideEffects": false` promise, and what breaks if it is wrong?**
> That importing any file of the package has no effect beyond its exports. If a file registers a custom element, patches a global or imports CSS, its import will be dropped in production. List those files (`["*.css", "./src/register.js"]`).

**Q: Why might importing one icon pull in the whole icon library?**
> The library is CommonJS, or its barrel is not marked side-effect free, or a Babel config converts modules to CJS, or code uses namespace/dynamic access. Fix with ESM builds, `sideEffects`, direct path imports or `optimizePackageImports` (Next.js) / `babel-plugin-import` style rewrites.

**Q: What is `/*#__PURE__*/` for?**
> It tells minifiers that a call expression has no side effects, so if its result is unused the call can be removed. Bundlers and compilers emit it for things like `React.createElement` and styled-components calls.

**Q: Does tree shaking happen in development builds?**
> Webpack still marks used exports in dev if configured, but nothing is removed because minification is off. Always measure bundle composition on production builds.
