---
title: Semver, ranges and peer dependencies
description: Semantic versioning rules, caret and tilde ranges including the 0.x special cases, lockfiles, dependency types, peer dependencies and how npm, pnpm and Yarn resolve them.
minutes: 15
objectives:
  - Apply semver rules and evaluate caret, tilde, x and comparator ranges, including 0.x
  - Choose between dependencies, devDependencies, peerDependencies and optionalDependencies
  - Explain peer-dependency resolution in npm 7+, pnpm and Yarn, and fix ERESOLVE conflicts
  - Use lockfiles, overrides and dedupe deliberately
---

## Explain it like I'm 10

Packages use version numbers with a meaning, called semver, so you can tell whether an update is safe. Peer dependencies are libraries a package expects you to provide yourself, like React for a React component library.

**Picture it:** a board game with expansion packs. Version 2.3.1: the 1 changes for small fixes, the 3 for new cards that still work with the old game, the 2 for a new edition that needs new rules. A peer dependency is an expansion pack saying "you must already own the base game"; it does not ship its own copy.

**Tiny example:** `^1.4.0` accepts any 1.x from 1.4.0 up, but not 2.0.0. `~1.4.0` accepts only 1.4.x. For versions starting with 0, caret is stricter: `^0.3.0` allows only 0.3.x. A lockfile records exactly which versions were installed, so every machine gets the same ones.

**Words to know:**
- **Semver**: MAJOR.MINOR.PATCH versioning.
- **Caret (^)**: allow minor and patch updates.
- **Tilde (~)**: allow patch updates only.
- **Lockfile**: the exact installed versions.
- **dependencies / devDependencies**: needed at runtime / only for building and testing.
- **peerDependencies**: must be provided by the app using the package.
- **npm / pnpm / Yarn**: package managers with different install strategies.

## Semver

`MAJOR.MINOR.PATCH[-prerelease][+build]`: bump MAJOR for breaking changes, MINOR for backwards-compatible features, PATCH for fixes. `0.y.z` is "anything may change"; many libraries treat 0.MINOR as the breaking position, which is why ranges handle 0.x specially.

| Range | Means | Example: allows |
|---|---|---|
| `1.4.2` | exactly | 1.4.2 |
| `^1.4.2` | `>=1.4.2 <2.0.0` | 1.9.0, not 2.0.0 |
| `^0.4.2` | `>=0.4.2 <0.5.0` | 0.4.9, not 0.5.0 |
| `^0.0.3` | `>=0.0.3 <0.0.4` | only 0.0.3 |
| `~1.4.2` | `>=1.4.2 <1.5.0` | 1.4.9 |
| `1.x` / `1` | `>=1.0.0 <2.0.0` | |
| `>=1.2.0 <3.0.0` | comparator set (AND) | |
| `^1.0.0 \|\| ^2.0.0` | union (OR) | typical for peer deps supporting two majors |

Prereleases (`2.0.0-beta.1`) only match ranges that explicitly mention a prerelease on the same `MAJOR.MINOR.PATCH`.

```js run
const parse = v => v.split(".").map(Number);
const cmp = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]); return 0; };
// Expand a single range token into [min inclusive, max exclusive]
function bounds(r) {
  if (r.startsWith("^")) {
    const [M, m, p] = parse(r.slice(1));
    const max = M > 0 ? `${M + 1}.0.0` : m > 0 ? `0.${m + 1}.0` : `0.0.${p + 1}`;
    return [r.slice(1), max];
  }
  if (r.startsWith("~")) { const [M, m] = parse(r.slice(1)); return [r.slice(1), `${M}.${m + 1}.0`]; }
  if (/^\d+\.x$|^\d+$/.test(r)) { const M = Number(r.split(".")[0]); return [`${M}.0.0`, `${M + 1}.0.0`]; }
  return [r, null];   // exact
}
function satisfies(v, range) {
  return range.split("||").some(alt => alt.trim().split(/\s+/).every(tok => {
    if (tok.startsWith(">=")) return cmp(v, tok.slice(2)) >= 0;
    if (tok.startsWith("<")) return cmp(v, tok.slice(1)) < 0;
    const [min, max] = bounds(tok);
    return max === null ? cmp(v, min) === 0 : cmp(v, min) >= 0 && cmp(v, max) < 0;
  }));
}
const cases = [["1.9.0", "^1.4.2"], ["2.0.0", "^1.4.2"], ["0.5.0", "^0.4.2"], ["0.0.4", "^0.0.3"],
  ["1.4.9", "~1.4.2"], ["1.5.0", "~1.4.2"], ["2.3.0", "^1.0.0 || ^2.0.0"], ["2.9.9", ">=1.2.0 <3.0.0"], ["1.7.0", "1.x"]];
for (const [v, r] of cases) console.log(`${v.padEnd(6)} ${r.padEnd(18)} ${satisfies(v, r)}`);
```

(Simplified: no prerelease handling, `>`/`<=` comparators, hyphen ranges or partial versions like `^1.2`. Use the `semver` package in real tools.)

```js exercise id=max-satisfying
// Implement maxSatisfying(versions, range) using the provided satisfies/cmp: return the highest
// version satisfying the range, or null. This is what `npm install` picks for a fresh lock.
const parse = v => v.split(".").map(Number);
const cmp = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]); return 0; };
function satisfies(v, r) {
  const [M, m, p] = parse(r.slice(1));
  const max = M > 0 ? `${M + 1}.0.0` : m > 0 ? `0.${m + 1}.0` : `0.0.${p + 1}`;
  return cmp(v, r.slice(1)) >= 0 && cmp(v, max) < 0;
}
function maxSatisfying(versions, range) {
  // TODO
  return null;
}
const published = ["0.9.0", "1.0.0", "1.4.2", "1.10.0", "1.9.3", "2.0.0", "0.10.1"];
console.log(maxSatisfying(published, "^1.4.0"));
console.log(maxSatisfying(published, "^0.9.0"));
console.log(maxSatisfying(published, "^3.0.0"));
```

```text expect id=max-satisfying
1.10.0
0.9.0
null
```

```js solution id=max-satisfying
const parse = v => v.split(".").map(Number);
const cmp = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return Math.sign(x[i] - y[i]); return 0; };
function satisfies(v, r) {
  const [M, m, p] = parse(r.slice(1));
  const max = M > 0 ? `${M + 1}.0.0` : m > 0 ? `0.${m + 1}.0` : `0.0.${p + 1}`;
  return cmp(v, r.slice(1)) >= 0 && cmp(v, max) < 0;
}
function maxSatisfying(versions, range) {
  const ok = versions.filter(v => satisfies(v, range)).sort(cmp);
  return ok.length ? ok.at(-1) : null;
}
const published = ["0.9.0", "1.0.0", "1.4.2", "1.10.0", "1.9.3", "2.0.0", "0.10.1"];
console.log(maxSatisfying(published, "^1.4.0"));
console.log(maxSatisfying(published, "^0.9.0"));
console.log(maxSatisfying(published, "^3.0.0"));
```

Note `1.10.0 > 1.9.3`: compare numerically per part, never as strings.

## Dependency types

| Field | Installed for consumers? | Use for |
|---|---|---|
| `dependencies` | yes | runtime code your package imports |
| `devDependencies` | no | build, test, lint tools |
| `peerDependencies` | not by you: **the consumer must provide** a compatible version (npm 7+ installs missing peers automatically) | frameworks and singletons your package plugs into: `react`, `react-dom`, `@acme/design-system` in plugins |
| `optionalDependencies` | attempted, failure ignored | native/platform-specific binaries |
| `peerDependenciesMeta: { x: { optional: true } }` | | peers only needed for some features |

A component library must declare React as a **peer** (and as a devDependency for its own tests), never as a dependency. Otherwise consumers can end up with two Reacts and "Invalid hook call", the same failure as duplicate React in Module Federation.

## Resolution by package manager

- **npm 7+**: installs peers automatically; a conflicting peer range (app has React 19, a library peers `^18`) fails with **ERESOLVE**. `--legacy-peer-deps` restores npm 6 behaviour (ignore peers), which hides real incompatibilities. Prefer upgrading the library or a targeted `overrides` entry.
- **pnpm**: content-addressable store and a **non-flat, symlinked** `node_modules`; a package can only import what it declares (no phantom dependencies). Peers are resolved per dependent and the same package can appear in several "peer contexts". `auto-install-peers` is on by default since pnpm 8.
- **Yarn Berry**: Plug'n'Play (no `node_modules`) by default, or `nodeLinker: node-modules`; strict about undeclared imports.

**Phantom dependencies**: with npm's flat hoisting, your code can `import "lodash"` because some dependency pulled it in, then break when that dependency drops it. pnpm and Yarn PnP prevent this.

**Lockfiles** (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`) pin the full resolved tree. Commit them for applications; CI uses `npm ci` / `pnpm install --frozen-lockfile`. Library lockfiles do not affect consumers.

```json
{ "overrides": { "semver": "7.6.3", "some-lib": { "react": "$react" } } }
```

`overrides` (npm), `pnpm.overrides`, and `resolutions` (Yarn) force versions deep in the tree; use them for security patches and record why.

## Interview check

**Q: What does `^0.4.2` allow, and why is it different from `^1.4.2`?**
> `>=0.4.2 <0.5.0`. Caret allows changes that do not modify the leftmost non-zero part, so for 0.x the minor is treated as the breaking position, and for 0.0.x only that exact patch is allowed.

**Q: When do you use `peerDependencies`?**
> When your package plugs into something the host app must own as a single instance: React, a router, a design system, a bundler for plugins. The consumer provides it, so there is one copy. Also add it as a devDependency for your own tests.

**Q: npm install fails with ERESOLVE after a React upgrade. What do you do?**
> Read which package peers an incompatible React range. Upgrade that package if a compatible version exists; if you have verified it works, add a targeted `overrides` entry; avoid blanket `--legacy-peer-deps`, which silently installs incompatible trees.

**Q: What is a phantom dependency, and how do you prevent it?**
> Importing a package that is not declared in your package.json but happens to be hoisted into `node_modules`. It breaks when the tree changes. pnpm's symlinked layout, Yarn PnP, and lint rules (`import/no-extraneous-dependencies`) prevent it.

**Q: Should a library commit its lockfile?**
> Yes, for reproducible development and CI of the library itself, but it does not constrain consumers: they resolve the library's ranges against their own tree. Test the library against the minimum and latest versions of its peers.
