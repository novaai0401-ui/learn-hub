---
title: Monorepo CI with affected builds
description: Project graphs in Nx and Turborepo, computing affected projects from a Git diff, global inputs, and wiring affected commands into CI.
minutes: 15
objectives:
  - Explain how Nx and Turborepo build a project graph and decide what is affected
  - Compute affected projects from changed files including global inputs
  - Wire affected runs into a pipeline with the right base commit
---

## Explain it like I'm 10

In a monorepo, many projects live in one Git repository. Running every test for every change gets slow, so tools like Nx and Turborepo work out which projects a change actually affects and only build and test those.

Think of a big apartment building's water pipes. If a pipe leaks on floor 3, you only check flats connected to that pipe, not every flat in the building. A project graph is the map of which pipes connect which flats.

Tiny example: apps shop and admin both use library ui; library utils is used only by admin. You change ui. Affected projects: ui, shop and admin. You change only the README in docs: nothing affected. But if you change a global file like the root tsconfig or package-lock, everything is affected.

Words to know:
- **Monorepo**: one repository containing many projects.
- **Project graph**: which projects depend on which.
- **Affected projects**: those changed plus everything depending on them.
- **Base / head**: the two commits compared to find changes.
- **Global inputs**: files that affect every project when changed.
- **Nx / Turborepo**: monorepo build tools.

## Why

A front-end monorepo with 40 apps and libraries cannot run every lint, test and build on every PR. Tools compute a **project graph** (from `package.json` dependencies, TS path imports, and explicit config) and run tasks only for projects affected by the change, plus everything that depends on them.

```bash
# Nx
npx nx affected -t lint test build --base=origin/main --head=HEAD
npx nx show projects --affected --base=origin/main
# Turborepo (2.x)
npx turbo run lint test build --affected            # compares against the default branch
npx turbo run build --filter=...[origin/main]       # changed packages plus their dependents
```

```text
Sample output
 NX   Running targets lint, test, build for 4 projects:
- shop-web
- checkout-mfe
- ui-kit
- design-tokens
```

`--base` choice matters: on a PR use the **merge base** with main; on main use the **last successful** main build's SHA (Nx's `nrwl/nx-set-shas` action, or the equivalent in Harness/Tekton) so a failed build's changes are retried.

## Global inputs

Changes to the root lockfile, `nx.json`, `turbo.json`, root `tsconfig.base.json` or CI config can affect everything. Nx models this as `namedInputs` / `sharedGlobals`; Turborepo as `globalDependencies`. Be precise: making `package-lock.json` global means every dependency bump rebuilds the world; Nx can analyse the lockfile per project to narrow this.

## Simulation: the project graph

```js run
const projects = {
  "design-tokens": { root: "libs/design-tokens", deps: [] },
  "ui-kit": { root: "libs/ui-kit", deps: ["design-tokens"] },
  "api-client": { root: "libs/api-client", deps: [] },
  "shop-web": { root: "apps/shop-web", deps: ["ui-kit", "api-client"] },
  "checkout-mfe": { root: "apps/checkout-mfe", deps: ["ui-kit"] },
  "admin": { root: "apps/admin", deps: ["api-client"] },
};
const dependents = {};
for (const [p, { deps }] of Object.entries(projects)) for (const d of deps) (dependents[d] ??= []).push(p);
console.log(dependents);
```

## Exercise: affected projects

Implement `affected(projects, changedFiles, globalFiles)`: map each changed file to the project whose `root` is the **longest** prefix (`root + "/"`); files outside any project are ignored unless they are in `globalFiles`, which makes everything affected. Then add all transitive dependents. Return the sorted list.

```js exercise id=affected
function affected(projects, changedFiles, globalFiles) {
  // TODO
  return [];
}
const projects = {
  "design-tokens": { root: "libs/design-tokens", deps: [] },
  "ui-kit": { root: "libs/ui-kit", deps: ["design-tokens"] },
  "ui-kit-icons": { root: "libs/ui-kit/icons", deps: [] },
  "api-client": { root: "libs/api-client", deps: [] },
  "shop-web": { root: "apps/shop-web", deps: ["ui-kit", "api-client"] },
  "checkout-mfe": { root: "apps/checkout-mfe", deps: ["ui-kit"] },
  "admin": { root: "apps/admin", deps: ["api-client", "ui-kit-icons"] },
};
const globals = ["package-lock.json", "nx.json"];
console.log(affected(projects, ["libs/design-tokens/colors.ts"], globals));
console.log(affected(projects, ["libs/ui-kit/icons/cart.svg", "README.md"], globals));
console.log(affected(projects, ["apps/admin/page.tsx"], globals));
console.log(affected(projects, ["nx.json"], globals).length);
```

```text expect id=affected
[
  "checkout-mfe",
  "design-tokens",
  "shop-web",
  "ui-kit"
]
[
  "admin",
  "ui-kit-icons"
]
[
  "admin"
]
7
```

```js solution id=affected
function affected(projects, changedFiles, globalFiles) {
  if (changedFiles.some(f => globalFiles.includes(f))) return Object.keys(projects).sort();
  const owner = f => Object.entries(projects)
    .filter(([, p]) => f.startsWith(p.root + "/"))
    .sort((a, b) => b[1].root.length - a[1].root.length)[0]?.[0];
  const dependents = {};
  for (const [p, { deps }] of Object.entries(projects)) for (const d of deps) (dependents[d] ??= []).push(p);
  const result = new Set();
  const visit = p => { if (result.has(p)) return; result.add(p); (dependents[p] || []).forEach(visit); };
  changedFiles.map(owner).filter(Boolean).forEach(visit);
  return [...result].sort();
}
const projects = {
  "design-tokens": { root: "libs/design-tokens", deps: [] },
  "ui-kit": { root: "libs/ui-kit", deps: ["design-tokens"] },
  "ui-kit-icons": { root: "libs/ui-kit/icons", deps: [] },
  "api-client": { root: "libs/api-client", deps: [] },
  "shop-web": { root: "apps/shop-web", deps: ["ui-kit", "api-client"] },
  "checkout-mfe": { root: "apps/checkout-mfe", deps: ["ui-kit"] },
  "admin": { root: "apps/admin", deps: ["api-client", "ui-kit-icons"] },
};
const globals = ["package-lock.json", "nx.json"];
console.log(affected(projects, ["libs/design-tokens/colors.ts"], globals));
console.log(affected(projects, ["libs/ui-kit/icons/cart.svg", "README.md"], globals));
console.log(affected(projects, ["apps/admin/page.tsx"], globals));
console.log(affected(projects, ["nx.json"], globals).length);
```

The second case shows why longest-prefix matters: `libs/ui-kit/icons/...` belongs to `ui-kit-icons`, not `ui-kit`, so `shop-web` is not rebuilt.

## Interview check

**Q: How does `nx affected` decide what to run?**
> It diffs base and head, maps changed files to projects (and global inputs), then walks the project graph to include all dependents, and runs the targets for that set.

**Q: Which base SHA do you use on main?**
> The last commit where the pipeline succeeded on main, not `HEAD~1`; otherwise changes from a failed run are never re-tested.

**Q: A lockfile change rebuilds all 40 projects. How do you avoid it?**
> Let the tool analyse the lockfile per project (Nx does this for npm/pnpm/yarn lockfiles) instead of marking the whole file as a global input, and avoid unnecessary root-level dependencies.

**Q: Affected logic missed a breaking change. How can that happen?**
> An undeclared dependency (dynamic import, runtime URL, shared CSS by path, env var) not in the graph, or a missing global input. Declare implicit dependencies and run a full build periodically (nightly) as a safety net.

**Q: How do you deploy only affected apps?**
> Use the affected project list as the deploy matrix (Harness matrix/repeat over `<+pipeline.variables.apps>` from a step output, or a Tekton loop via matrix), with each app versioned and deployed independently.
