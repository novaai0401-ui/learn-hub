---
title: "npm, pnpm, yarn: semver, lockfiles and workspaces"
description: How ranges resolve, why the lockfile is what actually ships, npm ci vs install, node_modules layouts, peer dependencies and monorepo workspaces.
minutes: 15
objectives:
  - Evaluate caret, tilde and comparator ranges, including the 0.x caret rule
  - Explain what a lockfile guarantees and why CI uses npm ci
  - Compare npm's hoisted layout with pnpm's content-addressed symlinked layout
  - Set up workspaces and explain phantom dependencies
---

## Explain it like I'm 10

Package managers like npm, pnpm and yarn download the libraries your project uses. You say which versions are acceptable using a numbering system called semver. A lockfile records the exact versions actually chosen, so every install is the same. They lay out the downloaded files differently and can manage many packages in one repo.

Think of a shopping list that says "milk, any brand, at least 1 litre". The receipt (lockfile) records exactly which milk you bought, so next time you buy the same one.

Example: "^1.2.3" allows 1.2.4 or 1.9.0 but not 2.0.0. npm ci installs exactly what the lockfile says and fails if it does not match package.json.

**Words to know**
- **Semver**: version numbers MAJOR.MINOR.PATCH with rules for compatibility.
- **Range**: like ^1.2.3 or ~1.2.3, the allowed versions.
- **Lockfile**: exact resolved versions for the whole dependency tree.
- **npm ci vs npm install**: install from lockfile strictly / update as needed.
- **Peer dependency**: a package you must provide yourself, like react for a React library.
- **Workspaces**: multiple packages managed in one repository.

## Semver ranges

`MAJOR.MINOR.PATCH`: breaking, feature, fix. Ranges in `package.json`:

| Range | Means | Allows |
|---|---|---|
| `1.4.2` | exact | only 1.4.2 |
| `^1.4.2` | compatible: same leftmost **non-zero** part | `>=1.4.2 <2.0.0` |
| `^0.4.2` | 0.x is unstable, so minor is "major" | `>=0.4.2 <0.5.0` |
| `^0.0.3` | | `>=0.0.3 <0.0.4` |
| `~1.4.2` | same minor | `>=1.4.2 <1.5.0` |
| `>=1.2 <3` | comparator set | as written |
| `1.x`, `*` | wildcard | any 1.y.z / anything |

Prereleases (`2.0.0-rc.1`) only match a range whose comparator has a prerelease on the **same** `major.minor.patch`; `^1.0.0` never pulls in `2.0.0-rc.1` or even `1.5.0-beta`.

```js run
const parse = v => v.split("-")[0].split(".").map(Number);
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
function caretUpper([M, m, p]) { return M > 0 ? [M + 1, 0, 0] : m > 0 ? [0, m + 1, 0] : [0, 0, p + 1]; }
function satisfies(version, range) {
  if (version.includes("-")) return false;                    // simplification: no prerelease support
  const v = parse(version);
  if (range.startsWith("^")) { const lo = parse(range.slice(1)); return cmp(v, lo) >= 0 && cmp(v, caretUpper(lo)) < 0; }
  if (range.startsWith("~")) { const lo = parse(range.slice(1)); return cmp(v, lo) >= 0 && cmp(v, [lo[0], lo[1] + 1, 0]) < 0; }
  return cmp(v, parse(range)) === 0;
}
const available = ["1.4.1", "1.4.2", "1.4.9", "1.5.0", "1.9.3", "2.0.0", "2.0.0-rc.1"];
for (const range of ["^1.4.2", "~1.4.2", "1.4.2"]) {
  const ok = available.filter(v => satisfies(v, range));
  console.log(`${range.padEnd(7)} matches ${ok.join(", ")}; npm picks ${ok.at(-1)}`);
}
```

```js exercise id=caret-zero
// Use the same satisfies(). For range "^0.4.2" print which versions match, joined by ", ".
// Then for "^0.0.3". Expected shows why 0.x caret ranges are narrow.
const parse = v => v.split("-")[0].split(".").map(Number);
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
function caretUpper([M, m, p]) {
  // TODO: implement the leftmost-non-zero rule
  return [M + 1, 0, 0];
}
function satisfies(version, range) {
  const v = parse(version), lo = parse(range.slice(1));
  return cmp(v, lo) >= 0 && cmp(v, caretUpper(lo)) < 0;
}
const available = ["0.0.3", "0.0.4", "0.4.1", "0.4.2", "0.4.7", "0.5.0", "1.0.0"];
for (const r of ["^0.4.2", "^0.0.3"]) console.log(`${r}: ${available.filter(v => satisfies(v, r)).join(", ")}`);
```

```text expect id=caret-zero
^0.4.2: 0.4.2, 0.4.7
^0.0.3: 0.0.3
```

```js solution id=caret-zero
const parse = v => v.split("-")[0].split(".").map(Number);
const cmp = (a, b) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
function caretUpper([M, m, p]) { return M > 0 ? [M + 1, 0, 0] : m > 0 ? [0, m + 1, 0] : [0, 0, p + 1]; }
function satisfies(version, range) {
  const v = parse(version), lo = parse(range.slice(1));
  return cmp(v, lo) >= 0 && cmp(v, caretUpper(lo)) < 0;
}
const available = ["0.0.3", "0.0.4", "0.4.1", "0.4.2", "0.4.7", "0.5.0", "1.0.0"];
for (const r of ["^0.4.2", "^0.0.3"]) console.log(`${r}: ${available.filter(v => satisfies(v, r)).join(", ")}`);
```

## Lockfiles

Ranges describe what you **accept**; the lockfile (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`) records what you **got**: exact version, resolved tarball URL and an `integrity` hash (SHA-512) for every package in the tree, including transitive ones. Without it, two builds a day apart can produce different trees.

* **Commit the lockfile** for applications. For libraries too (it pins your dev/test tree), knowing consumers ignore it.
* **`npm ci`** in CI and Docker: deletes `node_modules`, installs exactly the lockfile, **fails** if `package.json` and the lock disagree, never writes the lock. `npm install` may update the lock. pnpm: `pnpm install --frozen-lockfile` (default in CI); yarn berry: `yarn install --immutable`.
* `overrides` (npm) / `pnpm.overrides` / `resolutions` (yarn) force a transitive version, e.g. to patch a CVE in a deep dependency before the parent releases.

```dockerfile
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev          # layer cached until the lockfile changes
COPY . .
```

## Layouts

```text
npm / yarn classic (hoisted)                 pnpm (content-addressed store + symlinks)
node_modules/                                node_modules/
  express/        ← you depend on this         express -> .pnpm/express@4.21.2/node_modules/express
  debug/          ← express's dep, hoisted     .pnpm/
  ms/             ← debug's dep, hoisted         express@4.21.2/node_modules/
                                                   express/   (hard links into ~/.pnpm-store)
your code can require("debug"): a                  debug -> ../../debug@2.6.9/node_modules/debug
PHANTOM dependency (works by accident)       require("debug") from your code fails: not declared
```

pnpm's strictness catches phantom dependencies and saves disk via a global store of hard links. Yarn berry's Plug'n'Play goes further (no `node_modules`, a `.pnp.cjs` resolution map).

**Peer dependencies** say "I need the host's copy" (a React component library peers on `react`), so there is one React instance. npm 7+ installs peers automatically and fails on conflicts (`ERESOLVE`); `--legacy-peer-deps` is a smell, not a fix.

## Workspaces (monorepos)

```json
{ "name": "acme", "private": true, "workspaces": ["apps/*", "packages/*"] }
```

```yaml
# pnpm-workspace.yaml
packages: ["apps/*", "packages/*"]
```

Local packages are symlinked, one lockfile at the root, and `"@acme/ui": "workspace:*"` (pnpm/yarn) pins to the local copy. Run tasks with `npm run build -w @acme/ui` or `pnpm -r --filter ...`, and put Turborepo or Nx on top for cached, dependency-ordered task graphs.

## Interview check

**Q: What does `^1.4.2` allow, and `^0.4.2`?**
> `>=1.4.2 <2.0.0`. For 0.x the leftmost non-zero component is treated as major, so `^0.4.2` is `>=0.4.2 <0.5.0` and `^0.0.3` is exactly 0.0.3 (up to, not including, 0.0.4).

**Q: `npm ci` vs `npm install`?**
> `ci` installs exactly the lockfile into a clean `node_modules`, fails on any mismatch with package.json, and never modifies the lock: reproducible and fast for CI and Docker. `install` resolves ranges and may update the lock.

**Q: What is a phantom dependency and how does pnpm prevent it?**
> Importing a package you did not declare, which works only because npm hoisted a transitive dependency to the top. pnpm only links your declared dependencies into your `node_modules`, so undeclared imports fail.

**Q: A CVE is in a transitive dependency and the parent has not released a fix. What do you do?**
> Add an `overrides` (npm) / `pnpm.overrides` / `resolutions` entry pinning the fixed version, run the tests, and track removing it once the parent updates. Verify with `npm ls <pkg>`.

**Q: Why are peer dependencies needed for plugin and component libraries?**
> They must share the host's single instance (React, a framework core). Bundling their own copy would cause duplicate instances, broken hooks and context, and larger bundles.
