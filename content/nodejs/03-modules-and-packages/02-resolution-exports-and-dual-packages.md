---
title: "Module resolution, the exports field and dual packages"
description: How a bare specifier becomes a file, how exports conditions are matched in order, subpath patterns, imports aliases, and the dual-package hazard.
minutes: 16
objectives:
  - Walk the node_modules lookup for a bare specifier
  - Resolve an exports map for a given set of conditions, including nesting and patterns
  - Explain encapsulation (ERR_PACKAGE_PATH_NOT_EXPORTED) and the dual-package hazard
  - Author an exports map that works for Node, bundlers and TypeScript
---

## Explain it like I'm 10

When you write import "lodash", Node has to find the actual file. It looks in node_modules folders and reads the package's package.json. The exports field lists which files the package allows you to import, and can choose different files for import versus require. If a package ships both, you might accidentally load it twice.

Think of a big apartment building. The address "lodash" gets you to the front desk. The exports field is the receptionist's list of which doors visitors may knock on, and which door depending on who is visiting.

Example: exports says { "import": "./index.mjs", "require": "./index.cjs" }. import gets the .mjs file; require gets the .cjs file. Node checks the keys in the order they are written and takes the first one that matches, so order matters. A file not listed in exports cannot be imported at all. If both builds are used in one app, there are two separate copies and their state is not shared.

**Words to know**
- **Bare specifier**: an import name like "lodash" with no path.
- **Resolution**: turning a specifier into a file path.
- **exports field**: package.json map of public entry points.
- **Conditions**: keys like import, require, node, default, matched in order.
- **Subpath pattern**: exports entries like "./utils/*".
- **imports field**: internal aliases starting with #.
- **Dual-package hazard**: the same package loaded as both ESM and CJS.

## From specifier to file

1. **Builtins**: `node:fs` (always prefer the `node:` prefix; some new modules such as `node:test` and `node:sqlite` exist **only** with it).
2. **Relative / absolute**: `./x.js`, `/abs/x.js`, `file:` URLs. CJS tries extensions (`.js`, `.json`, `.node`) and `index.js`; ESM does **not**.
3. **`#internal`**: looked up in the package's own `"imports"` field.
4. **Bare specifier** `pkg` or `pkg/sub`: walk up from the importing file's directory looking for `node_modules/pkg`: `./node_modules`, `../node_modules`, ... up to the root. Then:
   * if `pkg/package.json` has **`"exports"`**, it is the **only** source of truth: anything not listed is unreachable (`ERR_PACKAGE_PATH_NOT_EXPORTED`);
   * otherwise legacy behaviour: `"main"` (CJS) or the subpath as a file path.

```text
/app/src/routes/user.js does: import "lodash-es/debounce"
  /app/src/routes/node_modules/lodash-es   no
  /app/src/node_modules/lodash-es          no
  /app/node_modules/lodash-es              yes → read its package.json exports["./debounce"]
```

## Conditions

An exports target can be a condition object. Node walks the object's keys **in the order they are written** and takes the **first** key that is in the active set. Order matters; `"default"` must be last.

Active conditions in Node: `"node"`, `"import"` (for `import`/`import()`) or `"require"` (for `require`), `"module-sync"` (Node 22.10+, when require(esm) is enabled), `"default"`, plus any `--conditions=development` you pass. Bundlers add `"browser"`, `"module"`, `"development"`/`"production"`; TypeScript reads `"types"`.

```json
{
  "name": "@acme/ui",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "browser": "./dist/index.browser.js",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs",
      "default": "./dist/index.js"
    },
    "./icons/*": "./dist/icons/*.js",
    "./internal/*": null,
    "./package.json": "./package.json"
  },
  "imports": { "#env": { "node": "./src/env.node.js", "default": "./src/env.web.js" } }
}
```

* `"types"` first: TypeScript (moduleResolution `node16`/`bundler`) stops at the first matching condition too.
* `"./icons/*"` is a subpath pattern; `*` is a plain string substitution and may contain `/`.
* `null` blocks a subpath that a broader pattern would otherwise expose.

## A resolver you can run

This is the `PACKAGE_EXPORTS_RESOLVE` / `PACKAGE_TARGET_RESOLVE` part of Node's algorithm, simplified: it ignores array fallbacks, `..` validation and the exact pattern-specificity tiebreak rules beyond "longest prefix wins".

```js run
function resolveTarget(target, conditions, star) {
  if (target === null) return null;
  if (typeof target === "string") return star === undefined ? target : target.replaceAll("*", star);
  for (const [key, value] of Object.entries(target)) {        // insertion order = priority
    if (key === "default" || conditions.includes(key)) {
      const r = resolveTarget(value, conditions, star);
      if (r !== undefined) return r;                            // nested object may not match: keep looking
    }
  }
  return undefined;
}
function resolveExports(exportsField, subpath, conditions) {
  const map = typeof exportsField === "string" || !Object.keys(exportsField).some(k => k.startsWith("."))
    ? { ".": exportsField } : exportsField;                     // sugar: "exports": "./x.js" or a bare condition object
  let r;
  if (subpath in map) r = resolveTarget(map[subpath], conditions);
  else {
    const patterns = Object.keys(map).filter(k => k.includes("*"))
      .sort((a, b) => b.indexOf("*") - a.indexOf("*"));         // longest prefix first
    for (const p of patterns) {
      const [pre, post] = p.split("*");
      if (subpath.startsWith(pre) && subpath.endsWith(post) && subpath.length >= p.length - 1) {
        r = resolveTarget(map[p], conditions, subpath.slice(pre.length, subpath.length - post.length));
        break;
      }
    }
  }
  if (r == null) return `ERR_PACKAGE_PATH_NOT_EXPORTED ${subpath}`;
  return r;
}

const ui = {
  ".": { types: "./dist/index.d.ts", browser: "./dist/index.browser.js", import: "./dist/index.js", require: "./dist/index.cjs", default: "./dist/index.js" },
  "./icons/*": "./dist/icons/*.js",
  "./internal/*": null,
};
const node = (kind) => ["node", kind];
console.log(resolveExports(ui, ".", node("import")));
console.log(resolveExports(ui, ".", node("require")));
console.log(resolveExports(ui, ".", ["browser", "import"]));
console.log(resolveExports(ui, "./icons/arrow/left", node("import")));
console.log(resolveExports(ui, "./internal/secret", node("import")));
console.log(resolveExports(ui, "./dist/index.js", node("import")));
```

The last line is encapsulation: even though the file exists, a deep import that is not in `exports` fails. That is a breaking change when a package adds `exports`, which is why adding it is a semver-major.

```js exercise id=exports-order
// A package author wrote conditions in the wrong order. Using resolveTarget, show what
// Node (conditions ["node","import"]) gets for BOTH maps and print:
// wrong: ./dist/index.cjs
// fixed: ./dist/index.mjs
function resolveTarget(target, conditions) {
  if (target === null) return null;
  if (typeof target === "string") return target;
  for (const [key, value] of Object.entries(target)) {
    if (key === "default" || conditions.includes(key)) {
      const r = resolveTarget(value, conditions);
      if (r !== undefined) return r;
    }
  }
  return undefined;
}
const wrong = { node: "./dist/index.cjs", import: "./dist/index.mjs", default: "./dist/index.mjs" };
// TODO: define `fixed` so ESM consumers on Node get the .mjs while require() on Node still gets .cjs
// (hint: nest a condition object under "node", or put "import" first)
const fixed = wrong;
console.log(`wrong: ${resolveTarget(wrong, ["node", "import"])}`);
console.log(`fixed: ${resolveTarget(fixed, ["node", "import"])}`);
```

```text expect id=exports-order
wrong: ./dist/index.cjs
fixed: ./dist/index.mjs
```

```js solution id=exports-order
function resolveTarget(target, conditions) {
  if (target === null) return null;
  if (typeof target === "string") return target;
  for (const [key, value] of Object.entries(target)) {
    if (key === "default" || conditions.includes(key)) {
      const r = resolveTarget(value, conditions);
      if (r !== undefined) return r;
    }
  }
  return undefined;
}
const wrong = { node: "./dist/index.cjs", import: "./dist/index.mjs", default: "./dist/index.mjs" };
const fixed = { node: { import: "./dist/index.mjs", require: "./dist/index.cjs" }, default: "./dist/index.mjs" };
console.log(`wrong: ${resolveTarget(wrong, ["node", "import"])}`);
console.log(`fixed: ${resolveTarget(fixed, ["node", "import"])}`);
```

## The dual-package hazard

Shipping both `index.cjs` and `index.mjs` means one app can load **two copies** of your package: one via `require` (maybe from a dependency) and one via `import`. Two module instances means two of every singleton, and `instanceof` checks fail across them (`err instanceof MyError` is false), React context created in one copy is invisible to the other, a registry populated in one is empty in the other.

Mitigations:

1. **ESM-only** and rely on `require(esm)` (Node 22.12+/20.19+). Increasingly the default choice for new packages.
2. **CJS core + thin ESM wrapper** that re-exports from the CJS file (`export { foo } from "./index.cjs"`), so state lives in one instance.
3. **`module-sync`** (Node 22.10+): point `module-sync` and `module` at the ESM build so modern Node uses one ESM copy for both `require` and `import`, with a `require`/`default` fallback to CJS for older Node.
4. Keep state out of the module: put it on `globalThis` under a `Symbol.for("@acme/ui.registry")` key.

## Interview check

**Q: What does the `exports` field do that `main` does not?**
> It defines every public entry point and the conditions for each (import/require/browser/types...), and it encapsulates: any path not listed is unreachable, so consumers cannot deep-import internals.

**Q: How are conditions chosen?**
> Node checks the keys of the condition object in the order written and takes the first one that is active (`node`, `import` or `require`, `module-sync`, `default`, plus `--conditions`). Put specific conditions (`types`, `browser`) first and `default` last.

**Q: Why is adding `exports` to an existing package a breaking change?**
> Deep imports like `pkg/lib/util.js` that used to work now throw `ERR_PACKAGE_PATH_NOT_EXPORTED` unless explicitly exported.

**Q: What is the dual-package hazard?**
> Both the CJS and ESM builds getting loaded in one process, creating two instances with separate state, so singletons, `instanceof` and React contexts break. Avoid by going ESM-only with require(esm), a CJS core with an ESM wrapper, or `module-sync`.

**Q: What are `"imports"` and `#` specifiers for?**
> Package-private aliases (`import env from "#env"`) with the same condition support, so you can swap Node and browser implementations inside your own package without relative-path gymnastics.
