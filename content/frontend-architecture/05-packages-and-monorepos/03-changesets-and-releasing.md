---
title: Releasing packages with changesets
description: Intent-based versioning with changesets, how bumps combine and propagate to dependents, fixed and linked groups, prereleases, publishing safely from CI, and alternatives (semantic-release, Nx release).
minutes: 14
objectives:
  - Write changesets and explain how `changeset version` combines them into version bumps and changelogs
  - Compute bumps including propagation to internal dependents
  - Configure fixed and linked groups and prerelease mode
  - Publish from CI with provenance and without leaking tokens
---

## Explain it like I'm 10

Changesets is a tool for releasing packages. Each change comes with a small note saying how big it is: patch, minor or major. At release time, the notes are combined to pick each package's new version and write the changelog.

**Picture it:** pupils dropping slips into a box: "small fix to the maths quiz", "new question added". At the end of the week the teacher reads the slips, decides each quiz's new version, and writes a newsletter listing the changes. If the science quiz uses the maths quiz and the maths change is too big for it, the science quiz gets a new version too.

**Tiny example:** two notes for `button`: one patch, one minor. The bigger wins, so 1.2.3 becomes 1.3.0. If `tokens` gets a major bump (2.3.1 to 3.0.0), `ui`, which asks for `tokens` `^2.3.0`, is now out of range, so `ui` gets a patch bump too; a dependent whose range still fits is left alone. Prereleases like 2.0.0-beta.1 let people test before the real release.

**Words to know:**
- **Changeset**: a small file describing a change and its bump type.
- **Bump**: increasing a version number.
- **Dependent**: a package that uses another.
- **Fixed group**: packages that always share one version.
- **Linked group**: packages whose versions move up together when they change.
- **Prerelease / snapshot**: a test version not marked as stable.
- **Provenance**: a signed record of where and how a package was built.

## The workflow

```bash
pnpm changeset            # interactive: pick packages, bump type, write a summary
git add .changeset && git commit -m "feat(ui): add Tooltip"
```

That writes a markdown file the PR carries:

```text
.changeset/brave-owls-sing.md
---
"@acme/ui": minor
"@acme/tokens": patch
---
Add Tooltip component; fix focus ring token.
```

On main, the changesets GitHub Action (or your Tekton/Harness step) opens a **"Version Packages" PR** that runs `changeset version`: it consumes all pending changesets, bumps versions, updates internal dependency ranges and writes `CHANGELOG.md` entries. Merging it runs `changeset publish`, which publishes packages whose version is not on the registry yet and pushes git tags.

Why intent-based: the author of the change, who knows whether it breaks consumers, records the bump in the PR, where reviewers can challenge it. Commit-message based tools (semantic-release, Conventional Commits) infer it from `feat:`/`fix:`/`BREAKING CHANGE:` instead.

## How bumps combine

- Several changesets for one package: the **highest** bump wins (major > minor > patch).
- **Internal dependents**: if `@acme/ui` depends on `@acme/tokens` and tokens gets a new version **outside** ui's declared range, ui must be bumped (patch) so it can depend on the new version. With `updateInternalDependencies: "patch"` (default) dependents' ranges are updated even when still in range.
- **fixed**: packages in a group always share one version and bump together.
- **linked**: packages in a group that are being released share the highest bump, but unreleased members are left alone.

```json
// .changeset/config.json
{
  "changelog": "@changesets/cli/changelog",
  "access": "restricted",
  "baseBranch": "main",
  "updateInternalDependencies": "patch",
  "fixed": [["@acme/ui", "@acme/ui-icons"]],
  "linked": [],
  "ignore": ["@acme/docs"]
}
```

```js run
const order = { patch: 1, minor: 2, major: 3 };
const bump = (v, type) => {
  let [M, m, p] = v.split(".").map(Number);
  if (type === "major") return `${M + 1}.0.0`;
  if (type === "minor") return `${M}.${m + 1}.0`;
  return `${M}.${m}.${p + 1}`;
};
const packages = {
  "@acme/tokens":   { version: "2.3.1", deps: {} },
  "@acme/ui":       { version: "4.1.0", deps: { "@acme/tokens": "^2.3.0" } },
  "@acme/ui-icons": { version: "4.1.0", deps: {} },
  "@acme/charts":   { version: "1.0.4", deps: { "@acme/ui": "^4.0.0" } },
};
const changesets = [
  { "@acme/tokens": "major" },
  { "@acme/ui": "patch" },
  { "@acme/ui": "minor" },
];
const fixed = [["@acme/ui", "@acme/ui-icons"]];

const releases = {};
for (const cs of changesets) for (const [p, t] of Object.entries(cs))
  if (!releases[p] || order[t] > order[releases[p]]) releases[p] = t;
// propagate: a dependent whose range no longer includes the new dep version gets a patch
let changed = true;
while (changed) {
  changed = false;
  for (const [name, pkg] of Object.entries(packages)) for (const [dep, range] of Object.entries(pkg.deps)) {
    if (!releases[dep]) continue;
    const newMajor = Number(bump(packages[dep].version, releases[dep]).split(".")[0]);
    const outOfRange = newMajor !== Number(range.slice(1).split(".")[0]);
    if (outOfRange && !releases[name]) { releases[name] = "patch"; changed = true; }
  }
  for (const group of fixed) {           // fixed groups share the highest bump
    const top = group.map(p => releases[p]).filter(Boolean).sort((a, b) => order[b] - order[a])[0];
    if (top) for (const p of group) if (releases[p] !== top) { releases[p] = top; changed = true; }
  }
}
for (const [p, t] of Object.entries(releases).sort())
  console.log(`${p.padEnd(15)} ${packages[p].version} -> ${bump(packages[p].version, t)} (${t})`);
```

`@acme/charts` is not released: it depends on `@acme/ui@^4.0.0` and 4.2.0 is still in range.

> Simplification: real changesets also bumps a dependent when a **peer** dependency leaves its range (as a major by default, controlled by `onlyUpdatePeerDependentsWhenOutOfRange`), and handles prerelease tags and `workspace:` protocols.

```js exercise id=combine
// Implement plan(versions, changesets): combine changesets (highest bump wins per package) and return
// "name@newVersion" strings sorted by name. Remember semver resets: minor resets patch, major resets both.
function plan(versions, changesets) {
  // TODO
  return [];
}
console.log(plan(
  { a: "1.2.3", b: "0.4.9", c: "3.0.0" },
  [{ a: "patch", b: "minor" }, { a: "minor" }, { c: "patch" }, { c: "major", b: "patch" }],
).join(" "));
```

```text expect id=combine
a@1.3.0 b@0.5.0 c@4.0.0
```

```js solution id=combine
function plan(versions, changesets) {
  const order = { patch: 1, minor: 2, major: 3 };
  const rel = {};
  for (const cs of changesets) for (const [p, t] of Object.entries(cs))
    if (!rel[p] || order[t] > order[rel[p]]) rel[p] = t;
  return Object.keys(rel).sort().map(p => {
    const [M, m, pa] = versions[p].split(".").map(Number);
    const v = rel[p] === "major" ? `${M + 1}.0.0` : rel[p] === "minor" ? `${M}.${m + 1}.0` : `${M}.${m}.${pa + 1}`;
    return `${p}@${v}`;
  });
}
console.log(plan(
  { a: "1.2.3", b: "0.4.9", c: "3.0.0" },
  [{ a: "patch", b: "minor" }, { a: "minor" }, { c: "patch" }, { c: "major", b: "patch" }],
).join(" "));
```

## Prereleases and snapshots

```bash
pnpm changeset pre enter next     # versions become 5.0.0-next.0, next.1 ...
pnpm changeset version && pnpm changeset publish   # publishes under the "next" dist-tag
pnpm changeset pre exit
pnpm changeset version --snapshot pr-123   # 0.0.0-pr-123-<timestamp>: throwaway builds for testing a PR
```

## Publishing from CI safely

- Publish only from CI on main, never from laptops.
- Use **npm provenance** (`npm publish --provenance`, or `NPM_CONFIG_PROVENANCE=true`) so consumers can verify which repo and workflow built the package, and prefer **trusted publishing** (OIDC from the CI provider, no long-lived token) where your registry supports it.
- For private registries (Artifactory, Nexus, GitHub Packages), scope packages (`@acme/*`) and configure `.npmrc` with the registry for the scope so a public package with the same name cannot be substituted (dependency confusion, module 09).

## Interview check

**Q: Why changesets rather than bumping versions by hand?**
> The PR author records the bump and a human-readable summary with the change; the tool combines pending changesets, propagates bumps to internal dependents, writes changelogs and publishes only what changed, consistently, from CI.

**Q: Changesets vs semantic-release?**
> Changesets is explicit and monorepo-first (a file per change, a Version Packages PR to review). semantic-release infers bumps from Conventional Commit messages and releases on every merge, which is fully automated but depends on commit discipline and is single-package by default.

**Q: What is the difference between fixed and linked packages?**
> Fixed packages always release together with the same version. Linked packages share the highest bump among those being released, but members without changes are not released.

**Q: Two changesets for one package say patch and minor. Result from 1.4.7?**
> The highest bump wins: minor, so 1.5.0 (patch resets to 0).

**Q: How do you test an unreleased package version in a consuming app?**
> Publish a snapshot or prerelease to a dist-tag (`next`, `pr-123`) and install that tag, or use workspace linking inside the monorepo. Avoid `npm link` for React libraries because it easily produces two Reacts.
