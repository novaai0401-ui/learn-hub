---
title: Monorepos with Nx and Turborepo
description: Why monorepos, workspaces, the project and task graphs, computation caching keyed by input hashes, remote caching, affected detection and enforcing module boundaries.
minutes: 17
objectives:
  - Compare monorepo and polyrepo trade-offs for a front-end platform
  - Explain task pipelines (dependsOn "^build"), input hashing, local and remote caches
  - Compute affected projects from changed files and run only those tasks
  - Enforce boundaries between packages with tags and lint rules
---

## Explain it like I'm 10

A monorepo keeps many projects in one repository. Tools like Nx and Turborepo work out which tasks depend on which, skip work they have already done, and only build what a change affects.

**Picture it:** a school's homework system. Maths homework must be done before the physics homework that uses it. If you already did the maths and nothing in it changed, you show the saved answer instead of redoing it. And if only the art project changed, nobody re-checks the maths at all.

**Tiny example:** packages `ui`, `utils` and `web`, where `web` uses both. Changing only `utils` means rebuilding `utils` and `web`, not `ui`. If a teammate already built `utils` with the same inputs, a remote cache hands you their result in seconds.

**Words to know:**
- **Monorepo**: one repository holding many projects.
- **Workspace**: a package manager feature linking local packages together.
- **Project graph**: which packages depend on which.
- **Task graph**: which tasks must run before which.
- **Computation cache**: saved task outputs keyed by a hash of inputs.
- **Remote cache**: a shared cache for the whole team and CI.
- **Affected**: projects touched by a change.
- **Module boundaries**: rules about which packages may import which.

## Why a monorepo

| | Monorepo | Polyrepo |
|---|---|---|
| Atomic cross-package change | one PR | N PRs + version bumps in order |
| Shared tooling and config | one place | duplicated, drifts |
| Dependency versions | one version policy possible (single-version) | each repo drifts |
| CI cost | needs affected/caching or it explodes | naturally scoped |
| Ownership and access | CODEOWNERS, boundaries needed | repo permissions |
| Independent deploys | still possible (each app has its own pipeline) | natural |

A monorepo and micro-frontends are orthogonal: MFEs can live in one monorepo (common, easier contracts and shared DS) and still deploy independently.

## Workspaces

```yaml
# pnpm-workspace.yaml
packages:
  - "apps/*"
  - "packages/*"
```

```json
// apps/shell/package.json
{ "name": "@acme/shell", "dependencies": { "@acme/ui": "workspace:*", "react": "^18.3.1" } }
```

`workspace:*` links the local package; on publish pnpm rewrites it to the real version.

## Task graphs and caching

```json
// turbo.json (Turborepo 2.x uses "tasks"; 1.x called it "pipeline")
{
  "tasks": {
    "build": { "dependsOn": ["^build"], "inputs": ["src/**", "package.json", "tsconfig.json"], "outputs": ["dist/**"] },
    "test":  { "dependsOn": ["build"], "outputs": ["coverage/**"] },
    "lint":  {}
  }
}
```

- `^build` means "build my **dependencies** first"; `build` (no caret) means "my own build first".
- Before running a task, the tool **hashes its inputs**: source files matched by `inputs`, the task's config, environment variables declared as relevant, and the hashes of its dependencies' outputs. If the hash is in the cache, it **replays** stored outputs and logs instead of running.
- **Remote cache** (Nx Cloud / Nx self-hosted cache, Vercel Remote Cache or a self-hosted Turborepo cache server): CI and developers share results, so a branch rarely rebuilds what main already built.
- Nx equivalents: `nx.json` `targetDefaults` with `dependsOn: ["^build"]`, `inputs` and `namedInputs`, `outputs`; `nx affected -t build test`.

Caching is only correct if inputs are complete. Forgetting an env var (`NEXT_PUBLIC_API_URL`) in the hash means a cached build for staging can be replayed in production.

```js run
// Content hash of a task = hash(own input files + deps' task hashes + relevant env).
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); }
const projects = {
  "@acme/tokens": { deps: [], files: { "src/tokens.json": '{"blue":"#06c"}' } },
  "@acme/ui":     { deps: ["@acme/tokens"], files: { "src/Button.tsx": "export const Button" } },
  "@acme/shell":  { deps: ["@acme/ui"], files: { "src/main.tsx": "render()" }, env: ["API_URL"] },
  "@acme/docs":   { deps: ["@acme/ui"], files: { "index.mdx": "# docs" } },
};
function taskHashes(env) {
  const memo = {};
  const h = p => memo[p] ??= fnv(JSON.stringify([projects[p].files, projects[p].deps.map(h), (projects[p].env ?? []).map(k => env[k])]));
  return Object.fromEntries(Object.keys(projects).map(p => [p, h(p)]));
}
const cache = new Set(Object.values(taskHashes({ API_URL: "https://api" })));   // main already built
projects["@acme/ui"].files["src/Button.tsx"] = "export const Button /* changed */";
const next = taskHashes({ API_URL: "https://api" });
for (const [p, hash] of Object.entries(next)) console.log(`${p.padEnd(13)} ${cache.has(hash) ? "cache hit (replayed)" : "MISS -> run build"}`);
```

Changing `@acme/ui` invalidates it and everything that depends on it, while `@acme/tokens` is replayed.

## Affected

`nx affected` / `turbo run build --filter=...[origin/main]` compute the projects touched by changed files plus all projects that **depend on them** (reverse dependencies), then run tasks only for those.

```js exercise id=affected
// Implement affected(projects, changedFiles): a file belongs to the project whose root is a prefix
// of the path. Return the sorted list of affected projects: owners of changed files plus all
// transitive dependents. A change to a root file (no owning project, e.g. "package.json")
// affects ALL projects.
const projects = {
  tokens: { root: "packages/tokens/", deps: [] },
  ui:     { root: "packages/ui/", deps: ["tokens"] },
  utils:  { root: "packages/utils/", deps: [] },
  shell:  { root: "apps/shell/", deps: ["ui", "utils"] },
  admin:  { root: "apps/admin/", deps: ["utils"] },
};
function affected(projects, changedFiles) {
  // TODO
  return [];
}
console.log(affected(projects, ["packages/tokens/colors.json"]).join(" "));
console.log(affected(projects, ["packages/utils/date.ts", "apps/admin/src/a.tsx"]).join(" "));
console.log(affected(projects, ["pnpm-lock.yaml"]).join(" "));
```

```text expect id=affected
shell tokens ui
admin shell utils
admin shell tokens ui utils
```

```js solution id=affected
const projects = {
  tokens: { root: "packages/tokens/", deps: [] },
  ui:     { root: "packages/ui/", deps: ["tokens"] },
  utils:  { root: "packages/utils/", deps: [] },
  shell:  { root: "apps/shell/", deps: ["ui", "utils"] },
  admin:  { root: "apps/admin/", deps: ["utils"] },
};
function affected(projects, changedFiles) {
  const out = new Set();
  for (const f of changedFiles) {
    const owner = Object.keys(projects).find(p => f.startsWith(projects[p].root));
    if (!owner) return Object.keys(projects).sort();
    out.add(owner);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const [p, { deps }] of Object.entries(projects))
      if (!out.has(p) && deps.some(d => out.has(d))) { out.add(p); grew = true; }
  }
  return [...out].sort();
}
console.log(affected(projects, ["packages/tokens/colors.json"]).join(" "));
console.log(affected(projects, ["packages/utils/date.ts", "apps/admin/src/a.tsx"]).join(" "));
console.log(affected(projects, ["pnpm-lock.yaml"]).join(" "));
```

Real tools are smarter about lockfile changes: Nx and Turborepo parse the lockfile diff and only affect projects whose resolved external dependencies changed.

## Boundaries

Without enforcement, a monorepo becomes a big ball of imports. Nx `@nx/enforce-module-boundaries` with tags:

```json
// project.json of apps/checkout
{ "tags": ["scope:checkout", "type:app"] }
// .eslintrc depConstraints
[{ "sourceTag": "type:feature", "onlyDependOnLibsWithTags": ["type:ui", "type:util", "type:data-access"] },
 { "sourceTag": "scope:checkout", "onlyDependOnLibsWithTags": ["scope:checkout", "scope:shared"] }]
```

Turborepo had no boundary rules until 2.4 (January 2025) added `turbo boundaries` with package tags in `turbo.json`; it flags imports from outside a package's directory and of undeclared dependencies, and is still marked **experimental** in the docs, so for enforcement today also use `eslint-plugin-boundaries`, `dependency-cruiser` or package.json `exports` to hide internals.

## Interview check

**Q: How does Turborepo or Nx know it can skip a build?**
> It hashes the task's inputs (matching source files, config, declared env vars, dependency task hashes, tool versions) and looks up that hash in a local or remote cache. On a hit it restores the recorded outputs and logs instead of running.

**Q: What does `dependsOn: ["^build"]` mean?**
> Before running this project's task, run `build` in all of its workspace dependencies. Without the caret it refers to a task of the same project.

**Q: A cached production build shipped the staging API URL. What went wrong?**
> The environment variable was not part of the task hash. Declare it (`env` in turbo.json, `inputs: [{ env: "API_URL" }]` in Nx) or use strict env mode so undeclared variables are not visible to the build.

**Q: How does "affected" work and where can it be wrong?**
> Map changed files to owning projects, then add all transitive dependents from the project graph. It can be wrong when dependencies are not visible to the graph (dynamic imports by string, runtime-loaded remotes, shared config files not declared as inputs). Declare implicit dependencies.

**Q: Monorepo or polyrepo for twelve front-end teams?**
> Usually a monorepo with per-app pipelines, affected-based CI, a remote cache, module-boundary rules and CODEOWNERS: it gives atomic changes, one dependency policy and a shared design system while keeping deploys independent. Polyrepo when teams need hard isolation (access control, very different stacks) and accept the versioning overhead.
